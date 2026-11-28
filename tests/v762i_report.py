"""V7.6.2 實作測試彙總：python3 tests/v762i_report.py → /tmp/v762i/sum.json、T.json"""
import json, collections as C, os
ORDER = ['劍士', '法師', '遊俠', '神官', '騎士', '狂戰士', '雙劍士', '大魔導士', '咒術師', '神射手', '刺客', '主教', '聖殿騎士']
DGN = {0: '初階', 1: '中階', 3: '高階'}
CATN = {'boss': '首領', 'mid': '中段強敵'}
def load(m):
    out = []
    for i in (0, 1):
        f = f'/tmp/v762i/{m}_{i}.jsonl'
        if os.path.exists(f): out += [json.loads(l) for l in open(f)]
    return out
def agg(rows, keyf):
    G = C.defaultdict(lambda: C.defaultdict(float)); D = C.defaultdict(lambda: C.defaultdict(C.Counter)); err = 0
    for r in rows:
        err += len(r['errs']); j = (r['info'] or {}).get('job', r['adv'] or r['cls'])
        for x in r['res']:
            a = x.get('an') or {}
            for key in keyf(r, j):
                g = G[key]; d = D[key]; g['n'] += 1; g['w'] += x['res'] == 'WIN'; g['bt'] += x['bt']; g['pots'] += x['pots']; g['gold'] += (x.get('spentPot') or 0)
                g['act'] += a.get('act', 0); g['starve'] += a.get('mpStarve', 0); g['mp0'] += (a.get('mpBins') or [0])[0]; g['mpCost'] += a.get('mpCost', 0)
                for k, v in a.get('mpG', {}).items(): d['mpG'][k] += v
                for k in ('mp762', 'tal762mp', 'tal762g', 'supGuard', 'healFirst', 'j10s6heal', 'j713', 'allyDmg', 'allyAbs', 'taunt', 'allyHeal'): g[k] += a.get(k, 0) or 0
                dm = a.get('dmg', {}); g['dmgTot'] += sum(v for k, v in dm.items() if not k.startswith('技能:'))
                g['potM'] += (a.get('potM') or {}).get('n', 0); g['potH'] += (a.get('potH') or {}).get('n', 0)
                for k, v in (x.get('c761') or {}).items(): d['c761'][k] += v
                for de in a.get('deaths', []):
                    g['deaths'] += 1; d['loc'][f"{CATN.get(de.get('main'), de.get('main'))}第{(de.get('step') or 0) + 1}格"] += 1
    res = {}
    for key, g in G.items():
        n = g['n'] or 1; act = g['act'] or 1; d = D[key]
        res['|'.join(map(str, key))] = dict(n=int(g['n']), win=round(g['w'] / n * 100, 1), bt=round(g['bt'] / n), pots=round(g['pots'] / n, 2), gold=round(g['gold'] / n),
            starve=round(g['starve'] / act * 100, 1), mpLt20=round(g['mp0'] / act * 100, 1), mpCost=round(g['mpCost'] / n), mpG={k: round(v / n) for k, v in d['mpG'].most_common()},
            mp762=round(g['mp762'] / n), tal762mp=round(g['tal762mp'] / n), supGuard=round(g['supGuard'] / n, 1), potH=round(g['potH'] / n, 2), potM=round(g['potM'] / n, 2),
            allyPct=round(g['allyDmg'] / ((g['dmgTot'] + g['allyDmg']) or 1) * 100, 1), allyAbs=round(g['allyAbs'] / n), taunt=round(g['taunt'] / n, 1), allyHeal=round(g['allyHeal'] / n),
            loc=dict(d['loc'].most_common(3)), c761={k: round(v / n, 1) for k, v in d['c761'].most_common(6)}, deaths=int(g['deaths']))
    return err, res
cls = load('cls') + load('cls2'); ally = load('ally')
S = {}
S['cls_err'], S['cls'] = agg(cls, lambda r, j: [(j, r['arg'], r['style'], r['tag']), (j, 'all', r['style'], r['tag']), ('ALL', r['style'], r['tag']), ('ALL', '*', r['tag'])])
S['ally_err'], S['ally'] = agg(ally, lambda r, j: [(j, r['arg'], r['tag'], r['gear']), ('ALL', r['tag'], r['gear']), ('ALL', r['tag'], r['gear'], 'hi' if r['arg'] == 3 else 'lo')])
json.dump(S, open('/tmp/v762i/sum.json', 'w'), ensure_ascii=False, indent=0)
old = json.load(open('/tmp/v763/sum.json'))['base']
T = {}; A = S['cls']
TAGS = ['V0新配置', 'V1回魔', 'V5候選1', 'V6候選2', 'V7整合']
rows = []
for j in ORDER:
    for dg in (0, 1, 3):
        for st in ('均衡', '輸出', '續戰'):
            k0 = f'{j}|{dg}|{st}|V0新配置'
            if k0 not in A: continue
            o = old.get(f'{j}|{dg}|{st}', {})
            cells = [f"{o.get('win', 0):.0f}%"] + [(f"{A[f'{j}|{dg}|{st}|{t}']['win']:.0f}%" if f'{j}|{dg}|{st}|{t}' in A else '—') for t in TAGS]
            rows.append(f"| {j} | {DGN[dg]} | {st} | {A[k0]['n']} | " + ' | '.join(cells) + f" | {A[k0]['starve']}% → {A[f'{j}|{dg}|{st}|V1回魔']['starve']}% |")
T['cls'] = '| 職業 | 副本 | 配置 | 趟數 | v21.5 舊配置 | V762 新配置 | ＋職業回魔 | ＋候選第一輪 | ＋候選第二輪 | 整合 | 缺魔率（新配置→回魔） |\n|---|---|---|---|---|---|---|---|---|---|---|\n' + '\n'.join(rows)
rows = []
for j in ORDER:
    for dg in (0, 1, 3):
        b = A.get(f'{j}|{dg}|均衡|V0新配置')
        if not b: continue
        cells = []
        for m in ('節省', '均衡', '安全'):
            o = A.get(f'{j}|{dg}|均衡|V補給{m}', {})
            cells.append(f"{o.get('win', 0):.0f}%／{o.get('potH', 0)}+{o.get('potM', 0)}瓶／{o.get('gold', 0)}G")
        rows.append(f"| {j} | {DGN[dg]} | {b['win']:.0f}%／{b['pots']}瓶／{b['gold']}G | " + ' | '.join(cells) + ' |')
T['sup'] = '| 職業 | 副本 | 新配置（現行自動喝藥） | 節省 | 均衡 | 安全 |\n|---|---|---|---|---|---|\n' + '\n'.join(rows)
rows = []
for j in ORDER:
    for dg in (0, 1, 3):
        for st in ('均衡', '輸出', '續戰'):
            a = A.get(f'{j}|{dg}|{st}|V0新配置'); b = A.get(f'{j}|{dg}|{st}|V1回魔')
            if not a or not b: continue
            rows.append(f"| {j} | {DGN[dg]} | {st} | {a['starve']}% → **{b['starve']}%** | {a['mpLt20']}% → {b['mpLt20']}% | {b['mp762']} | {b['tal762mp']} | {a['mpCost']} → {b['mpCost']} |")
T['mp'] = '| 職業 | 副本 | 配置 | 缺魔率（MP 不夠改打基礎技） | 行動時 MP<20% | 職業回魔（MP／趟） | 天賦增量回魔（MP／趟） | MP 消耗（／趟） |\n|---|---|---|---|---|---|---|---|\n' + '\n'.join(rows)
B = S['ally']; rows = []
for t in ['無同行', '露娜現行', '露娜A魔攻0.2代擋0', '露娜B魔攻0.2代擋10', '露娜C最高0.2代擋0', '露娜D最高0.2代擋10', '蓋爾現行', '蓋爾E物攻0.2代擋15', '蓋爾F物攻0.2代擋20', '蓋爾G最高0.2代擋15', '蓋爾H最高0.2代擋20']:
    o = B.get(f'ALL|{t}|rar1'); lo = B.get(f'ALL|{t}|rar1|lo'); hi = B.get(f'ALL|{t}|rar1|hi')
    if not o or not lo or not hi: continue
    rows.append(f"| {t} | {o['win']:.0f}% | {lo['win']:.0f}% | {hi['win']:.0f}% | {o['bt']} | {o['allyPct']}% | {o['allyAbs']} | {o['taunt']} | {o['allyHeal']} |")
T['ally'] = '| 同行設定 | 通關率（全部） | 初中階 | 高階 | 戰鬥秒數 | 同行輸出占比 | 同行代擋承傷（／趟） | 嘲諷代擋（次／趟） | 同行治療（HP／趟） |\n|---|---|---|---|---|---|---|---|---|\n' + '\n'.join(rows)
rows = []
for t in ['無同行', '露娜現行', '露娜D最高0.2代擋10', '蓋爾現行', '蓋爾H最高0.2代擋20']:
    rows.append(f"| {t} | " + ' | '.join(f"{B[f'ALL|{t}|{g}']['win']:.0f}%" if f'ALL|{t}|{g}' in B else '—' for g in ('rar0', 'rar1', 'rar2', 'part')) + ' |')
T['allyGear'] = '| 同行設定 | 普通裝 | 精良裝 | 稀有裝 | 缺裝 |\n|---|---|---|---|---|\n' + '\n'.join(rows)
rows = []
for j in ORDER:
    rows.append(f"| {j} | " + ' | '.join((lambda o: f"{o['win']:.0f}%" if o else '—')(B.get(f"{j}|{dg}|{t}|rar1")) for dg in ([0] if j in ('劍士', '法師', '遊俠', '神官') else [1, 3]) for t in ('無同行', '露娜現行', '露娜D最高0.2代擋10', '蓋爾現行', '蓋爾H最高0.2代擋20')) + ' |')
T['allyJob'] = rows
json.dump(T, open('/tmp/v762i/T.json', 'w'), ensure_ascii=False)
print('errs', S['cls_err'], S['ally_err'], len(S['cls']), len(S['ally']))
