"""SQLite online backup from read-only source to a NEW file; never overwrite.
Keep player backups outside public Git checkouts. Output contains counts only.
"""
import argparse
from contextlib import closing
import hashlib
import json
import os
from pathlib import Path
import sqlite3


def backup(source, destination):
    source = Path(source).resolve(strict=True)
    destination = Path(destination).resolve()
    if source == destination:
        raise ValueError('Backup destination must differ from source')
    destination.parent.resolve(strict=True)
    # O_EXCL refuses an existing file or symlink, including a previous backup.
    descriptor = os.open(destination, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    os.close(descriptor)
    with closing(sqlite3.connect(source.as_uri() + '?mode=ro', uri=True)) as src:
        src.execute('PRAGMA query_only=ON')
        with closing(sqlite3.connect(destination)) as dst:
            src.backup(dst)
    with closing(sqlite3.connect(destination.as_uri() + '?mode=ro', uri=True)) as check:
        check.execute('PRAGMA query_only=ON')
        integrity = [r[0] for r in check.execute('PRAGMA integrity_check')]
        if integrity != ['ok']:
            raise RuntimeError('Backup integrity check failed; do not use this backup')
        tables = {r[0] for r in check.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        counts = {table: check.execute('SELECT COUNT(*) FROM ' + table).fetchone()[0]
                  for table in ('accounts', 'chars', 'play_runs', 'items', 'mk_listings', 'mk_pending', 'mail') if table in tables}
    with destination.open('rb') as stream:
        sha256 = hashlib.file_digest(stream, 'sha256').hexdigest()
    return {'status': 'PASS', 'source_mode': 'ro', 'destination_existed': False,
            'integrity': 'ok', 'bytes': destination.stat().st_size, 'sha256': sha256,
            'counts': counts, 'contains_player_data': 'backup file only; JSON has no identifiers or asset values'}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source')
    parser.add_argument('new_destination')
    args = parser.parse_args()
    print(json.dumps(backup(args.source, args.new_destination), ensure_ascii=False))
