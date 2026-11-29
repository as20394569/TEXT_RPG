# authoritative1 介面契約（v1，主代理維護；子代理不得擅改，需變更時回報主代理）

基準：integ1 0ee5796。目標：探索中的所有遊戲邏輯（戰鬥、岔路、事件、掉落、結算）只在伺服器執行；客戶端只送玩家操作、播放伺服器已確定的結果。

## 0. 原則
- 沿用現有 JS 遊戲程式。伺服器在 Node＋jsdom 的遊戲視窗內執行邏輯（同 sim_worker 的建置方式），**不改戰鬥公式、技能、ATB、數值、美術、單機模式**。
- 城鎮操作維持 integ1 既有「批次紀錄＋伺服器重播」流程（auth10.js）。**只有探索（開局→結束回城）改為伺服器權威**。
- 功能旗標 `play`（DEFAULT_FLAGS 預設 False）。旗標關閉時一切行為等同 integ1。
- 以「段（chunk）」推進：伺服器每段開頭用新的秘密種子重設亂數（主邏輯＋掉落），算完這一段才把結果（含該段種子）送給客戶端播放。尚未算出的下一段，客戶端無從得知。
- 玩家操作在「下一段開頭」生效。段長預設 1000ms（虛擬時間），客戶端提前預取一段，操作延遲約 1～2 段。

## 1. 紀錄格式（沿用 authApply）
既有：`['a',name,v,inputs,t]` 操作、`['s',n]` n 個 0.05 秒戰鬥步、`['t',id,t]` 邏輯計時器觸發、`['w',t]` 卡住保險、`['c',r]` 確認框答案、`['b']`。
新增：`['k', seedHex, dseedHex]`：把 `AUTH.rng=authSeed(seedHex)`、`AUTH.rngD=authSeed(dseedHex)`。由主代理加入 auth10.js 的 authApply（已完成）。
- 一段的紀錄一定以 `['k',…]` 開頭。
- 段內 `tm[i]`＝第 i 筆紀錄開始的虛擬毫秒偏移（相對段起點），供客戶端照原速播放。`['s',n]` 佔 `n*50/rtSpd` 毫秒（rtSpd＝S.rtSpd||1）。

## 2. 伺服器遊戲視窗驅動（A：play11.js，載入在 auth10.js 之後；客戶端也會載入但只在 window.__AUTHW 時啟用）
`AUTH.play.open(j)`：j={S,ui,rng,seed,tseq,lastT,log}：還原開局前狀態後，依序重播 log（gate 關閉；重播已驗證過的紀錄）。回傳 {h,hcore,quiet,vt,inRun}。
`AUTH.play.step(j)`：j={acts:[[name,v,inputs,cq]], want:ms, seed, dseed, now(虛擬毫秒)}：
1. 先記 `['k',seed,dseed]` 並重設亂數。
2. 逐一執行 acts（與 authApply 相同的閘門 enforce；`AUTH_SROLL` 不允許；非法的 act 不執行、不記錄，計入 res.gate）。confirm/prompt 依 cq 依序作答；**若邏輯要求確認但 cq 不夠：整段回復（由 worker 以 open 重建），回傳 end:'confirm', ask:訊息**。
3. 推進虛擬時間直到 want 用完或遇到停點：
   - 戰鬥中且可推進（`B&&B.rt&&!B.rt.done&&!MODAL&&!STORY&&提示框未開&&!B.rt.paused`）→ 執行 `rtStep(.05)`，虛擬時間 +50/rtSpd。
   - 已到期的邏輯計時器（`AUTH.T[id].rt+ms <= now`）依到期時間、序號順序觸發，記 `['t',id,now]`。
   - 戰鬥卡住保險：與現行 wdAct 規則相同（距上次操作 ≥9 秒且戰鬥中）。
   - 停點：end='input'（不在戰鬥且沒有即將到期的計時器：等玩家選擇岔路／事件／按鈕）、'quiet'（探索結束回城，authQuiet() 為真）、'more'（want 用完仍在推進）。
4. 回傳 {log, tm, vt(本段實際虛擬毫秒), end, ask?, h, hcore, res:{a,s,t,bad,gate,err}, view:{run:!!RUN,battle:!!B}, state?}；end==='quiet' 時附 state={S,ui,rng,tseq,lastT,info}（同 AUTH.job 回傳欄位）。

## 3. play_worker.js（A：tools/play_worker.js）
一個 Node 子程序＝一個角色的即時遊戲視窗（建置同 sim_worker，約 0.5 秒、140MB）。stdin/stdout 每行一個 JSON：
- `{id,op:'open',…AUTH.play.open 參數}` → `{id,ok,…}`
- `{id,op:'step',…AUTH.play.step 參數}` → `{id,ok,…}`；confirm 回復時 worker 自行用最後一次成功的 open＋已提交段重建。
- `{id,op:'ping'}`、`{id,op:'close'}`。啟動時先輸出 `{id:0,ready:true,ver}`。

## 4. HTTP（C：tools/rank_server.py）
全部需要 `flags.auth && flags.play`、登入、`sid`（單一工作階段，沿用 sess_ok）。
- `POST /api/play/start {sid, base, act:[name,v,inputs]}`：act 必須是 RUNSTART。條件：base==ver、沒有進行中的 play run、沒有未結算票券。建立 play_runs，開 worker，執行第 0 段（acts=[act]）。回 `{run, k:0, chunk}`。
- `POST /api/play/step {sid, run, k, acts, want}`：k 必須等於下一段序號；`k == 上一段` 時回傳已儲存的上一段回應（冪等重送，不重算）。want ≤ 2000。回 `{run, k, chunk}`。
- `POST /api/play/state {sid}`：回 `{run:{id,k,S0,ui0,rng0,seed0,tseq0,lastT0,log,tm}}` 供斷線恢復；沒有進行中的探索回 `{run:null}`。
- chunk＝`{log, tm, vt, end, ask?, h, hcore, res, view, settled?}`；end==='quiet' 時伺服器在同一交易寫入 chars（kind='play'）、清除 play_runs，chunk 附 `settled={ver,S,ui,rng,tseq,ep,next}`（同 char_state）。
- 錯誤：409 `in run`（探索進行中不可送城鎮批次／領票券；附 play 資訊）、409 `order`、409 `session`、409 `stale`、429 `too fast`（虛擬時間累計不得超過「開局起經過的實際時間＋15 秒」）、503 `busy`（worker 數量已滿）。
- `char/state` 回傳時，若有進行中的 play run，附 `play:{run,k}`。
- play_runs 表：acc_id PK、run TEXT、ver0、S0、ui0、rng0、seed0、tseq0、lastT0、log TEXT(JSON)、tm TEXT(JSON)、k INTEGER、last TEXT(上一段回應)、vt INTEGER、started、updated。每段在單一交易內追加。
- worker 池：每個進行中的角色一個 play_worker；上限 RANK_PLAY_MAX（預設 6）；閒置 180 秒回收；被回收或伺服器重啟後，下一次 step 以 open(S0…＋log) 重建（重播成本約 0.05ms/步）。
- 測試用：環境變數 `RANK_SEED_TEST=1` 時 new_seed() 改為可重現的序列（只供測試）。
- game_files_sync 下載清單加入 tools/play_worker.js。

## 5. 客戶端（B：play12.js）
- 只在 `ONL.flags.play && AUTH.on && !AUTH.worker` 時啟用；否則完全不介入。
- RUNSTART 操作 → 不領票券，改呼叫 play/start；探索中（AUTH.pr 存在）攔截所有 ACT：放入待送佇列，不在本機執行（AUTH_FREE 的純介面操作如 tab/openM/closeM/rtSpd 照常本機執行、不送出；rtAuto/rtPause 送出）。
- 播放：逐筆以 authApply([entry]) 執行（AUTH.replay=true，不產生本機紀錄）；`['s',n]` 由 rtLoop 依原速（20 步/秒×rtSpd）逐步取用；本機 rtLoop 不得自行推進戰鬥。
- 預取：剩餘可播放時間 < 600ms 且 end==='more' 時請求下一段（帶上待送操作）；end==='input' 時等玩家操作再送；end==='confirm' 時顯示 ask，帶 cq 重送同一段。
- 每段播完比對 h；不一致 → 呼叫 play/state 從 S0 完整重播恢復。
- 斷線／重新整理／重新登入：authBoot 取得 play 資訊 → play/state → 重播到最新段 → 繼續。
- 結束：播完 end==='quiet' 的段後 authAdopt(settled)。
- 檔案權限：只改 play12.js（必要時可在 play12.js 內包裝 auth10.js／v7 的函式，不直接改其他檔）。

## 6. 檔案權限
| 子代理 | 可修改 |
|---|---|
| A 伺服器核心 | play11.js、tools/play_worker.js、tests/play_core_*.py/js |
| B 客戶端 | play12.js、tests/play_client_*.py |
| C 恢復與資產 | tools/rank_server.py、tests/play_server_*.py |
| D 測試 | tests/play_it_*.py、tests/fixtures/play/* |
其他檔案（auth10.js、index.html、sw.js、maint.json、遊戲資料、美術）一律不改；需要時回報主代理。

## 7. 契約變更（v1.1，主代理）
- 開啟 `play` 時舊票券流程停用（char/ticket → 409 `use play`），避免繞過伺服器權威探索。
- 結算段回應存於 `play_done`，結算後重送同一段回傳原回應，不再結算。
- 撤退：沿用遊戲本身的 `retreatAsk`／`retreat` 操作，經 play/step 送出（retreatAsk 會要求確認 → end:'confirm' → 客戶端帶 cq 重送同一段）。伺服器在上一段結尾仍在戰鬥中、或不在探索中時拒絕（409 `in battle`）。效果＝finish(false)：已入帳的金幣、經驗、戰利品保留；不給完成獎勵；已消耗資源不退；不額外扣金幣；同一段原子提交並可冪等重送。斷線不自動撤退；暫不做逾時。
- 探索中拒絕伺服器擲骰的城鎮操作（PLAY_SROLL，與 AUTH_SROLL 同表）。
- 確認框：confirm 段附 `ai`（需要確認的 act 索引）。
- 探索中送伺服器的介面操作：closeM（邏輯開啟的視窗）、tipOk、story*、rtAuto、rtPause、rtSpd（會改 S.rtSpd）；只在本機的：tab、openM、onl*、音效／震動設定（若改到 S 則改為送出）。
- 伺服器自管虛擬時鐘（從 lastT 起累加 vt），step 的 now 不使用。

## 8. v1.2 平行工作（基準 3a23010）
| 子代理 | 可修改 |
|---|---|
| A2 戰鬥操作體驗 | play11.js、play12.js、tests/play_core_*、tests/play_client_* |
| B2 伺服器穩定 | tools/sim_worker.js、tools/play_worker.js、tools/rank_server.py、clock14.js、tests/play_server_*、tests/stab_* |
| C2 客戶端恢復 | auth10.js、play13.js、tests/recover_* |
- A2：手動操作（技能、藥水、防禦、rtAuto/rtPause）優先送出：客戶端立刻送 step（不等預取門檻），伺服器照常在下一段開頭生效；伺服器在「首領開始蓄力／預告出現」的那一刻提前結束該段（end 仍為 'more'，vt 較短），之後蓄力期間段長縮短（例如 250ms），讓玩家看到預告後仍有完整反應時間。客戶端預取視窗隨段長縮短。只改段的切分，不改戰鬥邏輯與數值；已提交段不可撤回。
- B2：sim_worker 等 DOMContentLoaded 後才 ready、頁面原生 setTimeout 改 no-op、每個工作前清 localStorage（參考 play_worker 做法）；伺服器與 worker 視窗的 Date（含邏輯外）一律用伺服器時間／虛擬時間；clock14.js 讓客戶端邏輯外的 Date 以伺服器時間（ONL.cfg.time 偏移）為準，避免跨午夜不一致；檢查單場戰鬥預知風險實際來源（寫結論即可，不改數值）；補 kill/reopen 逐段 h 一致的測試。
- C2：play12 的 AUTH.pr.pend（未送出操作）與已凍結的請求存入 localStorage（綁 run 與 k），重新整理後只在同一 run、且 k 仍是下一段時重送；run 不同或已結算則丟棄並記入孤兒紀錄（不執行）。被接管分頁：authSend 收到 session 前就停止送出（authTick 偵測 st==='taken'），未送出紀錄完整保存為孤兒、暫停操作（修 integ1_func_test 第 4 多分頁瀏覽器案例）。play13.js 以包裝 play12 函式的方式實作，不改 play12.js；需要 play12 的掛點時回報主代理。
