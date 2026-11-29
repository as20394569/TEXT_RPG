"""資料庫管理（伺服器停止時使用）：
python3 tools/db_admin.py backup [檔名]     立即備份 game.db（SQLite 線上備份 API）
python3 tools/db_admin.py restore <備份檔>  以備份覆蓋 game.db（先把目前的庫另存為 game.db.before-restore）
python3 tools/db_admin.py check             完整性檢查與各表筆數
python3 tools/db_admin.py migrate           重新嘗試匯入舊 JSON（只補不覆蓋）
python3 tools/db_admin.py settle [日期]      立即執行伺服器日期結算（交易所到期退回、每日統計）
python3 tools/db_admin.py audit             資產稽核：金幣帳本與角色金幣、裝備唯一性
python3 tools/db_admin.py cos-grant <帳號> [外觀id]    發放帳號綁定外觀（預設 azure＝蒼藍誓約；唯一的發放途徑，沒有 API）
python3 tools/db_admin.py cos-revoke <帳號> [外觀id]   收回外觀（同時取消選用）
python3 tools/db_admin.py cos-list [外觀id]           列出持有外觀的帳號

python3 tools/db_admin.py title <稱號id> <帳號id…|existing>  發放帳號稱號（紀念稱號只能用這裡發放）
                                            existing＝目前資料庫裡所有已存在的帳號（例：title pioneer existing）"""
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
    if a[0] == 'settle':
        rs.init_db(); day = a[1] if len(a) > 1 else rs.tw_day()
        with rs.tx() as c:
            c.execute('DELETE FROM settle WHERE day=?', (day,)); rs.settle_once(c, day)
        print(rs.db().execute('SELECT stats FROM settle WHERE day=?', (day,)).fetchone()[0]); return 0
    if a[0] == 'title':
        rs.init_db(); tid = a[1]; tg = a[2:]
        with rs.tx() as c:
            ids = [r['id'] for r in c.execute('SELECT id FROM accounts')] if tg == ['existing'] else [int(x) for x in tg]
            n = sum(rs.title_grant_srv(c, i, tid) for i in ids)
        print('granted', tid, 'to', n, 'of', len(ids), 'accounts'); return 0
    if a[0] == 'audit':
        rs.init_db(); c = rs.db(); bad = 0
        for r in c.execute('SELECT acc_id, gold, S FROM chars'):
            import json as _j
            S = _j.loads(r['S']); L = c.execute('SELECT gold FROM ledger WHERE acc_id=? ORDER BY id DESC LIMIT 1', (r['acc_id'],)).fetchone()
            if int(S.get('gold') or 0) != r['gold'] or (L and L['gold'] != r['gold']):
                bad += 1; print('gold mismatch', r['acc_id'])
            us = [g.get('u') for g in S.get('gear') or []]
            if len(us) != len(set(us)):
                bad += 1; print('dup u', r['acc_id'])
            own = {x['u'] for x in c.execute("SELECT u FROM items WHERE acc_id=? AND state='own'", (r['acc_id'],))}
            if own != set(us):
                bad += 1; print('items index mismatch', r['acc_id'], len(own), len(us))
        print('audit', 'ok' if not bad else 'issues=%d' % bad); return 0 if not bad else 3
    if a[0] in ('cos-grant', 'cos-revoke') and len(a) > 1:
        rs.init_db(); print(rs.cos_grant(a[1], a[2] if len(a) > 2 else 'azure', revoke=a[0] == 'cos-revoke')); return 0
    if a[0] == 'cos-list':
        rs.init_db(); cid = a[1] if len(a) > 1 else 'azure'
        for r in rs.db().execute('SELECT a.name, o.ts FROM acct_cos o JOIN accounts a ON a.id=o.acc_id WHERE o.cid=? ORDER BY o.ts', (cid,)):
            print(r['name'], r['ts'])
        return 0
    if a[0] == 'check':
        rs.init_db(); c = rs.db()
        print('integrity', c.execute('PRAGMA integrity_check').fetchone()[0])
        for t in ('accounts', 'sessions', 'rank', 'xfer', 'feedback', 'stats', 'rel', 'messages', 'events', 'guilds', 'gmembers', 'gapps', 'idem', 'reports', 'chars', 'ledger', 'items', 'item_log', 'market', 'mail', 'daily', 'settle', 'legacy'):
            print(t, c.execute(f'SELECT COUNT(*) FROM {t}').fetchone()[0])
        return 0
    if a[0] == 'migrate':
        rs.db().executescript(rs.SCHEMA); rs.db().execute("DELETE FROM meta WHERE k='migrated'"); print(rs.migrate_json(rs.db())); return 0
    print(__doc__); return 1
if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
