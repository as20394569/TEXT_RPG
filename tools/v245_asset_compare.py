"""Read-only asset comparison of two SQLite backups. Never emits player data.

Usage: python tools/v245_asset_compare.py before.db after-copy.db [--out report.json]
Both connections use mode=ro plus PRAGMA query_only. No migration/import occurs.
"""
import argparse
import hashlib
import json
import sqlite3
from contextlib import closing
from pathlib import Path

GROUPS = {
    'level_experience': ('lv', 'exp', 'pts', 'sp', 'attr', 'tal', 'skl'),
    'gold': ('gold',),
    'equipment_all_properties': ('gear', 'gbox', 'eq'),
    'enhancement': (),
    'sockets': (),
    'items': ('items',),
    'quests': ('main', 'side', 'nst', 'q6', 'q6d', 'cleared'),
    'achievements_collection': ('ach', 'dex', 'title', 'st'),
    'npc_warehouse': (),
    'npc_orders_food': (),
    'npc_bounty_progress_rewards': (),
    'daily_weekly_fortune': ('daily', 'wk', 'fort'),
}
TABLES = ('mk_pending', 'mk_listings', 'market', 'mail', 'items',
          'acct_titles', 'acct_show', 'acct_cos', 'acct_cos_sel', 'play_done')


def canonical(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(',', ':'))


def connect_ro(path):
    con = sqlite3.connect(Path(path).resolve().as_uri() + '?mode=ro', uri=True)
    con.row_factory = sqlite3.Row
    con.execute('PRAGMA query_only=ON')
    return con


def read_assets(path):
    with closing(connect_ro(path)) as con:
        tables = {r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        chars = {}
        if 'chars' in tables:
            for row in con.execute('SELECT acc_id,S FROM chars ORDER BY acc_id'):
                chars[row['acc_id']] = json.loads(row['S'])
        records = {}
        for table in TABLES:
            if table not in tables:
                records[table] = None
                continue
            # Comparison stays in memory; identifiers, messages and asset values are not emitted.
            records[table] = sorted(canonical(dict(r)) for r in con.execute('SELECT * FROM ' + table))
        runs = {}
        if 'play_runs' in tables:
            for row in con.execute('SELECT * FROM play_runs ORDER BY acc_id'):
                runs[row['acc_id']] = dict(row)
        return chars, records, runs


def category(s, key):
    npc = s.get('npc') or {}
    if key in ('enhancement', 'sockets'):
        gears = list(s.get('gear') or []) + list(s.get('gbox') or []) + list((npc.get('wh') or {}).get('g') or [])
        field = 'p' if key == 'enhancement' else 'sock'
        return sorted((canonical([g.get('u'), g.get(field)]) for g in gears if isinstance(g, dict)))
    if key == 'npc_warehouse':
        return npc.get('wh')
    if key == 'npc_orders_food':
        return {k: npc.get(k) for k in ('ord', 'food')}
    if key == 'npc_bounty_progress_rewards':
        bounty = npc.get('bq') or {}
        return {k: bounty.get(k) for k in ('act', 'done')}
    return {k: s.get(k) for k in GROUPS[key]}


def compare(before, after):
    a, at, ar = read_assets(before)
    b, bt, br = read_assets(after)
    common = sorted(a.keys() & b.keys())
    categories = {}
    for key in GROUPS:
        changed = sum(canonical(category(a[x], key)) != canonical(category(b[x], key)) for x in common)
        categories[key] = {'compared': len(common), 'changed_characters': changed, 'equal': changed == 0}
    # Equipment objects retain all nested fields: enhancement, sockets, sets, mythics, affixes, binding.
    tables = {key: {'before_count': len(at[key]) if at[key] is not None else None,
                    'after_count': len(bt[key]) if bt[key] is not None else None,
                    'equal': at[key] == bt[key]} for key in TABLES}
    run_common = ar.keys() & br.keys()
    run_core = ('run', 'ver0', 'S0', 'ui0', 'rng0', 'seed0', 'tseq0', 'lastT0', 'log', 'tm', 'k', 'last', 'vt', 'started', 'rkey')
    run_changed = sum(any(ar[x].get(k) != br[x].get(k) for k in run_core) for x in run_common)
    result = {
        'status': 'PASS', 'read_only': True, 'contains_player_identifiers_or_values': False,
        'characters': {'before': len(a), 'after': len(b), 'missing': len(a.keys()-b.keys()), 'added': len(b.keys()-a.keys())},
        'categories': categories, 'asset_tables': tables,
        'pending_explorations': {'before': len(ar), 'after': len(br), 'missing': len(ar.keys()-br.keys()),
                                 'added': len(br.keys()-ar.keys()), 'changed_committed_records': run_changed},
        'scope': 'Stored assets and committed exploration inputs only; replay-derived effective assets require separate worker equality tests.',
    }
    if (a.keys() != b.keys() or any(not v['equal'] for v in categories.values()) or
            any(not v['equal'] for v in tables.values()) or ar.keys() != br.keys() or run_changed):
        result['status'] = 'FAIL'
    return result


def digest(path):
    with Path(path).open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('before')
    ap.add_argument('after')
    ap.add_argument('--out')
    args = ap.parse_args()
    paths = [Path(args.before), Path(args.after)]
    hashes = [digest(p) for p in paths]
    result = compare(*paths)
    result['input_files_unchanged'] = hashes == [digest(p) for p in paths]
    if not result['input_files_unchanged']:
        result['status'] = 'FAIL'
    content = json.dumps(result, ensure_ascii=False, indent=2)
    if args.out:
        target = Path(args.out).resolve()
        if target in [p.resolve() for p in paths]:
            ap.error('report output cannot replace an input database')
        target.write_text(content + '\n', encoding='utf-8')
    print(content)
    return 0 if result['status'] == 'PASS' else 1


if __name__ == '__main__':
    raise SystemExit(main())
