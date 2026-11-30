"""Private, read-only six-runtime diagnosis. Reports paths/types only, never player values."""
import json
import os
import pathlib
import re
import shutil
import sqlite3
import subprocess
import sys
from contextlib import closing

ROOT = pathlib.Path(__file__).resolve().parent.parent
PRIVATE = pathlib.Path(os.environ['USERPROFILE']) / '.codex/tmp/v245-history-diagnostic'
VERSIONS = [('24.1', '53752c0'), ('24.1.1', '7a0c771'), ('24.2', '4be5ae8'), ('24.3', '7c9aacb'), ('24.4', '1bed95e'), ('24.5', 'aadfff1')]
SNAP = """function __diag(e,i){window.__DIAG.push({i,kind:typeof e==='string'?e:e[0],action:Array.isArray(e)&&e[0]==='a'?e[1]:null,S:JSON.stringify(S),h:authHash(JSON.stringify(S)),hcore:authHashCore(S),rng:AUTH.rng?AUTH.rng.s.slice():null,rngD:AUTH.rngD?AUTH.rngD.s.slice():null,randomCalls:window.__RAND.length,battle:B?{kind:B.kind,L:B.L,rt:B.rt?{t:B.rt.t,pg:B.rt.pg}:null}:null})};\n"""
RNG_WRAP = """window.__RAND=[];window.__DIAG=[];const __diagNext=authNext;authNext=function(r){const before=r.s.slice(),v=__diagNext(r);window.__RAND.push({before,after:r.s.slice(),stack:String(new Error().stack).split('\\n').slice(2,9).map(s=>s.trim().split(' ')[1])});return v};"""


def runtime(rev, dest):
    dest.mkdir(parents=True, exist_ok=True)
    paths = subprocess.check_output(['git', 'ls-tree', '-r', '--name-only', rev], cwd=ROOT, text=True).splitlines()
    for name in paths:
        if name == 'index.html' or '/' not in name and name.endswith('.js') or name in ('tools/play_worker.js', 'tools/jsdom_bundle.js', 'tools/sim_worker.js', 'art/list.json'):
            target = dest / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(subprocess.check_output(['git', 'show', rev + ':' + name], cwd=ROOT))
    p = dest / 'play11.js'
    source = p.read_text(encoding='utf-8')
    source = source.replace('function replay(log,R){', SNAP + 'function replay(log,R){')
    needle = '}else run1(e,null,R)}}'
    assert needle in source
    source = source.replace(needle, '}else run1(e,null,R);__diag(e,i)}}')
    source = source.replace('  const R=nres();replay(j.log||[],R);', "  window.__DIAG=[];window.__RAND=[];__diag('initial',-1);const R=nres();replay(j.log||[],R);")
    p.write_text(source, encoding='utf-8')
    p = dest / 'tools/play_worker.js'
    source = p.read_text(encoding='utf-8')
    # Fix only the unrecorded native visual random stream, before AUTH captures it.
    # AUTH's seeded gameplay/drop RNG and all original input seeds remain intact.
    assert 'w.__AUTHW = 1;' in source
    source = source.replace('w.__AUTHW = 1;', 'w.Math.random=()=>.999999;w.__AUTHW = 1;')
    source = source.replace('  DIRTY = false;', '  W.eval(' + json.dumps(RNG_WRAP) + ');\n  DIRTY = false;')
    source = source.replace("  if (j.op === 'ping')", "  if (j.op === 'diagnostic') return JSON.parse(W.eval('JSON.stringify({trace:window.__DIAG,random:window.__RAND})'));\n  if (j.op === 'ping')")
    p.write_text(source, encoding='utf-8')


def execute(dest, job):
    jobs = [dict(job, id=1, op='open'), {'id': 2, 'op': 'diagnostic'}, {'id': 3, 'op': 'close'}]
    proc = subprocess.run([shutil.which('node'), str(dest / 'tools/play_worker.js'), str(dest)], input='\n'.join(json.dumps(j, ensure_ascii=False) for j in jobs) + '\n', cwd=dest, text=True, encoding='utf-8', capture_output=True, timeout=50)
    assert proc.returncode == 0, 'diagnostic worker failed'
    outputs = {entry['id']: entry for entry in map(json.loads, proc.stdout.splitlines())}
    assert outputs[1].get('ok'), 'diagnostic open failed'
    return {'open': outputs[1], **outputs[2]}


def differences(a, b, prefix='S'):
    def name(v):
        return 'null' if v is None else 'object' if isinstance(v, dict) else 'array' if isinstance(v, list) else type(v).__name__
    if type(a) != type(b):
        return [{'path': prefix, 'oldType': name(a), 'newType': name(b)}]
    if isinstance(a, dict):
        out = []
        for key in sorted(set(a) | set(b)):
            if key not in a or key not in b:
                out.append({'path': prefix + '.' + key, 'oldType': name(a[key]) if key in a else 'missing', 'newType': name(b[key]) if key in b else 'missing'})
            else:
                out += differences(a[key], b[key], prefix + '.' + key)
        return out
    if isinstance(a, list):
        if len(a) != len(b):
            return [{'path': prefix, 'oldType': 'array', 'newType': 'array', 'lengthChanged': True}]
        return [d for i, (x, y) in enumerate(zip(a, b)) for d in differences(x, y, prefix + '[' + str(i) + ']')]
    return [] if a == b else [{'path': prefix, 'oldType': name(a), 'newType': name(b)}]


def main():
    PRIVATE.mkdir(parents=True, exist_ok=True)
    backup = pathlib.Path(sys.argv[1]).resolve(strict=True)
    with closing(sqlite3.connect(backup.as_uri() + '?mode=ro', uri=True)) as conn:
        rows = conn.execute('SELECT S0,ui0,rng0,seed0,tseq0,lastT0,log,last FROM play_runs').fetchall()
    # Select the known failing historical input by its v24.4 replay, without exposing its identity.
    runtime('1bed95e', PRIVATE / 'runtime_24.4')
    selected = None
    for row in rows:
        state, ui, rng, seed, tseq, last_t, log, last = row
        job = {'S': state, 'ui': json.loads(ui or '{}'), 'rng': json.loads(rng) if rng else None, 'seed': seed, 'tseq': tseq, 'lastT': last_t, 'log': json.loads(log or '[]')}
        expected = (json.loads(last).get('chunk') or {}).get('h')
        result = execute(PRIVATE / 'runtime_24.4', job)
        if result['open']['h'] != expected:
            assert selected is None, 'more than one failing input'
            selected = (job, expected)
    assert selected, 'no failing input'
    job, expected = selected
    (PRIVATE / 'input.json').write_text(json.dumps(job, ensure_ascii=False), encoding='utf-8')
    results = {}
    for version, rev in VERSIONS:
        dest = PRIVATE / ('runtime_' + version)
        if version != '24.4':
            runtime(rev, dest)
        results[version] = execute(dest, job)
        (PRIVATE / ('trace_' + version + '.json')).write_text(json.dumps(results[version], ensure_ascii=False), encoding='utf-8')
    baseline = results['24.1']
    report = {'input': 'same historical snapshot, RNG, operation log and timestamps; read-only backup', 'nativeVisualRandom': 'fixed .999999 in all six runtimes; unrecorded visual stream only', 'gameplayAndDropSeedsChanged': False, 'privateTracesOutsideGit': True, 'versions': []}
    for version, rev in VERSIONS:
        current = results[version]
        traces = current['trace']
        entry = {'version': version, 'commit': rev, 'matchesStoredHash': current['open']['h'] == expected, 'operations': len(traces) - 1}
        for label, predicate in [('firstStateDifference', lambda a, b: a['S'] != b['S']), ('firstCoreDifference', lambda a, b: a['hcore'] != b['hcore']), ('firstRngDifference', lambda a, b: a['rng'] != b['rng'] or a['rngD'] != b['rngD']), ('firstRandomCountDifference', lambda a, b: a['randomCalls'] != b['randomCalls'])]:
            found = next(((a, b) for a, b in zip(baseline['trace'], traces) if predicate(a, b)), None)
            if found:
                a, b = found
                item = {'operationIndex': a['i'], 'kind': a['kind'], 'action': a['action'], 'fieldPathsAndTypes': differences(json.loads(a['S']), json.loads(b['S']))}
                if label == 'firstRandomCountDifference':
                    item['baselineCalls'] = a['randomCalls']
                    item['currentCalls'] = b['randomCalls']
                    start = min(a['randomCalls'], b['randomCalls'])
                    item['currentCallFunctionsNearDivergence'] = [c['stack'] for c in current['random'][max(0, start - 2):start + 2]]
                entry[label] = item
        report['versions'].append(entry)
    (ROOT / 'docs/v245-history-first-divergence.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(report, ensure_ascii=True))


if __name__ == '__main__':
    main()
