@echo off
rem Synapse setup for Windows: installs Node.js (latest) if needed, then Synapse. Double-click or run from a terminal.
rem Options are passed on to setup.ps1: -Dir ^<path^> -Yes -Start -WithClis -NoNode -ForceNode
setlocal
set "SCRIPT=%~dp0setup.ps1"
if not exist "%SCRIPT%" (
  echo Downloading setup.ps1...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "Invoke-WebRequest https://raw.githubusercontent.com/JoasASantos/synapse/main/setup.ps1 -OutFile \"$env:TEMP\synapse-setup.ps1\" -UseBasicParsing"
  set "SCRIPT=%TEMP%\synapse-setup.ps1"
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT%" %*
set "CODE=%ERRORLEVEL%"
if not "%CODE%"=="0" (
  echo.
  echo Setup did not finish ^(exit %CODE%^). Scroll up for the reason.
  pause
)
exit /b %CODE%
