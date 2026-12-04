# 已停用的舊測試（保留原檔，不再列入驗收）

| 檔案 | 停用原因 | 現行涵蓋 |
|---|---|---|
| `v762_unit.py` | 依賴 V7.6.2 平衡模擬的暫存表 `/tmp/load762.json` 與 `SIM.knob`，屬於當時的數值調整工具 | 3.0 數值改由 `tools/test_v30_*.cjs`、`tools/test_v303_gear.cjs` 驗證 |
| `auth_forge_test.py` | 需要瀏覽器錄下的「路線制」即時戰鬥計時器紀錄（`/tmp/cap0.json`）；3.0 地圖制的戰鬥只在伺服器權威探索中進行，離線錄不到計時器 | `tools/test_v245_replay_rules.cjs`、`tests/security1_test.py`、`tests/sec244_test.py`（偽造批次、閘門） |
| `online2_test.py` | v22 online2 的客戶端權威流程（打怪掉金幣、路線戰鬥中重新整理、純 API 卸裝）；3.0 起改為伺服器權威探索、魔物不掉金幣 | `tests/play_it_test.py`、`tools/test_v246_map_http.py`、`tools/test_v303_http.py` |

停用日期：2026-12-04（3.0.3）。
