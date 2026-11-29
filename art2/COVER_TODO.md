# 封面（標題主視覺）重製

## 現況
- 檔案：`art/title_bg.webp`（1280×720，v15.1 製作）。畫面是兩位**紅髮舊版主角**背影眺望晨星鎮。
- 程式引用：`index.html` 的 `vTitle()`（標題／角色建立畫面背景，`art('title_bg','標題主視覺')`）與 `artList()`（美術一覽）。沒有其他引用。
- 參考圖：`art2/cover_reference.jpg`（上排：舊封面、新版男女主角定稿 `class_swordsman_m/f`；下排：劇情插圖 `story_ch1_intro_m/f_usual` 的通常服造型）。

## 其他畫面檢查
- 角色建立畫面：主角選擇卡用 `class_{職業}_{m|f}`，已是新版造型；背景是 `title_bg`（隨封面一起更新即可）。
- 登入畫面：純文字介面，沒有主角圖。
- 載入畫面：沒有專用載入圖。
- App 圖示 `icon-192.png`／`icon-512.png`：銀髮少女是同伴「露娜」（新版造型），不是舊主角，不需更換。

## 規格
- 輸出 `art/title_bg.webp`，1280×720（16:9），不透明背景，WebP quality 90。
- 介面配置：上方中央會疊「蒼藍誓約」標題與「AZURE OATH ONLINE」字樣、下方是角色建立面板，**畫面上方 35% 與下方 40% 保持較單純的天空／草地**，主角放在中段偏左右兩側，不要放在正中央被面板蓋住。圖中**不要有任何文字**。

## 生成提示詞
Anime JRPG key visual, 1280x720 landscape, clean modern anime illustration matching the reference character sheets exactly. Two young adventurers seen from a three-quarter back view standing on a grassy hill at golden-hour sunrise, looking over a peaceful medieval fantasy town (Morningstar Town) with stone walls, red-tiled roofs, a windmill and a river; distant purple storm-mist wall on the horizon with faint glowing pillars, soft clouds, warm sunlight. LEFT: the male protagonist — messy chestnut-brown short hair, warm brown eyes, cream long-sleeve shirt, dark brown vest, brown leather belt with pouch, olive-green trousers, brown boots (his usual outfit). RIGHT: the female protagonist — long wavy dark-brown hair in a high ponytail with a cream ribbon, brown leather jacket with gold clasps over a cream blouse, brown belt pouch, slate-blue jeans, brown boots (her usual outfit). Keep both faces and outfits consistent with the reference images (no red hair, no capes, no armor). Correct hands and anatomy, both feet planted on the ground, nothing floating. Keep the top 35% (sky) and bottom 40% (grass) relatively simple for UI overlay; characters at the left and right thirds, town in the center distance. No text, no logo, no watermark.

## 替換步驟
1. 新圖存為 `art/title_bg.webp`（覆蓋舊檔；舊圖只有上述兩處引用，覆蓋即完成替換）。
2. `sw.js` 快取版本號 +1，NEWS 加一筆。
