# 蒼藍誓約 Online 本機私人封測（零預算：本機 Python＋Node＋SQLite，不影響正式伺服器）
# 用法：在要測試的分支（例如 v246）的專案資料夾執行  powershell -ExecutionPolicy Bypass -File tools\beta_local.ps1
# 然後瀏覽器開 http://127.0.0.1:8765/index.html?beta=1（封測模式：不受維修公告影響、只連本機封測伺服器）
$ErrorActionPreference = 'Stop'
$py = Join-Path $env:LOCALAPPDATA 'Python\bin\python.exe'      # 與正式伺服器相同的 Python
if (-not (Test-Path $py)) { $py = (Get-Command python -ErrorAction SilentlyContinue).Source }
if (-not $py) { throw '找不到 Python' }
$root = Split-Path -Parent $PSScriptRoot
# 自動更新到最新的測試版（只在開發分支更新；main／authoritative1 不動，避免碰到正式版資料夾）
try {
  $br = (git -C $root rev-parse --abbrev-ref HEAD 2>$null)
  if ($br -and $br -notin @('main', 'authoritative1')) { Write-Host "更新測試版（$br）……"; git -C $root pull --ff-only | Out-Host }
} catch { Write-Host '自動更新失敗，沿用目前版本' }
# 先停掉上一次的封測程序（只停占用 8765／8788 的 python，正式伺服器 8787 不動）
foreach ($port in 8765, 8788) {
  Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | ForEach-Object {
    $p = Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue
    if ($p -and $p.ProcessName -like 'python*') { Stop-Process -Id $p.Id -Force }
  }
}
$data0 = Join-Path $env:LOCALAPPDATA 'ao_beta'
$pidf = Join-Path $data0 'tunnel.pid'
if (Test-Path $pidf) { try { Stop-Process -Id ([int](Get-Content $pidf)) -Force -ErrorAction SilentlyContinue } catch {} }   # 上一次的封測通道（只停自己記錄的那一個）
Start-Sleep 1
# 先關掉上一次的封測伺服器（只認封測埠 8788／8765，不會動到正式伺服器），否則新版伺服器開不起來、舊版會繼續跑
foreach ($port in 8788, 8765) {
  Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
}
Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -and ($_.CommandLine -like '*127.0.0.1:8765*' -or ($_.CommandLine -like '*play_worker.js*' -and $_.CommandLine -like '*TEXT_RPG_v246*')) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep -Seconds 1
$data = Join-Path $env:LOCALAPPDATA 'ao_beta'
New-Item -ItemType Directory -Force -Path $data | Out-Null
Copy-Item (Join-Path $root 'tools\rank_server.py') (Join-Path $data 'rank_server.py') -Force
$gc = Join-Path (Split-Path -Parent $root) 'google_client_id.txt'   # Google 登入 Client ID（不放進 GitHub）
if (Test-Path $gc) { Copy-Item $gc (Join-Path $data 'google_client_id.txt') -Force }
# 功能開關：伺服器權威探索＋每日＋公會費＋伺服器權威排行榜開（只在封測）；交易所、世界首領關閉
'{"auth": true, "play": true, "daily": true, "guildfee": true, "market": false, "rank": true, "worldboss": false}' | Set-Content -Encoding ASCII (Join-Path $data 'flags.json')
$env:TZ = 'Asia/Taipei'          # 每日判定用台灣日期
$env:RANK_PORT = '8788'
$env:RANK_GAME_DIR = $root
$env:RANK_DB = (Join-Path $data 'beta.db')
$env:RANK_WORKERS = '2'
$env:RANK_PLAY_MAX = '4'
if (-not $env:RANK_NODE) { $env:RANK_NODE = 'C:\Program Files\nodejs\node.exe' }
Start-Process -WindowStyle Minimized $py -ArgumentList @('rank_server.py') -WorkingDirectory $data -RedirectStandardError (Join-Path $data 'beta.stderr.log')
Start-Process -WindowStyle Minimized $py -ArgumentList @((Join-Path $root 'tools\beta_proxy.py'), $root, '8765', '8788') -WorkingDirectory $root -RedirectStandardError (Join-Path $data 'proxy.stderr.log')
$ok = $false
for ($i = 0; $i -lt 30; $i++) { Start-Sleep 1; try { if ((Invoke-RestMethod 'http://127.0.0.1:8788/api/config' -TimeoutSec 3).sim) { $ok = $true; break } } catch {} }
if (-not $ok) { Write-Host '封測伺服器未就緒，請看' (Join-Path $data 'beta.stderr.log') }
$ok2 = $false
for ($i = 0; $i -lt 15; $i++) { try { if ((Invoke-RestMethod 'http://127.0.0.1:8765/api/config' -TimeoutSec 3).sim) { $ok2 = $true; break } } catch {}; Start-Sleep 1 }
if ($ok2) { Write-Host '檢查通過：網頁與 API（同源 /api/）都正常' } else { Write-Host '網頁代理未就緒，請看' (Join-Path $data 'proxy.stderr.log') }
# 免費 Cloudflare 臨時通道：讓其他電腦也能連（網址每次啟動會變）
$cf = Join-Path $env:USERPROFILE 'Documents\ChatGPT\cluade畫圖\azure-oath\rank_server\cloudflared.exe'
$pub = ''
if (Test-Path $cf) {
  $tout = Join-Path $data 'tunnel.out.log'; $terr = Join-Path $data 'tunnel.err.log'
  Remove-Item $tout, $terr -ErrorAction SilentlyContinue
  $t = Start-Process -FilePath $cf -ArgumentList 'tunnel --url http://127.0.0.1:8765 --no-autoupdate' -WindowStyle Hidden -PassThru -RedirectStandardOutput $tout -RedirectStandardError $terr
  Set-Content $pidf $t.Id
  for ($i = 0; $i -lt 60 -and -not $pub; $i++) {
    Start-Sleep 2
    $m = [regex]::Match(((Get-Content -LiteralPath $tout, $terr -ErrorAction SilentlyContinue) -join "`n"), 'https://[a-z0-9-]+\.trycloudflare\.com\b')
    if ($m.Success) { try { if ((Invoke-RestMethod ($m.Value + '/api/config') -TimeoutSec 8).sim) { $pub = $m.Value } } catch {} }
  }
}
$share = Join-Path (Split-Path -Parent $root) 'beta_url.txt'
if ($pub) { Set-Content -Encoding UTF8 $share ($pub + '/index.html?beta=1'); Write-Host '其他電腦封測網址：' ($pub + '/index.html?beta=1') } else { Write-Host '公開通道未就緒（只能本機遊玩）' }
$url = 'http://127.0.0.1:8765/index.html?beta=1&t=' + [DateTimeOffset]::Now.ToUnixTimeSeconds()
if ($env:AO_BETA_RESET -eq '1') { $url = $url + '&reset=1'; $env:AO_BETA_RESET = '' }
try { Start-Process msedge $url } catch { Start-Process $url }
Write-Host '封測伺服器 127.0.0.1:8788、遊戲頁 http://127.0.0.1:8765/index.html?beta=1 已啟動（關閉兩個最小化的 python 視窗即可停止）'
