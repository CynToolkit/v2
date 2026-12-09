/**
 * The Windows Doctor script of an app: it checks the machine and starts the app with logging.
 * Same text as the Electron template writes after packaging (`pipelab-plugin.cjs`); the prebuilt
 * build writes it too, as it does not run Forge.
 */
export const doctorScript = (appName: string): string =>
  `@echo off
pushd "%~dp0"

echo ${appName} Doctor - Checking prerequisites...
echo.

echo 1. Checking Windows version...
ver | find "10." >nul
if %errorlevel% neq 0 (
  echo ERROR: Windows 10 or later required.
  goto end
)
echo OK: Windows 10 or later detected.
echo.

echo 2. Checking Microsoft Visual C++ Redistributable...
reg query "HKLM\\SOFTWARE\\Microsoft\\VisualStudio\\14.0\\VC\\Runtimes\\x64" /v Installed >nul 2>&1
if %errorlevel% neq 0 (
  echo ERROR: Microsoft Visual C++ Redistributable 2015-2022 not found.
  goto end
)
echo OK: VC++ Redistributable found.
echo.

echo 3. Checking DirectX version...
reg query "HKLM\\SOFTWARE\\Microsoft\\DirectX" /v Version >nul 2>&1
if %errorlevel%==0 (
  echo OK: DirectX detected.
) else (
  echo ERROR: DirectX registry key not found.
)
echo.

echo 4. Checking Vulkan...
if exist "%SystemRoot%\\System32\\vulkan-1.dll" (
  echo OK: Vulkan installed.
) else (
  echo WARNING: Vulkan not found.
)
echo.

echo 5. GPU Information:
echo All GPUs:
powershell -NoProfile -Command "Get-CimInstance Win32_VideoController | Select-Object Name, AdapterRAM, DriverVersion | Format-Table -AutoSize"
echo.

echo All prerequisites met. Starting ${appName}...
echo Logs will be displayed and saved to ${appName.toLowerCase()}-debug.log
echo.

powershell -NoProfile -ExecutionPolicy Bypass -Command "cmd /c '${appName}.exe --enable-logging 2>&1' | Tee-Object -FilePath '${appName.toLowerCase()}}-debug.log'"

echo.
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] ${appName} exited with error code: %ERRORLEVEL%
) else (
    echo ${appName} has exited. Logs saved to ${appName.toLowerCase()}}-debug.log
)

:end
popd
pause`;
