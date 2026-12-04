@echo off
cd /d "%~dp0"
node editor.mjs
if errorlevel 1 pause
