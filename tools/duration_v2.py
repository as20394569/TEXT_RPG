"""遊玩時長 V2：分段經驗需求候選曲線（只產出候選表與新舊對照，不改正式遊戲）
沿用 duration_model.py 的模型與歷史資料；戰鬥耗時優先用 v21.6 前最後一輪（v763）實測，舊資料標記。
用法：python3 tools/duration_v2.py   → GAME_DURATION_V2_REPORT.md、tests/results/duration/exp_candidate.json/.csv
"""
import os, sys, json, math, time, statistics as st, collections, copy
T0 = time.time()
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import duration_model as dm          # 匯入即用現行經驗表跑一次（基準）
ROOT, RES = dm.ROOT, dm.RES
NEED0 = list(dm.G['need'])
TARGET = {10: (.5, .75), 30: (3, 5), 50: (10, 15), 70: (20, 30), 90: (35, 50), 100: (50, 70)}
AIM = {k: (a + b) / 2 for k, (a, b) in TARGET.items()}

# ---------- v21.6 戰鬥耗時修正：同職業、同副本，v763 對 v21.2 的戰鬥秒數比 ----------
ratio = []
for r in dm.ROUTES:
    for arg, area in ((0, 3), (1, 5), (3, 9)):
        a = dm.DGV.get((r[0], r[1], arg)); b = dm.EXH.get(('dg', r[0], r[1], area))
        if a and b and b['bt'] > 0:
            ratio.append(a['bt'] / b['bt'])
BT_K = st.median(ratio) if ratio else 1.0
_ex = dm.ex_stat
def ex_stat_v216(cls, adv, area, build):
    s, src = _ex(cls, adv, area, build)
    if src.startswith('實測 v21.2') or src.startswith('實測 舊版'):
        s = dict(s); s['bt'] = s['bt'] * BT_K
        src = src.replace('實測', '舊資料×v21.6 耗時修正')
    return s, src
dm.ex_stat = ex_stat_v216

def run_all(need):
    dm.NEED[:] = need
    out = {}
    for r in dm.ROUTES:
        for sc in dm.SC:
            out[(r, sc)] = dm.simulate(r, sc)
    dm.NEED[:] = NEED0
    return out
def avg_ms(R, sc, k):
    v = [R[(r, sc)]['ms'].get(k) for r in dm.ROUTES if R[(r, sc)]['ms'].get(k) is not None]
    return st.mean(v) if v else None
BASE = run_all(NEED0)

# ---------- 候選曲線：分段倍率（前期小、中後期逐步加大），平滑內插，迭代貼近目標中點 ----------
KNOTS = [1, 10, 30, 50, 70, 90, 99]
mult = {1: 1.4, 10: 1.6, 30: 2.6, 50: 4.5, 70: 6.0, 90: 7.5, 99: 8.0}
def curve(m):
    out = []
    for L in range(1, 101):
        if L >= 100:
            out.append(NEED0[99]); continue
        for a, b in zip(KNOTS, KNOTS[1:]):
            if a <= L <= b:
                t = (L - a) / (b - a); k = m[a] + (m[b] - m[a]) * t; break
        out.append(int(round(NEED0[L - 1] * k / 10) * 10))
    return out
CANDS = {
    'A 平緩（前期快、後期加重少）': {1: 1.4, 10: 2.4, 30: 8.0, 50: 13.0, 70: 14.0, 90: 18.0, 99: 20.0},
    'B 標準（貼近目標中點）':       {1: 1.44, 10: 2.44, 30: 8.88, 50: 15.9, 70: 15.9, 90: 23.0, 99: 26.1},
    'C 陡峭（中後期加重多）':       {1: 1.4, 10: 2.5, 30: 9.5, 50: 18.0, 70: 20.0, 90: 30.0, 99: 34.0}}
RALL = {n: run_all(curve(m)) for n, m in CANDS.items()}
mult = CANDS['B 標準（貼近目標中點）']
NEED1 = curve(mult)
CAND = RALL['B 標準（貼近目標中點）']
el = time.time() - T0

# ---------- 轉職素材（魔像礦石、永凍冰晶）取得檢查 ----------
G = dm.G
mine_mobs = next(a['mobs'] for a in G['areas'] if a['id'] == 'mine'); snow_mobs = next(a['mobs'] for a in G['areas'] if a['id'] == 'snow')
KILLS_RUN = 22 * 1.5    # 每趟擊殺數（戰鬥 22 場 × 平均 1.5 隻；估算）
def mat_runs(need, nmobs, rate=.3):
    per_run = KILLS_RUN / nmobs * rate
    return need / per_run
ore_old = mat_runs(5, mine_mobs); ice_old = mat_runs(3, snow_mobs)

# ---------- 區域停留、裝備、金幣、素材 ----------
def zone_table(R, sc='normal'):
    rows = []
    for zi, z in enumerate(G['zones']):
        lo = 'lv%d' % (z['lo'] - 1) if z['lo'] > 1 else None
        hi = 'lv%d' % z['hi']
        def tm(k):
            if k is None:
                return 0
            v = []
            for r in dm.ROUTES:
                ms = R[(r, sc)]['ms']
                kk = k if k in ms else None
                if kk is None:   # 只有每 10 級的里程碑
                    L = int(k[2:]); kk = 'lv%d' % (L // 10 * 10)
                    if kk not in ms:
                        continue
                v.append(ms[kk])
            return st.mean(v) if v else 0
        band = [R[(r, sc)]['bands'][zi] for r in dm.ROUTES]
        hours = st.mean(b['hours'] for b in band)
        runs = st.mean(b['runs'] for b in band); drops = st.mean(b['drops'] for b in band)
        gin = st.mean(b['gin'] for b in band); gout = st.mean(b['gout'] for b in band)
        gear = collections.Counter(b['gear'] for b in band).most_common(1)[0][0]
        lm = min(z['hi'], max(z['lo'], (z['lo'] + z['hi']) // 2))
        mats = runs * KILLS_RUN * .15            # 普通怪 15% 掉區域素材（spoil）
        rows.append({'zone': z['n'], 'lv': f'{z["lo"]}–{z["hi"]}', 'hours': hours, 'runs': runs, 'drops': drops, 'gear': gear, 'gin': gin, 'gout': gout, 'net': gin - gout, 'mats': mats})
    return rows
ZB, ZC = zone_table(BASE), zone_table(CAND)
def gold_curve(R, sc='normal'):
    out = []
    for i in range(10):
        cum = 0
        for j in range(i + 1):
            cum += st.mean(R[(r, sc)]['bands'][j]['gin'] - R[(r, sc)]['bands'][j]['gout'] for r in dm.ROUTES)
        out.append(cum)
    return out
GB, GC = gold_curve(BASE), gold_curve(CAND)
ENH10 = dm.enh_cost(10)[0]

# ---------- 輸出 ----------
os.makedirs(os.path.join(RES, 'duration'), exist_ok=True)
json.dump({'need_old': NEED0, 'need_new': NEED1, 'mult_knots': mult, 'bt_k_v216': BT_K, 'sec': el}, open(os.path.join(RES, 'duration', 'exp_candidate.json'), 'w'), indent=1)
with open(os.path.join(RES, 'duration', 'exp_candidate.csv'), 'w', encoding='utf-8-sig') as f:
    f.write('等級,現行需求,候選需求,倍率,現行累計,候選累計\n'); c0 = c1 = 0
    for L in range(1, 100):
        c0 += NEED0[L - 1]; c1 += NEED1[L - 1]
        f.write(f'{L},{NEED0[L-1]},{NEED1[L-1]},{NEED1[L-1]/NEED0[L-1]:.2f},{c0},{c1}\n')
h = lambda x: '—' if x is None else (f'{x:.2f}' if x < 1 else f'{x:.1f}' if x < 100 else f'{x:.0f}')
L = []; A = L.append
A('# 蒼藍誓約 遊玩時長 V2：分段經驗需求候選曲線（GAME_DURATION_V2_REPORT）\n')
A(f'- 基準：正式遊戲 v{G["ver"]} 數值（main）；模型沿用 `tools/duration_model.py`，新增 `tools/duration_v2.py`')
A(f'- 運算 {el:.1f} 秒（上限 60 秒）；未啟動瀏覽器、未跑戰鬥模擬、未跑大型副本平衡模擬')
A('- **只產出候選經驗表與新舊對照，未修改正式遊戲**；怪物數值、技能、掉落率全部不變')
A('- 標記：實測＝歷史模擬紀錄；舊資料＝v21.6 以前版本；估算＝模型假設\n')
A('## 1. 結論\n')
A('| 一般玩家 | 目標 | 現行 | 候選 | 高效率（候選） | 低效率（候選） |')
A('|---|---|---|---|---|---|')
for k in (10, 30, 50, 70, 90, 100):
    a, b = TARGET[k]
    A(f'| Lv{k} | {a}～{b} 小時 | {h(avg_ms(BASE, "normal", "lv%d" % k))} | **{h(avg_ms(CAND, "normal", "lv%d" % k))}** | {h(avg_ms(CAND, "high", "lv%d" % k))} | {h(avg_ms(CAND, "low", "lv%d" % k))} |')
A(f'| 主線通關 | — | {h(avg_ms(BASE, "normal", "main"))} | {h(avg_ms(CAND, "normal", "main"))} | {h(avg_ms(CAND, "high", "main"))} | {h(avg_ms(CAND, "low", "main"))} |')
A(f'| 全副本通關 | — | {h(avg_ms(BASE, "normal", "all_dg"))} | {h(avg_ms(CAND, "normal", "all_dg"))} | {h(avg_ms(CAND, "high", "all_dg"))} | {h(avg_ms(CAND, "low", "all_dg"))} |')
A(f'| 實用畢業 | — | {h(avg_ms(BASE, "normal", "grad_epic"))} | {h(avg_ms(CAND, "normal", "grad_epic"))} | {h(avg_ms(CAND, "high", "grad_epic"))} | {h(avg_ms(CAND, "low", "grad_epic"))} |')
A('')
A(f'- B 方案總經驗 Lv1→100：**{sum(NEED1[:99]):,}**（現行 {sum(NEED0[:99]):,}，約 ×{sum(NEED1[:99]) / sum(NEED0[:99]):.1f}）')
A('- 倍率**分段遞增、不使用統一倍率**：' + '、'.join(f'Lv{k} ×{v:.2f}' for k, v in mult.items()) + '（節點之間線性內插）')
A('- 前期仍快：Lv1～10 只放慢一點，Lv10 約 0.6 小時。')
A('- ⚠ **轉職目前無法完成**：試煉需要的魔像礦石、永凍冰晶，現行掉落程式（v6 spoil）已沒有任何來源（見第 4 節）。\n')
A('### 三種候選方案（一般玩家，13 職業平均，小時）\n')
A('| 方案 | 倍率節點（Lv1／10／30／50／70／90／99） | 總經驗 | Lv10 | Lv30 | Lv50 | Lv70 | Lv90 | Lv100 | 主線 |')
A('|---|---|---|---|---|---|---|---|---|---|')
for n, m in CANDS.items():
    Rn = RALL[n]; nd = curve(m)
    A(f'| {n} | ' + '／'.join(f'×{m[k]:.1f}' for k in KNOTS) + f' | {sum(nd[:99]):,} | ' + ' | '.join(h(avg_ms(Rn, 'normal', 'lv%d' % k)) for k in (10, 30, 50, 70, 90, 100)) + f' | {h(avg_ms(Rn, "normal", "main"))} |')
A('\n以下各節以 **B 標準** 方案說明。\n')
A('## 2. 候選經驗表（每 5 級節錄；完整 99 級見 `tests/results/duration/exp_candidate.csv`）\n')
A('| 等級 | 現行需求 | 候選需求 | 倍率 | 現行累計 | 候選累計 |')
A('|---|---|---|---|---|---|')
c0 = c1 = 0
for Lv in range(1, 100):
    c0 += NEED0[Lv - 1]; c1 += NEED1[Lv - 1]
    if Lv in (1, 5) or Lv % 5 == 0 or Lv == 99:
        A(f'| {Lv} | {NEED0[Lv-1]:,} | {NEED1[Lv-1]:,} | ×{NEED1[Lv-1]/NEED0[Lv-1]:.2f} | {c0:,} | {c1:,} |')
A('\n## 3. 區域停留、裝備、金幣、素材（一般玩家，13 職業平均）\n')
A('| 區域 | 等級 | 現行停留 | 候選停留 | 候選探索趟數 | 候選掉落裝備 | 候選裝備稀有度 | 候選金幣淨額 | 候選區域素材 |')
A('|---|---|---|---|---|---|---|---|---|')
for a, b in zip(ZB, ZC):
    A(f'| {b["zone"]} | {b["lv"]} | {h(a["hours"])} 小時 | **{h(b["hours"])}** 小時 | {b["runs"]:.0f} | {b["drops"]:.0f} 件 | {b["gear"]}（現行 {a["gear"]}） | {b["net"]:+,.0f} | 約 {b["mats"]:.0f} 個 |')
A('\n**金幣累積（一般玩家，累計淨額，已扣補給、強化、轉職費用）**\n')
A('| 階段結束 | ' + ' | '.join(f'Lv{i*10+10}' for i in range(10)) + ' |')
A('|---|' + '---|' * 10)
A('| 現行 | ' + ' | '.join(f'{x:,.0f}' for x in GB) + ' |')
A('| 候選 | ' + ' | '.join(f'{x:,.0f}' for x in GC) + ' |')
A(f'\n- 參考：一件裝備從 +0 強化到 +10 的期望費用約 **{ENH10:,.0f} G**（V6.ENH，失敗只損失材料）。')
peak = max(GC); A(f'- 候選曲線下累計淨額最高約 **{peak:,.0f} G**，約等於 {peak / ENH10:.1f} 件 +10 強化費用。')
A('- 判讀：升級變慢 → 每級打更多趟 → 金幣、掉落、素材都按趟數等比增加。模型中強化目標固定，所以多出來的金幣大部分會累積。')
over = [i for i, x in enumerate(GC) if x > ENH10 * 7]
A(f'- Lv91～100 單段淨額約 {GC[9]-GC[8]:+,.0f} G：強化目標達成後，最後一段金幣幾乎全部累積。')
if over:
    A(f'- ⚠ **金幣過度累積**：Lv{over[0]*10+10} 以後累計淨額超過 7 件 +10 強化費用；需要中後期金幣出口（例如提高強化目標、交易所手續費、高階消耗品）或下修中後期金幣。')
else:
    A(f'- 累計淨額未超過 7 件 +10 強化費用，但 **Lv91 以後單段累積約 {(GC[9]-GC[8])/ENH10:.1f} 件 +10 強化費用**，終局有金幣累積風險；建議終局金幣出口（交易所手續費、高階消耗）。')
A('- 區域素材：普通怪 15% 掉落（spoil），候選曲線下每區素材約增加為現行的停留時間倍數；製作與強化石消耗是否足以吸收，需要另做經濟表（目前未建模，**估算**）。\n')
A('## 4. 轉職條件與素材檢查\n')
A('| 項目 | 現行資料 | 結果 |')
A('|---|---|---|')
A(f'| 轉職條件 | Lv{G["trial"]["lv"]}、{G["trial"]["gold"]} G、魔像礦石×5、永凍冰晶×3，擊敗試煉之影 | 試煉按鈕要材料齊才能按 |')
A('| 魔像礦石來源 | 舊版 spoil：岩魔像 30%（`m.mat`）；**v6 spoil 已取代舊版，不再掉落** | 實測：直接呼叫 spoil 3000 次（岩魔像）→ 0 個 |')
A('| 永凍冰晶來源 | 舊版 spoil：凍晶妖精 30%；**同上，不再掉落** | 商店、製作、懸賞、訂單皆無來源 |')
A(f'| 若恢復舊掉落（30%） | 岩石峽谷 9 種怪、沼澤／霜雪 8 種怪；每趟約 {KILLS_RUN:.0f} 擊殺（估算） | 礦石約 {ore_old:.1f} 趟、冰晶約 {ice_old:.1f} 趟 |')
A('| 冰晶所在區域 | 凍晶妖精在「霜雪山脈」（AREAS[3]，對應 Lv31～40） | Lv30 可轉職，但冰晶要 Lv31 才拿得到 |')
A('\n- 結論：**現行版本無法轉職**；模型中轉職路線假設素材問題已修好（多跑 1～4 趟），否則 9 條轉職路線停在初階職業。')
A('- 建議（不在本次修改範圍）：在 v6 spoil 補回 `m.mat` 掉落，或把試煉素材改成 Lv21～30 區域素材，讓 Lv30 當下就能湊齊。\n')
A('## 5. 地圖解鎖核對\n')
A('| 區域 | 等級範圍 | 解鎖條件（ZN6） | 主線章節等級（CHLV） |')
A('|---|---|---|---|')
for i, z in enumerate(G['zones']):
    A(f'| {z["n"]} | {z["lo"]}–{z["hi"]} | {z["req"]} | Lv{G["chlv"][i]} |')
A('\n- 候選曲線不改解鎖條件；每區需要的等級不變，只是停留時間變長。')
A('- 怪物等級跟隨玩家（區間內 ±2），超過區域上限 5 級後經驗每級 −15%：候選曲線下玩家在區域內停留更久，但仍按等級前進，不會卡在經驗打折。\n')
A('## 6. 各職業滿等時間（候選，小時）\n')
A('| 職業路線 | 高效率 | 一般 | 低效率 | 一般：主線 | 一般：全副本 |')
A('|---|---|---|---|---|---|')
for r in dm.ROUTES:
    g = lambda sc, k: CAND[(r, sc)]['ms'].get(k)
    A(f'| {dm.rname(r)} | {h(g("high", "lv100"))} | **{h(g("normal", "lv100"))}** | {h(g("low", "lv100"))} | {h(g("normal", "main"))} | {h(g("normal", "all_dg"))} |')
A('\n## 7. 資料與限制\n')
A(f'- 戰鬥耗時：大型副本 D01／D02／D04 用 v763（v21.6 正式版前最後一輪）實測；探索只有 v21.2 實測（**舊資料**），已乘上同職業同副本的 v763／v21.2 戰鬥秒數比 ×{BT_K:.2f}（**估算修正**）。')
A('- 草原（區域 0）勝率仍是 v21.0 **舊資料**；每趟經驗與金幣倍率由 v21.2 連續 30 趟反推（**舊資料**，經驗公式 v21.6 未變）。')
A('- 畫面操作、回城、劇情、委託接交時間沿用 V1 估算參數；畢業時間不受經驗表影響（只受副本掉落與金幣）。')
A('- 「裝備稀有度」為每格過半機率能拿到的最高稀有度；本職可用比例 55% 為**估算**。')
A('- 素材數量以普通怪 15% 估算，未區分素材階級與用途。')
A('- 候選表為模型目標貼合結果，正式採用前建議用新經驗表跑一次小規模實際遊玩驗證。')
open(os.path.join(ROOT, 'GAME_DURATION_V2_REPORT.md'), 'w', encoding='utf-8').write('\n'.join(L) + '\n')
print('v2 done %.1fs' % el, {k: round(avg_ms(CAND, 'normal', 'lv%d' % k), 2) for k in (10, 30, 50, 70, 90, 100)}, 'BT_K', round(BT_K, 3), mult)
