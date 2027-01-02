@echo off
rem Practise with made-up cards, in a folder of their own.
cd /d "%~dp0"
if not exist env (echo Run 1-install.bat first. & pause & exit /b 1)
if not exist "%USERPROFILE%\sukoon-cards-practice\pictures" env\Scripts\python card_train.py pretend --cards 4 --home "%USERPROFILE%\sukoon-cards-practice"
env\Scripts\python card_train.py --home "%USERPROFILE%\sukoon-cards-practice"
pause
