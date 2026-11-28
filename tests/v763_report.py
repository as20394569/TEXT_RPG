"""V7.6.3 彙總：python3 tests/v763_report.py → /tmp/v763/sum.json、/tmp/v763/T.json（Markdown 表格）"""
import json, collections as C, os
CATN = {'boss': '首領', 'mid': '中段強敵', 'mid_add': '中段隨從', 'elite': '精英', 'elite_add': '精英隨從', 'grp': '群體', 'solo': '單隻', 'boss_add': '首領隨從', 'summon': '首領召喚物'}
DGN = {0: '初階 Lv30', 1: '中階 Lv50', 3: '高階 Lv100'}
ORDER = ['劍士', '法師', '遊俠', '神官', '騎士', '狂戰士', '雙劍士', '大魔導士', '咒術師', '神射手', '刺客', '主教', '聖殿騎士']
def load(m):
    out = []
    for i in (0, 1):
        f = f'/tmp/v763/{m}_{i}.jsonl'
        if os.path.exists(f): out += [json.loads(l) for l in open(f)]
    return out
def agg(rows, keyf):
    G = C.defaultdict(lambda: C.defaultdict(float)); D = C.defaultdict(lambda: C.defaultdict(C.Counter)); err = 0
    for r in rows:
        err += len(r['errs']); j = (r['info'] or {}).get('job', r['adv'] or r['cls'])
        for x in r['res']:
            a = x.get('an') or {}
            for key in keyf(r, j):
                g = G[key]; d = D[key]; g['n'] += 1; g['w'] += x['res'] == 'WIN'; g['bt'] += x['bt']; g['pots'] += x['pots']; g['gold'] += x.get('spentPot', 0) or 0; g['rest'] += x.get('spentRest', 0) or 0
                t = a.get('trig', {}); g['blk'] += t.get('block', 0); g['eva'] += t.get('evade', 0); g['ctr'] += a.get('ctr', 0); g['trigMp'] += a.get('trigMp', 0); g['gauge'] += a.get('gauge', 0); g['nxG'] += a.get('nxGive', 0)
                dm = a.get('dmg', {}); tot = sum(v for k, v in dm.items() if not k.startswith('技能:')); g['dmgTot'] += tot; g['dmgCtr'] += dm.get('其他（反制、格擋反擊、追加）', 0)
                g['act'] += a.get('act', 0); g['starve'] += a.get('mpStarve', 0); g['mpz'] += a.get('mpZero', 0); g['mp0'] += (a.get('mpBins') or [0])[0]
                for k, v in a.get('use', {}).items(): d['use'][k] += v
                for k, v in a.get('mpG', {}).items(): d['mpG'][k] += v
                g['mpCost'] += a.get('mpCost', 0)
                for p, q in (('potH', 'h'), ('potM', 'm')):
                    o = a.get(p, {}); g[q + 'n'] += o.get('n', 0); g[q + 'real'] += o.get('real', 0); g[q + 'over'] += o.get('over', 0)
                g['healFirst'] += a.get('healFirst', 0) or 0
                for de in a.get('deaths', []):
                    g['deaths'] += 1; g['dpot'] += de.get('pots', 0); g['dmpot'] += de.get('mpots', 0) or 0; g['dpot0'] += de.get('pots', 0) == 0
                    loc = f"{CATN.get(de.get('main'), de.get('main'))}（第{(de.get('step') or 0) + 1}格）"; d['loc'][loc] += 1
                    last = (de.get('last') or [{}])[-1]; d['kill'][CATN.get(last.get('c'), last.get('c', '持續傷害'))] += 1
    res = {}
    for key, g in G.items():
        n = g['n'] or 1; d = D[key]; act = g['act'] or 1; dn = g['deaths'] or 1
        base = None
        res['|'.join(map(str, key))] = dict(n=int(g['n']), win=round(g['w'] / n * 100, 1), bt=round(g['bt'] / n), pots=round(g['pots'] / n, 2), gold=round(g['gold'] / n), rest=round(g['rest'] / n),
            blk=round(g['blk'] / n, 1), eva=round(g['eva'] / n, 1), ctr=round(g['ctr'] / n, 1), ctrPct=round(g['dmgCtr'] / (g['dmgTot'] or 1) * 100, 1), trigMp=round(g['trigMp'] / n), gauge=round(g['gauge'] / n), nxG=round(g['nxG'] / n, 1),
            mpLt20=round(g['mp0'] / act * 100, 1), starve=round(g['starve'] / act * 100, 1), mpZero=round(g['mpz'] / act * 100, 1),
            use={k: round(v / act * 100, 1) for k, v in d['use'].most_common(6)}, mpG={k: round(v / n) for k, v in d['mpG'].most_common()}, mpCost=round(g['mpCost'] / n),
            potH=dict(n=round(g['hn'] / n, 2), real=round(g['hreal'] / n), overPct=round(g['hover'] / ((g['hreal'] + g['hover']) or 1) * 100)), potM=dict(n=round(g['mn'] / n, 2), real=round(g['mreal'] / n), overPct=round(g['mover'] / ((g['mreal'] + g['mover']) or 1) * 100)),
            healFirst=round(g['healFirst'] / n, 2), deaths=int(g['deaths']), dPotLeft=round(g['dpot'] / dn, 2), dMpPotLeft=round(g['dmpot'] / dn, 2), dPot0=round(g['dpot0'] / dn * 100),
            loc=dict(d['loc'].most_common(4)), kill=dict(d['kill'].most_common(3)))
    return err, res
S = {}
base = load('base'); pre = load('pre'); pot = load('pot')
S['base_err'], S['base'] = agg(base, lambda r, j: [(j, r['arg'], r['tag']), (j, 'all', r['tag'])])
S['pre_err'], S['pre'] = agg(pre, lambda r, j: [(j, r['arg'], r['tag']), (j, 'all', '全部')])
S['post'] = agg([r for r in base if (r['adv'] in ('knight', 'assassin', 'templar')) and r['party'] == 'none'], lambda r, j: [(j, r['arg'], r['tag']), (j, 'all', '全部')])[1]
S['pot_err'], S['pot'] = agg(pot, lambda r, j: [(r['tag'],), (r['tag'], 'hi' if r['arg'] == 3 else 'lo'), (r['tag'], j)])
json.dump(S, open('/tmp/v763/sum.json', 'w'), ensure_ascii=False, indent=0)
T = {}
# 修正前後
rows = []
for j in ('騎士', '刺客', '聖殿騎士'):
    for d in (1, 3):
        for st in ('均衡', '輸出', '續戰'):
            k = f'{j}|{d}|{st}'
            if k not in S['pre'] or k not in S['post']: continue
            a, b = S['pre'][k], S['post'][k]
            rows.append(f"| {j} | {DGN[d]} | {st} | {a['win']:.0f}% → **{b['win']:.0f}%** ({b['win']-a['win']:+.0f}) | {a['blk']}／{a['eva']} → {b['blk']}／{b['eva']} | {a['ctr']} → {b['ctr']}（{a['ctrPct']}% → {b['ctrPct']}%） | {a['trigMp']} → {b['trigMp']} | {a['gauge']} → {b['gauge']} | {a['nxG']} → {b['nxG']} | {a['bt']} → {b['bt']} |")
T['prepost'] = '| 職業 | 副本 | 配置 | 通關率 | 格擋／迴避事件（次／趟） | 反制次數（反擊傷害占比） | 事件回魔（MP／趟） | 行動條加成（%／趟） | 下次增傷（次／趟） | 戰鬥秒數 |\n|---|---|---|---|---|---|---|---|---|---|\n' + '\n'.join(rows)
# 藥水
P = S['pot']; tags = ['現行'] + [f'H{h}M{m}C10' for h in (30, 45, 60) for m in (0, 15, 25, 35)] + ['H45M25C8', 'H45M25C6']
def tagn(t):
    if t == '現行': return '現行（HP<30%、不喝魔力藥、冷卻10）'
    h, rest = t[1:].split('M'); m, c = rest.split('C'); return f"HP<{h}%、MP<{m}%、生命藥冷卻{c}" if m != '0' else f"HP<{h}%、不喝魔力藥、生命藥冷卻{c}"
rows = []
for t in tags:
    if t not in P: continue
    o = P[t]; lo = P.get(f'{t}|lo', {}); hi = P.get(f'{t}|hi', {})
    rows.append(f"| {tagn(t)} | {o['win']:.0f}% | {lo.get('win', 0):.0f}% | {hi.get('win', 0):.0f}% | {o['potH']['n']}／{o['potM']['n']} | {o['potH']['real']}（溢出 {o['potH']['overPct']}%） | {o['potM']['real']}（溢出 {o['potM']['overPct']}%） | {o['dPotLeft']}／{o['dMpPotLeft']} | {o['starve']}% | {o['gold']} | {o['healFirst']} |")
T['pot'] = '| 設定 | 通關率（全部） | 初中階 | 高階 | 生命藥／魔力藥（瓶／趟） | 生命藥有效回復（HP／趟） | 魔力藥有效回復（MP／趟） | 死亡時剩餘 生命／魔力藥 | MP 不夠改用基礎技 | 藥水花費（金／趟） | 先放治療技（次／趟） |\n|---|---|---|---|---|---|---|---|---|---|---|\n' + '\n'.join(rows)
# 13 職業基準
B = S['base']; rows = []
for j in ORDER:
    for d in (0, 1, 3):
        if f'{j}|{d}|均衡' not in B: continue
        c = [B.get(f'{j}|{d}|{s}', {}) for s in ('均衡', '輸出', '續戰', '露娜')]
        cell = lambda o: f"{o.get('win', 0):.0f}%／{o.get('bt', 0)}s／{o.get('pots', 0)}"
        loc = '、'.join(f"{k} {v}" for k, v in list(c[0].get('loc', {}).items())[:2]) or '—'
        rows.append(f"| {j} | {DGN[d]} | {cell(c[0])} | {cell(c[1])} | {cell(c[2])} | {cell(c[3])} | {loc} |")
T['base'] = '| 職業 | 副本 | 無同行・均衡 | 無同行・輸出 | 無同行・續戰 | 露娜同行・均衡 | 均衡死亡位置（次） |\n|---|---|---|---|---|---|---|\n' + '\n'.join(rows)
rows = []
SKN = {s['id']: s['n'] for s in json.load(open('/tmp/exp/run.json'))['sk']}
for j in ORDER:
    for st in ('均衡', '輸出', '續戰'):
        o = B.get(f'{j}|3|{st}')
        if not o: continue
        bk = [k for k in o['use'] if k.endswith('S1')]; bs = sum(o['use'][k] for k in bk)
        mg = '、'.join(f"{k} {v}" for k, v in o['mpG'].items()) or '—'
        rows.append(f"| {j} | {st} | {o['win']:.0f}% | {o['mpCost']} | {mg} | {o['potM']['n']} | {bs:.0f}% | {o['mpLt20']}% | {o['starve']}% |")
T['mp'] = '| 職業 | 配置 | 通關率 | MP 消耗（／趟） | MP 來源（／趟） | 魔力藥（瓶／趟） | 基礎技占比 | 行動時 MP<20% | MP 不夠改用基礎技 |\n|---|---|---|---|---|---|---|---|---|\n' + '\n'.join(rows)
json.dump(T, open('/tmp/v763/T.json', 'w'), ensure_ascii=False)
print('errs', S['base_err'], S['pre_err'], S['pot_err'], len(S['base']), len(S['pre']), len(S['pot']))
