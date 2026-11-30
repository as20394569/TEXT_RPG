"""V7.7 設計表產生器
用法：
  node tools/export_runtime.js                       # 先匯出執行期資料 → tools/out/runtime.json
  python3 tools/excel_v77.py [V7.6.4.xlsx] [輸出.xlsx] [runtime.json]
預設：讀 /mnt/user-data/uploads/1cb3ed25-MMORPG___ATB_______V7.6.4.xlsx（不修改原檔），
     寫 /tmp/v77/MMORPG_自動ATB完整遊戲設計_V7.7.xlsx（無法寫入時改寫 tools/out/）。
保留 V7.6.4 全部工作表與結構；只更新指定工作表並新增 V7.7 工作表。
未確認資料以黃底＋「待確認／待整合」標示。
"""
import json, os, sys, glob, shutil
import openpyxl
from openpyxl.styles import PatternFill, Font, Alignment

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SRC = sys.argv[1] if len(sys.argv) > 1 else '/mnt/user-data/uploads/1cb3ed25-MMORPG___ATB_______V7.6.4.xlsx'
OUT = sys.argv[2] if len(sys.argv) > 2 else '/tmp/v77/MMORPG_自動ATB完整遊戲設計_V7.7.xlsx'
RT = sys.argv[3] if len(sys.argv) > 3 else os.path.join(HERE, 'out', 'runtime.json')

YEL = PatternFill('solid', fgColor='FFF3B0')
RED = PatternFill('solid', fgColor='FFD6D6')
GRN = PatternFill('solid', fgColor='DFF5DF')
HDR = PatternFill('solid', fgColor='DCE6F1')
BOLD = Font(bold=True)
PENDING = ('待確認', '待整合', '待匯入', '未確認', 'D ')

rt = json.load(open(RT, encoding='utf-8'))
wb = openpyxl.load_workbook(SRC)
src_wb = openpyxl.load_workbook(SRC, read_only=True)
log = []


def mark(c):
    v = str(c.value or '')
    if any(v.startswith(p) or p in v for p in PENDING):
        c.fill = YEL


def rewrite(ws, header, rows, widths=None, keep_header=False):
    """覆寫整張表：第 1 列表頭、第 2 列起資料；刪除多餘舊列與舊欄。"""
    old_r, old_c = ws.max_row, ws.max_column
    if old_r > 1:
        ws.delete_rows(2, old_r)
    if not keep_header:
        for j in range(1, max(old_c, len(header)) + 1):
            ws.cell(1, j).value = None
    for j, h in enumerate(header, 1):
        c = ws.cell(1, j, h)
        c.font = BOLD
        c.fill = HDR
    for i, r in enumerate(rows, 2):
        for j, v in enumerate(r, 1):
            c = ws.cell(i, j, v)
            if isinstance(v, str):
                mark(c)
    if widths:
        for j, w in enumerate(widths, 1):
            ws.column_dimensions[openpyxl.utils.get_column_letter(j)].width = w
    ws.freeze_panes = 'A2'
    log.append(f'更新 {ws.title}: {len(rows)} 列')


def new_sheet(name, header, rows, widths=None):
    if name in wb.sheetnames:
        del wb[name]
    ws = wb.create_sheet(name)
    rewrite(ws, header, rows, widths)
    log[-1] = f'新增 {name}: {len(rows)} 列'
    return ws


def src_rows(name):
    ws = src_wb[name]
    return [list(r) for r in ws.iter_rows(values_only=True)]


# ------------------------------------------------------------ 使用說明（版本列）
ws = wb['使用說明']
for r in range(1, ws.max_row + 1):
    if ws.cell(r, 1).value == '版本':
        ws.cell(r, 2).value = 'V7.7｜遊戲 v%s（authoritative1 %s）；以執行期匯出為準，V7.6.4 原內容保留於未更新工作表' % (
            rt['meta']['news0']['v'], (rt['meta'].get('commit') or '')[:7])
        break
log.append('更新 使用說明: 版本列')

# ------------------------------------------------------------ 職業裝備（含穿戴規則）
TYN = {v: k for k, v in rt['TYK'].items()}
V77_RULE = {
    '劍士': ('單手劍／雙手劍；盾牌（僅單手劍時）', ({'SWORD', 'GREATSWORD'}, {'SHIELD'})),
    '狂戰士': ('雙手劍／巨斧（雙手，副手封鎖）', ({'GREATSWORD', 'AXE'}, set())),
}
rows = []
for j in rt['jobs']:
    J = j['jobeq']
    mains = [TYN.get(k, k) for k, r in j['types'].items() if r.get('main')]
    offs = [TYN.get(k, k) for k, r in j['types'].items() if r.get('off')]
    rule, want = V77_RULE.get(j['job'], ('沿用 JOBEQ；雙手武器占用副手', None))
    st = '一致'
    if want:
        cm = {k for k, r in j['types'].items() if r.get('main')}; co = {k for k, r in j['types'].items() if r.get('off')}
        st = '一致（runtime 已符合）' if (cm, co) == want else '待整合：runtime 主手 %s／副手 %s' % ('、'.join(TYN.get(x, x) for x in sorted(cm)), '、'.join(TYN.get(x, x) for x in sorted(co)) or '無')
    rows.append([j['job'], J['armor'], J['main'], J['off'], J['hp'], J['def'], J['main_attr'],
                 '、'.join(mains) or '—', '、'.join(offs) or '—', rule, st])
rewrite(wb['職業裝備'], ['職業', '防具', '主手', '副手', 'HP倍率', '防禦倍率', '主屬性',
                         '現行可用主手（runtime canUseType）', '現行可用副手（runtime）', 'V7.7 穿戴規則', '狀態'], rows,
        [10, 8, 10, 8, 8, 8, 8, 28, 22, 34, 44])

# ------------------------------------------------------------ 裝備資料（2200）
old = {r[0]: r for r in src_rows('裝備資料')[1:] if r and r[0]}
rows, ndiff = [], 0
for e in rt['eq']:
    nr = [e['id'], e['n'], e['lv'], e['slot'], e['type'], e['occ'], e['atk'], e['mag'], e['def'], e['mres'], e['hp'], e['mp']]
    o = old.get(e['id'])
    if o is None:
        d = '新增'
    else:
        diffs = [h for h, a, b in zip(['名稱', '需求等級', '欄位', '類型', '占用', '物攻', '魔攻', '防禦', '魔抗', 'HP', 'MP'], o[1:12], nr[1:12])
                 if str(a) != str(b)]
        d = '、'.join(diffs) if diffs else ''
    if d:
        ndiff += 1
    rows.append(nr + [d])
rewrite(wb['裝備資料'], ['裝備ID', '名稱', '需求等級', '欄位', '類型', '占用欄位數', '物攻', '魔攻', '防禦', '魔抗', 'HP', 'MP', '與V7.6.4差異'], rows)
log[-1] += f'（與 V7.6.4 不同 {ndiff} 列）'

# ------------------------------------------------------------ 掉落機率（V7.7 新表）
R = {d['k']: d['r'] for d in rt['DROP']}
G = rt.get('GDROP6') or {}
ENDX = '50%／80%' if '.8]' in (rt.get('endX') or '') else ('待確認：' + str(rt.get('endX')))
spec = [  # 來源、V7.7 規格%、稀有度表、GDROP6 鍵
    ('普通', 12, '普通', 'N'), ('精英', 40, '精英', 'E'), ('稀有怪', 60, '精英', 'RARE'), ('中段強敵', 50, '首領', 'MID'),
    ('區域首領', 70, '首領', 'B'), ('副本寶箱', 80, '首領', 'CHEST'), ('商人／寶箱事件', 40, '普通', 'EVT'), ('祭壇詛咒', 40, '普通', 'CURSE'),
    ('終局（英雄）', 50, '依原階級', None), ('終局（傳奇）', 80, '依原階級', None)]
spec = [(k, p, tbl, (f"{G.get(g)}%（GDROP6.{g}）" if g else '額外判定 ' + ENDX),
         ('一致' if (g and G.get(g) == p) or (not g and ENDX == '50%／80%') else '待整合：現行 ' + (str(G.get(g)) if g else ENDX)))
        for k, p, tbl, g in spec]
rows = []
for k, p, tbl, now, st in spec:
    r = R.get(tbl, ['依原階級'] * 6)
    rows.append([k, p] + list(r) + [f'稀有度表：{tbl}（沿用 V7.6.4，對應待確認）' if tbl != k and tbl != '依原階級' else f'稀有度表：{tbl}', now, st])
rows += [
    [], ['規則', '設定'],
    ['強制掉落', '無（V7.7 取消 force 掉落；opt.force 只留給任務固定獎勵）。例外：舊首領寶箱三選一（index.html bossBox）仍必得 → 待確認'],
    ['保底', '無（V7.7 取消）；現行程式' + ('仍有 pity → 待整合' if rt.get('pity') else '已無保底')],
    ['多怪', '每怪獨立判定×群體倍率 1／0.8／0.65／0.55（1～4 隻）；現行 V6.GRPM.drop 一致'],
    ['幸運', '每點 LUK 使稀有以上權重 +0.2%，上限 +20%，之後重新正規化；與 DROP 詞條（上限20%）、占卜×1.3 相乘' + ('（現行 luckUp6 已實作）' if rt.get('luck') else ' → 待整合')],
    ['舊資料', 'V6.DROP 每次擊殺裝備率 12／65／100 為舊值，已由 GDROP6 取代（稀有度分布仍用 V6.DROP.r）'],
    ['稀有度表', '普通／精英／首領三列不變（V7.6.4）'],
]
rewrite(wb['掉落機率'], ['來源類型', '每次擊殺裝備率%', '普通%', '精良%', '稀有%', '史詩%', '傳說%', '神話%', '稀有度表', '現行程式（runtime）', '狀態'], rows,
        [16, 14, 8, 8, 8, 8, 8, 8, 30, 36, 26])

# 裝備經濟：保底列加註
ws = wb['裝備經濟']
for r in range(1, ws.max_row + 1):
    if ws.cell(r, 1).value == '保底':
        ws.cell(r, 2).value = '【V7.7 取消保底】原：' + str(ws.cell(r, 2).value) + ('｜現行程式仍有 → 待整合' if rt.get('pity') else '｜現行程式已移除')
        if rt.get('pity'): ws.cell(r, 2).fill = YEL

# ------------------------------------------------------------ 職業技能（208）
def pct(v):
    try:
        v = float(v)
    except Exception:
        return v
    return round(v * 100) if v < 10 else round(v)

rows = []
for s in rt['skills']:
    rows.append([s['id'], s['job'], s['n'], s['kind'], s['lv'], s['dt'], pct(s['pow']), s['mp'], s['cd'], s['d'] or s['fxTbl'],
                 s['tags'], s['tg'], s['mx'], s['minE'], s['pick'],
                 ('表 Lv%s→現行 %s' % (s['tblLv'], s['lv'])) if str(s['tblLv']) != str(s['lv']) else ''])
rewrite(wb['職業技能'], ['技能ID', '職業', '名稱', '分類', '解鎖Lv', '傷害類型', '倍率%', '基礎MP', '冷卻行動數', '效果（現行文字）', '技能標籤', '目標類型', '最大目標數', '推薦最低敵數', '預設目標', '與原表差異'], rows)

# ------------------------------------------------------------ 職業天賦（195）
rows = [[t['id'], t['job'], t['br'], t['n'], t['lv'], t['max'], t['pre'], t['fx'], t['calc'], t['lim'], t['tag'], t['parse']] for t in rt['tals']]
rewrite(wb['職業天賦'], ['ID', '職業', '分支', '名稱', '解鎖Lv', '最大等級', '前置ID', '效果', '數值計算', '觸發限制', '適用標籤', '程式解析（parseTal6 Lv1）'], rows)

# ------------------------------------------------------------ 戰鬥規則（現行公式）
FORM = [
    ('HP', '(60+體×14+Lv×8)×職業HP倍率＋固定HP，×(1+min(30,HP%)/100)', 'v6_gear.js:140 stats()'),
    ('MP', '(20+智×5+Lv×3+固定MP)×(1+min(30,MP%)/100)', 'v6_gear.js:143'),
    ('物攻', '(主屬性×2.5+固定物攻)×(1+min(30,物攻%)/100)；遊俠／神射手主屬性＝敏', 'v6_gear.js:144'),
    ('魔攻', '(智×2.5+固定魔攻)×(1+min(30,魔攻%)/100)', 'v6_gear.js:144'),
    ('防禦', '(體×1.4×職業防禦倍率+裝備防禦)×(1+min(30,防禦%)/100)', 'v6_gear.js:145'),
    ('魔抗', '(智×0.8+體×0.4+Lv+裝備魔抗)×(1+min(30,魔抗%)/100)', 'v6_gear.js:145'),
    ('爆擊', 'min(75, 5+幸×0.45+詞條+占卜8)', 'v6_gear.js:146'),
    ('爆傷', 'min(250, 150+幸×0.6+詞條)', 'v6_gear.js:146'),
    ('迴避', 'min(45, 敏×0.35+詞條)', 'v6_gear.js:146'),
    ('連擊', 'min(20, 幸×0.12+詞條)', 'v6_gear.js:147'),
    ('省魔', 'min(20, 智×0.12+詞條)', 'v6_gear.js:147'),
    ('回血／回魔', '回血 min(3, 體×0.02+詞條)%；回魔 min(3, 詞條)%', 'v6_gear.js:147'),
    ('速度', 'min(25, 敏×0.25+詞條)', 'v6_gear.js:148'),
    ('穿透', '物穿 min(30, 力×0.15+詞條)；魔穿 min(30, 詞條)', 'v6_gear.js:148'),
    ('格擋', 'min(35, 詞條)', 'v6_gear.js:148'),
    ('其他上限', '吸血10、治療30、技能增傷20、首領25、精英25、DOT20、韌性30、護盾30、物減／魔減各40、掉落20、採集20；金幣與經驗加成無上限（待確認）', 'v6_gear.js:149-151'),
    ('怪物EXP', 'expBase6(L)=max(MLV[L].EXP基準, need(L)/(8+0.12L))×階級(普1／精4／首12)×群體(總倍率/數量)×中段強敵0.6×占卜1.15×活動×xpPen×(1+EXP%/100)', 'v6_mob.js:8、381-382'),
    ('等級差懲罰 xpPen', '玩家高於怪物 5 級以上，每級 −15%，最低 20%；低於怪物無上限（待確認）', 'index.html:1933'),
    ('金幣', 'MLV[L].金幣基準×階級×群體×(0.9～1.1)×占卜1.25×(1+GOLD%/100)', 'v6_mob.js:383'),
    ('戰敗', '扣 5% 金幣（上限＝同級普通怪金幣×10）；HP／MP 全滿回據點', 'v6_mob.js:403'),
    ('逃跑', '普通 80%、精英 50%、首領 0%', 'v6_mob.js:406'),
    ('升級', '需求＝NEEDV2[Lv]（v22 封測曲線）；每級 1 屬性點、每 10 級 +2；Lv100 後 EXP 轉終局印記', 'index.html:1928-1963、v6_mob.js:401'),
]
ws = wb['戰鬥規則']
oldmap = {ws.cell(r, 1).value: r for r in range(2, ws.max_row + 1)}
rows = []
old_rows = src_rows('戰鬥規則')[1:]
seen = set()
for k, f, loc in FORM:
    o = next((r[1] for r in old_rows if r[0] == k), None)
    rows.append([k, f, loc, '' if o is None else ('同 V7.6.4' if str(o).replace(' ', '') in f.replace(' ', '') else 'V7.6.4：' + str(o))])
    seen.add(k)
for r in old_rows:
    if r and r[0] and r[0] not in seen:
        rows.append([r[0], r[1], 'V7.6.4 原文（未逐項核對程式）', '待確認'])
rewrite(ws, ['項目', '公式或限制（現行）', '程式位置', '與 V7.6.4 對照'], rows, [16, 90, 26, 50])

# ------------------------------------------------------------ 經驗與經濟曲線
rows = []
for e in rt['exp']:
    L = e['L']
    rows.append([L, e['need'], e['cum'], e['expBase'], e['gold'], e['shop'], f'=ROUND(5+A{L+1}^0.9,0)', e['killsPerLv'], e['needOld'], e['mlvExp']])
rewrite(wb['經驗與經濟曲線'], ['等級', '升下級EXP（NEEDV2）', '累計EXP', '普通怪EXP（expBase6）', '普通怪金幣', '裝備商店基價', '素材單價',
                              '每級需普通怪數', '舊公式需求 needOld（僅存檔換算）', '怪物等級表 EXP基準（MLV）'], rows)
ws = wb['經驗與經濟曲線']
ws.cell(1, 12, '注意').font = BOLD
ws.cell(2, 12, '待確認：expBase6 以 need(L)/(8+0.12L) 計算，怪物 EXP 會跟著 NEEDV2 一起放大，'
               '每級所需普通怪數固定約 8～19 隻；GAME_DURATION_V2 模型假設怪物 EXP 不變，實際升級速度未被放慢。').fill = RED
ws.cell(3, 12, '霧淵怪物等級＝25+1.5×層（與玩家等級無關），xpPen 只懲罰高等打低等。')
ws.cell(4, 12, '層')
ws.cell(4, 13, '怪物Lv')
ws.cell(4, 14, '普通怪EXP')
for i, t in enumerate(rt['tower'], 5):
    ws.cell(i, 12, t['f']); ws.cell(i, 13, t['L']); ws.cell(i, 14, t['expBase'])

# ------------------------------------------------------------ 地圖與首領
zone_old = {r[0]: r for r in src_rows('地圖與首領')[1:] if r and r[0]}
rows = []
for a in rt['areas']:
    zid = 'Z%02d' % (a['i'] + 1)
    zo = zone_old.get(a['zone'], [None] * 8)
    rows.append([zid, a['n'], a['lo'], a['hi'], zo[4], a['bossN'], zo[6],
                 '初始' if a['i'] == 0 else f"擊敗{rt['areas'][a['i']-1]['bossN']}且Lv{a['lo']}",
                 a['id'], a['zone'], f"普通{a['mobs']}／精英{a['el']}／稀有{a['ra']}", a['mid']])
rewrite(wb['地圖與首領'], ['區域ID（等級帶）', '區域（正式名稱）', '最低等級', '最高等級', '主要種族（名單來源區）', '區域首領（正式）', '環境效果（名單來源區）', '解鎖條件',
                          '程式地圖ID', '怪物名單來源（R7 區ID）', '怪物數', '中段強敵'], rows)

# ------------------------------------------------------------ 大型副本配置
rows = [[d['id'], d['n'], ' → '.join(d['segs']), len(d['segs']), d['cells'], d['lv'], d['boss'],
         ' → '.join(d['zones']), f"難度 {'／'.join(rt['DGDN'])}"] for d in rt['dg']]
rewrite(wb['大型副本配置'], ['ID', '名稱（正式）', '串聯地圖（正式）', '區數', '總格數', '建議解鎖Lv', '最終首領', '怪物名單來源', '難度'], rows)

# ------------------------------------------------------------ 推薦技能配置（runtime V6.LOAD＋V763 候選）
v763 = {}
for r in src_rows('V763推薦配置')[1:]:
    if r and r[0]:
        v763[(r[0], r[1])] = r
rows = []
for L in rt['LOAD']:
    c = v763.get((L['job'], L['style']))
    cand = ('｜'.join(str(x) for x in c[2:6] if x) + ' / 被動 ' + '｜'.join(str(x) for x in c[6:9] if x)) if c else ''
    rows.append([L['job'], L['style'], *(L['a'] + ['', '', ''])[:3], L['base'], L['cond'], '|'.join(L['p']),
                 '現行（runtime V6.LOAD）', ('待確認：V763 候選 ' + cand) if cand else ''])
rewrite(wb['推薦技能配置'], ['職業', '流派', '優先1', '優先2', '優先3', '兜底', '條件建議（依技能實際效果調整）', '被動ID', '狀態', 'V763 候選（未上線）'], rows)

# ------------------------------------------------------------ NPC：商店與一鍵補給
C = rt['NPC8CFG']
ws = wb['NPC功能明細']
r0 = ws.max_row + 2
ws.cell(r0, 1, 'V7.7 現行商店與補給（runtime）').font = BOLD
shop_rows = [
    ['SHOP_V77_01', 'shop', '蜜可', '道具（藥水）', '販售目前區與前一區的生命藥／魔力藥／淨化劑／守護藥（V6.CONS 價格）', '現行', 'P0', '初始', 'V6.CONS.price', '消耗品', '道具分頁→數量 1/5/10', 'npc8.js:52'],
    ['SHOP_V77_02', 'shop', '蜜可', '素材', f"目前區與前一區常用素材，售價＝賣價×{C['shop']['matMul']}；食材×{C['shop']['ingMul']}", '現行', 'P1', '初始', '賣價×倍率', '素材', '素材分頁', 'npc8.js:46-54'],
    ['SHOP_V77_03', 'shop', '蜜可', '武器／防具分頁', 'NPCTABS 有分頁但 runtime 無 NPCBODY.shop.weapon/armor 實作', '待確認', 'P2', '—', '—', '—', '—', 'NPCTABS（v7_core.js）'],
    ['SHOP_V77_04', 'shop', '蜜可', '一鍵補給藥水', f"補到目標數量（預設 生命藥 {C['supply']['tHp']}、魔力藥 {C['supply']['tMp']}，上限 {C['supply']['maxT']}）；不花到低於保留金幣（預設 Lv×12）", '現行', 'P0', '初始', '藥水原價', '藥水', '道具商店→一鍵補給', 'npc8.js:88、v7_core.js:291/365'],
    ['SHOP_V77_05', 'shop', '蜜可', '自動喝藥', '模式 ' + '／'.join(rt['SUP7M']) + '；' + '；'.join(f"{k}: HP<{int(v['hp']*100)}% MP<{int(v['mp']*100)}% CD{v['cd']}" for k, v in rt['SUP7'].items()), '現行', 'P0', '初始', '—', '—', '戰鬥自動', 'v7_core.js:267'],
    ['SHOP_V77_06', 'shop', '蜜可', '交易所（冒險者交易所）', 'v24.0 新增選項：玩家定價寄售市場；Lv.15 開放；功能開關 flags.market 關閉或等級不足時顯示原因；四分頁 購買商品／我的上架／待領取／交易紀錄；冒險、戰鬥、劇情、掛機中按鈕停用', '待開放（開關預設關閉）', 'P1', 'Lv.15', '上架費 1%＋成交稅 5%', '裝備／白名單物品', '蜜可→交易所', 'market24.js、rank_server.py /api/market/*'],
]
for i, r in enumerate(shop_rows, r0 + 1):
    for j, v in enumerate(r, 1):
        c = ws.cell(i, j, v); mark(c)
log.append('更新 NPC功能明細: 追加商店／一鍵補給 %d 列' % len(shop_rows))

# ------------------------------------------------------------ 背景掛機（新）
new_sheet('背景掛機', ['項目', '規則（現行）', '程式位置', '狀態'], [
    ['時間上限', '12 小時（IDLE_CAP=%d ms），離線也計算' % rt['meta']['idleCap'], 'index.html:2265', '現行'],
    ['擊殺數', 'floor(小時×90×效率)；效率＝clamp(0.7+(Lv−地圖基準)×0.08, 0.25, 1.2)', 'index.html:2265', '現行'],
    ['裝備', '每次擊殺 1.4% 一件（普通稀有度表，上限 8 件）；結算時逐次擲骰，預覽顯示期望值', 'index.html:2266-2276（idleRoll／idleExp）', '現行'],
    ['稀有以上', '每滿 1 小時 33.33% 一件稀有以上（上限 4 件；效率≥60% 才有）', 'index.html:2266-2276', '現行'],
    ['EXP', 'kills×(10+L×6)×0.4（舊公式，未跟隨 NEEDV2）', 'index.html:2266', '待確認：掛機 EXP 遠低於現行曲線'],
    ['金幣／其他', '金幣 kills×(6+L×4)×0.45；強化石 kills×2%；藥水 kills×1%', 'index.html:2266', '現行'],
    ['限制', '掛機中不能出發冒險／副本／霧淵／試煉；探索或戰鬥中不能開始掛機', 'npc8.js:253-256', '現行'],
    ['全自動', '已廢除（FA 永遠 null）；戰鬥自動、自動喝藥、背景掛機保留', 'index.html:4525', '關閉'],
], [12, 70, 22, 30])

# ------------------------------------------------------------ 版本紀錄（新）
new_sheet('版本紀錄', ['項目', '內容'], [
    ['設計表版本', 'V7.7'],
    ['日期', '2026-11-29'],
    ['遊戲版本', 'v%s（%s）' % (rt['meta']['news0']['v'], rt['meta']['news0']['t'])],
    ['分支', 'authoritative1'],
    ['commit', '64f804e（Merge origin/main into authoritative1）'],
    ['commit', '30ea20a（hotfix v22.1.1：停用惡夢模式；sw v152）'],
    ['匯出時工作樹', rt['meta'].get('dirty') or '乾淨（同 commit）'],
    ['Service Worker', 'ao-art-v%s' % rt['meta'].get('sw')],
    ['資料來源', 'tools/export_runtime.js（jsdom 載入 index.html＋全部 script，AUTH.newChar 建角後匯出）'],
    ['基準檔', 'V7.6.4（原檔未修改）'],
    ['更新工作表', '使用說明、職業裝備、裝備資料、掉落機率、裝備經濟（保底註記）、職業技能、職業天賦、戰鬥規則、經驗與經濟曲線、地圖與首領、大型副本配置、推薦技能配置、NPC功能明細'],
    ['新增工作表', '背景掛機、版本紀錄、新舊系統對照、穿戴相容矩陣、功能狀態、技能特效對照、魔物技能特效、缺圖清單'],
    ['標示', '黃底＝待確認／待整合；紅底＝高風險（升級速度）'],
], [16, 100])

# ------------------------------------------------------------ 新舊系統對照（Part 1）
AUD = json.load(open(os.path.join(HERE, 'audit_v77.json'), encoding='utf-8')) if os.path.exists(os.path.join(HERE, 'audit_v77.json')) else []
ws = new_sheet('新舊系統對照', ['系統', '功能', '原行為（舊 index.html／舊版）', '現行行為（實際生效）', '決策 A保留/B已被新系統取代/C廢除移除入口/D待使用者決定', '程式位置', '生效規則／備註'],
               [[a['sys'], a['f'], a['old'], a['now'], a['d'], a['loc'], a['rule']] for a in AUD], [12, 18, 40, 50, 10, 30, 50])
for r in range(2, ws.max_row + 1):
    d = str(ws.cell(r, 5).value or '')
    ws.cell(r, 5).fill = {'A': GRN, 'B': HDR, 'C': PatternFill('solid', fgColor='E5E5E5'), 'D': YEL}.get(d[:1], YEL)
    if '升級' in str(ws.cell(r, 7).value or '') and d.startswith('D'):
        ws.cell(r, 7).fill = RED

# ------------------------------------------------------------ 穿戴相容矩陣
types = list(rt['eqTypes'].keys())
tname = lambda k: rt['eqTypes'][k]['type'] + ('' if k in rt['TYK'].values() or k in ('NECK', 'RING') else '・' + rt['eqTypes'][k]['slot'])

V77_SET = {'劍士': {'SWORD': {'main'}, 'GREATSWORD': {'main'}, 'SHIELD': {'off'}},
           '狂戰士': {'GREATSWORD': {'main'}, 'AXE': {'main'}}}
V77_TXT = {'SHIELD': '副手（單手時）'}

rows = []
for j in rt['jobs']:
    row = [j['job']]
    diff = []
    for k in types:
        r = j['types'][k]
        curset = {s for s, ok in r.items() if s != 'any' and ok}
        cur = '、'.join({'main': '主手', 'off': '副手'}.get(s, '可') for s in sorted(curset)) or '×'
        if rt['eqTypes'][k]['occ'] == 2 and cur != '×': cur += '（雙手）'
        want = V77_SET.get(j['job'], {}).get(k)
        v = cur
        if want is not None:
            v = V77_TXT.get(k, cur if curset == want else '、'.join({'main': '主手', 'off': '副手'}[x] for x in sorted(want)))
            if curset != want:
                diff.append(tname(k)); v += '｜待整合（現行 ' + cur + '）'
        row.append(v)
    row.append('待整合：' + '、'.join(diff) if diff else '一致')
    rows.append(row)
rows.append([])
rows.append(['規則', '雙手武器（occ=2：雙手劍、巨斧、長弓、法杖、聖杖）占用副手；職業副手為「空／占用」時不可裝副手（v6_gear.js offBlocked）'])
rows.append(['規則', '飾品（項鍊、戒指）全職業可用；防具依職業防具類型；需求等級 ≤ 角色等級'])
rows.append(['來源', '匯出時工作樹：' + (rt['meta'].get('dirty') or '乾淨（同 commit）')])
new_sheet('穿戴相容矩陣', ['職業'] + [tname(k) for k in types] + ['與 V7.7 規則'], rows)

# ------------------------------------------------------------ 功能狀態
new_sheet('功能狀態', ['功能', '狀態', '說明', '依據'], [
    ['交易所（market）', '關閉', '安全驗收前不開放', 'rank_server.py DEFAULT_FLAGS market=False；使用者決定'],
    ['世界首領（worldboss）', '關閉', '尚未實作可信結算', 'rank_server.py DEFAULT_FLAGS worldboss=False'],
    ['排行榜（rank）', '開放', '正式環境 flags.json 開啟（程式預設 False）', '使用者 2026-11-29 指示；程式預設值待確認'],
    ['帳號驗證（auth）', '開啟', '伺服器權威，線上角色禁止建立／重置／匯入（AUTH_BLOCK）', 'auth10.js；flags.json'],
    ['伺服器權威探索／戰鬥（play）', '開啟', '伺服器以同一套 JS 重播結算（tools/play_worker.js）', 'play11-13.js；flags.json'],
    ['每日（daily）', '開啟', 'DAILY 任務（index.html:1740）', 'flags.json'],
    ['公會建立費（guildfee）', '開啟', '3000 G', 'rank_server.py GFEE'],
    ['Google 登入', '開啟', 'Google Identity Services ID token', 'rank_server.py acc_google'],
    ['公開站登入必須', '開啟', '無單機入口（loginReq）', 'index.html:2244'],
    ['全自動掛機（fullAuto）', '已移除', 'FA 永遠 null；ACT.fullAuto 被 AUTH_BLOCK', 'index.html:4525、auth10.js:40'],
    ['惡夢模式', '停用', 'hotfix 30ea20a：入口移除、startNm 拒絕、進行中改一般', 'npc8.js:255-258'],
    ['背景掛機 12h', '開啟', '見「背景掛機」', 'index.html:2265'],
    ['戰鬥自動／自動喝藥／一鍵補給', '開啟', '', 'v7_core.js:267-291、npc8.js:88'],
    ['大型副本（普通／困難／煉獄）', '開啟', '困難／煉獄只加強怪物，無額外獎勵 → 待確認', 'v6_mob.js:166、v7_map.js:22'],
    ['霧淵（每週詞綴）', '開啟', '怪物等級與玩家無關 → 待確認', 'index.html:3087、v6_mob.js:138'],
    ['終局難度（英雄／傳奇）', '開啟（Lv100＋古城守衛）', '', 'v6_mob.js:151、473-480'],
    ['活動（LIVE）', '未啟用', 'LIVE=[]；霧散祭僅草稿（EXP×1.2）', 'index.html:3326-3338'],
    ['好友／私訊／世界聊天／公會', '開啟', '', 'rank_server.py DEFAULT_FLAGS'],
    ['子地圖（30 張）', '未開發／停用', 'V7.3 取消', 'V7.6.4 子地圖配置'],
], [26, 14, 50, 50])

# ------------------------------------------------------------ 技能特效對照／魔物技能特效（fx_audit.json）
fxp = None
for pat in [os.path.join(ROOT, 'tools', 'fx_audit.json'), '/home/claude/*/tools/fx_audit.json', '/home/claude/wt/*/tools/fx_audit.json', '/tmp/wt_*/tools/fx_audit.json', '/home/claude/**/fx_audit.json']:
    hits = glob.glob(pat, recursive=True)
    if hits:
        fxp = sorted(hits, key=os.path.getmtime)[-1]; break
if fxp:
    fx = json.load(open(fxp, encoding='utf-8'))
    def tab(v):
        if isinstance(v, dict):
            v = [dict(id=k, **(x if isinstance(x, dict) else {'值': x})) for k, x in v.items()]
        v = v or []
        keys = []
        for x in v:
            for k in x:
                if k not in keys: keys.append(k)
        return keys, [[json.dumps(x.get(k), ensure_ascii=False) if isinstance(x.get(k), (dict, list)) else x.get(k) for k in keys] for x in v]
    ps = fx.get('player') or fx.get('skills') or fx.get('player_skills') or []
    ms = fx.get('monster') or fx.get('mobs') or fx.get('monster_skills') or []
    k1, r1 = tab(ps); k2, r2 = tab(ms)
    new_sheet('技能特效對照', k1 or ['資料'], r1 or [['fx_audit.json 無 player 欄位：' + fxp]])
    new_sheet('魔物技能特效', k2 or ['資料'], r2 or [['fx_audit.json 無 monster 欄位：' + fxp]])
else:
    new_sheet('技能特效對照', ['技能ID', '職業', '名稱', '效果（現行文字）', '特效狀態'],
              [[s['id'], s['job'], s['n'], s['d'] or s['fxTbl'], '待匯入：找不到 tools/fx_audit.json（特效審查完成後重跑本程式）'] for s in rt['skills']])
    new_sheet('魔物技能特效', ['狀態'], [['待匯入：找不到 tools/fx_audit.json（repo 與 /home/claude、/tmp/wt_* 工作樹皆無）']])

ws = wb['版本紀錄']
ws.append(['匯出時 HEAD', rt['meta'].get('commit')])
ws.append(['特效資料來源', fxp or '待匯入（找不到 fx_audit.json）'])
if not fxp: ws.cell(ws.max_row, 2).fill = YEL

# ------------------------------------------------------------ 缺圖清單
art = set(rt['artList'])
rows = []
for m in rt['mobs']:
    if m['id'] == 'shadow' or m['id'].startswith('dummy'):
        continue
    own = 'mob_' + m['id'] in art
    miss = [suf for suf in ('_a1', '_a2', '_lose') if 'mob_' + m['id'] + suf not in art]
    if not own and m['base']:
        b = m['base']
        bmiss = [suf for suf in ('', '_a1', '_a2', '_lose') if 'mob_' + b + suf not in art]
        rows.append([m['id'], m['n'], '變體（借用 %s 圖＋濾鏡）' % b, '、'.join(miss), '底圖缺 ' + '、'.join(bmiss) if bmiss else '底圖齊全', '低'])
        continue
    if not own or miss:
        rows.append([m['id'], m['n'], '專屬圖' if own else '缺主圖', ('主圖、' if not own else '') + '、'.join(miss), '', '高' if not own else '中'])
rows.sort(key=lambda r: {'高': 0, '中': 1, '低': 2}[r[5]])
new_sheet('缺圖清單', ['怪物ID', '名稱', '圖源', '缺少（_a1/_a2/_lose）', '備註', '優先度'],
          rows or [['（無缺圖）']], [14, 16, 26, 26, 26, 8])

# ------------------------------------------------------------ 稱號／補償／外觀／重置（V7.7 帳號紀念系統）
def _spec(n):
    p = os.path.join(HERE, n + '_spec.json')
    return json.load(open(p, encoding='utf-8')) if os.path.exists(p) else None
ts_ = _spec('titles')
if ts_:
    tl = ts_['titles']
    new_sheet('稱號表', ['稱號ID', '名稱', '分類', '隱藏', '來源', '可交易', '能力加成'],
              [[t['id'], t['name'], t['category'], '是' if t.get('hidden') else '', '伺服器工具' if t.get('source') == 'server' else '成就（伺服器重播）', '否', '無'] for t in tl], [16, 18, 8, 6, 18, 8, 10])
    new_sheet('稱號條件', ['分類', '稱號ID', '名稱', '取得條件（隱藏稱號取得前顯示 ???）'],
              [[t['category'], t['id'], t['name'], t.get('condition', '')] for t in sorted(tl, key=lambda t: ts_['categories'].index(t['category']) if t['category'] in ts_['categories'] else 99)], [8, 16, 18, 50])
    new_sheet('稱號顯示與伺服器驗證', ['項目', '規格'], [
        ['分類', '、'.join(ts_['categories']) + f'（共 {len(tl)} 個）'],
        ['收藏', '帳號永久收藏 acct_titles(acc_id,tid,ts)；角色重建或進度重置後保留'],
        ['顯示', '同時只顯示 1 個或不顯示 acct_show(acc_id,tid)；顯示於上方狀態列、角色資訊、排行榜、玩家詳情、聊天'],
        ['取得（一般）', '伺服器存檔 char_store 時，從伺服器重播後的 S.ach 寫入（只收 source=ach 的 ID）；客戶端不能自行解鎖'],
        ['取得（紀念）', 'source=server（如 pioneer）只能用 tools/db_admin.py title 或 db_reset.py 發放，遊戲內無法取得'],
        ['切換', 'POST /api/acct/title/show {tid|null}，未擁有回 403；限流 10 秒 10 次；不進重播紀錄（AUTH_NOLOG2 ttl*）'],
        ['查詢', 'POST /api/acct/titles → {owned, show}；/api/top 與聊天帶 ttl（只在確實擁有時）'],
        ['能力', '稱號不提供任何能力／戰力加成（stats()、power() 不讀稱號）'],
        ['單機', '維持本機 S.ach／S.title；單機不能裝備紀念稱號'],
    ], [16, 80])
cs_ = _spec('cosmetics')
if cs_:
    ent = cs_.get('entries', [])
    new_sheet('限定外觀表', ['外觀組', '職業', '性別', '圖檔key', '武器', '狀態', '綁定', '可交易', '能力加成'],
              [[cs_['name'], e.get('job_name'), e.get('sex_name'), e.get('art_key'), e.get('weapon', ''), e.get('status', '製作中'), '帳號', '否', '無'] for e in ent], [10, 12, 6, 28, 16, 8, 6, 8, 8])
    for r in range(2, len(ent) + 2):
        c = wb['限定外觀表'].cell(r, 6)
        if c.value != '完成': c.fill = YEL
rs_ = _spec('reset')
if rs_:
    new_sheet('早期玩家補償規格', ['項目', '內容'], [
        ['資格', rs_['eligibility']['rule']],
        ['快照表', 'acct_early(' + ','.join(rs_['eligibility']['columns']) + ')'],
    ] + [[c['kind'], f"{c['name']}（{c['table']}:{c['id']}）— {c['status']}"] for c in rs_['compensation']] + [
        ['規則', '永久、帳號綁定、不可交易、無能力加成、自動發放（無序號）、不重複發放、角色重建後保留、日後無法再取得'],
    ], [12, 90])
    rows = [['保留', k['table'], k['reason']] for k in rs_['keep']] + [['清除', k['table'], k['reason']] for k in rs_['reset']]
    rows += [['欄位清除', k.get('table', ''), k.get('reason', json.dumps(k, ensure_ascii=False))] for k in rs_.get('column_reset', [])] if isinstance(rs_.get('column_reset'), list) else []
    rows += [['流程', rs_['tool'], '停服 → plan（試算）→ apply --confirm ' + rs_['confirm'] + '（自動線上備份＋integrity_check＋早期玩家快照＋補償）→ verify → 開服；回退：restore <備份>（需停服）'],
             ['注意', '', '重置後不可執行 db_admin.py migrate；/api/acc/save 在 reset_epoch 存在後拒收；建角中客戶端禁止讀取存檔碼／轉移碼／雲端進度']]
    new_sheet('重置與遷移規格', ['類型', '資料表', '說明'], rows, [10, 16, 80])
new_sheet('V22.2 生效規則修正', ['系統', '舊規則', '現行規則（v22.2 正式生效）', '程式位置'], [
    ['怪物 EXP', 'max(MLV基準, need(L)/(8+0.12L))，隨升級需求放大', '固定表 MEXP6（Lv1～100，數值＝v22.1 實際值），與 need()/NEEDV2 完全脫鉤', 'v6_mob.js expBase6'],
    ['霧淵經驗', '怪物等級 25+1.5×層，與玩家等級無關', 'EXP 以 min(怪物等級, 玩家等級+3) 計算；掉落與金幣不變', 'v6_mob.js spoil'],
    ['討伐委託', '可重接、無每日限制', '可重接委託每條每天最多回報 3 次（台灣日期）；一次性委託不變', 'v6_mob.js q6Cap'],
    ['首領蒼紋寶箱', '必得稀有以上裝備', '45% 稀有以上裝備（12% 升史詩），否則強化石×2', 'index.html bossBox'],
    ['事件擲骰', '以計時器結算，伺服器重播不入帳', '選擇當下結算（線上由伺服器入帳），擲骰動畫僅為畫面', 'index.html evPick'],
    ['探索完成金幣', 'v7 完成獎勵＋舊 finish 金幣重複發放', '一般探索只發 v7 完成獎勵；霧淵／試煉維持舊完成金幣', 'index.html finish'],
    ['大型副本（刷裝備）', '只加強怪物，無額外獎勵；副本內打倒首領也算該區通關', 'v22.5：不推進主線（副本內首領不算通關）；進入需 Lv 達最終區上限且路線各區已在主線區域通關；EXP 普通 ×0.5／困難 ×0.6／煉獄 ×0.8；金幣 ×1／×1.25／×1.6；額外裝備掉落判定 困難 25%／煉獄 50%；每副本每難度每週首通送強化石 3／5／8；怪物強度維持：困難 HP×1.4 攻×1.2、煉獄 HP×1.95 攻×1.45，第二／三段另 HP×1.1／1.2、攻×1.05／1.1', 'v6_mob.js spoil、v7_map.js、index.html finish'],
    ['玩法定位', '未區分', '主線區域＝冒險地點（主線、練等）；挑戰＝惡夢（無經驗、稱號）；刷裝備＝大型副本（裝備、材料）', '冒險頁標籤'],
    ['惡夢模式', '怪物+10級、EXP／金幣×2.5（v22.1.1～v22.3 停用）', 'v22.4 重開：需先通關該區首領；怪物+10級；不提供任何經驗（戰鬥、事件、完成獎勵皆 0）；金幣 ×1.2；裝備掉落率 普通 +1、精英／首領 +2 個百分點；首領稀有以上機率 +2 個百分點；無次數限制；各區惡夢首領首殺稱號 nmz0～9', 'npc8.js、v6_mob.js spoil、v6_gear.js dropGear6'],
    ['舊帳號存檔上傳', '/api/acc/save 可上傳', '重置後（reset_epoch）拒收，建角中禁止讀取存檔碼／轉移碼', 'rank_server.py、auth10.js'],
], [14, 34, 52, 22])
new_sheet('V22.7 操作流程與副本規則', ['分類', '項目', '規則（v22.7，測試分支 ux1，待確認發布）', '程式位置'], [
    ['UI資訊架構', '首頁', '城鎮頁最上方「目前主線」卡：章節、目前條件、進度、獎勵、下一步按鈕（接受主線／繼續主線：前往地區／回報任務／前往冒險練等）', 'index.html vMainGoal'],
    ['UI資訊架構', '冒險頁', '四個分頁：主線區域／大型副本／迷霧深淵／掛機；四區塊同時存在於畫面（隱藏），伺服器按鈕檢查不受影響', 'index.html vAreas、disp15.js'],
    ['UI資訊架構', '地區卡', '目前進度地區置頂（主線進度／重複探索標籤）、推薦等級、通關狀態；未開放地區寫出原因（先擊敗前區首領／等級不足）', 'index.html vAreas'],
    ['UI資訊架構', '副本卡', '路線、所屬主線章節、推薦等級、推薦戰力、最終首領、主要獎勵、難度加成、經驗說明與衰減提示、各難度通關紀錄、每週首通、解鎖條件、前往主線區域捷徑', 'v7_map.js vDg'],
    ['新手操作流程', '主線', '建角→自動接第 1 章→首頁「繼續主線」直接出發→八格探索→首領→回報→下一章', 'ACT.startRun（出發後自動切到冒險頁）'],
    ['新手操作流程', '戰敗', '戰敗視窗附養成建議（等級差、空裝備欄、過舊裝備、強化偏低、沒有藥水），最多 3 條', 'v6_mob.js loseTips6'],
    ['主線與區域', '解鎖下一區', '首次擊敗前一區首領且等級達該區下限（areaOpen6）；已通關地區可重複探索；主線獎勵每章一次', 'v6_mob.js areaOpen6、ACT.mainDone'],
    ['主線與區域', '與副本關係', '大型副本通關不是主線條件；副本內擊敗首領不算該區通關', 'v6_mob.js spoil（!RUN.dg）'],
    ['大型副本', '解鎖', '路線上每個地區：該章主線完成（第 1～10 章對應第 1～10 區）且區域首領已擊敗；另需等級達最終區等級上限。不能只靠等級提前進入', 'v7_map.js dgNeed7、startDg'],
    ['大型副本', '難度解鎖', '普通通關→困難；困難通關→煉獄；各副本獨立紀錄（S.dgc）', 'index.html dgMax、finish'],
    ['大型副本', '經驗', '倍率維持 ×0.5／0.6／0.8（普通／困難／煉獄）。每隻怪的經驗以 min(怪物等級, 玩家等級, 該區等級上限) 計算，再套現有等級差衰減（高 5 級以上每級 -15%，最低 20%）；每區完成經驗同規則。結果：每隻怪經驗＝同區探索 ×0.5～0.8', 'v6_mob.js spoil EL、v7_map.js done7'],
    ['大型副本', '金幣', '普通 ×1／困難 ×1.15／煉獄 ×1.3', 'v6_mob.js dgK'],
    ['大型副本', '強化素材', '普通 ×1／困難 ×1.25／煉獄 ×1.5（小數以機率進位）；含通關寶箱印記', 'v6_mob.js mN、v7_map.js dgChest7'],
    ['大型副本', '最終寶箱裝備率', '80%／85%／90%', 'v7_map.js dgChest7'],
    ['大型副本', '稀有以上權重', '×1／×1.1／×1.25（怪物掉落與寶箱）', 'v6_gear.js rollRar6 bonus'],
    ['大型副本', '額外裝備判定', '困難 25%／煉獄 50% 機率多一次裝備判定；每次只抽一次；不發基礎素材（修正前：內部抽 2 次、並重複發素材）', 'v6_mob.js spoil'],
    ['大型副本', '取消的舊規則', '金幣 ×1.25／1.6；可從後段開始（現一律從第一區）', 'v6_mob.js、v7_map.js startDg'],
    ['掉落結算', '裝備與素材獨立', '怪物基礎素材（lootMat6）每隻怪結算一次；不隨裝備判定、額外判定、寶箱、事件、委託固定裝備重複發放；多怪戰裝備衰減不影響素材', 'v6_gear.js dropGear6、v6_mob.js spoil'],
    ['掉落結算', '終局難度額外判定', '英雄 50%／傳奇 80% 機率多一次裝備判定，每次只抽一次（修正前 extra:1 造成抽 2 次）', 'v6_mob.js spoil'],
    ['委託', '精英討伐', '擊殺 3 隻精英；每條每日最多回報 3 次；裝備由 100% 必得稀有改為 40% 掉落率、掉落時最低稀有；經驗與其他獎勵不變；介面顯示實際機率', 'v6_mob.js q6Rw、Q6GEAR'],
    ['大型副本', '每週首通', '強化石 普通 3／困難 5／煉獄 8；每個副本每種難度獨立記錄；以伺服器時間的週期判定；每週一次', 'index.html finish、wkSt'],
    ['大型副本', '怪物強度（未改）', '等級 +0／+3／+6（首領再 +2）；HP ×1／1.4／1.95；攻擊 ×1／1.2／1.45；第 2、3 區再 HP ×1.1／1.2、攻擊 ×1.05／1.1', 'v6_mob.js foeLv6、mkFoe；v7_map.js'],
    ['大型副本', '推薦戰力（僅供參考）', '(250＋15.5×最終首領等級)×√(HP倍率×攻擊倍率)；首領等級＝最終區等級上限＋難度加級 0／3／6＋2；倍率含難度（HP 1／1.4／1.95、攻擊 1／1.2／1.45）與最後一區加成。基準曲線為劍士穿同級優良裝、未強化的實測戰力。不作為進入門檻，不足時顯示提醒與養成建議', 'v7_map.js dgRecPow'],
    ['惡夢模式', '狀態', 'v22.7 關閉：入口移除、伺服器與客戶端皆拒絕開始；已取得的惡夢稱號保留', 'npc8.js ACT.startNm'],
    ['其他玩法', '終局難度（普通／英雄／傳奇）', '與大型副本難度是不同系統（S.diff6，主線完結後的區域探索用），未合併、未修改', 'v6_mob.js diff6'],
    ['其他玩法', '迷霧深淵', '完成第三章後開放；經驗以 min(怪物等級, 玩家等級+3) 計算（未改，見待確認事項）', 'v6_mob.js spoil'],
    ['其他玩法', '背景掛機', '每小時約 90 隻×(10+6L)×0.4 經驗，遠低於實際探索，不構成繞過', 'index.html idleCalc'],
], [12, 18, 80, 26])
new_sheet('V22.8 操作體驗', ['分類', '項目', '規格（v22.8；只改顯示與操作，不動數值、掉落、經驗、戰鬥）', '程式位置'], [
    ['任務捷徑', '主線', '首頁「目前主線」與任務頁主線：一鍵「前往 <地區>」直接出發；顯示步驟進度與回報條件', 'index.html vMainGoal、vQuest'],
    ['任務捷徑', '討伐委託', '已接且未完成的委託顯示「前往」按鈕；說明每天最多回報 3 次與回報方式', 'v6_mob.js vBoard6'],
    ['裝備比較', '換上後的變化', '逐項列出 HP／MP／攻擊／魔力／防禦／魔抗／爆擊／爆傷／閃避／速度／穿透／連擊／格擋／技能傷害／吸血 的 前→後 與增減，另列戰力；以暫時換上後重算角色能力取得，算完還原', 'v6_gear.js eqDiff6'],
    ['裝備比較', '無法穿戴原因', '職業不能使用該類型／等級不足／主手雙手武器占用副手／職業沒有副手欄', 'v6_gear.js eqWhy6'],
    ['裝備比較', '雙手武器提醒', '換上雙手武器時提示副手將被卸下，且變化已計入', 'v6_gear.js eqDiff6'],
    ['技能', '列表狀態', '配置中／可配置／Lv.X 解鎖（目前等級）；主動顯示 MP、冷卻回合、對象；被動標示常駐', 'v7_core.js loPicker7'],
    ['天賦', '狀態與原因', '已學滿／可學習／已學 n 級／未解鎖（等級、前置天賦、同分支 6 點）／天賦點不足；按鈕顯示剩餘點數', 'v6_skill.js talWhy6'],
    ['新手提示', '逐步提示', '依所在頁面與進度一次顯示一則（城鎮、任務、冒險、岔路、戰鬥、事件、角色、背包、鐵匠、轉職、霧淵、夥伴、大型副本、裝備比較）', 'index.html TIPS、tipCheck'],
    ['新手提示', '跳過與重看', '每則可按「知道了」或「不再提示」（全部關閉）；設定頁可「重新查看」或「全部關閉」', 'ACT.tipSkip、tipReset'],
    ['操作統一', '不可操作原因', '裝備、副本、地區、天賦的不可操作原因統一用紅字「✗ 原因」顯示在按鈕旁', '.why 樣式'],
], [12, 16, 80, 26])
new_sheet('V22.9 完整性審查', ['分類', '項目', '結果', '程式位置'], [
    ['覆蓋', '技能', '208 個（130 主動、78 被動）逐一以程式驗證：對象數、MP、冷卻、效果落地、被動配置限制', 'v6_skill.js、v7_core.js'],
    ['覆蓋', '天賦', '195 個 × 各等級共 507 次解析：0 個未處理、0 個無效技能 ID、47 種效果皆有戰鬥入口', 'v6_skill.js parseTal6'],
    ['覆蓋', '裝備', '詞條 60／套裝 20／神話 8；裝備比較 186 筆與實際穿戴一致', 'v6_gear.js'],
    ['已修正 P0', '支線委託重複回報', '探索中可繞過按鈕檢查重複領獎；回報與接受加入狀態檢查，並列入必須有畫面按鈕的操作', 'index.html sqDone／sqAccept、auth10.js AUTH_TOWNECO'],
    ['已修正 P1', '下一次增傷疊加', '同一來源只保留一筆（刷新），不同來源仍相加', 'v6_skill.js trig6'],
    ['已修正 P1', '共用觸發冷卻', '同一事件的多個天賦一起觸發；T1035、T0533 等不再被搶走冷卻', 'v6_skill.js trig6 pool'],
    ['已修正 P1', 'T0123 守勢期間斬擊增傷', '條件技能誤指向被動「守勢」，補上對應狀態', 'v6_skill.js selfSt6'],
    ['已修正 P1', 'J10S5 毒術', '中毒傷害 +15% 套用到所有施加中毒的技能', 'v7_core.js fx7Apply'],
    ['已修正 P1', 'J11S15 淨化護盾', '黎明祈禱解除負面狀態時也觸發', 'v6_skill.js J11S3'],
    ['已修正 P1', '副本難度', 'DGDIFF 納入伺服器逐角色保存的介面狀態；只接受 0～2', 'auth10.js AUTH_UIV、index.html dgDiff'],
    ['已修正 P1', '召喚物', '不再計入懸賞討伐與食材掉落', 'npc8.js spoil'],
    ['已修正 P2', '百分比詞條顯示', '補上 % 符號', 'v6_gear.js PCT'],
    ['已修正 P3', '鑲嵌／卸下防呆', '只能鑲嵌寶石；卸下只接受合法欄位', 'v6_gear.js sockIn、unequip'],
    ['待決定', '16 個傷害類型詞條', '斬／打／刺／炎／霜／雷／聖／暗 的增傷與減傷詞條有數值但戰鬥沒有讀取', 'v6_gear.js TYPED／TYPER'],
    ['待決定', '未實作的神話與套裝', 'MY02 連擊加速、MY03 耗魔回復、MY07 治療護盾；套裝 4 件 SET05/15、07/17、09/19', 'v6_gear.js'],
    ['待決定', 'MY01', '以命中次數計算而非施放次數，群體技能每次都觸發', 'v6_glue.js'],
    ['待決定', '說明與實作不一致', '盾擊精通／聖錘精通實際為全技能 +6%；18 個天賦寫有共用冷卻但實際每次觸發', 'v6_skill.js'],
], [12, 22, 80, 28])
new_sheet('V23.0 核心完整性修正', ['分類', '項目', '規格／結果', '程式位置'], [
    ['傷害類型詞條', '增傷', '每一擊只有一個傷害標籤（聖職＝聖；魔法技能依名稱＝炎／霜／雷，咒術師＝暗，其餘魔法＝無屬性；物理＝主手武器的斬／打／刺）。標籤相符才乘一次 (1+值/100)，上限 20；無屬性不加成；連擊為該擊結果 ×35% 自然帶到；持續傷害不適用', 'v6_skill.js hitFoe'],
    ['傷害類型詞條', '減傷', '怪物招式資料沒有類型欄位，依招式名稱判定（52 個有類型、70 個無類型）；相符才乘一次 (1-值/100)，上限 20，獨立乘區，不併入物理／魔法減傷 40 上限', 'v6_mob.js mobTag6、foeHit6'],
    ['神話', 'MY01 技能強化', '以造成傷害的技能施放次數計，每次施放只算一次（多目標、多段、連擊不重複；蓄力技只在放出時計）；第三次施放整次 +12%', 'v6_gear.js gearCast6'],
    ['神話', 'MY02 連擊加速', '連擊命中 → 下一次行動時間 ×0.95（冷卻 2 次自身行動，不疊加）', 'v6_gear.js gearCombo6、v6_skill.js rtPT'],
    ['神話', 'MY03 耗魔回復', '技能累計消耗 100 MP → 恢復 10 MP（每次行動最多一次）', 'v6_gear.js gearMp6'],
    ['神話', 'MY07 治療護盾', '有效治療累計達自身 HP 20% → 自身 HP 5% 護盾（冷卻 4 次自身行動，持續 2 次行動）', 'v6_gear.js gearHeal6'],
    ['套裝 4 件', 'SET05（v23.1 起另一套為 SET17）', '魔法爆擊後回 MP 2%（冷卻 2 次自身行動）', 'v6_gear.js gearCrit6'],
    ['套裝 4 件', 'SET07（v23.1 起另一套為 SET15）', '連擊後下次傷害 +8%', 'v6_gear.js gearCombo6'],
    ['套裝 4 件', 'SET09（v23.1 起另一套為 SET13）', '有效治療後下次傷害 +8%', 'v6_gear.js gearHeal6'],
    ['套裝', '11～20', '原始規格（三個版本）即為 01～10 的複製，無獨立效果可恢復；候選方案待決定，本版未改', 'v6data.js V6.SET'],
    ['技能', '盾擊精通 J05S14', '只加盾系技能：盾劍擊、盾壁反擊、盾震、盾擊、盾衝（+6%）', 'v7_core.js'],
    ['技能', '聖錘精通 J12S14', '限物理（戰錘打擊）技能；聖殿騎士 9 個傷害技能皆屬之，實際效果不變', 'v7_core.js'],
    ['天賦', '共用觸發冷卻', '19 個標有「2 次自身行動共用觸發冷卻」的天賦確實進入冷卻；同一事件（同一次施放／同一次敵方攻擊）符合條件者一起觸發後才進入冷卻；第三次命中與三連序列在冷卻中保留、冷卻後補發', 'v6_skill.js tpool6'],
    ['戰鬥', '狀態重複計算', '怪物攻擊時 狂暴／恐懼／虛弱／易傷／守勢 只計一次（守勢 -20%、易傷 +10%、虛弱 -15%、恐懼 -10%、狂暴 +20%）', 'v6_mob.js foeHit6'],
    ['戰鬥', '荊棘外殼', '怪物 THORN 狀態反彈實際承傷 10% 生效', 'v6_glue.js'],
    ['戰鬥', '護盾', '舊護盾被打破時不再誤刪同一擊新獲得的護盾', 'v6_skill.js foeWrap6'],
    ['戰鬥', '冷卻中技能卡住', '冷卻中／不能放的技能不留在佇列，角色不再停住', 'v6_skill.js'],
    ['戰鬥', '首領寶箱', '首領在副目標位置倒下，結算前換回主位，照常給首領寶箱', 'v7_map.js win'],
    ['戰鬥', '首領戰逃跑', '場上有存活首領即不能逃跑（不論目前目標）', 'v6_skill.js'],
    ['資產安全', '城鎮領獎', '主線回報、支線回報、討伐回報、懸賞回報、簽到、每日／每週獎勵、人物故事開始與結束、掛機結算、印記兌換、信箱領取：探索、副本、戰鬥、劇情播放中不執行；前端與伺服器同一檢查；伺服器另要求畫面上有可按按鈕', 'auth10.js TOWN_CLAIM、AUTH_TOWNECO'],
    ['資產安全', '討伐委託', '已接受不重設進度；一次性委託完成後不能再接', 'v6_mob.js q6acc'],
    ['待決定', '共用冷卻與固定輪替', '固定三招輪替下，斬擊回魔天賦（T0134）會佔用冷卻，使破甲斬的 T0115 無法觸發', 'v6_skill.js'],
    ['待決定', '骨盾 M088', '怪物護盾量為 0；規格未定義護盾量', 'v6_mob.js mobSelfSt6'],
    ['待決定', '獵印（玩家身上）', '說明為傷害 +10%，實際只作為條件標記', 'v6_skill.js pInMul6'],
    ['待決定', '格擋踉蹌', '訊息顯示踉蹌但沒有實際效果', 'index.html rtReact'],
], [12, 20, 84, 28])
new_sheet('V23.1 核心補完', ['分類', '項目', '規格／結果', '程式位置'], [
    ['天賦冷卻', '分組', '回魔組（hitmp／zmp／evmp／mpcycle：T0134、T0533、T0231、T0235、T0731、T0834、T1034、T0432、T1124、T1132、T1233）與一般組（其餘增傷、行動條、追加傷害、護盾、冷卻回轉）；各自 2 次自身行動；同一事件同組符合者一起觸發', 'v6_skill.js tGrp6、tpool6'],
    ['天賦冷卻', '公平規則', '被冷卻擋下的效果列入等待；冷卻結束時，較晚觸發過的效果讓出 3 次自身行動給等待者。13 職業固定輪替掃描：永久搶占 611 例 → 0 例', 'v6_skill.js tpool6'],
    ['套裝', 'SET11 旅人', '2 件 幸運+4；3 件 速度+3；4 件 迴避後下次攻擊增傷 8%', 'v6data.js、v6_gear.js'],
    ['套裝', 'SET12 守衛', '2 件 治療+5%；3 件 防禦+5%；4 件 HP 低於 30% 護盾 10%（每場一次）', ''],
    ['套裝', 'SET13 生命', '2 件 HP+5%；3 件 MP+5%；4 件 有效治療後下次傷害+8%', ''],
    ['套裝', 'SET14 熔岩', '2 件 魔攻+4%；3 件 爆傷+8；4 件 對灼燒敵人增傷 8%', ''],
    ['套裝', 'SET15 遊俠', '2 件 敏捷+4；3 件 連擊+2；4 件 連擊後下次傷害+8%', ''],
    ['套裝', 'SET16 騎士', '2 件 力量+4；3 件 防禦+5%；4 件 HP 低於 30% 增傷 8%', ''],
    ['套裝', 'SET17 魔盾', '2 件 智力+4；3 件 省魔+3；4 件 魔法爆擊後回 MP 2%（冷卻 2 次）', ''],
    ['套裝', 'SET18 獵人', '2 件 爆擊+3；3 件 物防穿透+3；4 件 對中毒敵人增傷 8%', ''],
    ['套裝', 'SET19 勇士', '2 件 物攻+4%；3 件 物防穿透+3；4 件 對減速敵人增傷 8%', ''],
    ['套裝', 'SET20 尋寶', '2 件 幸運+4；3 件 迴避+3；4 件 迴避後行動條+10（冷卻 2 次）', ''],
    ['套裝', '原則', '只用既有屬性與既有數值；20 套組合皆不重複；10 種 4 件效果各由前 10 套與後 10 套各一套使用；套裝編號與玩家裝備資料不變', ''],
    ['怪物傷害類型', '資料', '190 隻怪物皆有普通攻擊類型（刺 61、斬 41、打 32、暗 17、霜 4、炎 3、雷 2、中性 30）；121 個傷害招式皆有類型（斬 7、打 16、刺 9、炎 4、霜 4、雷 3、聖 3、暗 17、中性 34、跟隨普通攻擊 24）；獸型改名招式另有對照', 'v6_mob.js MOBATK6、MSKTYPE6、MSKARCH6、MSKLEG6'],
    ['怪物傷害類型', '判定', 'mobTag6 為純查表；物理招只能是斬／打／刺／中性，魔法招只能是炎／霜／雷／聖／暗／中性；每次傷害一個類型；中性不吃減傷；戰鬥訊息標示〔類型〕，圖鑑與怪物情報顯示攻擊類型', 'v6_mob.js mobTag6、foeHit6'],
    ['聖錘精通', 'J12S14', '明確技能清單：聖錘擊、裁決錘、庇護打擊、地震錘、橫錘、治療擊、破甲錘、反擊錘、重裁決（皆為物理戰錘打擊，+6%）；聖盾術不適用', 'v7_core.js'],
    ['怪物效果', '骨盾 M088', '吸收怪物最大 HP 的 8%；持續 2 次自身行動；重複施放只補滿不疊加', 'v6_mob.js mobSelfSt6'],
    ['怪物效果', '獵印（對玩家）', '被標記玩家受到標記來源的直接傷害 +10%；持續 2 次玩家行動；不疊加；其他怪物與持續傷害不適用', 'v6_mob.js applyHit6、pMark6'],
    ['怪物效果', '格擋踉蹌', '玩家成功格擋危險招式時，被擋下攻擊的怪物行動條 -10 百分點；每次攻擊最多一次；最低 0', 'index.html rtReact、rtStag'],
    ['自動藥水', '優先級', 'HP<25% 先生命藥水；否則 MP 低於門檻且付不起最便宜的配置技能時先魔力藥水；其餘依設定（生命→魔力）；缺口不到藥水回復量一半不喝（HP<25% 例外）；回復量、共用冷卻、行動消耗不變', 'v7_core.js autoAct'],
    ['裝備系統', '正式數量', '22 種類型 × Lv.1～100 ＝ 2,200 個模板；稀有度 6、詞條 60、套裝 20、神話 8、寶石 10；13,200 種組合批次生成 0 錯誤', 'v6data.js、v6_gear.js'],
    ['裝備系統', '舊版清除', '刪除 10 個空資料表（RZ、SPEC、SETS、CSET、DGCORE、BOSSU、BGEM、MDROP、SUBS、WN）、約 26 個函式（makeGear、rollRar、rollQ、shine、rollSubs、minG、setCounts、dgCore 等及舊版 spoil／vBag／商店／鐵匠畫面）、88 行約 18KB；未知裝備編號不再生成隨機裝備', 'index.html、v6_gear.js、npc8.js'],
    ['裝備系統', '保留的相容功能', 'GEAR 查詢表（唯讀，排行榜／圖鑑／掛機結果顯示名稱用）；rollGear（已轉接新版生成，9 處使用中）；dropTier／tierCap／TLV（仍在現行路徑上被計算）', ''],
    ['裝備系統', '取得來源', '初始裝備、怪物與首領掉落、事件與寶箱、事件商人、掛機、商店、製作皆使用新版 genGear／dropGear6；任務獎勵 give() 不發裝備；無任何來源產出舊格式', ''],
    ['玩家資產', '檢查結果', '正式資料庫 2 個角色共 16 件裝備皆為新版格式，與伺服器物品表一對一相符；信箱、市場、轉移 0 筆；清除前後存檔載入逐位元相同', ''],
], [12, 18, 90, 30])
# ------------------------------------------------------------ V24.1 強化繼承移除
# 舊表（V7.6.4 原檔帶入）的繼承規則列改標「已移除」，官方表不再留互相矛盾的規則
_INH_RULE = '每件裝備獨立養成，強化等級永久附屬於該裝備'
for _n, _col, _key in (('裝備經濟', 0, '繼承'), ('NPC功能明細', 3, '強化繼承'), ('NPC測試案例', 1, '強化繼承')):
    if _n not in wb.sheetnames:
        continue
    for _row in wb[_n].iter_rows(min_row=2):
        if len(_row) > _col and _row[_col].value == _key:
            _row[_col].value = _key + '（V24.1 已移除）'
            for _c in _row[_col + 1:]:
                if _c.value not in (None, ''):
                    _c.value = '已移除'
            _row[_col + 1].value = '已移除：不提供任何強化繼承。' + _INH_RULE
            log.append('更新 %s: %s 標為已移除' % (_n, _key))
new_sheet('V24.1 強化繼承移除', ['項目', '規格', '程式位置'], [
    ['規則', _INH_RULE + '；遊戲不提供任何強化繼承（轉移）功能', ''],
    ['移除：介面', '工坊「繼承」分頁、繼承按鈕、目標／來源選擇清單；加工分組剩 強化、重鑄、精煉', 'v6_gear.js MV.smith'],
    ['移除：程式', 'inhCheck6、ACT.inherit、ACT.smSrc、SMSRC；舊介面狀態停在「繼承」分頁時回到「強化」', 'v6_gear.js'],
    ['移除：伺服器名單', 'AUTH_SROLL、AUTH_GEARACT、AUTH_TOWNECO、AUTH_UIV、冒險中禁止名單、PLAY_SROLL 的 inherit／SMSRC', 'auth10.js、npc8.js、tools/rank_server.py'],
    ['移除：文字', '更新紀錄 v21.7 第①項與標題、v18.0 的「繼承」；V6.RULE 裝備經濟的繼承規則', 'index.html、v6data.js'],
    ['舊請求處理', '舊版客戶端送出 inherit：伺服器重播視為不存在的操作（bad），整批以 409 illegal 拒絕，角色資料、版本、種子不變', 'auth10.js authApply、tools/rank_server.py char_sync'],
    ['不變', '強化、重鑄、精煉、鑲嵌、拆除、分解、交易；強化成功率、倍率、費用、上限 +15；所有既有裝備的強化等級原樣保留，不降級、不轉換、不補償', ''],
], [16, 100, 40])
new_sheet('V23.1.1 收尾修正', ['項目', '規格', '程式位置'], [
    ['自動藥水', 'HP<40% 且符合生命藥水條件 → 先生命藥水；HP≥40% 才允許因 MP 不足（付不起最便宜的配置技能）先魔力藥水；共用冷卻、回復量、自訂設定不變；節省模式不自動喝魔力藥水（設定頁明示）', 'v7_core.js autoAct、supPanel7'],
    ['格擋踉蹌', '成功格擋危險招式 → 該怪物下一次行動條進度 -10 百分點（可暫時為負，最低 -10）；同一攻擊最多一次；不疊加、出手後即消失；基礎行動速度不變', 'index.html rtStag'],
    ['成就 首領的遺物（uniq）', '條件改為：擊敗區域首領並取得其裝備掉落（一般探索的區域首領；不含副本、霧淵、試煉）；成就 ID 與既有紀錄保留', 'index.html ACH、v6_mob.js spoil（S.st.bossgear）'],
    ['裝備來源實測', '大型副本寶箱：新版裝備；迷霧深淵：新版裝備；討伐委託（精英討伐 40%）：新版裝備、最低稀有；NPC 獎勵（懸賞、人物故事）：不發裝備', '測試腳本'],
], [22, 100, 34])
# ------------------------------------------------------------ V24.0 冒險者交易所（市場系統）
# 白名單資料由 WHITELIST.json（伺服器 rank_server.py MK_ITEMS／MK_TYPES／MK_EXCLUDED 的同一份來源）整理後內嵌，執行時不讀外部檔
MK_CAT = {'mat': '素材', 'gem': '寶石', 'use': '消耗品', 'weapon': '武器', 'armor': '防具', 'acc': '飾品'}
MK_WL_ITEMS = [
    ["pot", "治療藥水", "use"], ["pot2", "高級治療藥水", "use"], ["pot3", "特級治療藥水", "use"], ["eth", "魔力藥水", "use"],
    ["eth2", "高級魔力藥水", "use"], ["stone", "強化石", "mat"], ["m_gel", "史萊姆凝膠", "mat"],
    ["m_fang", "黑狼之牙", "mat"], ["m_ore", "魔像礦石", "mat"], ["m_ice", "永凍冰晶", "mat"], ["m_dark", "蝕霧碎片", "mat"],
    ["m_gear", "雷擊齒輪", "mat"], ["m_page", "泡水的檔案頁", "mat"], ["MAT011", "草原礦石", "mat"], ["MAT012", "草原草藥", "mat"],
    ["MAT013", "草原魔晶", "mat"], ["MAT014", "草原獸材", "mat"], ["MAT015", "草原強化石", "mat"], ["MAT021", "森林礦石", "mat"],
    ["MAT022", "森林草藥", "mat"], ["MAT023", "森林魔晶", "mat"], ["MAT024", "森林獸材", "mat"], ["MAT025", "森林強化石", "mat"],
    ["MAT031", "岩石峽谷礦石", "mat"], ["MAT032", "岩石峽谷草藥", "mat"], ["MAT033", "岩石峽谷魔晶", "mat"], ["MAT034", "岩石峽谷獸材", "mat"],
    ["MAT035", "岩石峽谷強化石", "mat"], ["MAT041", "沼澤礦石", "mat"], ["MAT042", "沼澤草藥", "mat"], ["MAT043", "沼澤魔晶", "mat"],
    ["MAT044", "沼澤獸材", "mat"], ["MAT045", "沼澤強化石", "mat"], ["MAT051", "雪山礦石", "mat"], ["MAT052", "雪山草藥", "mat"],
    ["MAT053", "雪山魔晶", "mat"], ["MAT054", "雪山獸材", "mat"], ["MAT055", "雪山強化石", "mat"], ["MAT061", "荒原礦石", "mat"],
    ["MAT062", "荒原草藥", "mat"], ["MAT063", "荒原魔晶", "mat"], ["MAT064", "荒原獸材", "mat"], ["MAT065", "荒原強化石", "mat"],
    ["MAT071", "古代遺跡礦石", "mat"], ["MAT072", "古代遺跡草藥", "mat"], ["MAT073", "古代遺跡魔晶", "mat"], ["MAT074", "古代遺跡獸材", "mat"],
    ["MAT075", "古代遺跡強化石", "mat"], ["MAT081", "龍之山谷礦石", "mat"], ["MAT082", "龍之山谷草藥", "mat"], ["MAT083", "龍之山谷魔晶", "mat"],
    ["MAT084", "龍之山谷獸材", "mat"], ["MAT085", "龍之山谷強化石", "mat"], ["MAT091", "地下裂谷礦石", "mat"], ["MAT092", "地下裂谷草藥", "mat"],
    ["MAT093", "地下裂谷魔晶", "mat"], ["MAT094", "地下裂谷獸材", "mat"], ["MAT095", "地下裂谷強化石", "mat"], ["MAT101", "古城礦石", "mat"],
    ["MAT102", "古城草藥", "mat"], ["MAT103", "古城魔晶", "mat"], ["MAT104", "古城獸材", "mat"], ["MAT105", "古城強化石", "mat"],
    ["IT011", "草原生命藥", "use"], ["IT012", "草原魔力藥", "use"], ["IT013", "草原淨化劑", "use"], ["IT014", "草原守護藥", "use"],
    ["IT021", "森林生命藥", "use"], ["IT022", "森林魔力藥", "use"], ["IT023", "森林淨化劑", "use"], ["IT024", "森林守護藥", "use"],
    ["IT031", "岩石峽谷生命藥", "use"], ["IT032", "岩石峽谷魔力藥", "use"], ["IT033", "岩石峽谷淨化劑", "use"], ["IT034", "岩石峽谷守護藥", "use"],
    ["IT041", "沼澤生命藥", "use"], ["IT042", "沼澤魔力藥", "use"], ["IT043", "沼澤淨化劑", "use"], ["IT044", "沼澤守護藥", "use"],
    ["IT051", "雪山生命藥", "use"], ["IT052", "雪山魔力藥", "use"], ["IT053", "雪山淨化劑", "use"], ["IT054", "雪山守護藥", "use"],
    ["IT061", "荒原生命藥", "use"], ["IT062", "荒原魔力藥", "use"], ["IT063", "荒原淨化劑", "use"], ["IT064", "荒原守護藥", "use"],
    ["IT071", "古代遺跡生命藥", "use"], ["IT072", "古代遺跡魔力藥", "use"], ["IT073", "古代遺跡淨化劑", "use"], ["IT074", "古代遺跡守護藥", "use"],
    ["IT081", "龍之山谷生命藥", "use"], ["IT082", "龍之山谷魔力藥", "use"], ["IT083", "龍之山谷淨化劑", "use"], ["IT084", "龍之山谷守護藥", "use"],
    ["IT091", "地下裂谷生命藥", "use"], ["IT092", "地下裂谷魔力藥", "use"], ["IT093", "地下裂谷淨化劑", "use"], ["IT094", "地下裂谷守護藥", "use"],
    ["IT101", "古城生命藥", "use"], ["IT102", "古城魔力藥", "use"], ["IT103", "古城淨化劑", "use"], ["IT104", "古城守護藥", "use"],
    ["GEM01", "赤晶", "gem"], ["GEM02", "翠晶", "gem"], ["GEM03", "藍晶", "gem"], ["GEM04", "風晶", "gem"],
    ["GEM05", "星晶", "gem"], ["GEM06", "銳晶", "gem"], ["GEM07", "秘晶", "gem"], ["GEM08", "盾晶", "gem"],
    ["GEM09", "靈晶", "gem"], ["GEM10", "生命晶", "gem"], ["ING01", "野菜", "mat"], ["ING02", "生肉", "mat"],
    ["ING03", "香草", "mat"], ["ING04", "河魚", "mat"], ["ING05", "麥穗", "mat"], ["ING06", "野菇", "mat"],
]
MK_WL_GEAR = [
    ["H_HEAVY", "重甲", "head", "armor", "舊頭盔～龍鋼頭盔"], ["B_HEAVY", "重甲", "body", "armor", "舊鎧甲～龍鋼鎧甲"],
    ["F_HEAVY", "重甲", "feet", "armor", "舊戰靴～龍鋼戰靴"], ["H_LIGHT", "輕甲", "head", "armor", "舊皮帽～重製皮帽"],
    ["B_LIGHT", "輕甲", "body", "armor", "舊皮甲～重製皮甲"], ["F_LIGHT", "輕甲", "feet", "armor", "舊皮靴～重製皮靴"],
    ["H_CLOTH", "布甲", "head", "armor", "舊布帽～高級布帽"], ["B_CLOTH", "布甲", "body", "armor", "舊法袍～高級法袍"],
    ["F_CLOTH", "布甲", "feet", "armor", "舊布靴～高級布靴"], ["SWORD", "單手劍", "main／off", "weapon", "舊長劍～龍鋼長劍"],
    ["GREATSWORD", "雙手劍", "main", "weapon", "舊巨劍～龍鋼巨劍"], ["AXE", "巨斧", "main", "weapon", "舊戰斧～龍鋼戰斧"],
    ["DAGGER", "匕首", "main／off", "weapon", "舊匕首～龍鋼匕首"], ["BOW", "長弓", "main", "weapon", "木長弓～精製長弓"],
    ["STAFF", "法杖", "main", "weapon", "木法杖～精製法杖"], ["WAND", "短杖", "main", "weapon", "木短杖～精製短杖"],
    ["BOOK", "咒術書", "off", "weapon", "木魔法書～精製魔法書"], ["HOLY", "聖杖", "main", "weapon", "木聖杖～精製聖杖"],
    ["MACE", "戰錘", "main", "weapon", "舊戰錘～龍鋼戰錘"], ["SHIELD", "盾牌", "off", "weapon", "舊盾牌～龍鋼盾牌"],
    ["NECK", "飾品", "neck", "acc", "銅項鍊～鑽石項鍊"], ["RING", "飾品", "ring", "acc", "銅戒指～鑽石戒指"],
]
MK_WL_EXCLUDED = [
    ["tok", "霧散祭徽章", "活動限定"], ["dust", "星塵", "重鑄貨幣（不屬於可交易分類）"],
    ["MAT016", "草原首領印記", "首領印記（進度／挑戰憑證）"], ["MAT026", "森林首領印記", "首領印記（進度／挑戰憑證）"],
    ["MAT036", "岩石峽谷首領印記", "首領印記（進度／挑戰憑證）"], ["MAT046", "沼澤首領印記", "首領印記（進度／挑戰憑證）"],
    ["MAT056", "雪山首領印記", "首領印記（進度／挑戰憑證）"], ["MAT066", "荒原首領印記", "首領印記（進度／挑戰憑證）"],
    ["MAT076", "古代遺跡首領印記", "首領印記（進度／挑戰憑證）"], ["MAT086", "龍之山谷首領印記", "首領印記（進度／挑戰憑證）"],
    ["MAT096", "地下裂谷首領印記", "首領印記（進度／挑戰憑證）"], ["MAT106", "古城首領印記", "首領印記（進度／挑戰憑證）"],
    ["mark6", "終局印記", "首領印記（進度／挑戰憑證）"],
]


def _mk_fee(t):
    return max(1, -(-t // 100))


def _mk_tax(t):
    return max(1, -(-t * 5 // 100))


new_sheet('V24.0 市場系統', ['項目', '規格（v24.0）', '程式位置'], [
    ['名稱', '冒險者交易所（玩家對玩家的定價寄售市場）', ''],
    ['入口', '城鎮商人 NPC 蜜可 → 新增選項「交易所」；等級不足或功能關閉時顯示原因', 'market24.js（客戶端）、npc8.js'],
    ['開放等級', 'Lv.15（search／sell／buy 檢查；領取與下架不檢查等級，避免資產卡住）', 'rank_server.py MK_LV、mk_gate'],
    ['定價方式', '固定價格（賣家設定單價，沒有競標、沒有議價）；總價＝單價×數量', 'rank_server.py mk_sell'],
    ['購買方式', '整筆購買，不拆單（買家必須買下整張掛單的全部數量）；禁止購買自己的掛單', 'rank_server.py mk_buy'],
    ['上架上限', '每個帳號同時最多 10 張 open 掛單', 'MK_MAX'],
    ['上架期限', '72 小時（只看伺服器時間）；到期自動退回賣家待領取', 'MK_HOURS、market_expire'],
    ['待領取區', '成交所得（金幣）、買到的商品、下架／到期／管理下架退回的商品，一律先進「待領取」，由玩家在城鎮時領取才進入存檔；背包滿時保留不刪除', 'mk_pending 表、mk_claim'],
    ['四個分頁', '購買商品（搜尋／篩選／排序，每頁 20）｜我的上架（open＋最近 7 天關閉）｜待領取｜交易紀錄（最近 100 筆）', 'market24.js'],
    ['可交易物品', '裝備（22 類正式模板，未穿戴／未鎖定／未綁定；v24.1：綁定裝備 bind 一律拒絕上架 bound，包含首次轉職保障裝備）＋白名單物品 %d 種（素材／寶石／消耗品）；其餘一律拒絕，見「可交易物品白名單」' % len(MK_WL_ITEMS), 'MK_TYPES、MK_ITEMS'],
    ['費用', '上架費 1%（上架時扣、不退）＋成交稅 5%（成交時從賣家所得扣）；皆無條件進位、最低 1；見「市場費用及稅率」', 'mk_fee、mk_tax'],
    ['功能開關', 'flags.market（預設關閉）；關閉時 search／sell／buy 回 feature off，但 mine／cancel／pending／claim／log 照常，玩家仍可下架並領回資產', 'flags.json、ECON 路由'],
    ['賣家離線', '賣家離線、冒險中、掛機中，別人仍可購買；所得只寫入待領取，不動賣家存檔', 'mk_buy'],
    ['舊交易所', '舊的 market 表＋信箱寄送流程已移除程式；舊表保留不刪，殘留的 open 掛單在啟動時退回賣家信箱（正式庫為 0 筆）', 'market_legacy_migrate'],
    ['裝備詳情（v24.1）', '掛單詳情顯示：可使用職業、需求等級、部位／主副手限制、是否需要轉職、稀有度與強化等級、詞條、鑲嵌寶石、套裝、神話、綁定狀態（交易所內一律為可交易）、「你現在能否穿戴」與不能穿的原因（職業／等級／尚未轉職）', 'market24.js mkGearHtml、v6_gear.js eqInfo6、eqJobs6'],
    ['未轉職購買專屬裝備（v24.1）', '購買不檢查職業與等級：尚未轉職的玩家可以購買 Lv.30 以上的轉職專屬裝備（巨斧、匕首、短杖、咒術書、戰錘），但完成轉職且等級足夠前不能穿戴；詳情頁在購買前提示「尚未轉職也可以購買，但完成轉職前不能穿戴」', 'market24.js、rank_server.py mk_buy'],
    ['可穿戴篩選（v24.1 確認）', 'search 的 wear 篩選＝類型在自己職業的可用表內（S.adv 優先，其次 S.cls）＋裝備等級 ≤ 自己等級；5 種專屬類型只在轉職後的職業表內，所以未轉職一定不會被篩入；職業表與客戶端 V6.JOBEQ＋MAINALT／OFFALT 逐職業比對一致（13 職業）', 'rank_server.py MK_JOBS、mk_job_types；tests/gear241_test.js'],
    ['綁定裝備（v24.1）', '存檔裝備物件的 bind 欄位為真 → 上架回 409 bound，不扣上架費、不產生掛單；上架選單不列出綁定裝備並顯示有幾件沒有列出', 'rank_server.py mk_sell／gear_take、market24.js mkPickView'],
    ['發布狀態', '功能開關預設關閉；安全驗收與介面驗收通過後才開啟', ''],
], [14, 110, 34])
new_sheet('市場交易規則', ['流程', '步驟', '規則', '失敗回應'], [
    ['上架', '1', '玩家必須在城鎮：沒有進行中的探索／副本／戰鬥（play_runs）、不在掛機（S.idle）、不在劇情；存檔版本 base 必須等於伺服器版本', 'in run／idle／stale（409）'],
    ['上架', '2', '等級 ≥ 15；帶冪等鍵 rid；open 掛單數 < 10', 'level（403）、bad request、too many listings'],
    ['上架', '3', '裝備：指定背包內的 u；必須是正式模板、未穿戴、未鎖定、未綁定。物品：code 在白名單、數量 1～999 且不超過持有數', 'no item、not tradable、equipped、locked、bound、bad qty'],
    ['上架', '4', '單價 1～99,999,999 的整數；總價＝單價×數量，10～999,999,999；金幣必須足夠支付上架費', 'bad price、not enough gold'],
    ['上架', '5', '同一個交易內：扣上架費、把商品移出存檔進入託管（裝備整個物件原樣保存，items.state=market）、建立 open 掛單（期限＝伺服器現在＋72 小時）、寫交易紀錄', '任何一步失敗整筆回滾'],
    ['購買', '1', '買家在城鎮、等級 ≥ 15、版本相符、帶 rid；請求帶掛單 id、看到的總價 total 與掛單版本 ver', 'in run／idle／stale／level'],
    ['購買', '2', '掛單必須仍為 open 且未過期；不是自己的掛單；total 與 ver 必須與伺服器相符', 'sold out、expired、self、price changed（附正確值）'],
    ['購買', '3', '買家金幣 ≥ 總價', 'not enough gold'],
    ['購買', '4', '同一個交易內：掛單 open→sold（只會成功一次）、買家扣總價、商品寫入買家待領取、賣家所得（總價−成交稅）寫入賣家待領取、雙方交易紀錄、通知賣家', '兩人同時購買只有一人成功，另一人 sold out 且不扣款'],
    ['購買', '5', '（v24.1）購買不檢查買家能否穿戴：未轉職或等級不足的玩家可以買下任何裝備（含轉職專屬類型），只是暫時不能穿；綁定裝備不會出現在市場（上架時已拒絕 bound）', ''],
    ['下架', '1', '只能下架自己的 open 掛單；必須在城鎮（不檢查等級；功能關閉時仍可用）', 'no item、sold out、expired、in run／idle'],
    ['下架', '2', '掛單 open→cancel，商品寫入賣家待領取（reason=cancel）；上架費不退。已過期但尚未掃描的掛單照到期處理', ''],
    ['到期', '1', '伺服器時間 ≥ expires 的 open 掛單 → expired，商品寫入賣家待領取（reason=expired）；上架費不退', ''],
    ['到期', '2', '處理時機：伺服器啟動時、背景每分鐘掃描、每日結算、以及 search／mine／buy／cancel 當下即時處理；可重複執行，每張掛單只退回一次', 'market_expire'],
    ['領取', '1', '玩家在城鎮、版本相符、帶 rid；可指定 ids 或 all（不檢查等級；功能關閉時仍可用）', 'in run／idle／stale、no item'],
    ['領取', '2', '金幣直接入帳；裝備進背包（上限 100 件，重新指定 u，其餘欄位原樣）；物品加回數量', ''],
    ['領取', '3', '放不下的項目留在待領取並回報原因（bag full／gold cap）；一件都領不了才回 409 bag full；絕不刪除', 'bag full（附 left）'],
    ['狀態機', 'open', '可被購買、下架、到期、管理下架；託管中', ''],
    ['狀態機', 'open → sold', '購買成功；買家商品列＋賣家金幣列各一筆', '終點狀態'],
    ['狀態機', 'open → cancel', '賣家下架或管理強制下架；賣家商品退回列一筆（reason=cancel／admin）', '終點狀態'],
    ['狀態機', 'open → expired', '到期；賣家商品退回列一筆（reason=expired）', '終點狀態'],
    ['狀態機', '限制', '已關閉的掛單不能改回 open、不能再修改（資料庫觸發器 tg_mkl_closed）；open 掛單不能刪除（tg_mkl_nodel）', ''],
    ['限制', '冒險／副本／戰鬥中', '上架、購買、下架、領取全部拒絕（in run）；搜尋、我的上架、待領取、紀錄可查看', '409 in run'],
    ['限制', '掛機中', '上架、購買、下架、領取全部拒絕（idle）', '409 idle'],
    ['限制', '劇情中', '客戶端按鈕停用並顯示原因（劇情屬於客戶端流程）；伺服器以存檔版本與探索狀態把關', '介面提示'],
    ['限制', '自買', '禁止購買自己帳號的掛單（資料庫另有 buyer<>seller 檢查）', '409 self'],
    ['限制', '賣家狀態', '賣家離線／冒險中／掛機中不影響別人購買；所得只進待領取', ''],
], [10, 16, 110, 44])
new_sheet('可交易物品白名單', ['類型', '代碼', '名稱', '分類', '說明'],
          [['裝備規則', '—', 'S.gear 內的裝備物件', '武器／防具／飾品', '類別 k 屬於下列 22 類；模板 id＝k_三位數等級；等級 1～100；稀有度 0～5；未穿戴、未鎖定（lock）、未綁定（bind）；整個物件原樣託管，買家領取時只重新指定 u']] +
          [['裝備類別', g[0], g[4], MK_CAT[g[3]], '%s；部位 %s' % (g[1], g[2])] for g in MK_WL_GEAR] +
          [['物品', r[0], r[1], MK_CAT[r[2]], '可交易'] for r in MK_WL_ITEMS] +
          [['不可交易', r[0], r[1], '—', r[2]] for r in MK_WL_EXCLUDED] +
          [['不可交易', '—', '任務道具、外觀、稱號、綁定物、活動限定', '—', '不在白名單內'],
           ['不可交易', '—', '任何不在白名單的代碼（含未知代碼）', '—', '伺服器採明確白名單，未列入一律拒絕 not tradable'],
           ['統計', '—', '物品 %d 種（素材 %d、寶石 %d、消耗品 %d）；裝備 %d 類；明確排除 %d 種' % (
               len(MK_WL_ITEMS), sum(r[2] == 'mat' for r in MK_WL_ITEMS), sum(r[2] == 'gem' for r in MK_WL_ITEMS), sum(r[2] == 'use' for r in MK_WL_ITEMS), len(MK_WL_GEAR), len(MK_WL_EXCLUDED)), '—', '來源：rank_server.py MK_ITEMS／MK_TYPES／MK_EXCLUDED']],
          [10, 12, 34, 14, 80])
new_sheet('市場費用及稅率', ['項目', '公式／數值', '說明'], [
    ['總價 total', '單價 unit × 數量 qty', '全部為整數；裝備數量固定 1'],
    ['上架費', 'max(1, ceil(total × 1%))', '上架時從賣家金幣扣除；下架、到期、管理下架都不退'],
    ['成交稅', 'max(1, ceil(total × 5%))', '成交時從賣家所得扣除；買家付的金額就是 total'],
    ['賣家所得', 'total − 成交稅', '寫入賣家待領取，領取時入帳'],
    ['金幣回收', '上架費 ＋ 成交稅', '兩者直接從經濟中消失（不進任何帳號）；管理指令 market-stats 的 recycled'],
    ['單價範圍', '1 ～ 99,999,999', '只接受 JSON 整數；小數、負數、字串、布林、null、NaN、超限一律 bad price'],
    ['數量範圍', '裝備 1；物品 1 ～ 999', '超過持有數回 bad qty'],
    ['總價範圍', '10 ～ 999,999,999', '低於 10 或超過上限回 bad price'],
    ['同時上架', '10 張', '第 11 張回 too many listings'],
    ['期限', '72 小時', '伺服器時間'],
    ['背包上限', '裝備 100 件', '領取時放不下則保留在待領取'],
] + [['試算：總價 %s' % format(t, ','), '上架費 %s｜成交稅 %s｜賣家所得 %s｜賣家淨收入（再扣上架費）%s' % (format(_mk_fee(t), ','), format(_mk_tax(t), ','), format(t - _mk_tax(t), ','), format(t - _mk_tax(t) - _mk_fee(t), ',')),
      '買家支付 %s；回收金幣 %s' % (format(t, ','), format(_mk_fee(t) + _mk_tax(t), ','))] for t in (10, 99, 100, 101, 1999, 1000000)], [18, 70, 70])
new_sheet('市場資料庫及狀態', ['類型', '名稱', '內容'], [
    ['資料表', 'mk_listings', '掛單。id、seller、kind(gear|item)、gid(裝備唯一 ID)、item(裝備完整 JSON 或 {code,n})、code、n、cat、k、r、lv、setid、myth、qty、unit、total、fee、tax、state(open|sold|cancel|expired)、ver、buyer、created、expires、closed、why'],
    ['資料表', 'mk_pending', '待領取。id、acc_id、listing、reason(sold|bought|cancel|expired|admin)、kind(gold|gear|item)、gold、item、gid、code、n、qty、state(new|done)、ts、claimed'],
    ['資料表', 'mk_log', '玩家交易紀錄。id、acc_id、type(list|buy|sell|cancel|expire|claim|admin)、listing、pending、n、qty、unit、total、fee、tax、other、note、ts'],
    ['資料表', 'mk_admin', '管理稽核。id、ts、actor、action(delist|pause|resume|flag)、listing、acc_id、detail'],
    ['沿用', 'items／item_log', '裝備唯一 ID 索引與流向：上架 state=market、進待領取 state=pending、領取後 state=own；每次移動寫 item_log（market_list／market_bought／market_cancel／market_expired／market_admin／market_claim）'],
    ['沿用', 'ledger', '金幣帳本 kind：market_fee（上架費）、market_buy（買家付款）、market_claim（領取金幣）'],
    ['沿用', 'idem', '冪等回應快取：同帳號＋同 API＋同 rid 重送回原結果；同 rid 不同內容回 rid reused'],
    ['保留', 'market／mail', '舊交易所與信箱表保留不刪（舊程式已移除；/api/mail/list|claim 仍在）'],
    ['約束', 'mk_listings CHECK', 'qty 1～999；unit 1～99,999,999；total 10～999,999,999 且 total=unit×qty；fee≥1；1≤tax<total；裝備必有 gid 且 qty=1、物品無 gid；open 才能沒有 closed；sold 才有 buyer；buyer≠seller'],
    ['約束', 'mk_pending CHECK', '金幣列：gold>0 且 reason=sold；商品列：gold=0、qty≥1、reason≠sold；new 沒有 claimed、done 必有 claimed；UNIQUE(listing, acc_id, reason)'],
    ['唯一索引', 'ux_mkl_gid', '同一件裝備（gid）同時只能有一張 open 掛單'],
    ['唯一索引', 'ux_mkp_goods', '每張掛單的商品只能離開託管一次（一筆商品待領取列）'],
    ['唯一索引', 'ux_mkp_gold', '每張掛單只能有一筆賣家所得列'],
    ['唯一索引', 'ux_mkp_gid', '同一件裝備同時只能在一筆未領取列'],
    ['一般索引', 'ix_mkl_open、ix_mkl_seller、ix_mkp_acc、ix_mklog_acc', '到期掃描、我的上架、待領取、交易紀錄查詢'],
    ['觸發器', 'tg_mkl_closed', '已關閉（非 open）的掛單不能再 UPDATE'],
    ['觸發器', 'tg_mkl_nodel', 'open 掛單不能 DELETE'],
    ['觸發器', 'tg_mkp_done', '已領取（done）的待領取列不能再 UPDATE'],
    ['觸發器', 'tg_mkp_nodel', '未領取（new）的待領取列不能 DELETE'],
    ['端點', 'POST /api/market/search', '需要 auth＋market；{cat,q,lvMin,lvMax,r,set,myth,wear,sort,page} → {list,page,pages,total,now}'],
    ['端點', 'POST /api/market/mine', '需要 auth；→ {list,open,max,now}'],
    ['端點', 'POST /api/market/sell', '需要 auth＋market；{kind,u|code,qty,unit,rid,base} → 角色狀態＋{listing,fee}'],
    ['端點', 'POST /api/market/cancel', '需要 auth；{id,rid,base?} → {ok,pending,state}'],
    ['端點', 'POST /api/market/buy', '需要 auth＋market；{id,total,ver,rid,base} → 角色狀態＋{pending}'],
    ['端點', 'POST /api/market/pending', '需要 auth；→ {list}'],
    ['端點', 'POST /api/market/claim', '需要 auth；{ids|all,rid,base} → 角色狀態＋{done,left}'],
    ['端點', 'POST /api/market/log', '需要 auth；→ {list} 最近 100 筆'],
    ['端點', 'GET /api/config', 'flags.market 與 market:{lv,max,hours,listFee,tax,minTotal,maxQty,maxUnit,maxTotal,page,bag}'],
    ['升級', '舊資料庫', '啟動時 CREATE IF NOT EXISTS 新增 mk_* 表／索引／觸發器；既有 chars／accounts／items／ledger／mail 資料列不變；可重複啟動'],
    ['重置', 'db_reset.py', '進度重置時清除 mk_listings／mk_pending／mk_log（隨角色一併清除，避免舊資產回流），保留 mk_admin（管理歷史）；見「重置與遷移規格」'],
], [12, 34, 130])
new_sheet('市場安全及驗證規格', ['分類', '項目', '規格'], [
    ['伺服器權威', '全部判斷在伺服器', '價格、數量、持有、等級、狀態、費用、期限、名稱與分類都由伺服器依正式存檔與白名單推導；客戶端只送意圖（id／數量／單價）'],
    ['伺服器權威', '時間', '到期只用伺服器時間；請求中的任何時間欄位都不讀取'],
    ['伺服器權威', '數字', '只接受 JSON 整數且在範圍內；小數、負數、字串數字、布林、null、NaN／Infinity、超限一律拒絕'],
    ['單一交易', '原子性', '每個請求在同一個資料庫交易內完成（扣款、託管、掛單狀態、待領取、帳本、紀錄）；任何檢查失敗整筆回滾，不會出現只扣款或只給貨'],
    ['單一交易', '狀態轉移', "掛單以 UPDATE … WHERE state='open' 轉移，受影響列數必須為 1；兩人同時購買只有一人成功"],
    ['冪等', 'rid', '資產操作必帶 rid（1～40 字）；同帳號＋同 API＋同內容重送回原結果（replay:true）、不重複扣款／上架／入帳；同 rid 不同內容回 rid reused；只記住成功的結果'],
    ['版本', 'base', '上架／購買／領取必須帶目前角色版本；舊版本回 stale，避免多裝置或舊存檔覆蓋'],
    ['守恆稽核', '掛單', 'open 掛單：託管存在且沒有待領取列；sold：買家商品列＋賣家金幣列（total−tax）各一；cancel／expired：賣家商品退回列一筆且內容與掛單一致'],
    ['守恆稽核', '裝備', '同一個 gid 不會同時出現在兩處（open 掛單／未領取列／玩家持有）；items 索引狀態與掛單、待領取、存檔一致'],
    ['守恆稽核', '金幣', '帳本交易所金流總和 ＝ −(上架費＋成交稅) − 未領取的賣家所得；待領取金幣總額 ＝ Σ(total−tax)；各 kind 分項相符'],
    ['守恆稽核', '執行', 'db_admin.py market-audit：通過結束碼 0；有問題列出 ISSUE 並回非零結束碼'],
    ['限流', '每帳號每 60 秒', 'search／mine／pending／log 各 90 次；sell／cancel 各 30 次；buy／claim 各 40 次；超過回 429 rate；失敗的請求也計數，rid 重送不計數'],
    ['管理指令', 'market-list [狀態] [n]', '列出掛單（open|sold|cancel|expired|all）'],
    ['管理指令', 'market-log [帳號] [n]', '玩家交易紀錄'],
    ['管理指令', 'market-pending [帳號]', '未領取的待領取列'],
    ['管理指令', 'market-stats', '成交量、回收金幣（上架費＋成交稅）、open 數、託管與待領取總量'],
    ['管理指令', 'market-flag [門檻]', '標記異常：高價成交、同一對買賣 24 小時內多次成交、單一帳號 1 小時內高頻成交；只標記並寫稽核，不沒收任何資產'],
    ['管理指令', 'market-delist <id> <原因>', '強制下架：商品退回原賣家待領取（reason=admin）恰好一次；已關閉的掛單拒絕；寫稽核列'],
    ['管理指令', 'market-pause on|off', '切換 flags.market；不動託管與待領取；暫停期間玩家仍可下架與領取'],
    ['管理指令', 'market-audit／market-admin-log', '資產守恆檢查／管理稽核紀錄'],
    ['驗收清單', '功能', '裝備上架→購買→雙方領取；批量素材；裝備全部屬性保存（強化、詞條、孔與寶石、套裝、神話、模板）；賣家離線成交；下架與到期退回；背包滿保留；金幣不足；不可交易物品；穿戴／鎖定拒絕'],
    ['驗收清單', '安全', '兩人同時購買；重複請求與重複領取；斷線重送；交易中重啟伺服器；多裝置／舊存檔覆蓋；冒險中非法交易；賣家冒險中被買走；負數與非法數字；資產守恆'],
    ['驗收清單', '營運', '功能關閉時資產不卡住；舊資料庫升級後資產不變；到期（啟動／背景／即時）只退回一次；管理指令；進度重置涵蓋 mk_* 表'],
    ['測試檔', 'tests/market24_test.py', '伺服器端 70 項（含 v24.1：綁定拒絕、wear 篩選職業＋等級＋轉職、未轉職可買專屬裝備、+12 完整裝備上架→購買→領取逐位元組相同）'],
    ['測試檔', 'tests/market24_admin_test.py', '管理工具、到期、資料庫升級、驗收清單補充 66 項'],
    ['測試檔', 'tools/test_db_reset.py', '進度重置涵蓋 mk_* 表'],
], [12, 28, 130])
# ------------------------------------------------------------ V24.1 職業裝備相容／最低生成等級／掉落池／轉職保障／綁定／養成／既有裝備
_J241 = [   # 職業, 階段, 主手, 副手, 主手替代, 副手替代, 防具
    ['劍士', '基本', '單手劍', '（空）', '雙手劍', '盾牌（主手為單手劍時）', '重甲'],
    ['法師', '基本', '法杖（雙手）', '占用', '', '', '布甲'],
    ['遊俠', '基本', '長弓（雙手）', '占用', '', '', '輕甲'],
    ['神官', '基本', '聖杖（雙手）', '占用', '', '', '布甲'],
    ['騎士', '轉職（劍士）', '單手劍', '盾牌', '', '', '重甲'],
    ['狂戰士', '轉職（劍士）', '巨斧（雙手）', '占用', '雙手劍', '', '重甲'],
    ['雙劍士', '限定職業（未開放創角）', '單手劍', '單手劍', '', '', '輕甲'],
    ['大魔導士', '轉職（法師）', '法杖（雙手）', '占用', '', '', '布甲'],
    ['咒術師', '轉職（法師）', '短杖', '咒術書', '', '', '布甲'],
    ['神射手', '轉職（遊俠）', '長弓（雙手）', '占用', '', '', '輕甲'],
    ['刺客', '轉職（遊俠）', '匕首', '匕首', '', '', '輕甲'],
    ['主教', '轉職（神官）', '聖杖（雙手）', '占用', '', '', '布甲'],
    ['聖殿騎士', '轉職（神官）', '戰錘', '盾牌', '', '', '重甲'],
]
new_sheet('V24.1 職業裝備相容表', ['職業', '階段', '主手', '副手', '主手替代', '副手替代', '防具（頭／身／腳）', '雙手規則', '飾品'],
          [r + ['雙手武器（雙手劍、巨斧、長弓、法杖、聖杖）裝備後副手被占用；換上雙手武器時副手自動卸下回背包' if ('雙手' in r[2] or r[4]) else '主手為單手武器，副手可裝備上列副手類型', '項鍊、戒指（全職業）'] for r in _J241] +
          [['說明', '', '判定來源：V6.JOBEQ＋MAINALT（劍士、狂戰士可用雙手劍）＋OFFALT（劍士可用盾牌）；客戶端 canUseType／canEquip 與伺服器 MK_JOBS（交易所可穿戴篩選）使用同一張表', '', '', '', '', '另需裝備等級 ≤ 角色等級', ''],
           ['說明', '', '裝備詳情（背包與交易所）顯示：可使用職業、需求等級、部位／主副手限制、是否需要轉職、綁定狀態', '', '', '', '', '', 'v6_gear.js eqJobs6、eqAdvOnly6、eqHand6、eqInfo6、jobGearText6']],
          [10, 20, 16, 12, 12, 24, 18, 60, 20])
_T241 = [['H_HEAVY', '重甲 頭'], ['B_HEAVY', '重甲 身'], ['F_HEAVY', '重甲 腳'], ['H_LIGHT', '輕甲 頭'], ['B_LIGHT', '輕甲 身'], ['F_LIGHT', '輕甲 腳'], ['H_CLOTH', '布甲 頭'], ['B_CLOTH', '布甲 身'], ['F_CLOTH', '布甲 腳'],
         ['SWORD', '單手劍'], ['GREATSWORD', '雙手劍'], ['AXE', '巨斧'], ['DAGGER', '匕首'], ['BOW', '長弓'], ['STAFF', '法杖'], ['WAND', '短杖'], ['BOOK', '咒術書'], ['HOLY', '聖杖'], ['MACE', '戰錘'], ['SHIELD', '盾牌'], ['NECK', '項鍊'], ['RING', '戒指']]
_A241 = {'AXE': '狂戰士', 'DAGGER': '刺客', 'WAND': '咒術師', 'BOOK': '咒術師', 'MACE': '聖殿騎士'}
new_sheet('V24.1 裝備最低生成等級', ['類型代碼', '類型', '最低生成等級', '生成等級範圍', '有效模板數', '需要轉職', '可使用職業／說明'],
          [[k, n, 30 if k in _A241 else 1, 'Lv.30～100' if k in _A241 else 'Lv.1～100', 71 if k in _A241 else 100, '需完成轉職' if k in _A241 else '不需要', _A241.get(k, '')] for k, n in _T241] +
          [['合計', '22 類', '', '', sum(71 if k in _A241 else 100 for k, n in _T241), '', '17×100＋5×71＝2055 個有效生成模板'],
           ['不再生成', '5 類 × Lv.1～29', '', '', 145, '', '145 個低等專屬模板不再由任何入口生成；玩家已持有的低等專屬裝備仍是合法物品，見「V24.1 既有玩家裝備相容」'],
           ['程式', '', '', '', '', '', 'v6_gear.js EQMIN6、eqMin6(k)、eqGenOk6(k,lv)'],
           ['圖鑑', '', '', '', '', '', '裝備圖鑑每 10 級一格（Lv.1、11、…、91）；低於最低生成等級的格子（5 類的 Lv.1／11／21）不列入、不算分母，專屬類型各 7 格（Lv.31 起）；Lv.30 的專屬裝備照常取得與使用，但不另設圖鑑格；已登錄的舊紀錄保留在存檔、已取得的成就保留（v6_gear.js dexGear、index.html ACH dexg／dexga）']],
          [14, 12, 14, 16, 12, 14, 110])
new_sheet('V24.1 掉落池', ['分類', '項目', '規則', '程式位置'], [
    ['類型池', '尚未轉職', '任何等級都只從 17 類抽（9 種防具＋單手劍、雙手劍、長弓、法杖、聖杖、盾牌＋項鍊、戒指）；即使角色或裝備等級 ≥ 30 也不會出現 5 種專屬類型', 'v6_gear.js dropPool6'],
    ['類型池', '已完成轉職，最終裝備等級 1～29', '17 類（例如回到低等區域）', 'dropPool6'],
    ['類型池', '已完成轉職，最終裝備等級 30～100', '22 類（加入巨斧、匕首、短杖、咒術書、戰錘）', 'dropPool6'],
    ['抽取順序', '1 掉落判定', '掉落機率與判定次數不變；判定成功就一定產生一件裝備（合法池只影響類型，不會取消掉落、不重抽）', 'dropGear6、rollGear'],
    ['抽取順序', '2 決定最終等級', '先決定裝備等級：一般與精英＝區域／怪物等級 ±2（限制 1～100），首領＝固定等級；等級浮動跨過 30 時以最終等級為準', 'dropGear6、gearLvNow'],
    ['抽取順序', '3 建立合法池並抽類型', '依最終等級與轉職狀態建立類型池，池內每一類等機率，一次亂數抽出', 'pickDrop6'],
    ['抽取順序', '4 稀有度／詞條／套裝／神話', '與 v24.0 完全相同（稀有度表、幸運與掉寶加成、首領 20% 套裝標記、神話效果）', 'rollRar6、genGear'],
    ['不做的事', '職業偏向', '沒有：不依玩家職業提高任何類型的機率', ''],
    ['不做的事', '保底', '沒有：不新增任何保底或補償機制', ''],
    ['不做的事', '機率調整', '掉落率、稀有度機率、詞條數、套裝機率、神話機率全部不變', ''],
    ['生成入口', '一般魔物', '掉落判定成功 → 上述流程（rank N）', 'dropGear6(lv,"N")'],
    ['生成入口', '精英魔物', '同上（rank E）', 'dropGear6(lv,"E")'],
    ['生成入口', '稀有魔物', '同上（稀有魔物機率 60%）', 'dropGear6（GDROP6.RARE）'],
    ['生成入口', '區域首領', '同上（rank B，等級固定不浮動；可帶套裝標記）', 'dropGear6(lv,"B")'],
    ['生成入口', '大型副本（中首領／寶箱／終點首領）', '同上', 'dropGear6、rollGear'],
    ['生成入口', '迷霧深淵', '同上', 'dropGear6、rollGear'],
    ['生成入口', '掛機結算', '同上（等級＝掛機區域等級範圍）', 'rollGear'],
    ['生成入口', '探索事件／詛咒事件', '同上', 'rollGear、dropGear6（EVT／CURSE）'],
    ['生成入口', '寶箱', '同上', 'rollGear、dropGear6（CHEST）'],
    ['生成入口', '事件商人', '同上', 'rollGear'],
    ['生成入口', '任務固定獎勵', '必掉（force），類型仍走合法池', 'dropGear6({force})'],
    ['生成入口', '討伐委託', '同上（精英討伐 40%）', 'dropGear6'],
    ['生成入口', '商店（鐵匠舖買裝備）', '只賣目前職業可用類型、角色等級的模板；模板低於最低生成等級時不販售、不扣錢', 'ACT.buyGear'],
    ['生成入口', '製作', '製作等級＝角色等級；5 種專屬類型在 Lv.29 以下拒絕並提示「Lv.30 起才能製作」，不扣素材與金幣', 'ACT.craft6'],
    ['生成入口', '指定模板發放（管理／補償／腳本）', '模板 ID 不是有效生成模板（含低等專屬模板）→ 回傳 null，不產生任何物品、不替換成其他裝備', 'addGear'],
    ['生成入口', '起始裝備', '創角時依職業發 Lv.1 主手／身體／腳（有副手的職業加副手）；4 個基本職業與雙劍士皆為 17 類內的模板', 'newGame（v6_gear.js）'],
    ['測試', 'tests/gear241_test.js', '固定亂數種子大樣本：未轉職 Lv.1／Lv.29／Lv.30+、已轉職、已轉職回低等區、等級浮動跨 30；必掉次數＝實得件數；所有生成入口', ''],
], [12, 34, 110, 34])
new_sheet('V24.1 首次轉職裝備保障', ['分類', '項目', '規則'], [
    ['目的', '', '完成第一次轉職時，確保角色馬上有新職業能用的裝備，不會因為沒有專屬武器而無法戰鬥'],
    ['判定', '優先使用現有裝備', '先檢查身上與背包內新職業可穿戴（類型相符且等級足夠）的裝備；必要欄位已有可用裝備就不發'],
    ['判定', '只補缺少的必要欄位', '只針對下表的必要欄位，缺哪一格補哪一格；不會整套重發'],
    ['發放內容', '規格', 'Lv.30、精良、強化 +0、依一般規則產生的詞條（精良的詞條數）、沒有套裝與神話'],
    ['發放內容', '綁定', '永久角色綁定（bind）：不能上架交易所、不能以任何方式交易或轉移'],
    ['發放內容', '出售／分解', '出售價 0 G；分解不給任何素材（不能換成金幣或素材）'],
    ['發放內容', '養成', '可以強化、重鑄、精煉、鑲嵌寶石（與一般裝備相同；綁定狀態不會因此解除）'],
    ['發放內容', '次數', '每個角色只發一次（首次轉職）；之後不再補發'],
    ['發放內容', '背包已滿', '放不下的保障裝備進入溢出箱（S.gbox），不會消失'],
    ['發放內容', '雙持職業', '刺客（雙匕首）、雙劍士（雙單手劍）缺兩把時發兩個獨立的裝備實例'],
    ['發放內容', '飾品', '項鍊、戒指不在保障範圍，不發放'],
    ['必要欄位', '騎士', '主手 單手劍；副手 盾牌；防具 重甲'],
    ['必要欄位', '狂戰士', '主手 巨斧（或已有可用的雙手劍則不補）；副手被占用，不補；防具 重甲'],
    ['必要欄位', '大魔導士', '主手 法杖；副手被占用，不補；防具 布甲'],
    ['必要欄位', '咒術師', '主手 短杖；副手 咒術書；防具 布甲'],
    ['必要欄位', '神射手', '主手 長弓；副手被占用，不補；防具 輕甲'],
    ['必要欄位', '刺客', '主手 匕首；副手 匕首（兩個實例）；防具 輕甲'],
    ['必要欄位', '主教', '主手 聖杖；副手被占用，不補；防具 布甲'],
    ['必要欄位', '聖殿騎士', '主手 戰錘；副手 盾牌；防具 重甲（神官原本穿布甲，轉職後原防具不能再穿）'],
    ['必要欄位', '說明', '武器欄位依「V24.1 職業裝備相容表」；防具只保障「身體」與「腳部」兩個部位（與新角色初始裝備一致）；頭部與飾品不在保障範圍、不補發。除聖殿騎士外，轉職前後防具類別相同，原有防具可繼續穿'],
    ['顯示', '轉職確認', '轉職確認畫面顯示新職業可用裝備（jobGearText6）與將卸下的裝備；裝備詳情顯示「綁定狀態：已綁定（不可交易）」'],
], [12, 22, 130])
new_sheet('V24.1 綁定規格', ['分類', '項目', '規格'], [
    ['資料', '欄位', '裝備物件的 bind 欄位（真值＝已綁定）；沒有這個欄位或為假＝可交易。伺服器 items 索引表同步記錄 bind'],
    ['來源', '什麼會綁定', '首次轉職保障裝備在發放時即綁定；一般掉落、製作、商店、任務、交易所取得的裝備不綁定'],
    ['不可解除', '', '強化、重鑄、精煉、鑲嵌、拆寶石、鎖定／解鎖、穿脫、存檔讀檔、交易所流程都不會解除綁定；沒有任何解綁道具或指令'],
    ['交易入口', '交易所上架', '伺服器拒絕（409 bound），不扣上架費、不產生掛單；上架選單不列出綁定裝備'],
    ['交易入口', '其他轉移', '所有把裝備移出存檔的入口都走同一個檢查（gear_take），綁定裝備一律拒絕'],
    ['經濟', '不能換成資源', '綁定的保障裝備出售 0 G、分解不給素材；不會成為免費金幣或素材的來源（鑲上去的寶石拆下時仍歸還）'],
    ['顯示', '裝備詳情', '「綁定狀態：可交易／已綁定（不可交易）」；交易所內的裝備一律顯示可交易'],
    ['測試', '', 'tests/market24_test.py（bind:1 與 bind:true 上架皆回 bound、存檔與金幣不變）；tests/gear241_test.js（顯示文字、上架選單過濾）'],
], [12, 18, 130])
new_sheet('V24.1 裝備養成規則', ['項目', '規則'], [
    ['原則', '每一件裝備各自獨立養成；強化等級、詞條、寶石都屬於那一件裝備本身'],
    ['保留的功能', '強化、重鑄、精煉、鑲嵌寶石、拆下寶石、分解、出售、交易（交易所）'],
    ['強化繼承', '沒有。任何形式的強化繼承／轉移（把一件裝備的強化等級、詞條或寶石搬到另一件）都不存在；換新裝備需要重新強化'],
    ['交易後', '強化等級、詞條、寶石、套裝、神話隨裝備一起轉移，除 u（背包編號）外完全相同'],
    ['綁定裝備', '可以強化、重鑄、精煉、鑲嵌；不能交易；保障裝備出售 0 G、分解無素材'],
], [16, 130])
new_sheet('V24.1 既有玩家裝備相容', ['分類', '項目', '規則', '程式位置'], [
    ['原則', '生成規則與讀取規則分開', '最低生成等級只限制「新生成」；讀取、顯示、穿戴、出售、分解、交易一律認得全部 22 類 × Lv.1～100 的正式模板（2200 個）', 'eqGenOk6（生成）｜tplOf、GEAR、gfix（讀取）'],
    ['既有低等專屬裝備', '保留', '玩家已持有的 Lv.1～29 巨斧／匕首／短杖／咒術書／戰錘完整保留：不刪除、不轉換、不降級，強化等級、詞條、寶石都不變', ''],
    ['既有低等專屬裝備', '顯示', '名稱、圖示、詳情、比較照常；不會顯示為「未知裝備」', 'gearName、MV.gear'],
    ['既有低等專屬裝備', '穿戴', '職業相符且等級足夠即可穿戴（例如刺客可裝備 Lv.12 匕首）', 'canEquip'],
    ['既有低等專屬裝備', '出售／分解', '照一般價格與素材結算（寶石歸還）', 'gearSell、dismantle'],
    ['既有低等專屬裝備', '交易', '可以上架與購買；伺服器接受全部正式模板', 'rank_server.py MK_TYPES'],
    ['圖鑑', '舊紀錄', '已登錄的低等專屬格子留在存檔（S.dex.g／S.dex.gr 不刪除），只是不再列在圖鑑清單、不算分母；已取得的圖鑑成就保留', 'dexGear'],
    ['測試', '', 'tests/gear241_test.js：DAGGER Lv.12 +5（詞條＋寶石）顯示、刺客裝備主副手、出售、分解；缺少類型欄位的舊物件也能辨識', ''],
], [18, 22, 110, 40])
new_sheet('V24.1.1 開放前收尾', ['項目', '規格／結果', '程式位置'], [
    ['圖鑑', '圖鑑格子涵蓋 10 級（l～l+9）；進階專屬 5 類保留「21～30」那格，Lv.30 入手即計入；Lv.1～20 的格子不列入收集目標；既有紀錄與成就保留', 'v6_gear.js dexGear'],
    ['裝備永久追蹤', '永久追蹤識別 gid（items 表）＝帳號＋首次取得時的背包編號，交易後跟著裝備走（背包編號 u 可變，gid 不變）。持有範圍＝背包＋待領箱（溢出箱）＋倉庫；在三者之間搬移、強化、重鑄、精煉、鑲嵌都不改 gid。狀態 own→market→pending→own；消耗為 gone', 'rank_server.py gear_of、item_own、items_sync'],
    ['裝備永久追蹤', '啟動時一次性修復（可重複執行）：待領箱／倉庫中沒有 own 紀錄的裝備接回原紀錄或補建；稽核改為比對 背包＋待領箱＋倉庫', 'rank_server.py items_repair、market_audit'],
    ['伺服器錯誤紀錄', 'server_errors.log：時間、操作類型、帳號 id、請求 ID、錯誤類型、訊息（遮蔽 token／password／key 等）、精簡堆疊；不記錄請求內容與憑證；超過 1MB 輪替、只留一份舊檔；資產操作仍整筆回滾，客戶端只顯示一般錯誤', 'rank_server.py srv_err_log、run_econ'],
    ['市場暫停', 'flags.market=false 時：搜尋、上架、購買拒絕（feature off）；我的上架、下架、待領取、領取、交易紀錄照常；到期掃描照常把商品退回賣家待領取；託管與待領取資料不變；恢復後照常交易', 'rank_server.py ECON 旗標'],
    ['多裝置', '沿用現有登入接管：新裝置登入後，舊裝置的憑證與存檔版本失效，市場資產操作一律拒絕', 'rank_server.py auth、char_mutate'],
    ['星塵', '維持不可交易', 'MK_ITEMS'],
    ['白名單核對', 'v24.2 起 119 項＝消耗品 45、素材 64、寶石 10（GEM01～GEM10）。舊制寶石 5 種（紅玉、藍玉、翠玉、黃玉、月石）已全面移除', 'MK_ITEMS、ITEMS'],
    ['轉職保障', '防具只保障身體與腳部（正式採用）；頭部與飾品不補發', 'v6_gear.js advNeed6'],
    ['開放方式', '市場預設關閉，由管理員在伺服器電腦手動開啟：python db_admin.py market-pause off', 'tools/db_admin.py'],
], [18, 100, 36])
new_sheet('V24.2 成長節奏', ['分類', '項目', '規格', '程式位置'], [
    ['怪物經驗倍率', '普通', '×1（不變）', 'v6_mob.js spoil'],
    ['怪物經驗倍率', '精英', '×4 → ×2', 'v6_mob.js spoil'],
    ['怪物經驗倍率', '區域首領・首次擊殺', '×12（不變）。以角色存檔的區域通關紀錄 S.cleared[區域] 判定，由伺服器重播結算，每區每角色一次；既有已通關的區域不會重新取得首殺', 'v6_mob.js spoil firstB'],
    ['怪物經驗倍率', '區域首領・重複擊殺', '×12 → ×3', 'v6_mob.js spoil'],
    ['怪物經驗倍率', '其他首領類', '中途強敵、區域領主、大型副本首領、迷霧深淵首領、試煉：一律 ×3（不適用首殺 ×12）；召喚物不給經驗；稀有怪依其本身階級', 'v6_mob.js spoil'],
    ['怪物經驗倍率', '不變的部分', '金幣倍率（精英 ×4、首領 ×12）、裝備掉落率、怪物 HP／攻擊／防禦', ''],
    ['區域經驗衰減', '倍率', '以區域最高建議等級 H 為準：玩家等級 ≤H 100%、H+1 80%、H+2 60%、H+3 40%、H+4 20%、H+5 以上 10%；與怪物等級差衰減取較低者，不相乘', 'index.html regPen6'],
    ['區域經驗衰減', '適用', '區域怪物戰鬥（含多怪戰每隻）、探索完成經驗、可重複討伐委託經驗、背景掛機經驗', 'spoil、v7_map.js、q6Rw、idleCalc'],
    ['區域經驗衰減', '不適用', '一次性主線／支線／NPC 任務與一次性委託（維持原獎勵）；大型副本（依玩家等級與該區上限較低者＋難度 ×0.5／0.6／0.8）；迷霧深淵（依樓層怪物等級，最多玩家等級 +3）', ''],
    ['區域經驗衰減', '限制', '不設區域硬性等級上限', ''],
    ['舊制寶石', '移除', '紅玉、藍玉、翠玉、黃玉、月石：道具定義、事件／任務／每週任務／活動商店來源全部移除；市場白名單 124 → 119；正式寶石只保留 GEM01～GEM10', 'index.html、rank_server.py MK_ITEMS'],
    ['舊制寶石', '清理', '伺服器啟動時一次性清理（可重複執行）：背包、倉庫中的舊制寶石刪除；鑲嵌在裝備上的只清孔位、保留裝備；不兌換、不補償；每角色移除數量寫入 mk_admin（oldgem-purge）。客戶端與伺服器載入存檔時同樣清除，舊存檔與未結算冒險不會再產生', 'rank_server.py oldgem_purge、index.html oldGemPurge6'],
    ['玩家保護', '', '不降等、不扣經驗、不重置任務與首領紀錄、不回收獎勵', ''],
    ['後期升級曲線', '狀態', '尚未生效：v24.2 保留現行 NEEDV2。候選曲線保留於「待定案 後期升級曲線」分頁，待玩家實際達到 Lv.30～40 後以實際探索時間與經驗收益重新校準', ''],
], [14, 20, 96, 30])
_ND = [0, 80, 150, 250, 380, 560, 770, 1020, 1320, 1670, 2060, 2710, 3470, 4360, 5370, 6520, 7810, 9250, 10840, 12590, 14510, 16600, 18870, 21320, 23960, 26800, 29840, 33080, 36530, 40210, 44100, 48370, 52890, 57660, 62690, 67990, 73550, 79390, 85510, 91920, 98610, 105600, 112890, 120490, 128390, 136610, 145150, 154010, 163200, 172730, 182600, 188640, 194760, 200960, 207220, 213580, 220010, 226510, 233080, 239740, 246450, 253260, 260120, 267070, 274080, 281160, 288310, 295550, 302850, 310210, 317650, 332410, 347600, 363190, 379190, 395600, 412450, 429730, 447440, 465570, 484170, 503190, 522670, 542600, 562990, 583840, 605150, 626950, 649200, 671920, 695150, 718520, 742360, 766710, 791520, 816820, 842620, 868910, 895700, 923000]
_NN = [0, 80, 150, 250, 380, 560, 770, 1020, 1320, 1670, 2060, 2710, 3470, 4360, 5370, 6520, 7810, 9250, 10840, 12590, 14510, 16600, 18870, 21320, 23960, 26800, 29840, 33080, 36530, 40210, 48140, 57240, 67430, 78800, 91420, 105380, 116210, 127820, 140240, 153510, 167640, 182690, 198690, 215680, 233670, 252730, 272160, 292620, 314160, 336820, 360640, 377280, 394390, 411970, 429980, 448520, 463120, 477940, 492960, 508250, 523710, 539440, 555360, 571530, 587900, 604490, 621310, 638390, 655670, 673160, 690890, 724650, 759510, 795390, 832320, 870320, 917700, 966890, 1017930, 1070810, 1125700, 1182500, 1241340, 1302240, 1365250, 1430410, 1530170, 1634550, 1743570, 1857380, 1976210, 2099100, 2227080, 2398710, 2578090, 2765520, 2961210, 3165320, 3378070, 3599700]
_rows = [
    ['【狀態】', '尚未生效（待定案設計）', '', '', 'v24.2 正式版仍使用現行 NEEDV2，本分頁數值不在遊戲中'],
    ['【定案條件】', '', '', '', '玩家實際達到 Lv.30～40 後，以實際每趟探索時間與經驗收益重新校準，確認後才套用'],
    ['【設計】', '', '', '', 'Lv.1～29 不變；Lv.30 起現行需求 × 平滑係數（29:1.0、35:1.55、45:1.85、55:2.1、65:2.15、75:2.2、85:2.45、92:3.0、99:3.9，其間線性），相鄰等級最大增幅 1.20 倍'],
    ['【套用方式】', '', '', '', '沿用既有經驗換算機制（等比例換算當級進度），不降等、不扣經驗'],
    ['【區間合計倍率】', '', '', '', '30～39 ×1.49、40～49 ×1.84、50～59 ×2.07、60～69 ×2.15、70～79 ×2.22、80～89 ×2.51、90～99 ×3.37'],
    ['【累積時間推算・小時】', '', '', '', '目標 Lv30 4／50 12／70 25／90 44／100 60；現行表 3.3／8.0／14.3／23.3／28.0；候選表（每趟 10→15→20 分）3.3／11.2／25.5／46.5／63.5；僅有一位玩家的單一數據點，對每趟時間很敏感'],
] + [[l, _ND[l], _NN[l], round(_NN[l] / _ND[l], 2) if _ND[l] else '', '不變' if _NN[l] == _ND[l] else ''] for l in range(1, min(len(_ND), len(_NN))) if _ND[l]]
new_sheet('待定案 後期升級曲線', ['等級', '現行需求（生效中）', '候選需求（未生效）', '倍率', '備註'], _rows, [22, 20, 20, 8, 110])
new_sheet('V24.3 製作與寶石', ['分類', '項目', '規格', '程式位置'], [
    ['裝備製作', '等級選擇', '可選範圍＝該類裝備最低生成等級（一般 1、進階專屬武器 30）～角色目前等級；預設顯示角色等級；選擇會保留', 'v6_gear.js craftLv6、smCl'],
    ['裝備製作', '依選擇等級決定', '裝備名稱、基礎屬性、礦石區域、獸材區域（皆為 zoneOf(裝備等級)）、金幣（basePrice(等級)×部位係數×0.5）、成品等級', 'craftCost、craft6'],
    ['裝備製作', '不變', '礦石×4、獸材×2；品質機率照一般魔物掉落（普通 60%、精良 28%、稀有 10%、史詩 1.9%、傳說 0.1%）', ''],
    ['裝備製作', '介面', '每種素材顯示需要、持有、缺少與來源區域；金幣顯示缺少；快捷鍵：最低、上一區素材、−10、−1、＋1、＋10、目前等級', 'needRow6'],
    ['裝備製作', '伺服器驗證', '類型必須是目前職業可用類型（craftKs6）；等級必須是整數且在可選範圍；必須與伺服器重播畫面上的按鈕一致；進階專屬武器 Lv.30 起且須已轉職', 'craft6、authGateOk'],
    ['寶石製作', '素材區域選擇', '可選已解鎖區域（areaOpen6）；預設＝素材足夠的最高已解鎖區域；顯示各區魔晶／礦石持有數', 'gemZones6、gemZone6、smGz'],
    ['寶石製作', '不變', '魔晶×3、礦石×2；正式寶石 10 種（GEM01～GEM10）；舊制 5 種無法生成', 'gemMake'],
    ['寶石製作', '伺服器驗證', '寶石代號必須在 V6.GEM；區域必須是 0～9 的整數且已解鎖', 'gemMake'],
    ['每週訂單', '區域', '訂單區域＝min(角色等級所在區域, 已解鎖最高區域)；新產生的訂單起生效', 'npc8.js ORD8'],
    ['V24.4 已處理（見 V24.4 分頁）', '寶石素材', '寶石不分區域且售價固定 40 G：開放選區後一律用草原素材最便宜（草原素材賣價合計 55、古城 550）。無 NPC 套利（製作成本＞售價），但高區魔晶少了寶石用途。建議擇一：維持現狀／寶石改分階／配方數量隨區域調整', ''],
    ['V24.4 已處理（見 V24.4 分頁）', '草藥', '來源：探索採集、終局印記兌換；用途只有每週訂單與出售，沒有製作用途', ''],
    ['V24.4 已處理（見 V24.4 分頁）', '首領印記', '來源：區域首領每隻 2 個；用途只有出售（30～300 G），沒有任何消耗', ''],
    ['V24.4 已處理（見 V24.4 分頁）', '蜜可素材／藥品', '依角色等級販售目前區與前一區：等級超前時可買到未解鎖區域素材；較低區域素材買不到', 'npc8.js shop.mat'],
    ['V24.4 已處理（見 V24.4 分頁）', '每日特殊寶石', '售價 220～1660 G（隨等級），自製成本遠低於此', 'special8'],
    ['V24.4 已移除', '舊合成工坊', 'RECIPE（高級藥水、強化石合成）沒有任何入口，建議移除', 'index.html vCraft'],
], [14, 16, 100, 30])
_Z = ['草原', '森林', '岩石峽谷', '沼澤', '雪山', '荒原', '古代遺跡', '龍之山谷', '地下裂谷', '古城']
new_sheet('V24.3 素材來源消耗', ['素材', '區域', '賣價（草原→古城）', '取得來源', '消耗用途', '核對'], [
    ['礦石', '10 區各 1 種', '5→50', '探索採集（礦石／草藥各半）、蜜可素材區（賣價×3）', '裝備製作×4（依裝備等級的區域）、寶石製作×2（可選區域）、每週訂單', '正常；低區礦石可用於低等裝備與寶石'],
    ['草藥', '10 區各 1 種', '10→100', '探索採集、終局印記兌換（古城草藥×5）、蜜可素材區', '每週訂單（隨機）、出售', '用途不足（待定案）'],
    ['魔晶', '10 區各 1 種', '15→150', '魔物掉落（普通 12%、精英 60%、首領 1～2）、分解傳說以上裝備、稀有怪懸賞、蜜可素材區', '重鑄×2、精煉×3（依裝備等級的區域）、寶石製作×3（可選區域）、每週訂單', '正常；高區魔晶仍有重鑄／精煉用途'],
    ['獸材', '10 區各 1 種', '20→200', '魔物掉落（普通 30%、精英 1～2、首領 2）、討伐懸賞、蜜可素材區', '裝備製作×2、每週訂單', '正常'],
    ['強化石', '10 區各 1 種', '25→250', '分解裝備（1／2／3／5／8／12）、首領懸賞、訂單報酬、每日特殊商品、任務與事件的「強化石」獎勵（依角色等級區域）、蜜可素材區', '強化 +1～+15（每級 2～30 個，依裝備等級的區域；+15 期望約 410 個）', '正常'],
    ['首領印記', '10 區各 1 種', '30→300', '區域首領每隻 2 個', '只有出售', '沒有消耗用途（待定案）'],
    ['料理食材', '6 種（不分區）', '8～10', '戰鬥掉落（普通 6%、精英 12%、首領 25%）、蜜可素材區（賣價×3）', '料理×2＋角色等級×4 G', '正常'],
    ['終局印記', '不分區', '0', '滿級後溢出的經驗', '兌換古城草藥×5 或古城強化石×2', '正常'],
    ['星塵', '舊制', '—', '取得時自動換成所在區域魔晶', '—', '維持不可交易'],
    ['套利核對', '', '', '商店買入＝賣價×3、訂單收購＝賣價×1.5、裝備製作成本（金幣＋素材）高於成品期望賣價與分解所得、寶石製作成本高於寶石賣價 40 G', '', '未發現無限循環套利'],
], [12, 14, 16, 60, 60, 30])
import json as _json244
for _t in _json244.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'v244_tables.json'), encoding='utf8')):
    _n = _t['cols']
    new_sheet(_t['name'], ['V24.4（2026-11-30）'] + [''] * (_n - 1), [r + [''] * (_n - len(r)) for r in _t['rows']], [28] + [18] * (_n - 1))
# v24.5 正式規格與精確期望核算；重產正式表時不得遺失本次規格。
for _t in json.load(open(os.path.join(HERE, 'v245_tables.json'), encoding='utf8')):
    _n = _t['cols']
    new_sheet(_t['name'], ['V24.5（2026-11-30）'] + [''] * (_n - 1), [r + [''] * (_n - len(r)) for r in _t['rows']], [26] + [22] * (_n - 1))
fx_ = _spec('fx_audio')
if fx_:
    P = fx_['presentation']
    new_sheet('戰鬥演出規格', ['項目', '規格'], [[k, json.dumps(v, ensure_ascii=False) if not isinstance(v, str) else v] for k, v in P.items()] +
              [['限制', '；'.join(fx_['constraints'])]], [16, 100])
    new_sheet('武器與流派演出', ['類型', '鍵', '規格'], [['武器', k, json.dumps(v, ensure_ascii=False)] for k, v in fx_['weapons'].items()] +
              [['流派', k, json.dumps(v, ensure_ascii=False)] for k, v in fx_['schools'].items()] +
              [['魔物族', k, json.dumps(v, ensure_ascii=False)] for k, v in fx_['monster_families'].items()], [8, 12, 100])
    new_sheet('技能演出對照', ['技能ID', '職業', '名稱', '主動', '重量', '武器', '屬性', '命中停頓ms', '配方'],
              [[x['id'], x.get('job_n'), x['n'], '是' if x.get('act') else '被動', x.get('weight'), x.get('weapon'), x.get('element'), '-'.join(map(str, x.get('hitstop_ms') or [])), '有' if x.get('recipe') else ''] for x in fx_['skills']])
    new_sheet('音效分層規格', ['項目', '規格'], [[k, json.dumps(v, ensure_ascii=False)] for k, v in fx_['sfx'].items()] + [['峰值檢查', json.dumps(fx_['audio_check'], ensure_ascii=False)]], [16, 100])
    new_sheet('背景音樂規格', ['鍵', '曲名', 'BPM', '調式', '小節', '循環', '第二階段', '樂器'],
              [[b['key'], b.get('title'), b.get('bpm'), b.get('mode'), b.get('bars'), '是' if b.get('loop') else '', '是' if b.get('phase2') else '', '、'.join(b.get('instruments') or [])] for b in fx_['bgm']] +
              [['引擎', fx_['bgm_engine']], ['舊曲', fx_['bgm_old']]])
    new_sheet('聲音與演出設定', ['項目', '規格'], [[k, json.dumps(v, ensure_ascii=False)] for k, v in fx_['settings'].items()], [16, 100])
ws = wb['版本紀錄']
ws.append(['V24.1 職業裝備相容與資訊顯示', '裝備詳情與交易所詳情新增「裝備資訊」（可使用職業、需求等級、部位／主副手、是否需要轉職、綁定狀態）；圖鑑只列目前會生成的模板（5 種專屬類型自 Lv.31 起，舊紀錄與成就保留）；交易所：綁定裝備拒絕上架、未轉職可買不可穿；新增規格表：職業裝備相容表、裝備最低生成等級（2055）、掉落池、首次轉職裝備保障、綁定規格、裝備養成規則（無強化繼承）、既有玩家裝備相容'])
ws.append(['V24.0 市場系統', '冒險者交易所：蜜可新增「交易所」、Lv.15、固定價格整筆購買、同時上架 10 張、72 小時、待領取區、上架費 1%＋成交稅 5%、可交易白名單、功能開關預設關閉；舊交易所與信箱寄送流程移除；規格見「V24.0 市場系統」等 6 張工作表'])
ws.append(['V24.1 強化繼承移除', '移除鐵匠「繼承」分頁與全部強化繼承功能；每件裝備獨立養成，強化等級永久附屬於該裝備；既有裝備強化等級不變；舊請求由伺服器拒絕'])
ws.append(['V24.1.1 開放前收尾', '圖鑑 Lv.30 計入、裝備永久追蹤涵蓋待領箱與倉庫、伺服器錯誤紀錄、市場暫停行為確認'])
ws.append(['V24.4 NPC 與素材經濟', '蜜可製藥（草藥用途）、巴爾德首領裝備製作（首領印記用途）、商店改為已解鎖區域可選、每日特殊寶石固定 100 G、六大 NPC 逐項追蹤與缺陷修正、舊合成工坊移除；寶石定案：10 種共通、魔晶3＋礦石2、任何已解鎖區域素材'])
ws.append(['V24.3 製作等級與寶石素材', '裝備製作可選等級（最低生成等級～角色等級）、寶石製作可選已解鎖區域素材、每週訂單區域不超過已解鎖區域；NPC 功能與素材來源消耗核對'])
ws.append(['V24.2 成長節奏', '精英 ×2、區域首領首殺 ×12／重複 ×3、區域經驗衰減、舊制寶石全面移除；後期升級曲線僅保留於待定案分頁、尚未生效'])
ws.append(['V23.1.1 收尾修正', '自動藥水 40% 門檻、格擋踉蹌改為下一次行動條 -10、成就首領的遺物新條件、四個裝備來源實測'])
ws.append(['V23.1 核心補完', '天賦冷卻分組、套裝 11～20 獨立效果、怪物傷害類型資料、骨盾／獵印／格擋踉蹌、自動藥水優先級、舊版裝備系統清除'])
ws.append(['V23.0 核心完整性修正', '16 個傷害類型詞條、3 個神話與 6 組套裝 4 件效果補齊；狀態重複計算、冷卻卡住、首領寶箱、城鎮領獎鎖定等修正'])
ws.append(['V22.9 完整性審查', '技能 208、天賦 195、詞條 60、套裝 20 批次驗證；修正支線重複領獎、增傷疊加、天賦觸發冷卻等 11 項'])
ws.append(['V22.8 操作體驗', '裝備換上後變化與無法穿戴原因、任務一鍵前往、技能與天賦狀態說明、新手提示可跳過與重看；不改數值'])
ws.append(['V22.7 操作直覺化與副本規則', '首頁目前主線、冒險頁四分頁、副本解鎖改綁主線、副本經驗不超過同區探索、困難／煉獄獎勵改新倍率、惡夢模式關閉、戰敗建議（測試分支，待確認）'])
ws.append(['V22.5 玩法分工', '大型副本不推進主線、經驗降低、每週首通獎勵；冒險頁標示 主線區域／挑戰／刷裝備'])
ws.append(['V22.4 惡夢模式重開', '惡夢模式改為挑戰型：不給經驗、金幣 ×1.2、掉落 +1／+2 個百分點、需先通關該區首領、新增 10 個惡夢征服稱號；v22.3.2 線上戰鬥自動／加速即時回饋'])
ws.append(['V22.2 第二階段公開測試', '2026-11-30 全服進度重置；早期玩家 3 名補償（蒼藍先驅者＋蒼藍誓約限定職業外觀 26 款）；規則修正見「V22.2 生效規則修正」'])
ws.append(['V7.7 帳號紀念系統', '稱號系統擴充（8 分類、帳號永久收藏、伺服器驗證）、蒼藍先驅者、蒼藍誓約限定外觀 26 款（製作中）、進度重置工具 db_reset.py（待確認後執行）'])

# ------------------------------------------------------------ 輸出
try:
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    wb.save(OUT)
except OSError:
    OUT = os.path.join(HERE, 'out', os.path.basename(OUT))
    wb.save(OUT)
print('saved', OUT)
print('\n'.join(log))
chk = openpyxl.load_workbook(OUT, read_only=True)
print('sheets', len(chk.sheetnames), '(V7.6.4:', len(src_wb.sheetnames), ')')
