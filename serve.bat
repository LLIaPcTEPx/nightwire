@echo off
title NIGHTWIRE Server
chcp 65001 >nul

rem Запуск игры на локальном сервере, порт 8000.
rem Для cloudpub: cloudpub http 8000

set PORT=8000

where python >nul 2>nul
if %errorlevel%==0 (
    python server.py
    goto :end
)

where node >nul 2>nul
if %errorlevel%==0 (
    node server.js
    goto :end
)

echo Python или Node.js не найдены. Установите один из них и повторите.
pause

:end
