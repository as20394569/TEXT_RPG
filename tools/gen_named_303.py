"""3.0.3：其他地區具名裝備的專屬數值初稿（晨風村外 100 件為人工設計，保留不動）。
規則：只用遊戲已實作的數值與狀態；依部位決定可出現的項目（符合設計書「百分比的疊加規則」的部位限制）；
依來源決定條數與強度（精英 2 條、稀有怪 2～3、區域首領 3、大區首領 3～4）；依首領的定位（坦、法、敏、力）與屬性／種族決定偏重與狀態；
數字隨裝備等級放大。每件用自己的編號當亂數種子，結果固定。輸出 data/named_design_all.json（含晨風村外）。"""
import json, random, re, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
V6 = json.loads(open(os.path.join(ROOT, 'v6data.js'), encoding='utf8').read().split('const V6=', 1)[1].strip().rstrip(';'))
MOB = {m['id']: m for m in V6['MOB3']}
AREA = {a['r']: a for a in V6['AREA3'] if a['boss'] == 'MAIN'}
BASE = json.load(open(os.path.join(ROOT, 'data/named_design_zw0.json'), encoding='utf8'))
PHYS = {'SWORD', 'GREATSWORD', 'AXE', 'DAGGER', 'BOW', 'MACE'}; MAGW = {'STAFF', 'WAND', 'BOOK', 'HOLY'}
# 百分比：(普通品質的起始值, 每個地區增加, 單件上限)
PCT = {'CRIT': (2, .4, 7), 'CD': (8, 1.5, 20), 'DOUBLE': (3, .4, 7), 'ATKP': (4, .7, 12), 'MAGP': (4, .7, 12), 'SKILL': (4, .7, 12), 'PEN': (4, .6, 10), 'MPEN': (4, .6, 10),
       'LS': (2, .25, 4), 'REGEN': (1, .1, 2), 'MREGEN': (1.5, .15, 3), 'MPCUT': (6, .6, 12), 'THORN': (6, .6, 12), 'BLOCK': (4, .5, 9), 'EVA': (2, .4, 6), 'HPP': (4, .5, 9),
       'PRED': (3, .4, 7), 'MRED': (3, .4, 7), 'SPD': (2, .4, 6)}
FLAT = {'HP': 12, 'MP': 9, 'ATK': 1.8, 'MAG': 1.8, 'DEF': 2.2, 'MRES': 2.2}
SRCM = {'E': .85, 'S': 1.0, 'B': 1.1, 'M': 1.25}
NLINE = {'E': (2, 2), 'S': (2, 3), 'B': (3, 3), 'M': (3, 4)}
def role(k):
    if k in PHYS: return ['ATK'], ['CRIT', 'CD', 'DOUBLE', 'PEN', 'LS', 'ATKP', 'SKILL'], 'hit'
    if k in MAGW: return ['MAG', 'MP'], ['MAGP', 'MPEN', 'SKILL', 'MREGEN', 'MPCUT'], 'hit'
    if k == 'SHIELD': return ['DEF', 'MRES', 'HP'], ['BLOCK', 'HPP', 'PRED', 'MRED', 'THORN'], 'hurt'
    if k == 'NECK': return ['MP', 'HP', 'MRES'], ['MREGEN', 'MPCUT', 'SKILL', 'CRIT', 'SPD'], None
    if k == 'RING': return ['ATK', 'HP'], ['CRIT', 'CD', 'DOUBLE', 'LS', 'ATKP'], None
    a = k.split('_')[1]; feet = k.startswith('F_')
    if a == 'HEAVY': return ['HP', 'DEF'], ['HPP', 'PRED', 'THORN', 'REGEN', 'BLOCK'] + (['SPD'] if feet else []), 'hurt'
    if a == 'LIGHT': return ['HP', 'DEF'], ['EVA', 'SPD', 'REGEN', 'HPP'] + (['SPD'] if feet else []), 'hurt'
    return ['MP', 'MRES', 'MAG'], ['MREGEN', 'MPCUT', 'MRED', 'HPP'] + (['SPD'] if feet else []), 'hurt'
THEME = {'tank': ['DEF', 'HP', 'HPP', 'BLOCK', 'PRED', 'THORN'], 'caster': ['MAG', 'MP', 'MAGP', 'MREGEN', 'MPCUT', 'SKILL'], 'swift': ['SPD', 'EVA', 'CRIT', 'DOUBLE'], 'brute': ['ATK', 'CD', 'ATKP', 'PEN', 'LS']}
ELST = {'fire': 'BURN', 'ice': 'FROST', 'thunder': 'SHOCK', 'dark': 'RESIST', 'holy': 'WEAK'}
RACEST = {'beast': 'BLEED', 'dragon': 'BLEED', 'humanoid': 'BLEED', 'insect': 'POISON', 'plant': 'POISON', 'slime': 'POISON', 'construct': 'ARMOR', 'undead': 'WEAK', 'demon': 'RESIST', 'elemental': 'SHOCK', 'flyer': 'FROST'}
HURT = {'WEAK', 'FROST', 'SHOCK'}
def gen(x, salt=''):
    rnd = random.Random('n303' + x['id'] + salt)
    if x['src'].startswith('MAIN'):
        sk, reg = 'M', int(x['src'][4:]); a = AREA.get(reg, {}); boss = None
    else:
        boss = MOB[x['src']]; sk, reg = boss['k'], boss['r']
    lv = x['lv']; k = x['k']; flats, pcts, stw = role(k)
    if k == 'RING' and boss and boss['ty'] == 'caster': flats = ['MAG', 'HP']; pcts = [p if p != 'ATKP' else 'MAGP' for p in pcts]
    ty = boss['ty'] if boss else rnd.choice(['tank', 'caster', 'swift', 'brute'])
    pref = THEME.get(ty, [])
    lo, hi = NLINE[sk]; n = rnd.randint(lo, hi) if not (sk == 'M' and lv < 40) else 3
    m = SRCM[sk]; out = []; used = set()
    # 第一條：固定值（偏重首領定位）
    fo = sorted(flats, key=lambda f: (f not in pref, flats.index(f)))
    f1 = fo[0] if rnd.random() < .7 else rnd.choice(flats)
    out.append((f1, max(1, round(FLAT[f1] * lv * m)))); used.add(f1)
    # 狀態
    st = None
    if stw:
        el = (boss or {}).get('el') or []
        cand = [ELST[e] for e in el if e in ELST] + ([RACEST[boss['race']]] if boss and boss['race'] in RACEST else [])
        if stw == 'hurt': cand = [c for c in cand if c in HURT] or ['WEAK']
        if stw == 'hit' and sk == 'M' and rnd.random() < .3: cand = ['SILENCE']
        if k in PHYS: cand = [{'BURN': 'BLEED', 'RESIST': 'ARMOR'}.get(c, c) for c in cand]          # 物理武器：持續傷害吃攻擊，改流血；破魔改破甲
        if k in MAGW: cand = [{'BLEED': 'BURN', 'POISON': 'BURN', 'ARMOR': 'RESIST'}.get(c, c) for c in cand]   # 法系武器：持續傷害吃魔攻，改灼燒；破甲改破魔
        if cand and rnd.random() < (.45 if stw == 'hit' else .25):
            st = (stw, rnd.choice(cand), min(12, round(6 + reg * .4 + (1 if sk in 'BM' else 0))))
    while len(out) < n - (1 if st else 0):
        if len(out) == 1 and len(flats) > 1 and rnd.random() < .45:
            f2 = rnd.choice([f for f in flats if f not in used]); out.append((f2, max(1, round(FLAT[f2] * lv * m * .6)))); used.add(f2); continue
        pool = [p for p in pcts if p not in used]
        if not pool: break
        w = [3 if p in pref else 1 for p in pool]
        p = rnd.choices(pool, w)[0]; b, s, c = PCT[p]
        v = min(c, (b + s * reg) * m); v = round(v) if v >= 3 else round(v * 2) / 2
        out.append((p, v)); used.add(p)
    num = lambda v: str(int(v)) if float(v).is_integer() else str(v)
    sp = ';'.join(f"{k_}+{num(v)}" if k_ in FLAT else f"{k_}{num(v)}" for k_, v in out)
    if st: sp += f";{st[0]}:{st[1]}{st[2]}"
    return sp
res = {}
for x in V6['NAMED3']:
    if x['id'] in BASE:
        res[x['id']] = BASE[x['id']]; continue
    seen = {v['spec'] for v in res.values()}
    sp = gen(x); i = 0
    while sp in seen and i < 20:          # 每件都要不同：撞到別件就換種子重抽
        i += 1; sp = gen(x, str(i))
    res[x['id']] = {'n': x['n'], 'k': x['k'], 'lv': x['lv'], 'src': x['src'], 'spec': sp, 'draft': 1}
json.dump(res, open(os.path.join(ROOT, 'data/named_design_all.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=0)
print(len(res), sum(1 for v in res.values() if v.get('draft')))
