@echo off
title Learn LLM Launcher
echo ========================================================
echo               Starting Learn LLM
echo ========================================================
echo.
echo [1/3] Starting FastAPI Backend on http://localhost:8000 ...
start "Learn LLM Backend" cmd /k ".venv\Scripts\python -m uvicorn backend.app:app --host 0.0.0.0 --port 8000"

echo [2/3] Waiting for Backend to initialize...
timeout /t 3 /nobreak >nul

echo [3/3] Starting React Frontend on http://localhost:5173 ...
start "Learn LLM Frontend" cmd /k "cd frontend && npm run dev"

timeout /t 2 /nobreak >nul
echo Opening application in default browser...
start http://localhost:5173
echo.
echo Application started! Close the backend and frontend terminal windows to stop.
