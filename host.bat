@echo off
REM Local dev server for NP-Complete Dailies (http://localhost:1024).
REM Production is deployed as static files to Vercel - see README.md.
cd /d "%~dp0"
python serve.py 1024
pause
