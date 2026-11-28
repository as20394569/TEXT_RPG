"""V7.6.3 戰鬥基準：python3 tests/v763_plan.py base|pre|pot → /tmp/v763/{mode}_{0,1}.json
base：13 職業 × 均衡／輸出／續戰 × 副本，無同行每格 100 趟；露娜同行（均衡）每格 100 趟。
pre ：騎士、刺客、聖殿騎士，模擬修正前（被動格擋／迴避不觸發），無同行三種配置每格 100 趟。
pot ：自動藥水門檻（生命 30/45/60%、魔力 0/15/25/35%）與生命藥冷卻 6/8/10，13 職業均衡、無同行每格 20 趟。"""
import json, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import JOBS
os.makedirs('/tmp/v763', exist_ok=True)
DG = {0: (30, 3), 1: (50, 5), 3: (100, 9)}
BEST = {}
for l in open('/tmp/bal/pilot.jsonl'):
    r = json.loads(l); k = r['adv'] or r['cls']; w = sum(x['res'] == 'WIN' for x in r['res']); hp = sum(x['hp'] for x in r['res']); sc = (w, -hp)
    if k not in BEST or sc > BEST[k][0]: BEST[k] = (sc, r['style'], r['tal'])
mode = sys.argv[1]; C = []
def add(c, a, d, st, party, n, knob, tag, seed):
    lv, area = DG[d]
    for s0 in range(0, n, 10):
        C.append(dict(cls=c, adv=a, lv=lv, area=area, kind='dg', arg=d, n=min(10, n - s0), chain=True, tal=BEST[a or c][2], style=st, party=party, build='opt', rar=1, knob=knob, tag=tag, seed=seed + s0))
for c, a in JOBS:
    for d in ([0] if not a else [1, 3]):
        if mode == 'base':
            for st in ('均衡', '輸出', '續戰'): add(c, a, d, st, 'none', 100, {}, st, 9000 + d * 31)
            add(c, a, d, '均衡', 'luna', 100, {}, '露娜', 9500 + d * 31)
        elif mode == 'pre' and a in ('knight', 'assassin', 'templar'):
            for st in ('均衡', '輸出', '續戰'): add(c, a, d, st, 'none', 100, {'prefix': 1}, st, 9000 + d * 31)
        elif mode == 'pot':
            add(c, a, d, '均衡', 'none', 10, {}, '現行', 11000 + d * 31)
            for hp in (.3, .45, .6):
                for mp in (0, .15, .25, .35): add(c, a, d, '均衡', 'none', 10, {'pot': {'hp': hp, 'mp': mp, 'cd': 10}}, f'H{int(hp*100)}M{int(mp*100)}C10', 11000 + d * 31)
            for cd in (6, 8): add(c, a, d, '均衡', 'none', 10, {'pot': {'hp': .45, 'mp': .25, 'cd': cd}}, f'H45M25C{cd}', 11000 + d * 31)
C.sort(key=lambda c: -c['n'] * c['lv']); S = [[], []]; L = [0, 0]
for c in C:
    i = L.index(min(L)); S[i].append(c); L[i] += c['n'] * (1 + c['lv'] / 50)
for i in range(2): json.dump(S[i], open(f'/tmp/v763/{mode}_{i}.json', 'w'), ensure_ascii=False)
print(mode, len(C), sum(c['n'] for c in C))
