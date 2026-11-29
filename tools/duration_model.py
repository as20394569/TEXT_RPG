"""完整遊玩時長數值模型（輕量，不啟動瀏覽器、不跑戰鬥模擬）
輸入：
  tests/results/duration/game_data.json   由 tools/duration_extract.js 從正式遊戲程式讀出的數值表
  tests/results/**.jsonl.gz               歷史模擬紀錄（戰鬥耗時、場數、勝率、經驗、金幣、補給花費）
輸出：tests/results/duration/model.json、duration_bands.csv（報告由 --report 產生 GAME_DURATION_REPORT.md）
用法：python3 tools/duration_model.py [--report]
"""
import gzip, json, glob, os, sys, time, math, statistics as st, collections
T0 = time.time()
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, 'tests', 'results')
G = json.load(open(os.path.join(RES, 'duration', 'game_data.json'), encoding='utf-8'))
NEED, EB, MG = G['need'], G['expBase'], G['mobGold']
ZONES = G['zones']; CHLV = G['chlv']
ROUTES = [('swordsman', ''), ('mage', ''), ('ranger', ''), ('cleric', ''),
          ('swordsman', 'knight'), ('swordsman', 'berserker'), ('swordsman', 'dual'),
          ('mage', 'archmage'), ('mage', 'warlock'), ('ranger', 'sniper'), ('ranger', 'assassin'),
          ('cleric', 'bishop'), ('cleric', 'templar')]
JN = {'swordsman': '劍士', 'mage': '法師', 'ranger': '遊俠', 'cleric': '神官', 'knight': '騎士', 'berserker': '狂戰士', 'dual': '雙劍士（隱藏）',
      'archmage': '大魔導士', 'warlock': '咒術師', 'sniper': '神射手', 'assassin': '刺客', 'bishop': '主教', 'templar': '聖殿騎士'}
def rname(r):
    return JN[r[1]] if r[1] else JN[r[0]] + '（不轉職）'

# ---------------- 歷史資料 ----------------
def load(pattern):
    out = []
    for f in sorted(glob.glob(os.path.join(RES, pattern))):
        try:
            for line in gzip.open(f, 'rt', encoding='utf-8'):
                out.append(json.loads(line))
        except Exception:
            pass
    return out
SRC = {}
# 1) 探索（ex）：v21.2 續航測試 sustain/full（現行版，30 趟連續，含經驗、金幣、補給）
SUS = [r for r in load('sustain/full_*.jsonl.gz') if r.get('tag') == '現行']
# 2) 探索勝率／耗時補充（較舊版本，草原等區域）：balance/main
BAL = [r for r in load('balance/main_*.jsonl.gz') if r.get('tag') == 'orig']
# 3) 大型副本：v763（v21.6 正式版本前最後一輪）＋ sustain dg（D03）
V763 = load('v763/base_*.jsonl.gz')
GRASS = load('sustain/grass2_*.jsonl.gz')

def agg(recs, key):
    d = collections.defaultdict(list)
    for r in recs:
        for z in r.get('res') or []:
            if isinstance(z, dict):
                d[key(r)].append((r, z))
    return d
def summarize(rows):
    win = sum(z['res'] == 'WIN' for _, z in rows) / len(rows)
    bt = st.mean(z['bt'] for _, z in rows); nb = st.mean(z['nb'] for _, z in rows)
    ge = [z['goldEarn'] for _, z in rows if 'goldEarn' in z]
    sp = [z.get('spentRest', 0) + z.get('spentPot', 0) for _, z in rows if 'spentRest' in z]
    return {'n': len(rows), 'win': win, 'bt': bt, 'nb': nb, 'gold': st.mean(ge) if ge else None, 'spend': st.mean(sp) if sp else None}
EXH = {k: summarize(v) for k, v in agg(SUS, lambda r: (r['kind'], r['cls'], r['adv'], r['area'])).items()}
EXB = {k: summarize(v) for k, v in agg(BAL, lambda r: (r['kind'], r['cls'], r['adv'], r['area'], r['build'])).items()}
DGV = {k: summarize(v) for k, v in agg(V763, lambda r: (r['cls'], r['adv'], r['arg'])).items()}

# 經驗校正：連續 30 趟的等級變化 → 每趟經驗；k＝每趟經驗 ÷ 該等級基準經驗（≒「每趟等值普通怪擊殺數」）
def exp_between(a, b):
    return sum(NEED[l - 1] for l in range(a, b))
KX = collections.defaultdict(list); KG = collections.defaultdict(list); KS = collections.defaultdict(list)
def zone_of(lv):
    i = 0
    for k, z in enumerate(ZONES):
        if lv >= z['lo']:
            i = k
    return i
def mob_lv(L, area):
    z = ZONES[area]; return max(z['lo'], min(z['hi'], L))
def pen(L, lm):
    d = L - lm - 5; return max(.2, 1 - d * .15) if d > 0 else 1
for r in SUS + GRASS:
    if r.get('kind') != 'ex' or not r.get('chain', True):
        continue
    res = [z for z in r.get('res') or [] if isinstance(z, dict) and 'lv' in z]
    if len(res) < 5:
        continue
    a = r['area']; lv0 = r['lv']; lv1 = res[-1]['lv']
    e = exp_between(lv0, lv1)
    if lv1 > lv0 and lv0 < 100:
        avg = (lv0 + lv1) / 2; lm = mob_lv(round(avg), a)
        KX[a].append(e / len(res) / (EB[lm - 1] * pen(round(avg), lm)))
    for z, prev in zip(res, [lv0] + [x['lv'] for x in res[:-1]]):
        lm = mob_lv(prev, a)
        if 'goldEarn' in z:
            KG[a].append(z['goldEarn'] / MG[lm - 1])
        if 'spentRest' in z:
            KS[a].append((z.get('spentRest', 0) + z.get('spentPot', 0)) / max(1, prev))
def med(x, d=None):
    return st.median(x) if x else d
K_EXP = {a: med(KX[a]) for a in range(10)}
K_GOLD = {a: med(KG[a]) for a in range(10)}
K_SPEND = {a: (st.mean(KS[a]) if KS[a] else None) for a in range(10)}   # 補給多數趟為 0，用平均
SRC['k_exp'] = {a: ('實測' if KX[a] else '估算（鄰近區域內插）') for a in range(10)}
# 缺值：用鄰近區域補（標記估算）
def fill(D):
    ks = [a for a in range(10) if D[a] is not None]
    for a in range(10):
        if D[a] is None:
            near = min(ks, key=lambda k: abs(k - a)); D[a] = D[near]
fill(K_EXP); fill(K_GOLD); fill(K_SPEND)

def ex_stat(cls, adv, area, build):
    """探索：優先 v21.2 續航（現行版、該職業、該區域），否則 balance（舊版）；回傳 (統計, 來源)"""
    s = EXH.get(('ex', cls, adv, area))
    if s:
        return s, '實測 v21.2'
    s = EXB.get(('ex', cls, adv, area, build)) or EXB.get(('ex', cls, adv, area, 'auto'))
    if s:
        return s, '實測 舊版'
    base = EXH.get(('ex', cls, '', area)) or EXB.get(('ex', cls, '', area, 'auto'))
    if base:
        return base, '估算（以初階職業代替）'
    near = [k for k in EXH if k[0] == 'ex' and k[1] == cls and k[2] == adv]
    if near:
        k = min(near, key=lambda k: abs(k[3] - area)); return EXH[k], '估算（鄰近區域）'
    return {'win': .9, 'bt': 300, 'nb': 20, 'gold': None, 'spend': None}, '估算（預設）'
DGMAP = {0: ('D01', 30, 3), 1: ('D02', 50, 5), 2: ('D03', 80, 8), 3: ('D04', 100, 9)}
def dg_stat(cls, adv, arg):
    s = DGV.get((cls, adv, arg))
    if s:
        return s, '實測 v763'
    area = DGMAP[arg][2]
    s = EXH.get(('dg', cls, adv, area))
    if s:
        return s, '實測 v21.2'
    s = EXB.get(('dg', cls, adv, area, 'opt')) or EXB.get(('dg', cls, adv, area, 'auto'))
    if s:
        return s, '實測 舊版'
    base = DGV.get((cls, '', arg)) or EXH.get(('dg', cls, '', area))
    if base:
        return base, '估算（以初階職業代替）'
    return {'win': .8, 'bt': 900, 'nb': 22, 'gold': None, 'spend': None}, '估算（預設）'

# ---------------- 情境 ----------------
SC = {
    'high':   {'n': '高效率', 'spd': 3, 'ovB': 1.5, 'ovN': 2, 'ovRun': 8, 'town': 15, 'build': 'opt', 'quest': 1.0, 'lag': 0, 'idle': 1.00, 'failK': .6, 'enh': (7, 10), 'trial_extra': 1},
    'normal': {'n': '一般',   'spd': 2, 'ovB': 3.0, 'ovN': 5, 'ovRun': 15, 'town': 40, 'build': 'opt', 'quest': .5, 'lag': 1, 'idle': 1.15, 'failK': 1.0, 'enh': (5, 8), 'trial_extra': 2},
    'low':    {'n': '低效率', 'spd': 1, 'ovB': 5.0, 'ovN': 9, 'ovRun': 25, 'town': 90, 'build': 'auto', 'quest': 0, 'lag': 3, 'idle': 1.35, 'failK': 1.6, 'enh': (3, 6), 'trial_extra': 4},
}
SLOWMO = 1.08          # 擊殺慢動作、命中停頓等畫面時間（估算）
STORY_SEC = 150        # 每章劇情（開場、中段、結尾）閱讀時間（估算）
NODES = 8              # 八格探索（V6.FLOW）
DROP = G['drop']; ENH = G['enh']; RAR = [r['n'] for r in G['rar']]
def drops_per_run(nb, boss):
    """每趟裝備掉落：普通 12%、精英 65%、首領 100%（V6.DROP）；八格裡固定 1～2 隻精英（第 5 格、最後一格）"""
    nE = 1 + (0 if boss else 1); nB = 1 if boss else 0; nN = max(0, nb - nE - nB)
    return [(nN * DROP[0]['p'] / 100, DROP[0]['r']), (nE * DROP[1]['p'] / 100, DROP[1]['r']), (nB, DROP[2]['r'])]
def p_rar_at_least(dist, k):
    return sum(dist[k:]) / 100
def enh_cost(to):
    g = sum(ENH[i]['g'] / (ENH[i]['p'] / 100) for i in range(1, to + 1)); m = sum(ENH[i]['mat'] / (ENH[i]['p'] / 100) for i in range(1, to + 1))
    return g, m
USABLE = 0.55          # 掉落裝備中本職可用比例（武器、副手、護甲類型限制；估算）

def simulate(route, sc):
    cls, adv = route; P = SC[sc]
    L, exp, gold, t = 1, 0, 100, 0.0
    bands = [dict(band=i, sec=0, battles=0, runs=0, gin=0, gout=0, drops=0.0, best=[0.0] * 6, stuck=collections.Counter(), src=set()) for i in range(10)]
    milestones = {}; advanced = False; chap_done = set(); dg_done = set(); fails = 0
    srcs = collections.Counter()
    enh_level = 0
    while L < 100 or len(dg_done) < 4:
        b = bands[min(9, (L - 1) // 10)]
        area = zone_of(max(1, L - P['lag']))
        phase_adv = adv if (adv and advanced) else ''
        s, src = ex_stat(cls, phase_adv, area, P['build']); srcs[src] += 1; b['src'].add(src)
        # 轉職：Lv30＋試煉（3000 G、魔像礦石×5、永凍冰晶×3；冰晶產自霜雪山脈 Lv31 起）
        if adv and not advanced and L >= 31:
            extra = P['trial_extra']
            sec = extra * (s['bt'] / P['spd'] * SLOWMO + s['nb'] * P['ovB'] + NODES * P['ovN'] + P['ovRun'] + P['town']) + 180
            t += sec * P['idle']; b['sec'] += sec * P['idle']; b['runs'] += extra; b['battles'] += extra * s['nb'] + 1
            gold -= G['trial']['gold']; b['gout'] += G['trial']['gold']; advanced = True; b['stuck']['轉職試煉材料（永凍冰晶在 Lv31 霜雪山脈）'] += 1
            milestones['advance'] = t; continue
        # 大型副本：等級到了就去首通（D01 Lv30、D02 Lv50、D03 Lv80、D04 Lv100）
        for arg, (did, dlv, dar) in DGMAP.items():
            if arg in dg_done or L < dlv:
                continue
            ds, dsrc = dg_stat(cls, phase_adv, arg); b['src'].add(dsrc)
            p = max(.05, min(1, ds['win'] ** P['failK']))
            run_sec = ds['bt'] / P['spd'] * SLOWMO + ds['nb'] * P['ovB'] + 16 * P['ovN'] + P['ovRun'] + P['town']
            tries = 1 / p
            sec = run_sec * (1 + (tries - 1) * .7) * P['idle']
            t += sec; b['sec'] += sec; b['runs'] += tries; b['battles'] += ds['nb'] * tries
            if p < .7:
                b['stuck'][f'{did} 副本勝率 {p:.0%}'] += 1
            lm = min(100, dlv + 2)
            g = (ds['gold'] or K_GOLD[dar] * MG[lm - 1] * 1.6) * tries
            gold += g; b['gin'] += g
            if L < 100:
                e = K_EXP[dar] * EB[lm - 1] * 1.6 * pen(L, lm)
                exp += e
            for n, dist in drops_per_run(ds['nb'], True):
                b['drops'] += n * tries
                for k in range(6):
                    b['best'][k] += n * tries * p_rar_at_least(dist, k)
            dg_done.add(arg); milestones['dg_' + did] = t
        if L >= 100:
            if len(dg_done) >= 4:
                break
            continue
        # 一趟探索
        lm = mob_lv(L, area)
        p = max(.05, min(1, s['win'] ** P['failK']))
        run_sec = s['bt'] / P['spd'] * SLOWMO + s['nb'] * P['ovB'] + NODES * P['ovN'] + P['ovRun'] + P['town']
        sec = (p * run_sec + (1 - p) * run_sec * .6) * P['idle']
        e = K_EXP[area] * EB[lm - 1] * pen(L, lm) * (p + (1 - p) * .4)
        e += P['quest'] * 5 * EB[lm - 1] * pen(L, lm)              # 可重接的討伐委託（EXP 基準×5；估算每趟交 1 次）
        g = (s['gold'] if s['gold'] and area == zone_of(L) else K_GOLD[area] * MG[lm - 1]) * (p + (1 - p) * .4)
        g += P['quest'] * 5 * MG[lm - 1]
        lose = (1 - p) * min(gold * .05, MG[lm - 1] * 10)
        spend = K_SPEND[area] * L * (1.3 if sc == 'low' else 1.0)
        exp += e; gold += g - lose - spend; t += sec
        b['sec'] += sec; b['runs'] += 1; b['battles'] += s['nb']; b['gin'] += g; b['gout'] += lose + spend
        for n, dist in drops_per_run(s['nb'], False):
            b['drops'] += n
            for k in range(6):
                b['best'][k] += n * p_rar_at_least(dist, k)
        if p < .85:
            b['stuck'][f'{ZONES[area]["n"]} 探索勝率 {p:.0%}'] += 1
        if L >= 41 and area == zone_of(L) and b['runs'] > 3 and b['best'][2] * USABLE / 7 < .7:
            b['stuck']['裝備稀有度落後（升級快、掉落少）'] += 1
        if L > lm + 5:
            b['stuck'][f'超過區域等級，經驗打折（{ZONES[area]["n"]} 上限 Lv{ZONES[area]["hi"]}）'] += 1
        # 升級、主線章節
        while L < 100 and exp >= NEED[L - 1]:
            exp -= NEED[L - 1]; L += 1
            for i in range(9):                                     # 進入下一區（已打倒前一區首領）＝前一章完成；第十章在主線通關時計
                if i not in chap_done and L >= ZONES[i + 1]['lo']:
                    chap_done.add(i); exp += G['ch'][i]['rw']['exp']; gold += G['ch'][i]['rw']['gold']
                    b['gin'] += G['ch'][i]['rw']['gold']; t += STORY_SEC; b['sec'] += STORY_SEC
                    for q in G['sq']:
                        if q['ch'] == i:
                            exp += q['rw'].get('exp', 0) * P['quest'] if P['quest'] else 0
                            gold += q['rw'].get('gold', 0) * (1 if P['quest'] else .5)
            if L % 10 == 0 or L in (31, 91, 100):
                milestones['lv%d' % L] = t
        # 強化：依情境目標，金幣有餘就強化主要裝備（每 10 級換裝後重新強化，估算）
        target = P['enh'][0] if L < 60 else P['enh'][1]
        if enh_level < target:
            c, _ = enh_cost(enh_level + 1)
            cprev, _ = enh_cost(enh_level)
            step_cost = (c - cprev) * 3 * (L / 50 + .2)              # 武器＋2 件防具；費用隨裝備等級（估算）
            if gold > step_cost * 1.5:
                gold -= step_cost; b['gout'] += step_cost; enh_level += 1
            elif gold < step_cost * .3 and L >= 40:
                b['stuck']['金幣不足，強化進度落後'] += 1
        if L % 10 == 0 and enh_level > target - 2:
            enh_level = max(0, enh_level - 2)                     # 換新裝備後重新強化（估算）
        if t > 3e6:
            break
    # 主線通關：Lv91 解鎖第十章，打古城首領（區域 9 勝率）
    s9, _ = ex_stat(cls, adv if advanced else '', 9, P['build'])
    p9 = max(.05, min(1, s9['win'] ** P['failK']))
    milestones['main'] = milestones.get('lv91', milestones.get('lv100', t)) + (2 / p9) * (s9['bt'] / P['spd'] * SLOWMO + s9['nb'] * P['ovB'] + NODES * P['ovN'] + P['ovRun'] + P['town']) * P['idle'] + STORY_SEC
    milestones['all_dg'] = max(milestones.get('dg_' + d, 0) for d in ('D01', 'D02', 'D03', 'D04'))
    # 裝備畢業：Lv100 刷 D04；7 格都拿到指定稀有度（本職可用），再把武器＋防具強化
    ds, d4src = dg_stat(cls, adv if advanced else '', 3)
    p4 = max(.05, min(1, ds['win'] ** P['failK']))
    run4 = (ds['bt'] / P['spd'] * SLOWMO + ds['nb'] * P['ovB'] + 16 * P['ovN'] + P['ovRun'] + P['town']) * P['idle']
    gold_run4 = max((ds['gold'] or 6000) * p4 - (ds['spend'] or 3000), (ds['gold'] or 6000) * p4 * .3)   # 補給花費過高時，假設玩家會調整補給（至少留 30%，估算）
    def grad(rk, plus):
        q = sum(n * p_rar_at_least(dist, rk) for n, dist in drops_per_run(ds['nb'], True)) * p4 * USABLE / 7   # 每趟每格
        exp_runs = 0.0; n = 0
        while n < 200000:
            pn = (1 - (1 - q) ** n) ** 7; exp_runs += 1 - pn; n += 1
            if pn > .9999:
                break
        gneed = enh_cost(plus)[0] * 7                                                # 7 件各強化一次到目標（期望值）
        runs_gold = gneed / max(500, gold_run4)
        return (exp_runs + max(0, runs_gold - exp_runs * .5)) * run4, exp_runs, gneed
    g1, r1, gn1 = grad(3, 10)
    g2, r2, gn2 = grad(4, 12)
    milestones['grad_epic'] = milestones['all_dg'] + g1; milestones['grad_leg'] = milestones['all_dg'] + g2
    out_b = []
    cum = 0
    for b in bands:
        cum += b['sec']; d = b['drops'] or 1e-9
        best = '—'
        # 這一段結束時，每格「至少拿到一件該稀有度以上」的機率 > 50% 的最高稀有度
        for k in range(5, -1, -1):
            per_slot = b['best'][k] * USABLE / 7
            if 1 - math.exp(-per_slot) > .5:
                best = RAR[k]; break
        out_b.append({'band': f'Lv{b["band"]*10+1}–{b["band"]*10+10}', 'hours': b['sec'] / 3600, 'cum': cum / 3600, 'battles': round(b['battles']), 'runs': round(b['runs']),
                      'gin': round(b['gin']), 'gout': round(b['gout']), 'drops': round(b['drops'], 1), 'gear': best,
                      'stuck': [k for k, _ in b['stuck'].most_common(2)], 'src': sorted(b['src'])})
    return {'bands': out_b, 'ms': {k: v / 3600 for k, v in milestones.items()}, 'grad': {'epic_runs': r1, 'leg_runs': r2, 'epic_gold': gn1, 'leg_gold': gn2, 'd04_win': p4, 'run4_min': run4 / 60, 'd04_src': d4src},
            'src': dict(srcs)}

RESULT = {}
for r in ROUTES:
    for sc in SC:
        RESULT[(r, sc)] = simulate(r, sc)
el = time.time() - T0
os.makedirs(os.path.join(RES, 'duration'), exist_ok=True)
json.dump({'%s/%s/%s' % (r[0], r[1] or '-', sc): v for (r, sc), v in RESULT.items()} | {'_meta': {'sec': el, 'ver': G['ver'], 'k_exp': K_EXP, 'k_gold': K_GOLD, 'k_spend': K_SPEND, 'k_src': SRC['k_exp'],
          'n_sus': len(SUS), 'n_bal': len(BAL), 'n_v763': len(V763), 'n_grass': len(GRASS)}},
          open(os.path.join(RES, 'duration', 'model.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1, default=str)
with open(os.path.join(RES, 'duration', 'duration_bands.csv'), 'w', encoding='utf-8-sig') as f:
    f.write('職業,情境,等級段,階段小時,累計小時,戰鬥場數,探索次數,金幣收入,金幣支出,掉落裝備數,裝備成長,主要卡關,資料來源\n')
    for (r, sc), v in RESULT.items():
        for b in v['bands']:
            f.write(','.join(map(str, [rname(r), SC[sc]['n'], b['band'], round(b['hours'], 2), round(b['cum'], 2), b['battles'], b['runs'], b['gin'], b['gout'], b['drops'], b['gear'],
                                       '／'.join(b['stuck']) or '—', '／'.join(b['src'])])) + '\n')
print('model done in %.1fs' % el)
if '--report' in sys.argv:
    import duration_report
    duration_report.write(RESULT, G, K_EXP, K_GOLD, K_SPEND, SRC, el, ROUTES, SC, rname, len(SUS), len(BAL), len(V763), len(GRASS))
