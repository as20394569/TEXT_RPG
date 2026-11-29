$ErrorActionPreference = 'Stop'
$env:RANK_PORT = '8787'
$base = 'http://127.0.0.1:8787'
$urlFile = Join-Path (Split-Path $PSScriptRoot -Parent) 'rank_url.txt'
$outLog = Join-Path $PSScriptRoot 'tunnel.stdout.log'
$errLog = Join-Path $PSScriptRoot 'tunnel.stderr.log'
$server = $null
$tunnel = $null
function Test-RankPing([string]$address) {
    try { return ((Invoke-RestMethod "$address/api/ping" -TimeoutSec 5).ok -eq $true) }
    catch { return $false }
}
. (Join-Path $PSScriptRoot 'update_rank.ps1')

# 通道網址自動發布：用本機 gh_token.txt（GitHub 細粒度權杖，只給 TEXT_RPG 的 Contents 讀寫；不進版本庫）更新 main 的 rank.json，
# 並等 GitHub Pages 實際回傳新網址才算發布成功。成功時寫 rank_ready.txt。
function Publish-RankUrl([string]$url) {
    $readyFile = Join-Path $PSScriptRoot 'rank_ready.txt'
    if (Test-Path -LiteralPath $readyFile) { Remove-Item -LiteralPath $readyFile -Force }
    $tokFile = Join-Path $PSScriptRoot 'gh_token.txt'
    if (!(Test-Path -LiteralPath $tokFile)) { Write-RankUpdateLog 'publish: gh_token.txt missing, rank.json not updated'; return $false }
    $tok = (Get-Content -LiteralPath $tokFile -Raw).Trim()
    $api = 'https://api.github.com/repos/as20394569/TEXT_RPG/contents/rank.json'
    $h = @{ Authorization = "Bearer $tok"; 'User-Agent' = 'ao-rank'; Accept = 'application/vnd.github+json' }
    try {
        $cur = Invoke-RestMethod -Uri "${api}?ref=main" -Headers $h -TimeoutSec 20
        $old = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String(($cur.content -replace '\s', '')))
        if ($old -notmatch [regex]::Escape($url)) {
            $want = '{"url": "' + $url + '"}'
            $body = @{ message = 'update server url'; content = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($want)); sha = $cur.sha; branch = 'main' } | ConvertTo-Json
            Invoke-RestMethod -Method Put -Uri $api -Headers $h -Body $body -ContentType 'application/json' -TimeoutSec 20 | Out-Null
        }
        for ($i = 0; $i -lt 30; $i++) {
            try { $p = Invoke-RestMethod "https://as20394569.github.io/TEXT_RPG/rank.json?t=$(Get-Random)" -TimeoutSec 10; if ($p.url -eq $url) { [IO.File]::WriteAllText($readyFile, "$(Get-Date -Format o) $url"); Write-RankUpdateLog "publish ok $url"; return $true } } catch {}
            Start-Sleep -Seconds 10
        }
        Write-RankUpdateLog 'publish: GitHub Pages did not show the new url in time'
    } catch { Write-RankUpdateLog "publish failed: $($_.Exception.Message)" }
    return $false
}
try {
    $server = Start-RankPython
    if (!(Test-RankPython $server)) { throw 'Local rank API unavailable.' }
    $tunnel = Start-Process -FilePath (Join-Path $PSScriptRoot 'cloudflared.exe') -ArgumentList "tunnel --url $base --no-autoupdate" -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput $outLog -RedirectStandardError $errLog
    $deadline = (Get-Date).AddMinutes(4)
    do {
        if ($server.HasExited -or $tunnel.HasExited) { throw 'Rank server or tunnel exited.' }
        $match = [regex]::Match(((Get-Content -LiteralPath $outLog,$errLog) -join "`n"), 'https://[a-z0-9-]+\.trycloudflare\.com\b')
        if ($match.Success -and (Test-RankPing $match.Value)) { break }
        Start-Sleep -Seconds 2
    } while ((Get-Date) -lt $deadline)
    if (!$match.Success -or !(Test-RankPing $match.Value)) { throw 'Public ping failed.' }
    $tmp = "$urlFile.tmp"
    [IO.File]::WriteAllText($tmp, $match.Value + [Environment]::NewLine, [Text.Encoding]::ASCII)
    if ([IO.File]::Exists($urlFile)) { [IO.File]::Replace($tmp,$urlFile,"$urlFile.bak") } else { [IO.File]::Move($tmp,$urlFile) }
    $publicUrl = $match.Value
    $published = Publish-RankUrl $publicUrl
    $nextPublish = (Get-Date).AddMinutes(2)
    $nextUpdate = Get-Date
    while (!$tunnel.HasExited) {
        if ($server.HasExited) {
            Write-RankUpdateLog 'Python exited. Restarting Python while keeping the tunnel.'
            $server = Start-RankPython
            if (!(Test-RankPython $server)) { Start-Sleep -Seconds 15 }
        }
        if ((Get-Date) -ge $nextUpdate -and !$server.HasExited) {
            Update-RankPython ([ref]$server)
            $nextUpdate = (Get-Date).AddMinutes(15)
        }
        if (!$published -and (Get-Date) -ge $nextPublish) {
            $published = Publish-RankUrl $publicUrl
            $nextPublish = (Get-Date).AddMinutes(2)
        }
        Start-Sleep -Seconds 5
    }
    throw 'Tunnel stopped.'
} catch {
    Add-Content -LiteralPath (Join-Path $PSScriptRoot 'startup.log') -Value "$(Get-Date -Format o) $_"
    exit 1
} finally {
    foreach ($child in @($tunnel,$server)) { if ($child -and !$child.HasExited) { $child.Kill() } }
}
