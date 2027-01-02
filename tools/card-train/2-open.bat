@echo off
cd /d "%~dp0"
if not exist env (echo Run 1-install.bat first. & pause & exit /b 1)
env\Scripts\python card_train.py
pause
