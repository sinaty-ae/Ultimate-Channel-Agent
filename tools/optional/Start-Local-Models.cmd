@echo off
setlocal
set PYTHONUTF8=1
cd /d "%~dp0..\.." || exit /b 1
rem Only use this launcher with your own trusted offline installations.
rem All overrides are process-local. No installers, downloads, settings writes or autostart.
for %%D in (C D) do (
  if not defined UCA_MODEL_PYTHON if exist "%%D:\StabilityMatrix\Packages\ComfyUI\venv\Scripts\python.exe" set "UCA_MODEL_PYTHON=%%D:\StabilityMatrix\Packages\ComfyUI\venv\Scripts\python.exe"
  if not defined UCA_COMFY_ROOT if exist "%%D:\StabilityMatrix\Packages\ComfyUI\comfy\sd.py" set "UCA_COMFY_ROOT=%%D:\StabilityMatrix\Packages\ComfyUI"
  if not defined UCA_CHECKPOINT if exist "%%D:\StabilityMatrix\Models\StableDiffusion\v1-5-pruned-emaonly.safetensors" set "UCA_CHECKPOINT=%%D:\StabilityMatrix\Models\StableDiffusion\v1-5-pruned-emaonly.safetensors"
)
if not defined UCA_LLAMA_SERVER set "UCA_LLAMA_SERVER=%USERPROFILE%\.lmstudio\extensions\backends\llama.cpp-win-x86_64-nvidia-cuda12-avx2-2.55.0\llama-server.exe"
if not defined UCA_LLAMA_VENDOR set "UCA_LLAMA_VENDOR=%USERPROFILE%\.lmstudio\extensions\backends\vendor\win-llama-cuda12-vendor-v2"
if not defined UCA_QWEN set "UCA_QWEN=%USERPROFILE%\.lmstudio\models\lmstudio-community\Qwen3.6-27B-GGUF\Qwen3.6-27B-Q4_K_M.gguf"
if /i "%~1"=="--self-test" (
  python -B tests\check_portable.py
  exit /b
)
if /i "%~1"=="--demo" (
  python -B tools\uca.py demo
  exit /b
)
if /i "%~1"=="--benchmark" (
  python -B tests\check_optional_engines.py --benchmark
  exit /b
)
if /i "%~1"=="--check" (
  python -B tests\check_optional_engines.py
  exit /b
)
echo Offline model support enabled. Models load only when selected and used.
call "%~dp0..\..\Start.cmd" %*
exit /b %errorlevel%
