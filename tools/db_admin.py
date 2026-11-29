"""資料庫管理（伺服器停止時使用）：
python3 tools/db_admin.py backup [檔名]     立即備份 game.db（SQLite 線上備份 API）
python3 tools/db_admin.py restore <備份檔>  以備份覆蓋 game.db（先把目前的庫另存為 game.db.before-restore）
python3 tools/db_admin.py check             完整性檢查與各表筆數
python3 tools/db_admin.py migrate           重新嘗試匯入舊 JSON（只補不覆蓋）"""
import os, sys, shutil, sqlite3
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rank_server as rs
def main(a):
    if not a:
        print(__doc__); return 1
    if a[0] == 'backup':
        rs.init_db(); print(rs.backup_now(a[1] if len(a) > 1 else None)); return 0
    if a[0] == 'restore':
        src = a[1]
        t = sqlite3.connect(src); ok = t.execute('PRAGMA integrity_check').fetchone()[0]; t.close()
        if ok != 'ok':
            print('backup integrity failed:', ok); return 2
        if os.path.exists(rs.DBP):
            shutil.copy2(rs.DBP, rs.DBP + '.before-restore')
        for ext in ('-wal', '-shm'):
            if os.path.exists(rs.DBP + ext):
                os.remove(rs.DBP + ext)
        shutil.copy2(src, rs.DBP); print('restored', src, '->', rs.DBP); return 0
    if a[0] == 'check':
        rs.init_db(); c = rs.db()
        print('integrity', c.execute('PRAGMA integrity_check').fetchone()[0])
        for t in ('accounts', 'sessions', 'rank', 'xfer', 'feedback', 'stats', 'rel', 'messages', 'events', 'guilds', 'gmembers', 'gapps', 'idem', 'reports'):
            print(t, c.execute(f'SELECT COUNT(*) FROM {t}').fetchone()[0])
        return 0
    if a[0] == 'migrate':
        rs.db().executescript(rs.SCHEMA); rs.db().execute("DELETE FROM meta WHERE k='migrated'"); print(rs.migrate_json(rs.db())); return 0
    print(__doc__); return 1
if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
