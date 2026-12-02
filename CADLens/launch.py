"""Start/stop the local CADLens processes without Windows services."""
import ctypes
import json
import msvcrt
import os
from pathlib import Path
import subprocess
import sys
import time
import urllib.request
import webbrowser

ROOT = Path(__file__).resolve().parent
STATE = ROOT / 'local_data'
STATE.mkdir(exist_ok=True)
STOP = STATE / 'stop.request'
URL = 'http://127.0.0.1:8008'
opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))

def healthy():
    try:
        with opener.open(URL + '/local-health', timeout=2) as r:
            return json.load(r).get('application') == 'CADLens local'
    except Exception:
        return False

def main():
    if '--stop' in sys.argv:
        STOP.touch()
        return
    if healthy():
        if '--no-browser' not in sys.argv:
            webbrowser.open(URL)
        return
    lock = open(STATE / 'launcher.lock', 'a+b')
    lock.seek(0)
    try:
        msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
    except OSError:
        return
    STOP.unlink(missing_ok=True)
    dbpath = STATE / 'db'
    dbpath.mkdir(exist_ok=True)
    mongo = next((ROOT / 'runtime').glob('mongodb-*/bin/mongod.exe'))
    children = []
    handles = []
    try:
        for name, args, cwd in [
            ('database', [str(mongo), '--dbpath', str(dbpath), '--bind_ip', '127.0.0.1', '--port', '27028', '--wiredTigerCacheSizeGB', '0.25', '--logpath', str(STATE / 'mongodb.log'), '--logappend'], ROOT),
            ('server', [str(ROOT / '.venv/Scripts/python.exe'), '-m', 'uvicorn', 'local_app:app', '--host', '127.0.0.1', '--port', '8008'], ROOT / 'backend'),
        ]:
            log = open(STATE / (name + '.log'), 'ab')
            handles.append(log)
            children.append(subprocess.Popen(args, cwd=cwd, stdout=log, stderr=log, creationflags=subprocess.CREATE_NO_WINDOW))
        for _ in range(90):
            if any(p.poll() is not None for p in children):
                raise RuntimeError('Не удалось запустить компонент программы. Подробности в папке CADLens/local_data.')
            if healthy():
                break
            time.sleep(1)
        else:
            raise RuntimeError('Превышено время запуска. Подробности в папке CADLens/local_data.')
        if '--no-browser' not in sys.argv:
            webbrowser.open(URL)
        while not STOP.exists() and all(p.poll() is None for p in children):
            time.sleep(1)
    finally:
        # Shut down the database cleanly before ending the local process group.
        try:
            from pymongo import MongoClient
            MongoClient('mongodb://127.0.0.1:27028', serverSelectionTimeoutMS=2000).admin.command('shutdown')
        except Exception:
            pass
        for p in reversed(children):
            if p.poll() is None:
                try:
                    p.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    p.terminate()
                    p.wait(timeout=10)
        for h in handles:
            h.close()
        lock.close()
        STOP.unlink(missing_ok=True)

if __name__ == '__main__':
    try:
        main()
    except Exception as exc:
        (STATE / 'startup-error.txt').write_text(str(exc), encoding='utf-8')
        if '--no-browser' not in sys.argv:
            ctypes.windll.user32.MessageBoxW(0, str(exc), 'ЧертёжКонтроль', 16)
        raise
