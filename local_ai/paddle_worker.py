"""Separate Python 3.12 process: never imports the application's Python 3.14 .deps."""
import argparse
import json
import os
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MODEL_NAMES = ('PP-OCRv5_server_det', 'eslav_PP-OCRv5_mobile_rec')


def model_options():
    paths = [ROOT / 'paddle_models' / name for name in MODEL_NAMES]
    if not all((p / 'inference.json').exists() and (p / 'inference.pdiparams').exists() and
               (p / 'inference.yml').exists() for p in paths):
        raise RuntimeError('Веса PaddleOCR не установлены. Запустите local_ai/setup_paddle.py с Python 3.12.')
    # Paddle's native Windows file reader cannot open Cyrillic absolute paths.
    # The worker runs from ROOT and passes ASCII relative paths to native code.
    return dict(text_detection_model_name=MODEL_NAMES[0], text_detection_model_dir=str(Path('paddle_models')/MODEL_NAMES[0]),
                text_recognition_model_name=MODEL_NAMES[1], text_recognition_model_dir=str(Path('paddle_models')/MODEL_NAMES[1]))


def prepare():
    from huggingface_hub import snapshot_download
    for name in MODEL_NAMES:
        snapshot_download(repo_id='PaddlePaddle/' + name, local_dir=ROOT/'paddle_models'/name,
                          allow_patterns=['inference.*'])
    model_options()


def page_images(path):
    from PIL import Image, ImageOps, ImageSequence
    if path.suffix.lower() == '.pdf':
        import pymupdf
        with pymupdf.open(path) as doc:
            for page in doc:
                pix = page.get_pixmap(matrix=pymupdf.Matrix(2, 2), alpha=False)
                yield Image.frombytes('RGB', (pix.width, pix.height), pix.samples)
    else:
        with Image.open(path) as image:
            for frame in ImageSequence.Iterator(image):
                yield ImageOps.exif_transpose(frame).convert('RGB')


def original_point(x, y, angle):
    # PIL rotates counter-clockwise; undo in normalized coordinates.
    if angle == 90: return 1-y, x
    if angle == 270: return y, 1-x
    return x, y


def run(path, rotations=True):
    start = time.monotonic()
    path = path.resolve()
    os.chdir(ROOT)
    options = model_options()
    os.environ['PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK'] = 'True'
    from paddleocr import PaddleOCR
    import numpy as np
    engine = PaddleOCR(**options, device='cpu', use_doc_orientation_classify=False,
                       use_doc_unwarping=False, use_textline_orientation=False,
                       text_det_limit_side_len=2400, text_det_limit_type='max',
                       text_rec_score_thresh=0.5, enable_mkldnn=True, cpu_threads=4)
    entries = []
    for page, image in enumerate(page_images(path), 1):
        image.thumbnail((3200, 3200))
        for angle in ((0, 90, 270) if rotations else (0,)):
            print(f'PaddleOCR: page {page}, rotation {angle}, elapsed {time.monotonic()-start:.1f}s', flush=True)
            variant = image.rotate(angle, expand=True)
            # PaddleOCR numpy inputs use BGR, while PIL uses RGB.
            for result in engine.predict(np.asarray(variant)[:, :, ::-1].copy()):
                for text, score, poly in zip(result['rec_texts'], result['rec_scores'], result['rec_polys']):
                    points = [original_point(float(x)/variant.width, float(y)/variant.height, angle) for x,y in poly]
                    box = [max(0, min(p[0] for p in points)), max(0, min(p[1] for p in points)),
                           min(1, max(p[0] for p in points)), min(1, max(p[1] for p in points))]
                    entries.append(dict(page=page, text=text, confidence=float(score), box=box))
    return dict(entries=entries, engine='PaddleOCR 3.3.2', models=list(MODEL_NAMES), seconds=round(time.monotonic()-start,2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--prepare', action='store_true')
    parser.add_argument('--input', type=Path)
    parser.add_argument('--output', type=Path)
    parser.add_argument('--no-rotations', action='store_true')
    args = parser.parse_args()
    if args.prepare:
        prepare()
    else:
        if not args.input or not args.output: parser.error('--input and --output are required')
        output = args.output.resolve()
        output.write_text(json.dumps(run(args.input, not args.no_rotations), ensure_ascii=False), encoding='utf-8')
