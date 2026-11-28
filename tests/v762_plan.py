"""V7.6.2 實作測試設定（只在模擬器）。python3 tests/v762_plan.py cls|ally → /tmp/v762i/{mode}_{0,1}.json
cls ：無同行；V762 推薦配置（load762）為基準，各開關獨立：回魔（mp762＋tal762）、補給三模式、候選第一輪、第二輪、整合。法師與刺客每格 100 趟，其餘 20 趟。
ally：同行者獨立測試（均衡配置、精良裝），露娜／蓋爾現行與候選；另測普通、稀有、缺裝。每格 10 趟。"""
import json, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import JOBS
os.makedirs('/tmp/v762i', exist_ok=True)
DG = {0: (30, 3), 1: (50, 5), 3: (100, 9)}
BEST = {}
for l in open('/tmp/bal/pilot.jsonl'):
    r = json.loads(l); k = r['adv'] or r['cls']; w = sum(x['res'] == 'WIN' for x in r['res']); hp = sum(x['hp'] for x in r['res']); sc = (w, -hp)
    if k not in BEST or sc > BEST[k][0]: BEST[k] = (sc, r['style'], r['tal'])
PRI = {'mage', 'assassin'}
R2 = {'mage', 'assassin', 'archmage', 'warlock', 'bishop'}
mode = sys.argv[1]; C = []
def add(c, a, d, st, party, n, knob, tag, seed, gear='rar1'):
    lv, area = DG[d]; o = dict(cls=c, adv=a, lv=lv, area=area, kind='dg', arg=d, chain=True, tal=BEST[a or c][2], style=st, party=party, tag=tag, gear=gear)
    if gear == 'part': o.update(build='auto', drops=10, rar=None)
    else: o.update(build='opt', rar={'rar0': 0, 'rar1': 1, 'rar2': 2}[gear])
    for s0 in range(0, n, 10):
        C.append(dict(o, n=min(10, n - s0), knob=dict(knob, load762=st), seed=seed + s0))
for c, a in JOBS:
    key = a or c; n = 100 if key in PRI else 20
    for d in ([0] if not a else [1, 3]):
        sd = 13000 + d * 31
        if mode == 'cls':
            for st in ('均衡', '輸出', '續戰'):
                add(c, a, d, st, 'none', n, {}, 'V0新配置', sd)
                add(c, a, d, st, 'none', n, {'mp762': 1, 'tal762': 1}, 'V1回魔', sd)
                add(c, a, d, st, 'none', n, {'c761': 1}, 'V5候選1', sd)
                if key in R2: add(c, a, d, st, 'none', n, {'c761': 1, 'c762r2': 1}, 'V6候選2', sd)
                add(c, a, d, st, 'none', n, {'mp762': 1, 'tal762': 1, 'c761': 1, 'c762r2': 1, 'supply': '均衡'}, 'V7整合', sd)
            for m in ('節省', '均衡', '安全'): add(c, a, d, '均衡', 'none', n, {'supply': m}, 'V補給' + m, sd)
        elif mode == 'ally':
            V = {'露娜現行': ('luna', None), '露娜A魔攻0.2代擋0': ('luna', {'luna': {'base': 'mag', 'k': .2, 'tank': 0}}), '露娜B魔攻0.2代擋10': ('luna', {'luna': {'base': 'mag', 'k': .2, 'tank': .1}}),
                 '露娜C最高0.2代擋0': ('luna', {'luna': {'base': 'max', 'k': .2, 'tank': 0}}), '露娜D最高0.2代擋10': ('luna', {'luna': {'base': 'max', 'k': .2, 'tank': .1}}),
                 '蓋爾現行': ('gale', None), '蓋爾E物攻0.2代擋15': ('gale', {'gale': {'base': 'atk', 'k': .2, 'tank': .15}}), '蓋爾F物攻0.2代擋20': ('gale', {'gale': {'base': 'atk', 'k': .2, 'tank': .2}}),
                 '蓋爾G最高0.2代擋15': ('gale', {'gale': {'base': 'max', 'k': .2, 'tank': .15}}), '蓋爾H最高0.2代擋20': ('gale', {'gale': {'base': 'max', 'k': .2, 'tank': .2}})}
            for tag, (party, kn) in V.items():
                add(c, a, d, '均衡', party, 10, {'ally762': kn} if kn else {}, tag, sd + 500)
                if tag in ('露娜現行', '露娜D最高0.2代擋10', '蓋爾現行', '蓋爾H最高0.2代擋20'):
                    for g in ('rar0', 'rar2', 'part'): add(c, a, d, '均衡', party, 10, {'ally762': kn} if kn else {}, tag, sd + 600, gear=g)
            for g in ('rar0', 'rar2', 'part'): add(c, a, d, '均衡', 'none', 10, {}, '無同行', sd + 600, gear=g)
C.sort(key=lambda c: -c['n'] * c['lv']); S = [[], []]; L = [0, 0]
for c in C:
    i = L.index(min(L)); S[i].append(c); L[i] += c['n'] * (1 + c['lv'] / 50) * (.5 if c['party'] != 'none' else 1)
for i in range(2): json.dump(S[i], open(f'/tmp/v762i/{mode}_{i}.json', 'w'), ensure_ascii=False)
print(mode, len(C), sum(c['n'] for c in C))
