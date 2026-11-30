"""Optional read-only real-run restart test. Pass private SQLite backup path explicitly."""
import json
import pathlib
import shutil
import sqlite3
import subprocess
import sys
from contextlib import closing

ROOT = pathlib.Path(__file__).resolve().parent.parent


def worker(jobs):
    jobs = jobs + [{'id': 99, 'op': 'close'}]
    proc = subprocess.run([shutil.which('node'), str(ROOT / 'tools/play_worker.js'), str(ROOT)], input='\n'.join(json.dumps(job, ensure_ascii=False) for job in jobs) + '\n', text=True, encoding='utf-8', capture_output=True, timeout=60, cwd=ROOT)
    assert proc.returncode == 0, 'isolated worker process'
    return {row['id']: row for row in map(json.loads, proc.stdout.splitlines())}


def main():
    if len(sys.argv) < 2:
        print(json.dumps({'status': 'SKIP', 'reason': 'private backup path required; no production database accessed'}))
        return 0
    backup = pathlib.Path(sys.argv[1]).resolve(strict=True)
    with closing(sqlite3.connect(backup.as_uri() + '?mode=ro', uri=True)) as conn:
        conn.execute('PRAGMA query_only=ON')
        rows = conn.execute('SELECT S0,ui0,rng0,seed0,tseq0,lastT0,log,last FROM play_runs').fetchall()
    counts = {'runs': len(rows), 'originalHashMatched': 0, 'stepWithoutStateChange': 0, 'normalTimerOrATBStateChange': 0, 'newRuleMarker': 0, 'freshWorkerMixedHashMatched': 0, 'freshWorkerMixedStateMatched': 0, 'profilePersisted': 0, 'profileAutoDetected': {}, 'failureCategories': {}}
    for row in rows:
        try:
            state, ui, rng, seed, tseq, last_t, log, last = row
            old_log = json.loads(log or '[]')
            expected = json.loads(last)['chunk']['h']
            job = {'id': 1, 'op': 'open', 'S': state, 'ui': json.loads(ui or '{}'), 'rng': json.loads(rng) if rng else None, 'seed': seed, 'tseq': tseq, 'lastT': last_t, 'log': old_log, 'expectedH': expected}
            result = worker([job, {'id': 2, 'op': 'view', 'full': True}, {'id': 3, 'op': 'step', 'acts': [], 'want': 0, 'seed': 'synthetic-restart245', 'dseed': 'synthetic-restart-drop245', 'now': last_t}, {'id': 4, 'op': 'view', 'full': True}])
            opened, step = result[1], result[3]
            assert opened.get('ok') and opened.get('h') == expected, 'originalHash'
            counts['originalHashMatched'] += 1
            profile = opened['rulesVersion']
            counts['profileAutoDetected'][profile] = counts['profileAutoDetected'].get(profile, 0) + 1
            if result[2]['S'] == result[4]['S']:
                counts['stepWithoutStateChange'] += 1
            else:
                # Existing want=0 means default step duration; due timers/ATB may
                # legitimately settle rewards. Verify their committed log exactly.
                assert any(entry[0] in ('t', 's') for entry in step['log']), 'unloggedStateChange'
                counts['normalTimerOrATBStateChange'] += 1
            assert step.get('ok') and step['log'][0][0] == 'k' and step['log'][0][4] == '24.5', 'newRuleMarker'
            counts['newRuleMarker'] += 1
            fresh_job = dict(job, log=old_log + step['log'], expectedH=step['h'], rulesVersion=profile)
            reopened = worker([fresh_job, {'id': 2, 'op': 'view', 'full': True}])
            replayed = reopened[1]
            assert replayed.get('ok') and replayed.get('h') == step['h'], 'freshMixedHash'
            counts['freshWorkerMixedHashMatched'] += 1
            assert reopened[2]['S'] == result[4]['S'], 'freshMixedState'
            counts['freshWorkerMixedStateMatched'] += 1
            assert replayed.get('rulesVersion') == profile, 'profileProvenance'
            counts['profilePersisted'] += 1
        except Exception as exc:
            category = str(exc) if isinstance(exc, AssertionError) else type(exc).__name__
            if category not in {'originalHash', 'unloggedStateChange', 'newRuleMarker', 'freshMixedHash', 'freshMixedState', 'profileProvenance', 'isolated worker process'}:
                category = 'workerOrFixtureError'
            counts['failureCategories'][category] = counts['failureCategories'].get(category, 0) + 1
    passed = not counts['failureCategories'] and counts['freshWorkerMixedHashMatched'] == counts['runs']
    report = {'status': 'PASS' if passed else 'FAIL', **counts, 'backupOpenedReadOnly': True, 'productionDatabaseWritten': False, 'playerDataIncluded': False}
    (ROOT / 'docs/v245-backup-restart-test.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
    print(json.dumps(report))
    return 0 if passed else 1


if __name__ == '__main__':
    sys.exit(main())
