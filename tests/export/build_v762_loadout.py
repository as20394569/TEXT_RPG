"""V762_LOADOUT_DATA.xlsx：只整理現有資料（v21.5 配置、V762 配置、已完成的模擬原始結果），不重新模擬。"""
import json, gzip, re, collections as C
from openpyxl import Workbook
from openpyxl.styles import Font, Alignment, PatternFill
R = json.load(open('/tmp/exp/run.json')); SK = {s['id']: s for s in R['sk']}
LD = json.load(open('/tmp/ld.json')); NEW = json.load(open('/tmp/load762.json')); CS = json.load(open('/tmp/exp/cases.json'))
X = json.load(open('/tmp/v762x.json'))
ORDER = ['劍士', '法師', '遊俠', '神官', '騎士', '狂戰士', '雙劍士', '大魔導士', '咒術師', '神射手', '刺客', '主教', '聖殿騎士']
BASE = {'劍士': 'J01S1', '法師': 'J02S1', '遊俠': 'J03S1', '神官': 'J04S1', '騎士': 'J05S1', '狂戰士': 'J06S1', '大魔導士': 'J07S1', '咒術師': 'J08S1', '神射手': 'J09S1', '刺客': 'J10S1', '主教': 'J11S1', '聖殿騎士': 'J12S1', '雙劍士': 'J13S1'}
ADV = {'劍士': 0, '法師': 0, '遊俠': 0, '神官': 0}
DGS = lambda j: [0] if j in ADV else [1, 3]
DGN = {0: '初階 Lv30', 1: '中階 Lv50', 3: '高階 Lv100'}
MPREG = {r[0]: r[1] for r in X['V762職業回魔'][1:] if r[0]}
MPK = {'zmp', 'evmp', 'healmp', 'combomp', 'condmp', 'mp3', 'hitmp'}
nm = lambda k: SK[k]['n'] if k in SK else k
# ---------- 觸發來源 ----------
PROV = C.defaultdict(set)
for k, s in SK.items():
    f = s.get('fx7') or {}
    if 'inf' in f: PROV[f['inf']['id']].add(k)
    if 'self' in f: PROV['自身:' + f['self']].add(k)
    if 'selfV' in f: PROV['自身:' + f['selfV']['id']].add(k)
for k, t in CS.items():
    for m in re.findall(r"foeSt\('([A-Z_]+)'", t): PROV[m].add(k)
    for m in re.findall(r"stAdd\('p','([A-Z_]+)'", t): PROV['自身:' + m].add(k)
for st, ks in LD['prov'].items():
    for k in ks: PROV[st].add(k)
PROV['SEAL'] |= PROV.get('HOLYMARK', set())
STN = {'ARMOR': '破甲', 'BURN': '灼燒', 'POISON': '中毒', 'BLEED': '流血', 'CORRODE': '腐蝕', 'SLOW': '減速', 'FROST': '冰霜', 'MARK': '獵印', 'SEAL': '聖印', 'JUDGE': '審判印', 'WEAK': '虛弱', 'SHOCK': '感電', 'ROOT': '定身', 'FEAR': '恐懼', 'STUN': '暈眩'}
EVN = {'block': '格擋事件（被動格擋率或手動格擋）', 'evade': '迴避事件（被動迴避或手動閃避）', 'heal': '治療事件', 'cleanse': '淨化事件', 'combo': '連擊'}
DEP = {'J04S6': ['J04S3', 'J04S1'], 'J12S6': ['J12S2'], 'J01S6': ['J01S2'], 'J07S6': ['J07S3'], 'J02S6': ['J02S3', 'J02S2'], 'J09S10': ['J09S2']}
def needs(k):
    """回傳 (需要的目標狀態群組（任一即可）, 需要的事件, 需要的技能)"""
    st, ev, sk = [], set(), set(DEP.get(k, []))
    for e in (SK[k].get('psv') or []):
        if e.get('st'): st.append((e['st'],) if isinstance(e['st'], str) else tuple(e['st']))
        if e.get('ev'): ev.add(e['ev'])
        if e.get('k') == 'counter': ev.add('block')
        if e.get('k') == 'combomp': ev.add('combo')
        if e.get('k') == 'healmp': ev.add('heal')
        if e.get('k') in ('corrDown',): st.append(('CORRODE',))
    a = (SK[k].get('fx7') or {}).get('amp') or {}
    if a.get('st'): st.append((a['st'],) if isinstance(a['st'], str) else tuple(a['st']))
    if a.get('last'): ev.add(a['last'])
    if k == 'J08S3': st.append(('CORRODE',))
    return st, ev, sk
# ---------- 原始結果 ----------
def rows(paths):
    for p in paths:
        with gzip.open(p, 'rt') as f:
            for l in f: yield json.loads(l)
def stats(paths, flt):
    G = C.defaultdict(lambda: dict(n=0, w=0, act=0, use=C.Counter(), mpCost=0, mpG=C.Counter(), starve=0, bt=0))
    for r in rows(paths):
        if not flt(r): continue
        j = (r['info'] or {}).get('job'); k = (j, r['style'], r['arg'])
        for x in r['res']:
            a = x.get('an') or {}; g = G[k]; g['n'] += 1; g['w'] += x['res'] == 'WIN'; g['bt'] += x['bt']; g['act'] += a.get('act', 0); g['use'].update(a.get('use', {})); g['mpCost'] += a.get('mpCost', 0)
            g['mpG'].update({kk: vv for kk, vv in a.get('mpG', {}).items()}); g['starve'] += a.get('mpStarve', 0)
            if a.get('mp762'): g['mpG']['V762 職業回魔'] += a['mp762']
            if a.get('tal762mp'): g['mpG']['V762 天賦增量'] += a['tal762mp']
    return G
OLD = stats(['tests/results/v763/base_0.jsonl.gz', 'tests/results/v763/base_1.jsonl.gz'], lambda r: r['party'] == 'none')
V0 = stats([f'tests/results/v762i/{f}.jsonl.gz' for f in ('cls_0', 'cls_1', 'cls2_0', 'cls2_1')], lambda r: r['tag'] == 'V0新配置')
V1 = stats([f'tests/results/v762i/{f}.jsonl.gz' for f in ('cls_0', 'cls_1', 'cls2_0', 'cls2_1')], lambda r: r['tag'] == 'V1回魔')
V7 = stats([f'tests/results/v762i/{f}.jsonl.gz' for f in ('cls_0', 'cls_1', 'cls2_0', 'cls2_1')], lambda r: r['tag'] == 'V7整合')
# ---------- 工作簿 ----------
wb = Workbook(); wb.remove(wb.active)
HF = Font(bold=True, color='FFFFFF'); HB = PatternFill('solid', fgColor='305496'); WR = Alignment(wrap_text=True, vertical='top'); RED = PatternFill('solid', fgColor='FCE4D6')
def sheet(name, head, data, widths, flag=None):
    ws = wb.create_sheet(name); ws.append(head)
    for c in ws[1]: c.font = HF; c.fill = HB; c.alignment = Alignment(wrap_text=True, vertical='center')
    for r in data:
        ws.append(r)
        if flag and flag(r):
            for c in ws[ws.max_row]: c.fill = RED
    for i, w in enumerate(widths): ws.column_dimensions[chr(65 + i)].width = w
    for row in ws.iter_rows(min_row=2):
        for c in row: c.alignment = WR
    ws.freeze_panes = 'C2'; ws.auto_filter.ref = ws.dimensions; return ws
ws = wb.create_sheet('說明')
for l in ['V762_LOADOUT_DATA — 推薦配置資料（v21.5／commit 807975c 與 V7.6.2 新版）',
          '只整理現有資料：v21.5 執行期配置與技能資料、V762推薦配置工作表、已完成的模擬原始結果（V763 基準 100 趟／格、V762 實作測試）。未重新模擬、未修改配置、未調整倍率。',
          '通關率樣本：v21.5 舊配置每格 100 趟（V763）；V762 新配置法師、刺客每格 100 趟，其他職業 10～20 趟（V762 實作測試）。皆為無同行、精良裝、連續探索。',
          '使用頻率＝該技能施放次數÷玩家總行動數；MP 消耗與回魔來源為每趟平均。「替補配置」是 V762 規則在測試等級（Lv30／50／100）的實際結果。',
          '標紅的列為已知問題，詳見「已知問題」工作表。']: ws.append([l])
ws.column_dimensions['A'].width = 150
for c in ws['A']: c.alignment = WR
ws['A1'].font = Font(bold=True, size=13)
def skrow(job, st, slot, k, extra=()):
    s = SK.get(k, {})
    return [job, st, slot, k, nm(k), '主動' if s.get('act') else '被動', s.get('lv'), s.get('mp') or 0, s.get('cd') or 0, s.get('fxTbl') or '無', s.get('d') or ''] + list(extra)
ISSUE = {('主教', '均衡'), ('主教', '續戰'), ('大魔導士', '續戰'), ('法師', '續戰'), ('刺客', '均衡'), ('刺客', '輸出'), ('刺客', '續戰')}
def nomp(job, ids): return MPREG.get(job) not in ids
d = []
for j in ORDER:
    for o in LD['old'][j]:
        A = [BASE[j]] + o['a']
        for i, k in enumerate(A): d.append(skrow(j, o['st'], f'主動{i+1}', k, ['否' if i else '（基礎技，自動放入）']))
        for i, k in enumerate(o['p']): d.append(skrow(j, o['st'], f'被動{i+1}', k, ['']))
sheet('v21.5 原配置', ['職業', '配置', '欄位', '技能ID', '名稱', '類型', '解鎖Lv', 'MP', '冷卻', '效果', '遊戲內說明', '備註'], d, [8, 6, 7, 8, 12, 6, 6, 5, 5, 36, 36, 16])
d = []
for j in ORDER:
    for st in ('均衡', '輸出', '續戰'):
        A, P, full = NEW[j][st]
        for i, k in enumerate(A): d.append(skrow(j, st, f'主動{i+1}', k, [full, '已知問題' if (j, st) in ISSUE else '']))
        for i, k in enumerate(P): d.append(skrow(j, st, f'被動{i+1}', k, [full, '回魔被動' if k == MPREG.get(j) else '']))
sheet('V762 新配置', ['職業', '配置', '欄位', '技能ID', '名稱', '類型', '解鎖Lv', 'MP', '冷卻', '效果', '遊戲內說明', '完整解鎖Lv', '備註'], d, [8, 6, 7, 8, 12, 6, 6, 5, 5, 36, 36, 8, 12], flag=lambda r: r[-1] == '已知問題')
d = []
for j in ORDER:
    old = {o['st']: o for o in LD['old'][j]}
    for st in ('均衡', '輸出', '續戰'):
        o = old[st]; oA = [BASE[j]] + o['a']; nA, nP, full = NEW[j][st]
        d.append([j, st, '、'.join(f'{k} {nm(k)}' for k in oA), '、'.join(f'{k} {nm(k)}' for k in o['p']), '、'.join(f'{k} {nm(k)}' for k in nA), '、'.join(f'{k} {nm(k)}' for k in nP),
                  '、'.join(nm(k) for k in nA + nP if k not in oA + o['p']) or '—', '、'.join(nm(k) for k in oA + o['p'] if k not in nA + nP) or '—', full, '已知問題' if (j, st) in ISSUE else ''])
sheet('配置對照', ['職業', '配置', 'v21.5 主動', 'v21.5 被動', 'V762 主動', 'V762 被動', 'V762 新增', 'V762 移除', '完整解鎖Lv', '備註'], d, [8, 6, 32, 28, 32, 28, 22, 22, 8, 10], flag=lambda r: r[-1] == '已知問題')
# 依賴與觸發來源
d = []
for ver, src in (('v21.5', {j: {o['st']: ([BASE[j]] + o['a'], o['p']) for o in LD['old'][j]} for j in ORDER}), ('V762', {j: {st: (NEW[j][st][0], NEW[j][st][1]) for st in NEW[j]} for j in ORDER})):
    for j in ORDER:
        for st in ('均衡', '輸出', '續戰'):
            A, P = src[j][st]
            for k in A + P:
                s_, e_, k_ = needs(k)
                if not (s_ or e_ or k_): continue
                prov = []; miss = []
                for grp in dict.fromkeys(s_):
                    ps = sorted({p for x in grp for p in PROV.get(x, set()) if SK.get(p, {}).get('c') == SK[k]['c']})
                    have = [p for p in ps if p in A]; gn = '／'.join(STN.get(x, x) for x in grp)
                    prov.append(f"{gn}：{'、'.join(nm(p) for p in ps) or '本職業無'}")
                    if not have: miss.append(gn)
                for x in sorted(k_):
                    prov.append(f'技能：{nm(x)}')
                    if x not in A: miss.append(nm(x))
                evs = '、'.join(EVN.get(x, x) for x in sorted(e_))
                d.append([ver, j, st, k, nm(k), SK[k].get('fxTbl') or '', '；'.join(prov), evs, '、'.join(miss) or '—', '缺來源' if miss else ''])
sheet('依賴與觸發來源', ['版本', '職業', '配置', '技能ID', '名稱', '效果', '需要的狀態／技能（本職業來源）', '需要的事件', '本配置缺少的來源', '判定'], d, [6, 8, 6, 8, 12, 30, 44, 26, 18, 8], flag=lambda r: r[-1] == '缺來源')
# 使用頻率、MP
d = []
for ver, G, src in (('v21.5', OLD, {j: {o['st']: [BASE[j]] + o['a'] for o in LD['old'][j]} for j in ORDER}), ('V762', V0, {j: {st: NEW[j][st][0] for st in NEW[j]} for j in ORDER})):
    for j in ORDER:
        for st in ('均衡', '輸出', '續戰'):
            for dg in DGS(j):
                g = G.get((j, st, dg))
                if not g or not g['n']: continue
                act = g['act'] or 1; n = g['n']
                use = '、'.join(f"{nm(k)} {v / act * 100:.1f}%" for k, v in g['use'].most_common(7))
                mpg = '、'.join(f"{k} {v / n:.0f}" for k, v in g['mpG'].most_common())
                d.append([ver, j, st, DGN[dg], n, round(g['w'] / n * 100, 1), use, round(g['mpCost'] / n), mpg or '—', round(g['starve'] / act * 100, 1), '已知問題' if ver == 'V762' and (j, st) in ISSUE else ''])
sheet('使用頻率與MP', ['版本', '職業', '配置', '副本', '樣本（趟）', '通關率%', '技能使用頻率（%行動）', 'MP消耗／趟', '回魔來源（MP／趟）', '缺魔率%', '備註'], d, [6, 8, 6, 10, 7, 7, 60, 8, 44, 7, 8], flag=lambda r: r[-1] == '已知問題')
# 通關率
d = []
for j in ORDER:
    for st in ('均衡', '輸出', '續戰'):
        for dg in DGS(j):
            o = OLD.get((j, st, dg)); a = V0.get((j, st, dg)); b = V1.get((j, st, dg)); c = V7.get((j, st, dg))
            f = lambda g: (g['n'], round(g['w'] / g['n'] * 100, 1)) if g and g['n'] else ('', '')
            row = [j, st, DGN[dg], *f(o), *f(a), *f(b), *f(c)]
            d.append(row + ['已知問題' if (j, st) in ISSUE else ''])
sheet('通關率與樣本', ['職業', '配置', '副本', 'v21.5 樣本', 'v21.5 通關率%', 'V762 樣本', 'V762 通關率%', '＋職業回魔 樣本', '＋職業回魔 通關率%', '整合 樣本', '整合 通關率%', '備註'], d, [8, 6, 10, 8, 9, 8, 9, 8, 9, 8, 9, 8], flag=lambda r: r[-1] == '已知問題')
# 未裝備回魔被動
d = []
for j in ORDER:
    rk = MPREG.get(j)
    for o in LD['old'][j]:
        if rk not in o['p']: d.append(['v21.5', j, o['st'], rk, nm(rk), SK[rk]['lv'], '、'.join(nm(k) for k in o['p']), '未裝備'])
    for st in ('均衡', '輸出', '續戰'):
        P = NEW[j][st][1]
        if rk not in P: d.append(['V762', j, st, rk, nm(rk), SK[rk]['lv'], '、'.join(nm(k) for k in P), '未裝備'])
        for lv in (50, 100) if j not in ADV else (30,):
            sub = LD['sub'][j].get(f'{st}|{lv}')
            if sub and rk in P and rk not in sub['p']: d.append(['V762（替補後）', j, st + f' Lv{lv}', rk, nm(rk), SK[rk]['lv'], '、'.join(nm(k) for k in sub['p']), '未解鎖，替補為空'])
sheet('未裝備回魔被動', ['版本', '職業', '配置', 'V762 職業回魔技能', '名稱', '解鎖Lv', '該配置實際被動', '狀態'], d, [12, 8, 12, 10, 12, 6, 40, 14])
# 替補
d = []
for j in ORDER:
    for st in ('均衡', '輸出', '續戰'):
        for lv in ((30,) if j in ADV else (50, 100)):
            s = LD['sub'][j][f'{st}|{lv}']
            d.append([j, st, lv, s['full'], '是' if lv >= s['full'] else '否', '、'.join(f'{k} {nm(k)}' for k in s['a']), '、'.join(f'{k} {nm(k)}' for k in s['p']), '、'.join(s['log']) or '—', len(s['a']), len(s['p'])])
sheet('替補配置（測試等級）', ['職業', '配置', '等級', '完整解鎖Lv', '已全解鎖', '實際主動', '實際被動', '替補紀錄（原→替補）', '主動數', '被動數'], d, [8, 6, 6, 8, 6, 40, 34, 40, 6, 6], flag=lambda r: r[4] == '否')
# 已知問題
def win(G, j, st, dg):
    g = G.get((j, st, dg)); return f"{g['w'] / g['n'] * 100:.0f}%（{g['n']}趟）" if g and g['n'] else '—'
I = [
 ('主教高階均衡、續戰缺少有效治療', 'V762 主教均衡＝'+'、'.join(nm(k) for k in NEW['主教']['均衡'][0])+'；續戰＝'+'、'.join(nm(k) for k in NEW['主教']['續戰'][0])+'。兩套都沒有大治療 J11S10（'+nm('J11S10')+'）。', f"均衡：v21.5 {win(OLD,'主教','均衡',3)} → V762 {win(V0,'主教','均衡',3)}；續戰：{win(OLD,'主教','續戰',3)} → {win(V0,'主教','續戰',3)}", 'V762 新配置／通關率與樣本'),
 ('大魔導士續戰缺少星火爆裂', 'V762 大魔導士續戰＝'+'、'.join(nm(k) for k in NEW['大魔導士']['續戰'][0])+'，沒有星火爆裂 J07S2（'+nm('J07S2')+'，主要輸出與灼燒來源）。', f"高階：v21.5 {win(OLD,'大魔導士','續戰',3)} → V762 {win(V0,'大魔導士','續戰',3)}", 'V762 新配置／依賴與觸發來源'),
 ('法師續戰元素交織缺少灼燒來源', 'V762 法師續戰主動＝'+'、'.join(nm(k) for k in NEW['法師']['續戰'][0])+'；被動含 J02S6 '+nm('J02S6')+'（'+(SK['J02S6'].get('fxTbl') or '')+'），但沒有灼燒來源（'+nm('J02S2')+' J02S2 等）。', f"初階：v21.5 {win(OLD,'法師','續戰',0)} → V762 {win(V0,'法師','續戰',0)}", '依賴與觸發來源'),
 ('刺客新版配置退步', '中階三套 V762 配置都明顯低於 v21.5；高階均衡退步，輸出、續戰與 v21.5 差不多（都很低）。', f"中階 均衡 {win(OLD,'刺客','均衡',1)}→{win(V0,'刺客','均衡',1)}、輸出 {win(OLD,'刺客','輸出',1)}→{win(V0,'刺客','輸出',1)}、續戰 {win(OLD,'刺客','續戰',1)}→{win(V0,'刺客','續戰',1)}；高階 均衡 {win(OLD,'刺客','均衡',3)}→{win(V0,'刺客','均衡',3)}、輸出 {win(OLD,'刺客','輸出',3)}→{win(V0,'刺客','輸出',3)}、續戰 {win(OLD,'刺客','續戰',3)}→{win(V0,'刺客','續戰',3)}", '配置對照／使用頻率與MP'),
 ('職業回魔被動未裝備', 'v21.5 原配置多數沒有放回魔被動；V762 雖放入，但多數回魔被動解鎖等級 69～90，Lv50 測試時替補為空。', '見「未裝備回魔被動」工作表', '未裝備回魔被動／替補配置'),
 ('自動補給與必定格擋的測試變數混合', 'V762 補給模式的測試同時改了兩件事：①喝藥門檻與冷卻 ②危險預告時必定格擋（現行全自動約 30%）。補給三模式的通關率差異無法單獨歸因於藥水。', '節省 82.8%、均衡 84.0%、安全 87.0%（22 格平均）；新配置現行喝藥 76.8%', '（V762_IMPLEMENT_REPORT §4-2）'),
 ('同行者嘲諷及代擋承傷問題', '①蓋爾現行組的嘲諷次數沒有量測（只在候選組量測），候選組每趟約 31 次嘲諷。②蓋爾候選的代擋承傷（2,327～2,526／趟）反而高於現行（1,752），因為嘲諷保留且候選代擋率另外疊加。③所有同行候選仍 100% 通關，代擋與攻擊不是有效槓桿。', '露娜現行 277 秒／蓋爾現行 368 秒 → 候選 324～520 秒', '（V762_IMPLEMENT_REPORT §5）'),
]
sheet('已知問題', ['問題', '內容', '數據', '相關工作表'], [list(x) for x in I], [30, 70, 50, 26])
wb.move_sheet('已知問題', offset=-(len(wb.sheetnames) - 2))
wb.save('V762_LOADOUT_DATA.xlsx'); print('saved')
