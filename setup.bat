@echo off
REM One-time setup on Windows. Run from the project folder: setup.bat
py -m venv .venv || goto :err
call .venv\Scripts\activate
python -m pip install --upgrade pip
pip install -r requirements.txt || goto :err
cd frontend
call npm install || goto :err
call npm run build || goto :err
cd ..
echo.
echo Setup finished. Start the app with run.bat
goto :eof
:err
echo Setup failed. Read the message above.
exit /b 1
