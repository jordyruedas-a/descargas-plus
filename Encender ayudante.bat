@echo off
chcp 65001 >nul
title Descargas+ YouTube - Encender ayudante
setlocal
set "AYUDANTE=%~dp0ayudante"
set "PUERTO=39871"

echo.
echo  Descargas+ YouTube - ayudante
echo  ------------------------------

netstat -ano | findstr /R /C:"127.0.0.1:%PUERTO% .*LISTENING" >nul
if %errorlevel%==0 (
    echo  El ayudante ya esta encendido. Puedes usar la extension.
    goto fin
)

if not exist "%AYUDANTE%\.venv\Scripts\pythonw.exe" (
    echo  [!] Falta "%AYUDANTE%\.venv". Corre ayudante\instalar.ps1 para reinstalarlo.
    goto fin
)

rem Cierra copias del ayudante que se quedaron colgadas (solo las de esta carpeta).
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*descargas-yt\ayudante\servidor.py*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }" >nul 2>&1

echo  Encendiendo... (tarda unos segundos porque actualiza yt-dlp)
wscript.exe "%AYUDANTE%\iniciar.vbs"

for /L %%i in (1,1,45) do (
    ping -n 3 127.0.0.1 >nul
    netstat -ano | findstr /R /C:"127.0.0.1:%PUERTO% .*LISTENING" >nul && goto listo
)
echo  [!] No arranco. Revisa el registro: "%AYUDANTE%\servidor.log"
goto fin

:listo
echo  Listo: el ayudante esta encendido. Cierra y vuelve a abrir la extension.

:fin
echo.
pause
