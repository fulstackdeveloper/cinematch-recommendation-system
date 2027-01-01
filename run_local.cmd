@echo off
cd /d "%~dp0"
echo CineMatch opens at http://127.0.0.1:8765 after startup. Press Ctrl+C to stop.
".venv\Scripts\python.exe" -m uvicorn api:app --host 127.0.0.1 --port 8765
if errorlevel 1 pause
