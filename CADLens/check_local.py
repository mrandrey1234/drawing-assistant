"""End-to-end check of the actual local API, database and exported values."""
import io
import json
from pathlib import Path
import time
from urllib.request import build_opener, ProxyHandler, Request
from urllib.error import HTTPError
from openpyxl import load_workbook
import pymupdf

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'local_data'
API = 'http://127.0.0.1:8008'
opener = build_opener(ProxyHandler({}))

def request(path, data=None, method=None, headers=None):
    with opener.open(Request(API + path, data=data, method=method, headers=headers or {}), timeout=180) as r:
        return r.read()

def upload(path):
    boundary = 'CADLensLocalCheckBoundary'
    body = (f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{path.name}"\r\nContent-Type: application/pdf\r\n\r\n').encode() + path.read_bytes() + f'\r\n--{boundary}--\r\n'.encode()
    started = time.monotonic()
    doc = json.loads(request('/upload', body, headers={'Content-Type': 'multipart/form-data; boundary=' + boundary}))
    return doc, round(time.monotonic() - started, 2)

def check_document(doc, export_path):
    ident = doc['document_id']
    saved = json.loads(request('/document/' + ident))
    assert len(saved['balloons']) == len(doc['balloons'])
    if not saved['balloons']:
        try:
            request('/export/' + ident)
        except HTTPError as exc:
            assert exc.code == 404
            return 0
        raise AssertionError('Expected empty export to be rejected')
    blob = request('/export/' + ident)
    export_path.write_bytes(blob)
    rows = list(load_workbook(io.BytesIO(blob), read_only=True).active.values)
    assert len(rows) - 1 == len(doc['balloons'])
    actual = {row[0]: row for row in rows[1:]}
    for b in saved['balloons']:
        row = actual[b['balloon_no']]
        assert row[1] == (b.get('text') or None)
        assert str(row[3] or '') == str(b.get('nominal_value') or '')
        assert (row[18] or '') == (b.get('remarks') or '')
    return len(rows) - 1

report = {}
native = ROOT / 'Example_files/CAD Drawings - RG - LS - SK - 25 - 01 - 01.pdf'
doc, elapsed = upload(native)
report['native'] = {'seconds': elapsed, 'document_id': doc['document_id'], 'annotations': len(doc['balloons'])}
report['native']['export_rows_verified'] = check_document(doc, OUT / 'cadlens-native.xlsx')
selected = [b['id'] for b in doc['balloons'][:2]]
blob = request('/export/' + doc['document_id'] + '/selected', json.dumps({'balloon_ids': selected}).encode(), 'POST', {'Content-Type': 'application/json'})
assert len(list(load_workbook(io.BytesIO(blob), read_only=True).active.values)) == 3
report['selected_export_verified'] = True

plate = ROOT.parent / 'Примеры чертежей/Пластина_с_пазом_для_показа.pdf'
pymupdf.open(plate)[0].get_pixmap(matrix=pymupdf.Matrix(1,1)).save(str(OUT / 'plate-preview.png'))
doc2, elapsed = upload(plate)
report['scanned_plate'] = {'seconds': elapsed, 'document_id': doc2['document_id'], 'annotations': len(doc2['balloons']), 'texts': [b['text'] for b in doc2['balloons']]}
report['scanned_plate']['export_rows_verified'] = check_document(doc2, OUT / 'cadlens-plate.xlsx')
(OUT / 'verification.json').write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding='utf-8')
print(json.dumps(report, ensure_ascii=True))
