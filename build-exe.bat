@echo off
title Anachak POS - Build Windows Installer (.exe)
echo ===================================================
echo   Building Anachak POS Windows Installer (.exe)
echo ===================================================
echo.

if not exist node_modules (
  echo [1/3] Installing npm dependencies...
  call npm install
  if errorlevel 1 goto :error
)

echo [2/3] Generating Prisma client and building Next.js...
set CSC_IDENTITY_AUTO_DISCOVERY=false
call npm run build
if errorlevel 1 goto :error

echo [3/3] Packaging Windows Installer (.exe) with Electron Builder...
call npm run build:exe -- --publish never
if errorlevel 1 goto :error

echo.
echo ===================================================
echo   SUCCESS! Installer files are in the "dist" folder.
echo ===================================================
dir /b dist\*.exe
pause
exit /b 0

:error
echo.
echo [ERROR] Build failed. Please check the output above.
pause
exit /b 1
