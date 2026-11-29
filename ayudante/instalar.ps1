# Instala el ayudante de Descargas+ YouTube: venv con yt-dlp, arranque con Windows y lo inicia.
$ErrorActionPreference = 'Stop'
$aqui = $PSScriptRoot

$python ="$env:LOCALAPPDATA\Programs\Python\Python311\python.exe"
if (-not (Test-Path $python)) { $python = (Get-Command python).Source }

if (-not (Test-Path "$aqui\.venv")) { & $python -m venv "$aqui\.venv" }
& "$aqui\.venv\Scripts\python.exe" -m pip install -q -U pip "yt-dlp[default]"

foreach ($programa in 'ffmpeg', 'deno') {
    if (-not (Get-Command $programa -ErrorAction SilentlyContinue)) {
        Write-Warning "$programa no está en el PATH. Instálalo: winget install $(@{ffmpeg='Gyan.FFmpeg'; deno='DenoLand.Deno'}[$programa])"
    }
}

# Acceso directo en Inicio para que arranque con Windows
$inicio = [Environment]::GetFolderPath('Startup')
$acceso = (New-Object -ComObject WScript.Shell).CreateShortcut("$inicio\Descargas+ YouTube.lnk")
$acceso.TargetPath = "$env:WINDIR\System32\wscript.exe"
$acceso.Arguments = "`"$aqui\iniciar.vbs`""
$acceso.WorkingDirectory = $aqui
$acceso.Save()

Get-CimInstance Win32_Process -Filter "Name='pythonw.exe'" |
    Where-Object { $_.CommandLine -like "*descargas-yt*servidor.py*" } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Start-Process wscript.exe "`"$aqui\iniciar.vbs`""
Write-Host "Ayudante instalado y corriendo en http://127.0.0.1:39871"
