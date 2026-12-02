# 遊戲資料單一來源

- **來源**：`data/game_data.xlsx`（每張工作表一個資料表，「說明」表列出所有表與格式）。
- **產物**：`v6data.js`，遊戲直接讀取，**不要手改**。

## 流程

1. 用 Excel 修改 `data/game_data.xlsx` 並存檔。
2. `python tools/gamedata.py build` 重新產生 `v6data.js`。
3. `python tools/gamedata.py check` 確認兩者一致（測試會跑這一步，不一致就失敗）。

## 格式

| 格式 | 用在 | 規則 |
|---|---|---|
| list | 大部分表 | 一列一筆；欄名結尾 `|json` 的欄位放 JSON（例如技能標籤） |
| eq | EQ | 每種裝備類型 Lv1～100 各一列；name 每 10 級換一次，同一段要一致 |
| rule | RULE | 分類、項目、內容三欄 |
| dict | RECO、FORKW、INIT | key＋JSON 值 |
| rows | MLV | 每列一組數字，最後一欄 len 為長度 |

- 不要改「說明」表的表名與格式欄。
- 新增欄位：在表的第一列加欄名即可，產生器會照欄名寫入。
- 注意：天賦、套裝、寶石、首領階段的效果文字會被程式解析，改寫法前先確認解析規則（見 `docs/` 名詞統一表）。

舊的 `tools/v6gen.py` 讀取不在版本庫內的 `.docs/v6/v75.json`，且 v20.9 之後的修改都直接改在 `v6data.js`，已由 `tools/gamedata.py` 取代（v24.6）。
