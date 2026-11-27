@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo 未找到 Node.js，将直接打开网页文件。
  start "" "%~dp0index.html"
  exit /b 0
)
start "跨境成本台账服务器" /b node "%~dp0serve.mjs" 4173
timeout /t 1 /nobreak >nul
start "" "http://127.0.0.1:4173/"
echo 网页已打开。请保持此窗口所属的服务器进程运行。
endlocal
