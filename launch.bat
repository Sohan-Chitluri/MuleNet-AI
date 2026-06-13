@echo off
title MuleNet AI - Launcher
color 0A

echo.
echo  ===========================================================
echo   MuleNet AI - Fraud and Mule Account Detection System
echo   Banking Hackathon Edition
echo  ===========================================================
echo.

:: ─── Step 1: Check Python ───────────────────────────────────────
echo [1/7] Checking Python installation...
python --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python is not installed or not on PATH.
    echo         Download from https://www.python.org/downloads/
    echo         Make sure to check "Add Python to PATH" during install.
    pause
    exit /b 1
)
echo        OK - Python found.

:: ─── Step 2: Check Node.js ──────────────────────────────────────
echo [2/7] Checking Node.js installation...
node --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js is not installed or not on PATH.
    echo         Download from https://nodejs.org/
    pause
    exit /b 1
)
echo        OK - Node.js found.

:: ─── Step 3: Setup Python venv ──────────────────────────────────
echo [3/7] Setting up Python virtual environment...
if not exist "backend\venv" (
    echo        Creating venv (first time setup)...
    python -m venv backend\venv
    if errorlevel 1 (
        echo [ERROR] Failed to create virtual environment.
        pause
        exit /b 1
    )
    echo        Installing Python dependencies (this may take a few minutes)...
    call backend\venv\Scripts\pip install -q pandas fastapi uvicorn scikit-learn xgboost lightgbm shap sqlalchemy python-multipart
    if errorlevel 1 (
        echo [ERROR] pip install failed. Check your internet connection.
        pause
        exit /b 1
    )
    echo        Python dependencies installed.
) else (
    echo        venv already exists, skipping.
)

:: ─── Step 4: Setup Node modules ─────────────────────────────────
echo [4/7] Setting up Node.js dependencies...
if not exist "frontend\node_modules" (
    echo        Running npm install (this may take a minute)...
    cd frontend
    call npm install --silent
    if errorlevel 1 (
        echo [ERROR] npm install failed.
        cd ..
        pause
        exit /b 1
    )
    cd ..
    echo        Node modules installed.
) else (
    echo        node_modules already exists, skipping.
)

:: ─── Step 5: Check for DataSet.csv ──────────────────────────────
echo [5/7] Checking for dataset...
if not exist "DataSet.csv" (
    echo.
    echo  [WARNING] DataSet.csv not found in this folder.
    echo  The backend will start but training will fail until you
    echo  place DataSet.csv in:
    echo     %CD%\DataSet.csv
    echo.
    pause
) else (
    echo        OK - DataSet.csv found.
)

:: ─── Step 6: Reset SQLite database ──────────────────────────────
echo [6/7] Resetting database (ensures schema is up to date)...
if exist "backend\sql_app.db" (
    del "backend\sql_app.db"
    echo        Old database removed. Fresh schema will be created on startup.
) else (
    echo        No existing database, fresh start.
)

:: ─── Step 7: Launch servers ─────────────────────────────────────
echo [7/7] Launching backend and frontend servers...
echo.

:: Start the FastAPI backend in a new window
start "MuleNet-AI Backend (FastAPI)" cmd /k "cd /d %CD%\backend && venv\Scripts\python.exe -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload"

:: Wait a moment for backend to initialize
timeout /t 3 /nobreak >nul

:: Start the Vite frontend in a new window  
start "MuleNet-AI Frontend (React)" cmd /k "cd /d %CD%\frontend && npm run dev"

:: Wait for frontend to spin up
timeout /t 4 /nobreak >nul

:: Open browser
echo.
echo  ===========================================================
echo   Servers are starting up!
echo.
echo   Frontend:  http://localhost:5173
echo   Backend:   http://localhost:8000/docs
echo.
echo   NEXT STEP: Once the UI loads, click the backend window
echo              and wait for it to show "Application startup
echo              complete", then visit the frontend and trigger
echo              training via the API or run:
echo.
echo     curl -X POST http://localhost:8000/api/train
echo.
echo   Training takes 5-10 mins. The graph will auto-populate.
echo  ===========================================================
echo.

start "" "http://localhost:5173"

echo  Both server windows are open. Close this window to clean up.
echo  Press any key to EXIT all servers and close...
pause >nul

:: Kill both servers on exit
taskkill /f /fi "WINDOWTITLE eq MuleNet-AI Backend*" >nul 2>&1
taskkill /f /fi "WINDOWTITLE eq MuleNet-AI Frontend*" >nul 2>&1
echo  Servers stopped. Goodbye!
