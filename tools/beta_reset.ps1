# 封測全部重來：關掉封測伺服器、刪掉封測資料庫（只有封測資料，不碰正式伺服器）、清掉瀏覽器裡封測網址的登入，再重新啟動
# 用法：powershell -ExecutionPolicy Bypass -File tools\beta_reset.ps1
foreach ($port in 8788, 8765) {
  Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
}
Start-Sleep -Seconds 2
$data = Join-Path $env:LOCALAPPDATA 'ao_beta'
Remove-Item (Join-Path $data 'beta.db*') -Force -ErrorAction SilentlyContinue
Write-Host '已清除封測資料庫：' $data
$env:AO_BETA_RESET = '1'
& (Join-Path $PSScriptRoot 'beta_local.ps1')
