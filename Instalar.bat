@echo off
setlocal EnableExtensions EnableDelayedExpansion
chcp 65001 >nul
cd /d "%~dp0"
title Instalar - Descargas+ YouTube
set "LOG=%~dp0instalacion.log"
set "FALLO=0"
echo ==== Descargas+ YouTube ==== > "%LOG%"
echo Fecha: %date% %time% >> "%LOG%"
ver >> "%LOG%"
echo.
echo  ============================================
echo   Instalador de Descargas+ YouTube
echo   (no necesitas tener nada instalado antes)
echo  ============================================
echo.
goto :main

:refrescar
for /f "usebackq delims=" %%P in (`powershell -NoProfile -Command "[Environment]::GetEnvironmentVariable('Path','Machine')+';'+[Environment]::GetEnvironmentVariable('Path','User')"`) do set "PATH=%%P;%PATH%"
exit /b 0

:winget
rem uso: call :winget IdDelPaquete Nombre
where winget >nul 2>&1
if errorlevel 1 (
  echo [!] No se encontro winget ^(Windows 10/11 con "Instalador de aplicacion"^). Instala %2 a mano y vuelve a ejecutar.
  echo winget no disponible, falta %2 >> "%LOG%"
  set "FALLO=1"
  exit /b 1
)
echo  - Instalando %2 con winget ^(puede tardar unos minutos^)...
winget install -e --id %1 --silent --accept-package-agreements --accept-source-agreements >> "%LOG%" 2>&1
call :refrescar
exit /b 0

:main

rem ---------- Ayudante (yt-dlp, ffmpeg, deno) ----------
where ffmpeg >nul 2>&1
if errorlevel 1 if not defined INSTALAR_PRUEBA call :winget Gyan.FFmpeg "FFmpeg"
where deno >nul 2>&1
if errorlevel 1 if not defined INSTALAR_PRUEBA call :winget DenoLand.Deno "Deno"
where python >nul 2>&1
if errorlevel 1 if not defined INSTALAR_PRUEBA call :winget Python.Python.3.11 "Python 3.11"
echo  - Instalando el ayudante ^(entorno + yt-dlp + arranque con Windows^)...
if not defined INSTALAR_PRUEBA powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0ayudante\instalar.ps1" >> "%LOG%" 2>&1
if errorlevel 1 goto :error

rem ---------- Extension de navegador ----------
set "EXT=%~dp0extension"
set "EXT=%EXT:\.\=\%"
if "%EXT:~-1%"=="\" set "EXT=%EXT:~0,-1%"
echo  - Carpeta de la extension: %EXT%
echo %EXT%| clip
echo.
echo  PASOS ^(la ruta ya esta copiada en el portapapeles^):
echo   1. En el navegador se abrira la pagina de extensiones.
echo   2. Activa "Modo de desarrollador" ^(arriba a la derecha^).
echo   3. Pulsa "Cargar descomprimida" y pega/elige la carpeta de arriba.
echo   Firefox: abre about:debugging ^> Este Firefox ^> "Cargar complemento temporal" ^> elige manifest.json de esa carpeta.
echo.
if defined INSTALAR_PRUEBA goto :fin_ext
set "NAV="
for %%B in ("%ProgramFiles%\Google\Chrome\Application\chrome.exe" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" "%LocalAppData%\Google\Chrome\Application\chrome.exe") do if exist %%B if not defined NAV set "NAV=%%~B" & set "URL=chrome://extensions"
if not defined NAV for %%B in ("%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe") do if exist %%B if not defined NAV set "NAV=%%~B" & set "URL=edge://extensions"
if not defined NAV for %%B in ("%ProgramFiles%\BraveSoftware\Brave-Browser\Application\brave.exe") do if exist %%B if not defined NAV set "NAV=%%~B" & set "URL=brave://extensions"
if defined NAV ( start "" "%NAV%" "%URL%" ) else ( echo  [i] No encontre Chrome/Edge/Brave. Instala uno ^(winget install Google.Chrome^) y repite. )
:fin_ext


rem ---------- Acceso directo ----------
rem (sin acceso directo)
echo.
echo  ============================================
echo   LISTO. Sigue los 3 pasos de arriba para activar la extension.
echo  ============================================
echo.
echo Instalacion terminada correctamente >> "%LOG%"
if not defined INSTALAR_PRUEBA pause
exit /b 0

:error
echo.
echo  [X] Algo fallo. Se copio un diagnostico al portapapeles:
echo      pegalo en el chat para que te ayuden.
(
  echo DIAGNOSTICO - Instalar Descargas+ YouTube
  echo Version del instalador: 1.0
  type "%LOG%"
) | clip
echo  Detalle completo en: %LOG%
if not defined INSTALAR_PRUEBA pause
exit /b 1
