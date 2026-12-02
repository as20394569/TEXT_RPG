# 蒼藍誓約 Online：線上第一階段報告（ONLINE_PHASE1）

- 分支：`online1`（從 main 299a25b 建立），**未合併、未發布正式版本**
- 架構：零預算（GitHub Pages ＋ 個人電腦 Python ＋ SQLite ＋ 免費 Cloudflare 快速通道）
- 未修改任何戰鬥數值，未執行副本平衡模擬

## 1. 測試結果

| 測試 | 結果 | 範圍 |
|---|---|---|
| tests/online_server_test.py | **57/57** | 遷移相容、工作階段、聊天、好友、私訊、封鎖、公會權限、併發、長輪詢、安全、備份還原 |
| tests/online_client_test.py | **14/14** | 瀏覽器＋本機伺服器：介面操作、即時更新、NPC 入口、離線提示、重連、存檔不受影響 |
| tests/server_test.py | **14/14** | 既有帳號、雲端存檔、轉移碼、排行榜（測試中開啟 rank） |
| tests/npc_all_unit.py | **21/21** | NPC 功能回歸 |

## 2. 基礎架構

- **SQLite**：`tools/game.db`，WAL 模式，每執行緒一條連線，寫入使用 `BEGIN IMMEDIATE` 交易。
- **自動遷移**：第一次啟動匯入舊 JSON（accounts、rank、xfer、feedback、stats），舊 token 轉成 30 天工作階段；原檔保留不刪。
- **帳號相容**：舊帳號、密碼、雲端存檔照常可用；`/api/acc/*` 介面不變。
- **工作階段**：30 天到期；每帳號最多 8 個；可列出裝置、撤銷單一裝置或其他所有裝置、登出。
- **唯一 ID**：每帳號 5 碼玩家代碼（tag，唯一），好友與公會用代碼識別，不暴露帳號名稱。
- **冪等**：所有會改資料的線上 API 帶 `rid`；同一 (帳號, rid) 重送只執行一次。
- **伺服器日期**：`/api/config` 回傳伺服器時間與台灣日期，供日後每日重置使用。
- **備份還原**：每小時以 SQLite backup API 寫入 `backups/YYYYMMDD.db`，保留 14 份；`tools/db_admin.py backup|restore|check|migrate`，還原前自動完整性檢查並保留 `.before-restore`。
- **功能開關**：`tools/flags.json` 每次請求即時讀取，不必重啟。預設：chat、friends、dm、guild、poll 開；**rank、market、worldboss 關**。
- **固定伺服器網址**：沿用 `rank.json`；新增 `tools/publish_url.py`，快速通道重啟後一行指令更新網址並推送。開發可用 localStorage `ao_api` 覆寫。

## 3. 線上功能

| 功能 | 伺服器 | 客戶端（online9.js） |
|---|---|---|
| 世界聊天 | 200 字、去除控制字元與 `<>` 反引號、10 秒 5 則限流、檢舉 | 世界頁、Enter 送出、檢舉按鈕、文字一律跳脫 |
| 好友 | 申請／接受／拒絕／刪除／封鎖／解除；上限 100；互相申請自動成立 | 以玩家代碼加好友、收到申請即時通知 |
| 私訊 | 只限好友、封鎖雙向生效、限流、歷史 50 則 | 好友列表、未讀數、即時推送 |
| 玩家公會 | 建立（Lv.20，以雲端存檔為準，費用暫不收）、搜尋、申請、核准、拒絕、離開、移出、升降幹部、轉讓、解散、公告、上限 30 人、一人一公會 | 公會頁、公會頻道、依權限顯示按鈕 |
| 伺服器事件 | events 表（world／個人／公會範圍），保留 7 天 | — |
| 長輪詢 | 最長 25 秒，有事件立即喚醒，封鎖者訊息過濾 | 首次 init 取最近 30 則；離線指數退避（最長 60 秒）；可手動重連 |

**入口**：城鎮快捷列「線上」（未讀數徽章、離線顯示 ⚠）；瑪莎旅店「好友・私訊」「世界聊天」；莉雅公會「玩家公會」；皆可返回原 NPC。

**權限**：會長全部；幹部可核准／拒絕申請、移出一般成員、改公告；成員只能離開。

## 4. 離線與資產安全

- 伺服器離線：線上頁顯示「伺服器離線」，單機遊玩與本機存檔完全不受影響（測試確認金幣與存檔一致）。
- 線上功能**不產生任何資產**：聊天、好友、私訊、公會都不發金幣、道具或經驗。
- 恢復連線後自動重連，不重送已成功的請求（冪等鍵保護）。
- 雲端存檔維持原本的 `base` 衝突檢查（409）與時間戳遞增，不會被舊資料覆蓋。

## 5. 暫不開放（可信結算完成前）

- **競爭排行榜**：rank 開關關閉 → `/api/submit` 回 403、`/api/top` 回空；客戶端顯示「競爭排行榜暫停中」，不上傳。
- **交易所、世界首領獎勵**：開關關閉，無 API。
- **公會建立費用**：等伺服器錢包完成後再收。
- 舊存檔、客戶端傷害、戰力**都不作為可信資產或獎勵依據**。

## 6. 伺服器權威經濟資料結構（只規劃，未實作）

統一一套線上經濟，不採用永久分離的本機金幣與線上金幣。

| 表 | 主要欄位 | 說明 |
|---|---|---|
| wallet | acc_id, gold, ver | 金幣餘額，`ver` 樂觀鎖 |
| ledger | id, acc_id, delta, reason, ref, rid, ts | 每筆金幣變動，(acc_id, rid) 唯一；餘額可由帳本重算 |
| item_def | code, kind, stack_max, bind | 道具／裝備定義，由伺服器資料表產生 |
| item | uid, acc_id, code, qty, affix_json, bind, loc(bag/wh/equip/market), slot | 每件裝備唯一 uid；堆疊品以 qty |
| item_log | id, uid, from, to, reason, rid, ts | 物品流向稽核 |
| grant | id, acc_id, src(battle/quest/mail), payload, state, ts | 伺服器判定後的獎勵，領取一次 |

規則：
- 所有加減只在伺服器交易內完成，同一交易寫 ledger／item_log，失敗整筆回滾。
- 戰鬥獎勵由伺服器依「關卡 ID＋伺服器種子＋時間合理性」計算，不接受客戶端上傳的掉落或傷害。
- 舊本機存檔：移入線上時只轉成**綁定、不可交易**的起始資產（上限換算），不得進入交易所。
- 交易所上架前物品須為 `bind=0` 且來源為伺服器 grant。

## 7. 零預算部署方式

1. 個人電腦執行 `python tools/rank_server.py`（預設 8787 埠）。
2. 執行 `cloudflared tunnel --url http://localhost:8787`（免費快速通道，不需網域）。
3. `python tools/publish_url.py --log cloudflared.log` 更新 `rank.json` 並推送。
4. 電腦關機或通道中斷時，玩家看到「伺服器離線」，單機照常。
5. 日後要換伺服器：搬 `game.db` 與 `rank_server.py` 即可，無其他依賴。

## 8. 檔案清單

- `tools/rank_server.py`：重寫（SQLite、工作階段、線上功能、長輪詢、備份）
- `tools/db_admin.py`：新增（備份、還原、檢查、遷移）
- `tools/publish_url.py`：新增（更新通道網址）
- `online9.js`：新增（線上客戶端）；`index.html` 在 npc8.js 後載入
- `tests/online_server_test.py`、`tests/online_client_test.py`：新增；`tests/server_test.py`：更新

## 9. 下一步建議

- 實作第 6 節 wallet／ledger／item，先接公會建立費用與每日登入獎勵（純伺服器判定）。
- 伺服器端戰鬥結算驗證，完成後再開 rank 與世界首領。
- 合併 `online1` 到 main 前，在你的電腦用真實通道跑一次端到端測試。
