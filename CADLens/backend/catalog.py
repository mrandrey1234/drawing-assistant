"""Local drawing catalogue with exact numeric dimension matching."""
from decimal import Decimal, InvalidOperation
from datetime import datetime, timezone
import re
from pathlib import Path
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field
from database import documents_collection, balloons_collection

router = APIRouter(prefix='/catalog')
NUMBER = re.compile(r'^\d+(?:[.,]\d+)?$')
DIM_TYPES = {'Dimension', 'Linear', 'Diameter', 'Radius', 'Thread'}

def parse_dimensions(text):
    values = []
    for token in re.split(r'[\s;]+', text.strip()):
        if not token:
            continue
        if not NUMBER.fullmatch(token):
            raise ValueError(f'Некорректный размер «{token}». Разделяйте размеры пробелом или точкой с запятой.')
        value = format(Decimal(token.replace(',', '.')).normalize(), 'f')
        if value not in values:
            values.append(value)
    return values

def extracted_dimensions(balloons):
    result = []
    for b in balloons:
        if b.get('type') not in DIM_TYPES or b.get('units', 'mm') not in ('', 'mm', 'мм'):
            continue
        raw = str(b.get('nominal_value') or '').strip()
        if NUMBER.fullmatch(raw):
            for value in parse_dimensions(raw):
                if value not in result:
                    result.append(value)
    return result

def matches_dimensions(available, requested, tolerance):
    return all(any(abs(Decimal(a) - Decimal(r)) <= tolerance for a in available) for r in requested)

class CatalogCard(BaseModel):
    name: str = Field(min_length=1, max_length=250)
    dimensions: str = Field(max_length=4000)
    notes: str = Field(default='', max_length=4000)
    verified: bool = False

@router.put('/{document_id}')
async def save_card(document_id: str, card: CatalogCard):
    name = card.name.strip()
    if not name:
        raise HTTPException(400, 'Укажите название чертежа.')
    try:
        dimensions = parse_dimensions(card.dimensions)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    result = await documents_collection.update_one({'doc_id': document_id}, {'$set': {
        'catalog_name': name, 'catalog_dimensions': dimensions, 'catalog_notes': card.notes.strip(),
        'catalog_saved': True, 'catalog_verified': bool(card.verified),
        'catalog_updated': datetime.now(timezone.utc),
    }})
    if not result.matched_count:
        raise HTTPException(404, 'Чертёж не найден.')
    return {'saved': True, 'name': name, 'dimensions': dimensions, 'notes': card.notes.strip(),
            'verified': bool(card.verified)}

@router.get('')
async def search_catalog(q: str = '', dimensions: str = '', tolerance: str = '0', saved_only: bool = False,
                         offset: int = Query(0, ge=0), limit: int = Query(30, ge=1, le=100)):
    try:
        requested = parse_dimensions(dimensions)
        delta = Decimal(tolerance.replace(',', '.'))
        if not delta.is_finite() or delta < 0:
            raise ValueError('Отклонение должно быть неотрицательным числом.')
    except (ValueError, InvalidOperation) as exc:
        raise HTTPException(400, str(exc) if isinstance(exc, ValueError) else 'Укажите числовое отклонение.') from exc
    results = []
    criteria = {'catalog_saved': True} if saved_only else {}
    cursor = documents_collection.find(criteria).sort('upload_time', -1)
    async for doc in cursor:
        name = doc.get('catalog_name') or doc['filename']
        haystack = ' '.join([name, doc['filename'], doc.get('catalog_notes', '')]).casefold()
        if not all(word in haystack for word in q.casefold().split()):
            continue
        balloons = await balloons_collection.find({'document_id': doc['doc_id']}).to_list(length=None)
        values = doc.get('catalog_dimensions') if doc.get('catalog_saved') else extracted_dimensions(balloons)
        values = values or []
        if not matches_dimensions(values, requested, delta):
            continue
        results.append({'document_id': doc['doc_id'], 'name': name, 'filename': doc['filename'],
                        'dimensions': values, 'notes': doc.get('catalog_notes', ''),
                        'saved': doc.get('catalog_saved', False), 'page_count': doc['page_count'],
                        'annotation_count': len(balloons), 'uploaded': doc.get('upload_time')})
    return {'items': results[offset:offset+limit], 'total': len(results)}
