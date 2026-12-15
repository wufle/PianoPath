@echo off
title PianoPath (keep open while playing)
cd /d "%~dp0"

rem Already running? Just open the browser.
curl.exe -s -o nul http://localhost:5173/
if %errorlevel%==0 (
  start "" http://localhost:5173/
  exit /b
)

echo Starting PianoPath... The browser will open in a moment.
echo Keep this window open while you play. Close it when you are done.
call npm run dev -- --port 5173 --strictPort --open
