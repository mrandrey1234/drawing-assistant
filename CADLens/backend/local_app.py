"""Local Windows entry point: original API and built frontend on one port."""
import os
from pathlib import Path
import pytesseract
from fastapi.staticfiles import StaticFiles

ROOT = Path(__file__).resolve().parents[1]
os.environ.setdefault('MONGODB_URL', 'mongodb://127.0.0.1:27028')
os.environ['TESSDATA_PREFIX'] = '../runtime/tesseract/tessdata'
pytesseract.pytesseract.tesseract_cmd = str(ROOT / 'runtime/tesseract/tesseract.exe')
from main import app
from database import client
from catalog import router
from history import router as history_router
app.include_router(router)
app.include_router(history_router)

@app.get('/local-health')
async def local_health():
    await client.admin.command('ping')
    return {'application': 'CADLens local', 'ready': True}

app.mount('/', StaticFiles(directory=ROOT / 'frontend/dist', html=True), name='frontend')
