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
                                            existing＝目前資料庫裡所有已存在的帳號（例：title pioneer existing）
python3 tools/db_admin.py mail-send <帳號id…|all> <金幣> [說明]   寄系統信（金幣），玩家在「線上 → 信箱」一鍵領取（例：mail-send all 5000 開服紀念）
python3 tools/db_admin.py mail-list [帳號id]                      列出未領取的信

v24 交易所管理（伺服器執行中也可使用；每個管理動作都寫入 mk_admin 稽核表）：
python3 tools/db_admin.py market-list [open|sold|cancel|expired|all] [筆數]   掛單清單（預設 open、50 筆）
python3 tools/db_admin.py market-log [帳號名稱或id] [筆數]                    交易紀錄（預設全部帳號最近 100 筆）
python3 tools/db_admin.py market-pending [帳號名稱或id]                       未領取的待領取資產
python3 tools/db_admin.py market-stats                                       成交量、金幣回收（上架費＋成交稅）、open 數、託管／待領取總量
python3 tools/db_admin.py market-flag [高價門檻=500000]                       異常高價／高頻交易（只標記列出，不沒收任何資產）
python3 tools/db_admin.py market-delist <掛單id> <原因>                       強制下架：商品退回賣家待領取（不沒收）
python3 tools/db_admin.py market-pause on|off                                暫停／恢復交易所（改 flags.json 的 market；託管與待領取不動，玩家仍可下架與領取）
python3 tools/db_admin.py market-audit                                       資產守恆檢查（託管、待領取、金幣帳本、裝備唯一性）
python3 tools/db_admin.py market-admin-log [筆數]                             管理稽核紀錄"""
import os, sys, shutil, sqlite3
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rank_server as rs
def _acc(c, x):
    """帳號名稱或 id → id"""
    if x.isdigit():
        return int(x)
    r = c.execute('SELECT id FROM accounts WHERE name=? COLLATE NOCASE', (x,)).fetchone()
    if not r:
        raise SystemExit('no such account: ' + x)
    return r['id']
def market_cmd(a):
    import json as _j, getpass
    rs.init_db(); c = rs.db(); cmd = a[0]
    try:
        actor = 'cli:' + getpass.getuser()
    except Exception:
        actor = 'cli'
    P = lambda o: print(_j.dumps(o, ensure_ascii=False))
    if cmd == 'market-list':
        st = a[1] if len(a) > 1 else 'open'; n = int(a[2]) if len(a) > 2 else 50
        if st not in ('open', 'sold', 'cancel', 'expired', 'all'):
            print('state must be open|sold|cancel|expired|all'); return 1
        q = 'SELECT id,seller,buyer,kind,code,n,r,lv,qty,unit,total,fee,tax,state,ver,gid,created,expires,closed,why FROM mk_listings' + ('' if st == 'all' else ' WHERE state=?') + ' ORDER BY id DESC LIMIT ?'
        for r in c.execute(q, ([] if st == 'all' else [st]) + [n]):
            P(dict(r))
        return 0
    if cmd == 'market-log':
        acc = _acc(c, a[1]) if len(a) > 1 else None; n = int(a[2]) if len(a) > 2 else 100
        q = 'SELECT * FROM mk_log' + (' WHERE acc_id=?' if acc else '') + ' ORDER BY id DESC LIMIT ?'
        for r in c.execute(q, ([acc] if acc else []) + [n]):
            P(dict(r))
        return 0
    if cmd == 'market-pending':
        acc = _acc(c, a[1]) if len(a) > 1 else None
        q = "SELECT id,acc_id,listing,reason,kind,gold,gid,code,n,qty,ts FROM mk_pending WHERE state='new'" + (' AND acc_id=?' if acc else '') + ' ORDER BY id'
        for r in c.execute(q, [acc] if acc else []):
            P(dict(r))
        return 0
    if cmd == 'market-stats':
        P(dict(rs.market_stats(c), flag_market=rs.flags().get('market'))); return 0
    if cmd == 'market-flag':
        gold = int(a[1]) if len(a) > 1 else 500000
        rows = rs.market_flagged(c, gold=gold)
        for r in rows:
            P(r)
        with rs.tx() as c2:
            rs.mk_admin_put(c2, actor, 'flag', detail='threshold=%d flagged=%d (mark only)' % (gold, len(rows)))
        print('flagged', len(rows), '(marked only; no asset touched)'); return 0
    if cmd == 'market-delist':
        if len(a) < 3 or not a[1].isdigit():
            print('usage: market-delist <listing id> <reason>'); return 1
        try:
            with rs.tx() as c2:
                pid = rs.market_admin_delist(c2, int(a[1]), ' '.join(a[2:]), actor)
        except rs.Err as e:
            print('refused:', e.msg); return 2
        print('delisted', a[1], '-> seller pending', pid); return 0
    if cmd == 'market-pause':
        if len(a) < 2 or a[1] not in ('on', 'off'):
            print('usage: market-pause on|off'); return 1
        print('flags.market =', rs.market_pause(a[1] == 'on', actor)); return 0
    if cmd == 'market-audit':
        with rs.tx() as c2:
            r = rs.market_audit(c2)
        for x in r['issues']:
            print('ISSUE', x)
        for x in r['warn']:
            print('warn', x)
        P(r['stats']); print('market-audit', 'ok' if r['ok'] else 'issues=%d' % len(r['issues'])); return 0 if r['ok'] else 3
    if cmd == 'market-admin-log':
        for r in c.execute('SELECT * FROM mk_admin ORDER BY id DESC LIMIT ?', (int(a[1]) if len(a) > 1 else 100,)):
            P(dict(r))
        return 0
    print(__doc__); return 1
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
    if a[0] == 'mail-send' and len(a) >= 3:
        rs.init_db(); gold = int(a[-2]) if not a[-1].lstrip('-').isdigit() else int(a[-1]); note = a[-1] if not a[-1].lstrip('-').isdigit() else '系統獎勵'
        tg = a[1:-2] if not a[-1].lstrip('-').isdigit() else a[1:-1]
        if gold <= 0 or gold > 10000000:
            print('金幣要在 1～10000000 之間'); return 2
        with rs.tx() as c:
            ids = [r['id'] for r in c.execute('SELECT id FROM accounts')] if tg == ['all'] else [int(x) for x in tg]
            n = 0
            for i in ids:
                if c.execute('SELECT 1 FROM accounts WHERE id=?', (i,)).fetchone():
                    rs.mail_put(c, i, 'gm', gold, None, None, note[:60]); n += 1
        print('mail sent', gold, 'G to', n, 'accounts'); return 0
    if a[0] == 'mail-list':
        rs.init_db(); c = rs.db()
        rows = c.execute("SELECT id, acc_id, kind, gold, note, created FROM mail WHERE state='new'" + (' AND acc_id=?' if len(a) > 1 else '') + ' ORDER BY id DESC LIMIT 100', tuple(int(x) for x in a[1:2])).fetchall()
        for r in rows:
            print(dict(r))
        print(len(rows), 'unclaimed'); return 0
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
    if a[0].startswith('market-'):
        return market_cmd(a)
    if a[0] == 'check':
        rs.init_db(); c = rs.db()
        print('integrity', c.execute('PRAGMA integrity_check').fetchone()[0])
        for t in ('accounts', 'sessions', 'rank', 'xfer', 'feedback', 'stats', 'rel', 'messages', 'events', 'guilds', 'gmembers', 'gapps', 'idem', 'reports', 'chars', 'ledger', 'items', 'item_log', 'market', 'mail', 'daily', 'settle', 'legacy', 'mk_listings', 'mk_pending', 'mk_log', 'mk_admin'):
            print(t, c.execute(f'SELECT COUNT(*) FROM {t}').fetchone()[0])
        return 0
    if a[0] == 'migrate':
        rs.db().executescript(rs.SCHEMA); rs.db().execute("DELETE FROM meta WHERE k='migrated'"); print(rs.migrate_json(rs.db())); return 0
    print(__doc__); return 1
if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
