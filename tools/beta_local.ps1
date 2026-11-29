# 蒼藍誓約 Online 本機私人封測（零預算：本機 Python＋Node＋SQLite，不影響正式伺服器）
# 用法：在 authoritative1 分支的專案資料夾執行  powershell -ExecutionPolicy Bypass -File tools\beta_local.ps1
# 然後瀏覽器開 http://localhost:8765/beta.html
$ErrorActionPreference = 'Stop'
$py = Join-Path $env:LOCALAPPDATA 'Python\bin\python.exe'      # 與正式伺服器相同的 Python
if (-not (Test-Path $py)) { $py = (Get-Command python -ErrorAction SilentlyContinue).Source }
if (-not $py) { throw '找不到 Python' }
$root = Split-Path -Parent $PSScriptRoot
$data = Join-Path $env:LOCALAPPDATA 'ao_beta'
New-Item -ItemType Directory -Force -Path $data | Out-Null
Copy-Item (Join-Path $root 'tools\rank_server.py') (Join-Path $data 'rank_server.py') -Force
# 功能開關：伺服器權威探索＋每日＋公會費開；交易所、排行榜、世界首領關閉
'{"auth": true, "play": true, "daily": true, "guildfee": true, "market": false, "rank": false, "worldboss": false}' | Set-Content -Encoding ASCII (Join-Path $data 'flags.json')
$env:TZ = 'Asia/Taipei'          # 每日判定用台灣日期
$env:RANK_PORT = '8788'
$env:RANK_GAME_DIR = $root
$env:RANK_DB = (Join-Path $data 'beta.db')
$env:RANK_WORKERS = '2'
$env:RANK_PLAY_MAX = '4'
if (-not $env:RANK_NODE) { $env:RANK_NODE = 'C:\Program Files\nodejs\node.exe' }
Start-Process -WindowStyle Minimized $py -ArgumentList @('rank_server.py') -WorkingDirectory $data -RedirectStandardError (Join-Path $data 'beta.stderr.log')
Start-Process -WindowStyle Minimized $py -ArgumentList @('-m', 'http.server', '8765', '--bind', '127.0.0.1') -WorkingDirectory $root
$ok = $false
for ($i = 0; $i -lt 30; $i++) { Start-Sleep 1; try { if ((Invoke-RestMethod 'http://127.0.0.1:8788/api/config' -TimeoutSec 3).sim) { $ok = $true; break } } catch {} }
if (-not $ok) { Write-Host '封測伺服器未就緒，請看' (Join-Path $data 'beta.stderr.log') }
Start-Process 'http://localhost:8765/beta.html'
Write-Host '封測伺服器 127.0.0.1:8788、遊戲頁 http://localhost:8765/beta.html 已啟動（關閉兩個最小化的 python 視窗即可停止）'
