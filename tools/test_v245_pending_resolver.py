"""Verify real pending runs only on a disposable backup copy. Outputs no PII."""
import argparse
from collections import Counter
import json
from pathlib import Path
import shutil
import tempfile
import rank_server as rs
from v245_asset_compare import compare, digest

ROOT = Path(__file__).resolve().parent.parent


def state_hash(serialized):
    # authHash's FNV-1a over JavaScript UTF-16 code units, not UTF-8 bytes.
    data = serialized.encode('utf-16-le', errors='surrogatepass')
    value = 0x811c9dc5
    for i in range(0, len(data), 2):
        value = ((value ^ int.from_bytes(data[i:i+2], 'little')) * 0x01000193) & 0xffffffff
    return f'{value:08x}{len(data)//2:x}'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('backup', help='Existing immutable backup; never opened writable')
    parser.add_argument('--out', default=str(ROOT / 'docs/v245-pending-resolver-copy-test.json'))
    args = parser.parse_args()
    source = Path(args.backup).resolve()
    source_hash = digest(source)
    result = {'status': 'FAIL', 'production_database_written': False, 'source_backup_unchanged': False}
    with tempfile.TemporaryDirectory(prefix='v245-pending-resolver-') as temp:
        target = Path(temp) / 'copy.db'
        shutil.copy2(source, target)
        rs.DBP = str(target)
        rs.GAME_DIR = str(ROOT)
        rs.init_db()
        rs.init_db()
        c = rs.db()
        keys = [row[0] for row in c.execute('SELECT acc_id FROM play_runs ORDER BY acc_id')]
        rounds = []
        try:
            for iteration in range(2):
                counts = Counter()
                matched = 0
                for aid in keys:
                    # Identical public server path, using only DB-owned snapshots and hashes.
                    row = c.execute('SELECT * FROM play_runs WHERE acc_id=?', (aid,)).fetchone()
                    expected = json.loads(row['last'])['chunk']['h']
                    original_core = tuple(row[k] for k in ('S0', 'log', 'last', 'rng0', 'seed0', 'k', 'rkey'))
                    worker = rs.play_worker(aid)
                    rs.play_open(worker, row)
                    verified = c.execute('SELECT * FROM play_runs WHERE acc_id=?', (aid,)).fetchone()
                    assert tuple(verified[k] for k in ('S0', 'log', 'last', 'rng0', 'seed0', 'k', 'rkey')) == original_core
                    assert verified['rules_version'] in rs.PLAY_RULES_VERSIONS
                    # Worker current full-state fingerprint must exactly match committed DB checkpoint.
                    view = worker.call({'op': 'view', 'full': True}, 60)
                    assert view.get('ok') and state_hash(view['S']) == expected
                    matched += 1
                    counts[verified['rules_version']] += 1
                    rs.play_kill(aid)  # Next iteration is a genuine new worker process/reopen.
                rounds.append({'round': iteration + 1, 'pending_runs': len(keys), 'exact_matches': matched, 'rules_profiles': dict(sorted(counts.items()))})
            rs.db().close()
            rs.TL.c = None
            assets = compare(source, target)
            assert assets['status'] == 'PASS'
            result.update(status='PASS', rounds=rounds, metadata_migration_runs=2,
                          asset_comparison=assets, source_backup_unchanged=digest(source) == source_hash)
            assert result['source_backup_unchanged']
        finally:
            for aid in keys:
                rs.play_kill(aid)
            con = getattr(rs.TL, 'c', None)
            if con:
                con.close()
                rs.TL.c = None
    Path(args.out).write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({'status': result['status'], 'rounds': result['rounds'], 'characters': result['asset_comparison']['characters'], 'source_backup_unchanged': result['source_backup_unchanged'], 'production_database_written': False}))


if __name__ == '__main__':
    main()
