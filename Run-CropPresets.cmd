@echo off
setlocal
set "PS7=%ProgramFiles%\PowerShell\7\pwsh.exe"
if not exist "%PS7%" (
    echo PowerShell 7 is required. Install it from Microsoft, then retry.
    pause
    exit /b 1
)
"%PS7%" -NoProfile -File "%~dp0Add-Photoshop-CropPresets.ps1" %*
set "RESULT=%ERRORLEVEL%"
if "%~1"=="" pause
exit /b %RESULT%
