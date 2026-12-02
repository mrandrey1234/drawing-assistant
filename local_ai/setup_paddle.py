"""Run using Python 3.12: isolated packages and weights, no system Python changes."""
from pathlib import Path
import subprocess
import sys
import venv


def main():
    if not (3, 10) <= sys.version_info[:2] <= (3, 13):
        raise SystemExit('Для установки PaddleOCR используйте Python 3.12 (py -3.12 local_ai/setup_paddle.py).')
    root = Path(__file__).resolve().parent
    env = root/'paddle_env'
    executable = env/'Scripts'/'python.exe' if sys.platform == 'win32' else env/'bin'/'python'
    if not executable.exists(): venv.EnvBuilder(with_pip=True).create(env)
    subprocess.run([str(executable), '-m', 'pip', 'install', '-r', str(root/'requirements-paddle.txt')], check=True)
    subprocess.run([str(executable), str(root/'paddle_worker.py'), '--prepare'], check=True)
    print('PaddleOCR установлен. Перезапустите приложение.')


if __name__ == '__main__': main()
