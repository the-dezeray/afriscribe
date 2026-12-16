"""Start the Native Whisper stack for development and open the browser.

Runs:
  - FastAPI backend on 127.0.0.1:8000
  - Next.js frontend on 127.0.0.1:3000 (proxies /api to the backend)

Usage:
  .venv/Scripts/python scripts/dev.py          # Windows
  .venv/bin/python scripts/dev.py              # macOS / Linux
  python scripts/dev.py --no-browser
"""

from __future__ import annotations

import argparse
import os
import shutil
import socket
import subprocess
import sys
import time
import urllib.request
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FRONTEND = ROOT / "frontend"
BACKEND_URL = "http://127.0.0.1:8000"
FRONTEND_URL = "http://127.0.0.1:3000"
BACKEND_PORT = 8000
FRONTEND_PORT = 3000


def port_in_use(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.settimeout(0.4)
        return sock.connect_ex(("127.0.0.1", port)) == 0


def wait_for(url: str, process: subprocess.Popen, timeout: float, label: str) -> None:
    deadline = time.time() + timeout
    while time.time() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f"{label} exited early with code {process.returncode}.")
        try:
            with urllib.request.urlopen(url, timeout=1) as response:
                if response.status < 500:
                    return
        except Exception:
            time.sleep(0.35)
    raise RuntimeError(f"Timed out waiting for {label} at {url}.")


def terminate(process: subprocess.Popen | None) -> None:
    if process is None or process.poll() is not None:
        return
    try:
        if os.name == "nt":
            subprocess.run(
                ["taskkill", "/PID", str(process.pid), "/T", "/F"],
                capture_output=True,
                check=False,
            )
        else:
            process.terminate()
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
    except Exception:
        pass


def pnpm_command(args: str) -> tuple[list[str] | str, bool]:
    pnpm = shutil.which("pnpm") or shutil.which("pnpm.cmd") or shutil.which("pnpm.exe")
    if not pnpm:
        raise RuntimeError(
            "pnpm was not found on PATH. Install pnpm (or enable corepack) and run "
            "`pnpm install` inside frontend/ first."
        )
    if os.name == "nt":
        return f'"{pnpm}" {args}', True
    return [pnpm, *args.split()], False


def main() -> int:
    parser = argparse.ArgumentParser(description="Run Native Whisper (FastAPI + Next.js).")
    parser.add_argument("--no-browser", action="store_true", help="Do not open the browser.")
    options = parser.parse_args()

    env = os.environ.copy()
    env.setdefault("PYTHONUNBUFFERED", "1")
    env.setdefault("NEXT_TELEMETRY_DISABLED", "1")

    busy = []
    if port_in_use(BACKEND_PORT):
        busy.append(f"port {BACKEND_PORT} (backend)")
    if port_in_use(FRONTEND_PORT):
        busy.append(f"port {FRONTEND_PORT} (frontend)")
    if busy:
        print("Cannot start: " + ", ".join(busy) + " already in use.")
        print("Stop the process using that port first so the dev launcher can start a fresh copy.")
        return 1

    if not (FRONTEND / "node_modules" / "next").exists():
        print("Installing frontend dependencies with pnpm…")
        install_cmd, use_shell = pnpm_command("install")
        result = subprocess.run(install_cmd, cwd=FRONTEND, env=env, shell=use_shell)
        if result.returncode != 0:
            print("pnpm install failed.")
            return result.returncode

    backend: subprocess.Popen | None = None
    frontend: subprocess.Popen | None = None
    try:
        print("Starting FastAPI backend on", BACKEND_URL)
        backend = subprocess.Popen(
            [
                sys.executable,
                "-m",
                "uvicorn",
                "app.main:app",
                "--host",
                "127.0.0.1",
                "--port",
                str(BACKEND_PORT),
            ],
            cwd=ROOT,
            env=env,
        )

        print("Starting Next.js frontend on", FRONTEND_URL)
        frontend_cmd, use_shell = pnpm_command("dev")
        frontend = subprocess.Popen(frontend_cmd, cwd=FRONTEND, env=env, shell=use_shell)

        wait_for(f"{BACKEND_URL}/api/languages", backend, timeout=60, label="FastAPI backend")
        wait_for(FRONTEND_URL, frontend, timeout=120, label="Next.js frontend")

        print()
        print(f"Native Whisper is running at {FRONTEND_URL}")
        print("Press Ctrl+C to stop both servers.")
        print()
        if not options.no_browser:
            webbrowser.open(FRONTEND_URL, new=2)

        while True:
            if backend.poll() is not None:
                print(f"Backend stopped (exit {backend.returncode}). Shutting down.")
                return 1
            if frontend.poll() is not None:
                print(f"Frontend stopped (exit {frontend.returncode}). Shutting down.")
                return 1
            time.sleep(0.5)
    except KeyboardInterrupt:
        print("\nStopping Native Whisper…")
        return 0
    except Exception as exc:
        print(f"Error: {exc}")
        return 1
    finally:
        terminate(frontend)
        terminate(backend)


if __name__ == "__main__":
    raise SystemExit(main())
