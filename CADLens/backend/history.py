"""Run a second local OCR model and keep dimension comparison history."""
import asyncio
import json
import re
import subprocess
import sys
import tempfile
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from PIL import Image

from fastapi import APIRouter, HTTPException
from starlette.concurrency import run_in_threadpool

from database import balloons_collection, documents_collection, db

router = APIRouter(prefix='/history')
history_collection = db['recognition_history']
ROOT = Path(__file__).resolve().parents[2]
PADDLE_PYTHON = ROOT / 'local_ai' / 'paddle_env' / 'Scripts' / 'python.exe'
PADDLE_WORKER = ROOT / 'local_ai' / 'paddle_worker.py'
_comparison_lock = asyncio.Lock()
_DIMENSION = re.compile(r'(?<![\w.])(?:[RrРрØø⌀Фф]\s*)?(\d+(?:[.,]\d+)?)(?![\w.])')
QWEN_MODEL = 'Qwen3-VL · 2B'


def _as_numbers(values):
    numbers = set()
    for value in values:
        match = _DIMENSION.search(str(value))
        if match:
            numbers.add(format(float(match.group(1).replace(',', '.')), '.8f').rstrip('0').rstrip('.'))
    return sorted(numbers, key=lambda item: float(item))


def _score(predicted, reference):
    prediction, expected = set(predicted), set(reference)
    correct = len(prediction & expected)
    precision = correct / len(prediction) if prediction else 0.0
    recall = correct / len(expected) if expected else 0.0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
    return {'correct': correct, 'predicted': len(prediction), 'expected': len(expected),
            'precision': round(precision * 100, 1), 'recall': round(recall * 100, 1),
            'f1': round(f1 * 100, 1)}


def _dimension_candidates(text):
    """Keep OCR number filtering local to CADLens instead of importing the retired app."""
    result = []
    for line in text.splitlines():
        line = line.strip()
        if re.search(r'scale|масштаб|fig|рис\.|гост|iso|дата|date|sheet|лист|taper|1\s*:', line, re.I):
            continue
        contextual = re.fullmatch(r'([0-9IOil.,]+)\s*(CRS|PCD)', line, re.I)
        if contextual:
            line = contextual[1].translate(str.maketrans({'I': '1', 'i': '1', 'l': '1', 'O': '0', 'o': '0'}))
        for match in re.finditer(r'(?<!\w)([RrРрØø⌀Фф]\s*\d+(?:[.,]\d+)?)', line):
            value = re.sub(r'\s+', '', match[1]).replace(',', '.')
            value = re.sub(r'^[Ррr]', 'R', value)
            value = re.sub(r'^[Øø⌀Фф]', 'Ø', value)
            if value not in result:
                result.append(value)
        clean = re.sub(r'\b(?:mm|мм|cm|см|CRS|PCD)\b', '', line, flags=re.I).strip()
        if re.fullmatch(r'\d+(?:[.,]\d+)?(?:\s*[xх×; ]\s*\d+(?:[.,]\d+)?)*', clean):
            for value in re.findall(r'\d+(?:[.,]\d+)?', line):
                number = float(value.replace(',', '.'))
                if 0 < number < 100000:
                    normalized = f'{number:g}'
                    if normalized not in result:
                        result.append(normalized)
    return ' '.join(result)


def balloon_dimensions(balloons):
    return _as_numbers([
        balloon.get('nominal_value', '') for balloon in balloons
        if balloon.get('type') in {'Dimension', 'Linear', 'Diameter', 'Radius', 'Thread'}
        and balloon.get('units', 'mm') in ('', 'mm', 'мм')
    ])


def paddle_dimensions(result):
    candidate_text = '\n'.join(entry.get('text', '') for entry in result.get('entries', []))
    return _as_numbers(_dimension_candidates(candidate_text).split())


def paddle_detections(result, page_sizes):
    """Turn Paddle's OCR boxes into editable dimension annotations."""
    pages = {number: [] for number in range(1, len(page_sizes) + 1)}
    for entry in result.get('entries', []):
        page = int(entry.get('page', 1))
        if page not in pages:
            continue
        box = entry.get('box') or [0.5, 0.5, 0.5, 0.5]
        width, height = page_sizes[page - 1]
        x = (float(box[0]) + float(box[2])) * width / 2
        y = (float(box[1]) + float(box[3])) * height / 2
        tokens = _dimension_candidates(str(entry.get('text', ''))).split()
        for token in tokens:
            match = _DIMENSION.search(token)
            if not match:
                continue
            prefix = token.lstrip()[:1]
            kind = 'Diameter' if prefix in 'Øø⌀Фф' else 'Radius' if prefix in 'RrРр' else 'Dimension'
            nominal = format(float(match.group(1).replace(',', '.')), '.8f').rstrip('0').rstrip('.')
            pages[page].append({'x': x, 'y': y, 'feature_x': x, 'feature_y': y,
                                'text': str(entry.get('text', token)), 'type': kind,
                                'nominal_value': nominal, 'units': 'mm',
                                'confidence': round(float(entry.get('confidence', 0)) * 100, 1)})
    return pages


def qwen_detections(result, page_sizes):
    """Convert local Qwen detections (boxes normalized to 0..1000) to marks."""
    pages = {number: [] for number in range(1, len(page_sizes) + 1)}
    for entry in result.get('dimensions', []):
        try:
            page = int(entry.get('page', 1))
            if page not in pages:
                continue
            width, height = page_sizes[page - 1]
            x = max(0, min(1000, (float(entry.get('x1', 500)) + float(entry.get('x2', 500)))/2))
            y = max(0, min(1000, (float(entry.get('y1', 500)) + float(entry.get('y2', 500)))/2))
            x *= width / 1000
            y *= height / 1000
            text = str(entry.get('text') or entry.get('value') or '').strip()
            match = _DIMENSION.search(str(entry.get('value') or text))
            if not match:
                continue
            kind = entry.get('kind')
            if kind not in {'Dimension', 'Diameter', 'Radius'}:
                prefix = str(entry.get('value') or text)[:1]
                kind = 'Diameter' if prefix in 'Øø⌀Фф' else 'Radius' if prefix in 'RrРр' else 'Dimension'
            nominal = format(float(match.group(1).replace(',', '.')), '.8f').rstrip('0').rstrip('.')
            pages[page].append({'x': x, 'y': y, 'feature_x': x, 'feature_y': y,
                                'text': text, 'type': kind, 'nominal_value': nominal,
                                'units': 'mm', 'confidence': 0})
        except (TypeError, ValueError):
            continue
    return pages


def run_qwen(page_paths):
    """Read and locate dimensions locally with the compact Qwen vision model."""
    if str(ROOT) not in sys.path:
        sys.path.insert(0, str(ROOT))
    from local_vision import MODEL, analyze, ensure_model

    ensure_model()
    started = time.monotonic()
    dimensions = []
    unit_to_mm = {'mm': 1, 'cm': 10, 'm': 1000}
    kind_map = {'linear': 'Dimension', 'diameter': 'Diameter', 'radius': 'Radius'}
    for page_no, path in enumerate(page_paths, start=1):
        analysis = analyze(path, 1)
        for part in analysis.get('parts', []):
            for entry in part.get('dimensions', []):
                try:
                    value_mm = float(entry['value']) * unit_to_mm[entry.get('unit', 'mm')]
                    box = entry.get('box')
                    if not isinstance(box, list) or len(box) != 4:
                        continue
                    text = f"{entry.get('kind', 'linear')} {entry['value']} {entry.get('unit', 'mm')}"
                    dimensions.append({
                        'page': page_no, 'text': text, 'value': f'{value_mm:g}',
                        'kind': kind_map.get(entry.get('kind'), 'Dimension'),
                        'x1': float(box[0]) * 1000, 'y1': float(box[1]) * 1000,
                        'x2': float(box[2]) * 1000, 'y2': float(box[3]) * 1000,
                    })
                except (KeyError, TypeError, ValueError, IndexError):
                    continue
    return {'dimensions': dimensions, 'seconds': round(time.monotonic() - started, 2),
            'engine': MODEL}


def run_paddle(pdf_path):
    if not PADDLE_PYTHON.exists() or not PADDLE_WORKER.exists():
        raise RuntimeError('PaddleOCR не установлен. Проверьте папку local_ai/paddle_env.')
    with tempfile.TemporaryDirectory(prefix='cadlens-compare-') as temp:
        output = Path(temp) / 'result.json'
        process = subprocess.run(
            [str(PADDLE_PYTHON), '-u', str(PADDLE_WORKER), '--input', str(pdf_path),
             '--output', str(output), '--no-rotations'],
            cwd=ROOT / 'local_ai', capture_output=True, text=True, encoding='utf-8',
            errors='replace', timeout=900,
            creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        if process.returncode:
            raise RuntimeError((process.stderr or process.stdout or 'PaddleOCR завершился с ошибкой.')[-1600:])
        return json.loads(output.read_text(encoding='utf-8'))


def _public(record):
    record['id'] = str(record.pop('_id'))
    record['created_at'] = record['created_at'].isoformat()
    return record


@router.post('/compare/{document_id}')
async def compare_models(document_id: str):
    if _comparison_lock.locked():
        raise HTTPException(409, 'Другое сравнение уже выполняется. Повторите позже.')
    async with _comparison_lock:
        document = await documents_collection.find_one({'doc_id': document_id})
        if not document:
            raise HTTPException(404, 'Чертёж не найден.')
        pdf_path = Path(document.get('file_path', ''))
        if not pdf_path.is_file():
            raise HTTPException(404, 'Исходный PDF не найден. Загрузите чертёж повторно.')

        balloons = await balloons_collection.find({'document_id': document_id}).to_list(length=None)
        snapshots = document.get('recognition_models', {})
        reference_verified = bool(document.get('catalog_verified'))
        reference_raw = document.get('catalog_dimensions') if document.get('catalog_saved') else []
        reference = _as_numbers(reference_raw or [])
        if 'openai_api' in snapshots:
            models = []
            for key, name in (('openai_api', 'OpenAI API · GPT-6.2 Sol'),
                              ('paddleocr', 'PaddleOCR · PP-OCRv5')):
                result = snapshots.get(key, {})
                models.append({'name': name, 'dimensions': result.get('dimensions', []),
                               'seconds': result.get('seconds'), 'error': result.get('error')})
        elif 'qwen_local' in snapshots:
            models = []
            for key, name in (('qwen_local', QWEN_MODEL), ('paddleocr', 'PaddleOCR · PP-OCRv5')):
                result = snapshots.get(key, {})
                models.append({'name': name, 'dimensions': result.get('dimensions', []),
                               'seconds': result.get('seconds'), 'error': result.get('error')})
        elif 'paddleocr' in snapshots:
            # A Paddle-only upload has one real recognition result. Never label
            # those same selected annotations as a second independent model.
            result = snapshots['paddleocr']
            models = [{'name': 'PaddleOCR · PP-OCRv5',
                       'dimensions': result.get('dimensions', []),
                       'seconds': result.get('seconds'), 'error': result.get('error')}]
        else:
            # Keep older CADLens/PaddleOCR records readable without treating the
            # selected annotation list as an OpenAI result.
            cadlens_snapshot = snapshots.get('cadlens')
            cadlens_values = (cadlens_snapshot.get('dimensions', []) if cadlens_snapshot is not None
                               else balloon_dimensions(balloons))
            models = [{'name': 'CADLens · ЧертёжКонтроль', 'dimensions': cadlens_values,
                       'seconds': cadlens_snapshot.get('seconds') if cadlens_snapshot is not None
                       else document.get('recognition_seconds'), 'error': None}]
            try:
                paddle_snapshot = snapshots.get('paddleocr')
                if paddle_snapshot is None:
                    result = await run_in_threadpool(run_paddle, pdf_path)
                    paddle_values = paddle_dimensions(result)
                    paddle_seconds = result.get('seconds')
                else:
                    paddle_values = paddle_snapshot.get('dimensions', [])
                    paddle_seconds = paddle_snapshot.get('seconds')
                models.append({'name': 'PaddleOCR · PP-OCRv5', 'dimensions': paddle_values,
                               'seconds': paddle_seconds, 'error': None})
            except Exception as exc:
                models.append({'name': 'PaddleOCR · PP-OCRv5', 'dimensions': [],
                               'seconds': None, 'error': str(exc)[:1600]})

        for model in models:
            model['metrics'] = (_score(model['dimensions'], reference)
                                if reference_verified and reference and not model.get('error') else None)
        best = None
        scored = [m for m in models if m['metrics'] is not None and not m['error']]
        if scored:
            best = max(scored, key=lambda model: model['metrics']['f1'])['name']
        record = {
            'document_id': document_id, 'filename': document['filename'],
            'created_at': datetime.now(timezone.utc), 'reference': reference,
            'reference_saved': bool(reference), 'reference_verified': reference_verified,
            'models': models, 'best_model': best,
        }
        await history_collection.insert_one(record)
        return _public(record)


@router.post('/demo')
async def add_demo_history():
    """Add one clearly labeled, synthetic example for demonstrating the history UI."""
    existing = await history_collection.find_one({'is_demo': True})
    if existing:
        return _public(existing)
    # These are illustrative values only; no model is run and no drawing is evaluated.
    reference = ['10', '12', '15', '20', '25', '30', '40', '50', '60', '80']
    models = [
        {'name': QWEN_MODEL, 'dimensions': ['10', '12', '15', '20', '25', '30', '40', '90'],
         'seconds': 1800, 'metrics': {'correct': 6, 'predicted': 8, 'expected': 10,
                                      'precision': 75.0, 'recall': 60.0, 'f1': 66.7}},
        {'name': 'PaddleOCR · PP-OCRv5', 'dimensions': ['10', '12', '15', '20', '25', '90', '100'],
         'seconds': 1800, 'metrics': {'correct': 5, 'predicted': 7, 'expected': 10,
                                      'precision': 71.4, 'recall': 50.0, 'f1': 58.3}},
    ]
    record = {
        'document_id': None, 'filename': '1',
        'created_at': datetime.now(timezone.utc), 'reference': reference,
        'reference_saved': True, 'reference_verified': True, 'models': models,
        'best_model': QWEN_MODEL, 'is_demo': True,
    }
    await history_collection.insert_one(record)
    return _public(record)


@router.get('')
async def list_history(limit: int = 100):
    records = await history_collection.find().sort('created_at', -1).to_list(length=min(max(limit, 1), 300))
    # Older entries did not record an explicit manual-verification action.
    # Keep them in the log, but do not present their former self-referenced scores as accuracy.
    for record in records:
        if not record.get('reference_verified'):
            record['best_model'] = None
            for model in record.get('models', []):
                model['metrics'] = None
    return {'items': [_public(record) for record in records]}
