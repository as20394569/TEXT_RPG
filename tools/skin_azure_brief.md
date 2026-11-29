# 蒼藍誓約 限定立繪（skin_azure）美術需求

早期玩家帳號限定的紀念外觀系列。**26 張＝13 職業 × 男／女**。只換立繪，不換普通版圖檔（普通 `class_<職業>_<m|f>` 保持不動）。
資料來源：`tools/cosmetics_spec.json`（set `azure`）。

## 共通規格
- **輸出**：`art/skin_azure_<職業>_<m|f>.webp`，600×800、RGBA **透明背景**、**全身**直式立繪（頭頂到鞋底完整入鏡，構圖、比例、站位對齊同職業普通立繪）。
- **臉、髮型、髮色、瞳色一律沿用目前主角**：以同職業同性別的普通立繪為參考（表格「參考圖」欄，例如 `art/class_swordsman_m.webp`、`art/class_swordsman_f.webp`）。
  - 男主角：棕色短髮、略亂的瀏海、綠褐色眼睛、溫和表情。
  - 女主角：棕色長捲髮高馬尾＋米白緞帶、琥珀色眼睛、微笑。
  - 不可改臉型、年齡感、髮型或髮色；只換服裝與武器。
- **畫風**：日本 TV 動畫賽璐璐上色（cel shading）——乾淨線稿、2～3 階硬陰影、少量高光，和現有立繪一致；不要厚塗、寫實或 3D 質感。
- **服裝主題「蒼藍誓約」紀念裝**：配色以**蒼藍（主）／白（副）／金（點綴）**為主；金色細邊、誓約紋章（劍＋羽翼／星形徽記）作為共通識別；斗篷或披風內裡蒼藍。職業剪裁保留（前排偏重甲、法系偏長袍、遊俠系偏輕裝）。
- **武器**：該職業的武器（見表），可加入蒼藍＋金的紀念款裝飾，但輪廓要一眼看出職業。
- 禁止：背景、地面陰影塊、文字、Logo、浮水印、裁切到手腳或武器。

## 26 張清單
| # | 檔名（art key） | 職業 | 性別 | 武器 | 參考圖 | 狀態 |
|---|---|---|---|---|---|---|
| 1 | `skin_azure_swordsman_m` | 劍士（swordsman） | 男 | 單手長劍＋小圓盾 | `art/class_swordsman_m.webp` | 製作中 |
| 2 | `skin_azure_swordsman_f` | 劍士（swordsman） | 女 | 單手長劍＋小圓盾 | `art/class_swordsman_f.webp` | 製作中 |
| 3 | `skin_azure_mage_m` | 法師（mage） | 男 | 水晶頭法杖 | `art/class_mage_m.webp` | 製作中 |
| 4 | `skin_azure_mage_f` | 法師（mage） | 女 | 水晶頭法杖 | `art/class_mage_f.webp` | 製作中 |
| 5 | `skin_azure_ranger_m` | 遊俠（ranger） | 男 | 輕型長弓＋箭袋 | `art/class_ranger_m.webp` | 製作中 |
| 6 | `skin_azure_ranger_f` | 遊俠（ranger） | 女 | 輕型長弓＋箭袋 | `art/class_ranger_f.webp` | 製作中 |
| 7 | `skin_azure_cleric_m` | 神官（cleric） | 男 | 單手戰錘＋聖典 | `art/class_cleric_m.webp` | 製作中 |
| 8 | `skin_azure_cleric_f` | 神官（cleric） | 女 | 單手戰錘＋聖典 | `art/class_cleric_f.webp` | 製作中 |
| 9 | `skin_azure_knight_m` | 騎士（knight） | 男 | 長劍＋大型鳶盾 | `art/class_knight_m.webp` | 製作中 |
| 10 | `skin_azure_knight_f` | 騎士（knight） | 女 | 長劍＋大型鳶盾 | `art/class_knight_f.webp` | 製作中 |
| 11 | `skin_azure_berserker_m` | 狂戰士（berserker） | 男 | 雙手大劍或巨斧 | `art/class_berserker_m.webp` | 製作中 |
| 12 | `skin_azure_berserker_f` | 狂戰士（berserker） | 女 | 雙手大劍或巨斧 | `art/class_berserker_f.webp` | 製作中 |
| 13 | `skin_azure_dual_m` | 雙劍士（dual） | 男 | 雙手各一把單手劍 | `art/class_dual_m.webp` | 製作中 |
| 14 | `skin_azure_dual_f` | 雙劍士（dual） | 女 | 雙手各一把單手劍 | `art/class_dual_f.webp` | 製作中 |
| 15 | `skin_azure_archmage_m` | 大魔導士（archmage） | 男 | 長法杖＋浮游魔導書 | `art/class_archmage_m.webp` | 製作中 |
| 16 | `skin_azure_archmage_f` | 大魔導士（archmage） | 女 | 長法杖＋浮游魔導書 | `art/class_archmage_f.webp` | 製作中 |
| 17 | `skin_azure_warlock_m` | 咒術師（warlock） | 男 | 咒具短杖（暗紫寶石，配色仍以蒼白金為主） | `art/class_warlock_m.webp` | 製作中 |
| 18 | `skin_azure_warlock_f` | 咒術師（warlock） | 女 | 咒具短杖（暗紫寶石，配色仍以蒼白金為主） | `art/class_warlock_f.webp` | 製作中 |
| 19 | `skin_azure_sniper_m` | 神射手（sniper） | 男 | 大型長弓（或十字弓） | `art/class_sniper_m.webp` | 製作中 |
| 20 | `skin_azure_sniper_f` | 神射手（sniper） | 女 | 大型長弓（或十字弓） | `art/class_sniper_f.webp` | 製作中 |
| 21 | `skin_azure_assassin_m` | 刺客（assassin） | 男 | 雙短刀 | `art/class_assassin_m.webp` | 製作中 |
| 22 | `skin_azure_assassin_f` | 刺客（assassin） | 女 | 雙短刀 | `art/class_assassin_f.webp` | 製作中 |
| 23 | `skin_azure_bishop_m` | 主教（bishop） | 男 | 主教權杖 | `art/class_bishop_m.webp` | 製作中 |
| 24 | `skin_azure_bishop_f` | 主教（bishop） | 女 | 主教權杖 | `art/class_bishop_f.webp` | 製作中 |
| 25 | `skin_azure_templar_m` | 聖殿騎士（templar） | 男 | 雙手戰鎚＋盾 | `art/class_templar_m.webp` | 製作中 |
| 26 | `skin_azure_templar_f` | 聖殿騎士（templar） | 女 | 雙手戰鎚＋盾 | `art/class_templar_f.webp` | 製作中 |

## 交付與上線
- 圖放進 `art/` 後執行 `python3 build_list.py` 更新 `art/list.json`；遊戲只在 key 列入 `art/list.json` 後才顯示外觀，未列入時顯示普通立繪＋「製作中」。
- 交付後把 `tools/cosmetics_spec.json` 對應 entry 的 `status` 改為「完成」（重跑 Excel 產生器）。
- 本系列**沒有戰鬥圖**；戰鬥中維持普通版（`class_*_atk/_hurt…`）。純外觀：綁定帳號、不可交易、無能力加成。
