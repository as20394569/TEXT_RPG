"""Bounded read-only saved-run stability/restart regression; emits aggregate counts only."""
import argparse
import hashlib
import json
import pathlib
import sqlite3
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from test_v245_backup_restart import ROOT, worker


def source_hash():
    files = sorted([ROOT / 'index.html', *ROOT.glob('*.js'), ROOT / 'tools/play_worker.js'])
    digest = hashlib.sha256()
    for file in files:
        digest.update(file.name.encode())
        digest.update(file.read_bytes())
    return digest.hexdigest()


def check_case(case):
    group, position, row = case
    try:
        state, ui, rng, seed, tseq, last_t, log, last = row
        old_log = json.loads(log or '[]')
        expected = json.loads(last)['chunk']['h']
        job = {'id': 1, 'op': 'open', 'S': state, 'ui': json.loads(ui or '{}'), 'rng': json.loads(rng) if rng else None, 'seed': seed, 'tseq': tseq, 'lastT': last_t, 'log': old_log, 'expectedH': expected}
        result = worker([job, {'id': 2, 'op': 'view', 'full': True}, {'id': 3, 'op': 'step', 'acts': [], 'want': 0, 'seed': 'stability245', 'dseed': 'stability-drop245', 'now': last_t}, {'id': 4, 'op': 'view', 'full': True}])
        opened, step = result[1], result[3]
        assert opened.get('ok') and opened.get('h') == expected, 'originalHash'
        profile = opened['rulesVersion']
        assert step.get('ok') and step['log'][0][4] == '24.5', 'newMarker'
        if result[2]['S'] != result[4]['S']:
            assert any(entry[0] in ('t', 's') for entry in step['log']), 'unloggedStateChange'
        mixed = dict(job, log=old_log + step['log'], expectedH=step['h'], rulesVersion=profile)
        fresh = worker([mixed, {'id': 2, 'op': 'view', 'full': True}])
        assert fresh[1].get('ok') and fresh[1].get('h') == step['h'], 'freshMixedHash'
        assert fresh[2]['S'] == result[4]['S'], 'freshMixedState'
        assert fresh[1]['rulesVersion'] == profile, 'profileProvenance'
        return {'group': group, 'position': position, 'profile': profile, 'passed': True}
    except Exception as exc:
        category = str(exc) if isinstance(exc, AssertionError) else 'workerOrFixtureError'
        if category not in {'originalHash', 'newMarker', 'unloggedStateChange', 'freshMixedHash', 'freshMixedState', 'profileProvenance'}:
            category = 'workerOrFixtureError'
        return {'group': group, 'position': position, 'passed': False, 'category': category}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('backups', nargs='*')
    parser.add_argument('--rounds', type=int, default=12)
    args = parser.parse_args()
    if not args.backups:
        print(json.dumps({'status': 'SKIP', 'reason': 'private backup paths required'}))
        return 0
    assert 1 <= args.rounds <= 12, 'bounded verification rounds'
    before = source_hash()
    groups, cases = [], []
    for group, backup in enumerate(args.backups):
        path = pathlib.Path(backup).resolve(strict=True)
        with closing(sqlite3.connect(path.as_uri() + '?mode=ro', uri=True)) as conn:
            conn.execute('PRAGMA query_only=ON')
            rows = conn.execute('SELECT S0,ui0,rng0,seed0,tseq0,lastT0,log,last FROM play_runs').fetchall()
        groups.append({'runs': len(rows), 'rounds': args.rounds, 'attempts': len(rows) * args.rounds, 'passed': 0, 'failureCategories': {}})
        cases.extend((group, position, row) for _ in range(args.rounds) for position, row in enumerate(rows))
    profiles = {}
    with ThreadPoolExecutor(max_workers=4) as pool:
        for result in pool.map(check_case, cases):
            group = groups[result['group']]
            if result['passed']:
                group['passed'] += 1
                profiles.setdefault((result['group'], result['position']), set()).add(result['profile'])
            else:
                category = result['category']
                group['failureCategories'][category] = group['failureCategories'].get(category, 0) + 1
    unchanged = source_hash() == before
    profile_changes = sum(len(values) != 1 for values in profiles.values())
    passed = unchanged and not profile_changes and all(group['passed'] == group['attempts'] for group in groups)
    report = {'status': 'PASS' if passed else 'FAIL', 'groups': groups, 'originalAndMixedFreshWorkerHashAndStateExact': passed, 'profileSelectionChanges': profile_changes, 'sourceFilesUnchangedDuringVerification': unchanged, 'sourceFingerprint': before, 'backupOpenedReadOnly': True, 'productionDatabaseWritten': False, 'playerDataIncluded': False}
    (ROOT / 'docs/v245-replay-stability-test.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
    print(json.dumps(report))
    return 0 if passed else 1


if __name__ == '__main__':
    raise SystemExit(main())
