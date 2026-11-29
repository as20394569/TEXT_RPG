# art2 美術待製作清單（基準 main v22.0.1 17a879e）

## 檔案
- `mob_actions.csv`／`mob_actions_prompts.jsonl`：108 隻魔物 × a1／a2／lose（324 張，640×640 透明），附本體參考圖、主色、區域。
- `items_todo.csv`／`items_prompts.jsonl`：9 張道具圖示（128×128 透明）。
- `atlas_users.csv`：仍用 ATL 舊圖集的 12 類裝備 × 6 階（72 張）與 17 個道具。
- `tools/art_batch.py`：check（尺寸／透明／殘邊）、convert（裁切置中→WebP）、list（未產出清單）。

## 現行程式用途（index.html 838–2390）
- 有 `mob_{id}_a1` 才啟用新版動作；否則全部退回舊鍵 `_atk/_hurt/_low/_win`，這 108 隻連舊鍵都沒有，戰鬥中只顯示本體。
- `_a1`：普通攻擊；`_a2`：魔物每第 2 次行動交替使用；`_a3`：首領大招（選用，沒有時用 a1）；`_lose`：HP 歸零倒地。
- `_win`（戰敗畫面）沒有任何圖，按指示沿用現有退回顯示。

## shadow／dummy8
- `shadow`：試煉之影，用玩家自己的角色圖，不需要魔物美術。
- `dummy8`：NPC 訓練木樁（複製第一區魔物資料），不是可遭遇魔物，不必製作正式美術。

## 重複／錯誤引用
- 完全相同的圖片 6 組：`item_IT0x1~IT10x1`、`IT0x2`、`IT0x3`、`IT0x4`、`MAT0x6` 各 10 張同圖（藥水／素材依等級沿用同一張），`mob_drillmole_a2` = `mob_drillmole_a3`。
- 程式中的字面引用都有對應檔案；`item_tok` 走舊圖集。未發現極小占位圖；所有魔物參考圖都是透明背景。
- 裝備改用新圖時，`v6_gear.js` 的 gIco 名稱對照需補上新類別（目前只對照 greatsword/axe/dagger/wand/book/mace/shield/布裝）。舊圖集保留到全部替換完成。
