"""Read-only saved-run replay verification; never emits player state or identifiers."""
import json
import pathlib
import shutil
import sqlite3
import subprocess
import sys
from contextlib import closing

ROOT = pathlib.Path(__file__).resolve().parent.parent


def main():
    backup = pathlib.Path(sys.argv[1]).resolve(strict=True)
    game_root = pathlib.Path(sys.argv[2]).resolve(strict=True) if len(sys.argv) > 2 else ROOT
    with closing(sqlite3.connect(backup.as_uri() + '?mode=ro', uri=True)) as conn:
        conn.execute('PRAGMA query_only=ON')
        rows = conn.execute('SELECT S0,ui0,rng0,seed0,tseq0,lastT0,log,last FROM play_runs').fetchall()
    jobs, expected = [], {}
    for i, row in enumerate(rows, 1):
        state, ui, rng, seed, tseq, last_t, log, last = row
        jobs.append({'id': i, 'op': 'open', 'S': state, 'ui': json.loads(ui or '{}'), 'rng': json.loads(rng) if rng else None, 'seed': seed, 'tseq': tseq, 'lastT': last_t, 'log': json.loads(log or '[]')})
        expected[i] = (json.loads(last).get('chunk') or {}).get('h') if last else None
        jobs[-1]['expectedH'] = expected[i]
    jobs.append({'id': len(jobs) + 1, 'op': 'close'})
    result = subprocess.run([shutil.which('node') or r'C:\Program Files\nodejs\node.exe', str(game_root / 'tools/play_worker.js'), str(game_root)], input='\n'.join(json.dumps(job, ensure_ascii=False) for job in jobs) + '\n', text=True, encoding='utf-8', stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=90, cwd=ROOT)
    outcomes = {}
    for line in result.stdout.splitlines():
        try:
            response = json.loads(line)
        except ValueError:
            continue
        if response.get('id') in expected:
            outcomes[response['id']] = response
    counts = {'runs': len(rows), 'matched': 0, 'mismatch': 0, 'missingExpectedHash': 0, 'workerError': 0, 'replayActionError': 0}
    for key, wanted in expected.items():
        response = outcomes.get(key)
        if wanted is None:
            counts['missingExpectedHash'] += 1
        elif not response or not response.get('ok'):
            counts['workerError'] += 1
        elif (response.get('res') or {}).get('bad') or (response.get('res') or {}).get('err'):
            counts['replayActionError'] += 1
        elif response.get('h') != wanted:
            counts['mismatch'] += 1
        else:
            counts['matched'] += 1
    passed = counts['matched'] == counts['runs'] and result.returncode == 0
    report = {'status': 'PASS' if passed else 'FAIL', **counts, 'source': 'read-only SQLite backup', 'productionDatabaseWritten': False, 'playerDataIncluded': False}
    report_file = 'v245-existing-run-replay-baseline.json' if len(sys.argv) > 2 else 'v245-existing-run-replay.json'
    (ROOT / 'docs' / report_file).write_text(json.dumps(report, indent=2), encoding='utf-8')
    print(json.dumps(report))
    return 0 if passed else 1


if __name__ == '__main__':
    sys.exit(main())
