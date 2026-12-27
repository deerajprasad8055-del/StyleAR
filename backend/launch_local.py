"""Start the prepared Windows demo using installed files only."""
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import time
import urllib.request
import webbrowser

BACKEND = Path(__file__).resolve().parent
FRONTEND = BACKEND.parent / "frontend"
HOST = "127.0.0.1"
URL = f"http://{HOST}:5173/"
http = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def ready(port, marker):
    try:
        with http.open(f"http://{HOST}:{port}/", timeout=1) as response:
            return marker in response.read(32768)
    except OSError:
        return False


def ensure(port, marker, cwd, command):
    if ready(port, marker):
        print(f"Reusing StyleAR on {port}")
        return
    with socket.socket() as sock:
        sock.settimeout(1)
        if sock.connect_ex((HOST, port)) == 0:
            raise RuntimeError(f"Port {port} is occupied. Check the existing service before retrying.")
    child = subprocess.Popen(command, cwd=cwd, creationflags=subprocess.CREATE_NEW_CONSOLE)
    for _ in range(120):
        if child.poll() is not None:
            break
        if ready(port, marker):
            return
        time.sleep(.5)
    raise RuntimeError(f"StyleAR did not start on {port}. Check the service window.")


def main():
    node = shutil.which("node")
    vite = FRONTEND / "node_modules/vite/bin/vite.js"
    if not node or not vite.is_file():
        raise RuntimeError("Node.js or local Vite dependencies are missing. No packages were installed.")
    ensure(8000, b"Virtual Try-On API is running", BACKEND,
           [sys.executable, "-B", "-m", "uvicorn", "app.main:app", "--host", HOST, "--port", "8000"])
    ensure(5173, b"StyleAR - Virtual Fitting Room", FRONTEND,
           [node, str(vite), "--host", HOST, "--port", "5173", "--strictPort"])
    print(f"StyleAR is ready at {URL}. Keep the service windows open.")
    webbrowser.open(URL)


if __name__ == "__main__":
    try:
        main()
    except (OSError, RuntimeError) as error:
        sys.exit(str(error))
