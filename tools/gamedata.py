# 遊戲資料單一來源：data/game_data.xlsx  ⇄  v6data.js
#   python tools/gamedata.py build    xlsx → v6data.js（改數值請改 Excel，再執行這個）
#   python tools/gamedata.py export   v6data.js → xlsx（只在 Excel 遺失或第一次建立時用）
#   python tools/gamedata.py check    確認 v6data.js 與 Excel 完全一致（測試用，不一致會失敗）
# 取代舊的 tools/v6gen.py（它讀的 .docs/v6/v75.json 不在版本庫裡，且 v20.9 之後的修改都直接改在 v6data.js）
import json, os, sys
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
JS = os.path.join(ROOT, 'v6data.js')
XL = os.path.join(ROOT, 'data', 'game_data.xlsx')
HEAD = '/* 自動產生：tools/gamedata.py build ← data/game_data.xlsx。不要手改，改 Excel 後重新產生 */\n'
EQ_STATS = ['atk', 'mag', 'def', 'mres', 'hp', 'mp']
DESC = {
    'EQ': '裝備模板：每種類型 Lv1～100 一列；name 每 10 級換一次', 'RAR': '稀有度', 'AFF': '詞條', 'TIER': '詞條品質',
    'DROP': '掉落機率', 'ENH': '強化（第 0 列為 +0）', 'JOBEQ': '職業可用裝備', 'MYTH': '神話效果', 'SKILL': '職業技能',
    'MLV': '怪物等級範圍（每列 13 欄）', 'MRANK': '怪物階級', 'MROLE': '怪物定位', 'MRACE': '怪物種族', 'MSK': '怪物技能模板',
    'MPASS': '怪物被動', 'PHASE': '首領階段', 'MAI': '怪物 AI', 'STAT': '異常與增益狀態', 'ZONE': '地圖與首領',
    'ELEM': '傷害相剋', 'TAL': '天賦', 'SET': '套裝', 'MAT': '素材', 'CONS': '消耗品', 'GEM': '寶石', 'EVT': '事件',
    'QUEST': '任務', 'ACH': '成就', 'RECO': '職業推薦配點', 'RULE': '系統規則文字', 'GRPM': '怪物群組', 'GRPP': '群組機率',
    'MLIST': '怪物名單', 'FLOW': '探索流程', 'FORKW': '岔路權重', 'DUNG': '副本', 'INIT': '職業初始屬性',
    'LOAD': '推薦技能配置', 'GTPL': '群組模板', 'STYLE': '裝備流派（套裝、神話的 sty 欄對應這裡）'}


def read_js():
    s = open(JS, encoding='utf8').read()
    body = s.split('const V6=', 1)[1].rstrip()
    assert body.endswith(';')
    return json.loads(body[:-1])


def js_text(V):
    return HEAD + 'const V6=' + json.dumps(V, ensure_ascii=False, separators=(',', ':')) + ';\n'


def _cell(v):
    if isinstance(v, (list, dict)):
        return json.dumps(v, ensure_ascii=False, separators=(',', ':'))
    return v


def export(V, path=XL):
    wb = Workbook()
    info = wb.active
    info.title = '說明'
    info.append(['表', '說明', '格式'])
    bold = Font(bold=True, color='FFFFFF')
    fill = PatternFill('solid', fgColor='1F4E78')
    order = []
    for name, val in V.items():
        ws = wb.create_sheet(name)
        order.append(name)
        if name == 'EQ':
            fmt = 'eq'
            ws.append(['key', 'slot', 'type', 'occ', 'lv', 'name'] + EQ_STATS)
            for k, e in val.items():
                for lv in range(1, 101):
                    ws.append([k, e['slot'], e['type'], e['occ'], lv, e['n'][(lv - 1) // 10]] +
                              [e['st'][s][lv - 1] if s in e['st'] else None for s in EQ_STATS])
        elif name == 'RULE':
            fmt = 'rule'
            ws.append(['分類', '項目', '內容'])
            for a, d in val.items():
                for b, c in d.items():
                    ws.append([a, b, c])
        elif isinstance(val, dict):
            fmt = 'dict'
            ws.append(['key', 'value|json'])
            for a, b in val.items():
                ws.append([a, _cell(b)])
        elif val and all(isinstance(r, list) for r in val):
            fmt = 'rows'
            w = max(len(r) for r in val)
            ws.append(['c%d' % i for i in range(w)] + ['len'])
            for r in val:
                ws.append(list(r) + [None] * (w - len(r)) + [len(r)])
        else:
            fmt = 'list'
            keys = []
            for r in val:
                for a in r:
                    if a not in keys:
                        keys.append(a)
            nest = {a for r in val for a in keys if isinstance(r.get(a), (list, dict))}
            ws.append([a + ('|json' if a in nest else '') for a in keys])
            for r in val:
                ws.append([_cell(r[a]) if a in r else None for a in keys])
        for c in ws[1]:
            c.font = bold
            c.fill = fill
        ws.freeze_panes = 'A2'
        for row in ws.iter_rows(min_row=2):
            for c in row:
                if isinstance(c.value, str) and c.value.startswith('='):
                    c.data_type = 's'
        info.append([name, DESC.get(name, ''), fmt])
    info.column_dimensions['B'].width = 50
    os.makedirs(os.path.dirname(path), exist_ok=True)
    wb.save(path)
    return order


def _num(v):
    if isinstance(v, float) and v.is_integer() and abs(v) < 1e15:
        return int(v)
    return v


def build(path=XL):
    wb = load_workbook(path, data_only=False)
    info = wb['說明']
    V = {}
    for name, _, fmt in info.iter_rows(min_row=2, values_only=True):
        if not name:
            continue
        ws = wb[name]
        rows = list(ws.iter_rows(values_only=True))
        head = list(rows[0])
        data = [[_num(x) for x in r] for r in rows[1:] if any(x is not None for x in r)]
        if fmt == 'eq':
            out = {}
            for r in data:
                k, slot, typ, occ, lv, nm = r[:6]
                e = out.setdefault(k, {'slot': slot, 'type': typ, 'occ': occ, 'n': [None] * 10, 'st': {s: [None] * 100 for s in EQ_STATS}})
                e['n'][(lv - 1) // 10] = nm
                for s, v in zip(EQ_STATS, r[6:12]):
                    e['st'][s][lv - 1] = v
            for e in out.values():
                e['st'] = {s: v for s, v in e['st'].items() if any(x is not None for x in v)}
            V[name] = out
        elif fmt == 'rule':
            out = {}
            for a, b, c in data:
                out.setdefault(a, {})[b] = c
            V[name] = out
        elif fmt == 'dict':
            V[name] = {a: json.loads(b) for a, b in data}
        elif fmt == 'rows':
            V[name] = [list(r[:r[-1]]) for r in data]
        else:
            out = []
            for r in data:
                o = {}
                for h, v in zip(head, r):
                    if h is None:
                        continue
                    if h.endswith('|json'):
                        o[h[:-5]] = json.loads(v) if v is not None else None
                    elif v is not None:
                        o[h] = v
                    else:
                        o[h] = ''
                out.append(o)
            V[name] = out
    return V


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'check'
    if cmd == 'export':
        export(read_js())
        print('exported', XL)
    elif cmd == 'build':
        open(JS, 'w', encoding='utf8').write(js_text(build()))
        print('built', JS)
    elif cmd == 'check':
        ok = js_text(build()) == open(JS, encoding='utf8').read()
        print(json.dumps({'status': 'PASS' if ok else 'FAIL', 'source': 'data/game_data.xlsx', 'target': 'v6data.js'}))
        sys.exit(0 if ok else 1)
    else:
        sys.exit('usage: gamedata.py build|export|check')
