# 本機私人封測（authoritative1）

## 啟動（Windows，零預算）
1. 取得 authoritative1 分支：`git fetch origin && git checkout authoritative1 && git pull`
2. 在專案資料夾執行：`powershell -ExecutionPolicy Bypass -File tools\beta_local.ps1`
3. 瀏覽器自動開 `http://localhost:8765/beta.html`（會把線上伺服器指向本機 127.0.0.1:8788）→ 註冊／登入 → 建立線上角色 → 開始探索。
- 封測伺服器資料在 `%LOCALAPPDATA%\ao_beta`（獨立資料庫 beta.db），不影響正式伺服器（8787）與 maint.json。
- 開啟：伺服器權威探索、每日獎勵、公會費。關閉：交易所、排行榜、世界首領。
- 停止：關閉兩個最小化的 python 視窗。
- 只在本機（127.0.0.1），未經 Cloudflare 通道對外。

## 待辦（不阻礙封測）
- 跨瀏覽器（不同裝置）接管只靠每 2 秒檢查與 409 偵測，未做瀏覽器測試。
- 按鍵後 100ms 內重新整理，可能漏存那一筆未送操作。
- 複製分頁沿用同一 sid，偵測不到接管。
- 預告提前切段也套用一般魔物的危險技能；多敵人只看主目標。
- 預取緩衝中的已確定結果（約 0.6～1.6 秒）會比畫面早到客戶端（只是提早資訊，無法改變）。
- clock14 只有單元測試；伺服器時間更新時動畫可能跳一格。
- 探索中無逾時；未完成的探索會擋住城鎮與經濟操作直到完成或撤退。
- 每位線上玩家約 180–200MB 記憶體（預設最多 4 人同時探索）。
