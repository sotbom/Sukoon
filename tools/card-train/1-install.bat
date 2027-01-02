@echo off
rem Needs the internet once, to fetch four free parts for Python. No picture is sent.
cd /d "%~dp0"
py -3 --version >nul 2>&1 || (echo Python is missing. Install it from https://www.python.org/downloads/ and run this again. & pause & exit /b 1)
py -3 -m venv env || (pause & exit /b 1)
env\Scripts\python -m pip install --disable-pip-version-check -r requirements.txt || (echo. & echo That did not work. Copy the words above and send them to Claude. & pause & exit /b 1)
echo.
echo Ready. You can turn the internet off now. Next: 2-open.bat, or 0-try-made-up-cards.bat to practise.
pause
