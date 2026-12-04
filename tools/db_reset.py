"""蒼藍誓約 Online：正式服進度重置／遷移工具（伺服器必須先停止）

python3 tools/db_reset.py [--db 路徑] plan                         乾跑：列出每張表會保留／清除的筆數，不寫入
python3 tools/db_reset.py [--db 路徑] snapshot [--out 檔.json]     列出早期玩家名單（不寫入）
python3 tools/db_reset.py [--db 路徑] apply --confirm RESET-YYYYMMDD [--logout-all] [--no-vacuum] [--keep-guilds]
                                                                  備份 → 完整性檢查 → 早期玩家快照 → 清除進度 → 發放補償 → reset_epoch+1
python3 tools/db_reset.py [--db 路徑] restore <備份檔>              以備份覆蓋 game.db（目前的庫另存 game.db.before-restore-<時間>）
python3 tools/db_reset.py [--db 路徑] verify [--expect 備份檔]      檢查重置結果；--expect 時逐表比對筆數（還原後驗證用）

預設資料庫：環境變數 RANK_DB，否則與 rank_server.py 同資料夾的 game.db。
確認碼日期 = 台灣時間今天（UTC+8），例：RESET-20261201。

早期玩家資格（acct_early）：第一次 apply 當下 accounts 表內的「所有」帳號，
不論有沒有建立線上角色（had_char 標示 1/0）。之後再次 apply 不會擴充名單（避免重置後新註冊者拿到先驅補償）。
補償：每位 acct_early → acct_titles(acc_id,'pioneer') 與 acct_cos(acc_id,'azure')，重複執行只發一次。
"""
import os, sys, json, time, shutil, sqlite3

HERE = os.path.dirname(os.path.abspath(__file__))

# 與 rank_server.py 同步的帳號層級資料表（其他分支會建立；這裡 IF NOT EXISTS 讓合併順序不影響）
ACCT_SCHEMA = """
CREATE TABLE IF NOT EXISTS acct_titles(acc_id INTEGER NOT NULL, tid TEXT NOT NULL, ts INTEGER, PRIMARY KEY(acc_id, tid));
CREATE TABLE IF NOT EXISTS acct_show(acc_id INTEGER PRIMARY KEY, tid TEXT);
CREATE TABLE IF NOT EXISTS acct_cos(acc_id INTEGER NOT NULL, cid TEXT NOT NULL, ts INTEGER, PRIMARY KEY(acc_id, cid));
CREATE TABLE IF NOT EXISTS acct_cos_sel(acc_id INTEGER PRIMARY KEY, cid TEXT);
CREATE TABLE IF NOT EXISTS acct_early(acc_id INTEGER PRIMARY KEY, ts INTEGER, had_char INTEGER, lv INTEGER, name TEXT);
CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT);
"""

KEEP = {   # 表名: 原因
    'accounts': '帳號 id、名稱、密碼雜湊、標籤（tag）保留；舊雲端存檔欄位 data 清空、lv 歸 1',
    'google_accounts': 'Google 登入綁定',
    'sessions': '登入權杖只代表身分、不含進度；保留讓玩家不必重新登入（--logout-all 可全部登出）',
    'rel': '好友關係',
    'messages': '聊天紀錄（檢舉需要對照 msg_id）',
    'feedback': '玩家回饋與回覆（客服紀錄）',
    'reports': '檢舉紀錄（管理歷史）',
    'settle': '伺服器日期結算紀錄（避免同一天重複結算）',
    'meta': '伺服器設定；保留 migrated 旗標以免舊 JSON 再匯入；新增 reset_epoch',
    'acct_early': '早期玩家快照',
    'acct_titles': '帳號稱號（含補償）',
    'acct_show': '帳號展示稱號',
    'acct_cos': '帳號外觀（含補償）',
    'acct_cos_sel': '帳號選用外觀',
    'mk_admin': '交易所管理稽核（強制下架／暫停／標記的管理歷史；掛單編號 AUTOINCREMENT 不回捲，重置後不會指到新掛單）',
}
RESET = {
    'chars': '線上角色（等級、金幣、背包、進度）',
    'items': '裝備唯一索引',
    'item_log': '裝備流向紀錄',
    'ledger': '金幣帳本',
    'mail': '信箱（未領取的金幣／裝備，不清會讓舊資產回流）',
    'market': '舊交易所掛單與託管裝備（v24 起程式已移除，表保留）',
    'mk_listings': 'v24 交易所掛單與託管商品（角色清除後託管的裝備／物品不可留存，否則舊資產回流）',
    'mk_pending': 'v24 交易所待領取（未領的金幣／裝備／物品，不清會讓舊資產回流）',
    'mk_log': 'v24 交易所玩家交易紀錄（依附舊角色）',
    'daily': '每日登入獎勵紀錄（連續天數重算）',
    'legacy': '舊雲端存檔快照（不清可能被日後補償或匯入流程引用）',
    'batches': '操作批次去重紀錄（依附舊角色版本）',
    'play_runs': '進行中的伺服器權威探索',
    'play_done': '探索結果冪等快取',
    'mismatch': '舊角色的重播差異紀錄',
    'idem': '冪等回應快取（內含舊角色狀態，重送可能回傳舊資料）',
    'rank': '舊排行榜（單機上傳資料）',
    'stats': '舊進度遙測',
    'xfer': '轉移碼（含完整存檔，可在單機端還原舊進度）',
    'guilds': '公會解散：建立費是金幣，金幣已歸零，不退還',
    'gmembers': '公會成員（隨公會解散）',
    'gapps': '公會申請（隨公會解散）',
    'events': '即時事件佇列（舊角色／公會事件）；AUTOINCREMENT 序號保留不回捲',
}
ORDER = ['gapps', 'gmembers', 'guilds', 'mk_pending', 'mk_log', 'mk_listings', 'market', 'mail', 'item_log', 'items', 'ledger', 'daily', 'legacy', 'batches',
         'play_runs', 'play_done', 'mismatch', 'idem', 'rank', 'stats', 'xfer', 'events', 'chars']
TITLE, COS = 'pioneer', 'azure'
# v24 交易所的保護觸發器：平時禁止刪除 open 掛單／未領取的待領取列。重置是唯一合法的整表清除，
# 在同一個交易內暫時移除、清除後依原 SQL 重建（失敗則整個交易回滾，觸發器仍在）。
MK_GUARDS = ('tg_mkl_nodel', 'tg_mkp_nodel')


def guards_off(c):
    sqls = [r[0] for r in c.execute("SELECT sql FROM sqlite_master WHERE type='trigger' AND name IN (%s) ORDER BY name" % ','.join('?' * len(MK_GUARDS)), MK_GUARDS)]
    for n in MK_GUARDS:
        c.execute('DROP TRIGGER IF EXISTS "%s"' % n)
    return sqls


def guards_on(c, sqls):
    for s in sqls:
        c.execute(s)


def dbpath(args):
    if '--db' in args:
        i = args.index('--db'); p = args[i + 1]; del args[i:i + 2]; return os.path.abspath(p)
    return os.path.abspath(os.environ.get('RANK_DB') or os.path.join(HERE, 'game.db'))


def opt(args, k, default=None):
    if k in args:
        i = args.index(k); v = args[i + 1]; del args[i:i + 2]; return v
    return default


def flag(args, k):
    if k in args:
        args.remove(k); return True
    return False


def tw_day():
    return time.strftime('%Y%m%d', time.gmtime(time.time() + 8 * 3600))


def connect(p):
    if not os.path.exists(p):
        raise SystemExit('找不到資料庫：' + p)
    c = sqlite3.connect(p, timeout=10, isolation_level=None)
    c.row_factory = sqlite3.Row
    c.execute('PRAGMA busy_timeout=10000')
    return c


def tables(c):
    return {r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type='table'")}


def cnt(c, t):
    return c.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0] if t in tables(c) else None


def early_rows(c):
    """資格：accounts 內所有帳號（有無角色皆列入）"""
    has_chars = 'chars' in tables(c)
    has_leg = 'legacy' in tables(c)
    out = []
    for a in c.execute('SELECT id, created, disp, name, lv FROM accounts ORDER BY id').fetchall():
        ch = c.execute('SELECT lv, name FROM chars WHERE acc_id=?', (a['id'],)).fetchone() if has_chars else None
        lv, nm = (ch['lv'], ch['name']) if ch else (a['lv'] or 1, a['disp'] or a['name'])
        if not ch and has_leg:
            lg = c.execute('SELECT lv, name FROM legacy WHERE acc_id=?', (a['id'],)).fetchone()
            if lg:
                lv = max(int(lv or 1), int(lg['lv'] or 1))
        out.append({'acc_id': a['id'], 'ts': a['created'], 'had_char': 1 if ch else 0, 'lv': int(lv or 1), 'name': nm or ''})
    return out


def report(c):
    print('資料庫表                  筆數   動作')
    for t in sorted(tables(c)):
        if t == 'sqlite_sequence':
            continue
        act = '保留' if t in KEEP else ('清除' if t in RESET else '未列管（保留）')
        print(f'  {t:<22}{cnt(c, t):>8}   {act}')
    for t in sorted(set(RESET) | set(KEEP)):
        if t not in tables(c):
            print(f'  {t:<22}{"-":>8}   （表不存在，' + ('apply 時建立）' if t in KEEP else '略過）'))


def cmd_plan(p, args):
    c = connect(p)
    print('[plan] 乾跑，不寫入：', p)
    report(c)
    blobs = c.execute("SELECT COUNT(*) FROM accounts WHERE data IS NOT NULL AND data<>''").fetchone()[0]
    print(f'accounts.data 舊雲端存檔：{blobs} 筆 → 清空（帳密保留）；accounts.lv>1：'
          f'{c.execute("SELECT COUNT(*) FROM accounts WHERE lv>1").fetchone()[0]} 筆 → 1')
    ex = cnt(c, 'acct_early') or 0
    E = early_rows(c)
    print(f'早期玩家：{len(E)} 位（有角色 {sum(e["had_char"] for e in E)}、無角色 {sum(1 - e["had_char"] for e in E)}）'
          + (f'；acct_early 已有 {ex} 筆，不再擴充' if ex else ''))
    ep = c.execute("SELECT v FROM meta WHERE k='reset_epoch'").fetchone() if 'meta' in tables(c) else None
    print('reset_epoch：', ep[0] if ep else 0, '→', int(ep[0] if ep else 0) + 1)
    print('確認碼：RESET-' + tw_day())
    return 0


def cmd_snapshot(p, args):
    out = opt(args, '--out')
    E = early_rows(connect(p))
    s = json.dumps(E, ensure_ascii=False, indent=1)
    if out:
        with open(out, 'w', encoding='utf-8') as f:
            f.write(s)
        print('wrote', out)
    else:
        print(s)
    print(f'早期玩家 {len(E)} 位（有角色 {sum(e["had_char"] for e in E)}、無角色 {sum(1 - e["had_char"] for e in E)}）', file=sys.stderr)
    return 0


def backup(p, dest):
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    tmp = dest + '.tmp'
    if os.path.exists(tmp):
        os.remove(tmp)
    src = sqlite3.connect(p, timeout=10); out = sqlite3.connect(tmp)
    with out:
        src.backup(out)
    out.close(); src.close()
    os.replace(tmp, dest)
    t = sqlite3.connect(dest); ok = t.execute('PRAGMA integrity_check').fetchone()[0]; t.close()
    return ok


def grant(c, now):
    """補償：對每位 acct_early 發放稱號與外觀；以 NOT EXISTS 判斷（即使他人建表時沒有主鍵也只發一次）"""
    a = c.execute('INSERT INTO acct_titles(acc_id, tid, ts) SELECT e.acc_id, ?, ? FROM acct_early e '
                  'WHERE NOT EXISTS (SELECT 1 FROM acct_titles t WHERE t.acc_id=e.acc_id AND t.tid=?)', (TITLE, now, TITLE)).rowcount
    b = c.execute('INSERT INTO acct_cos(acc_id, cid, ts) SELECT e.acc_id, ?, ? FROM acct_early e '
                  'WHERE NOT EXISTS (SELECT 1 FROM acct_cos t WHERE t.acc_id=e.acc_id AND t.cid=?)', (COS, now, COS)).rowcount
    return a, b


def cmd_apply(p, args):
    conf = opt(args, '--confirm'); logout = flag(args, '--logout-all'); novac = flag(args, '--no-vacuum')
    want = 'RESET-' + tw_day()
    if conf != want:
        print(f'需要 --confirm {want}（台灣時間今天）。請先執行 plan 並確認伺服器已停止。'); return 2
    c = connect(p)
    ts = time.strftime('%Y%m%d_%H%M%S')
    bdir = os.path.join(os.path.dirname(p), 'backups')
    dest = os.path.join(bdir, f'before_reset_{ts}.db')
    print('1/5 線上備份 →', dest)
    ok = backup(p, dest)
    print('    integrity_check:', ok)
    if ok != 'ok':
        print('備份完整性檢查失敗，中止（資料庫未變動）'); return 3
    now = int(time.time() * 1000)
    E = early_rows(c)
    with open(dest[:-3] + '_early.json', 'w', encoding='utf-8') as f:
        json.dump({'db': p, 'backup': dest, 'ts': now, 'rule': 'all accounts existing before reset (with or without character)', 'players': E}, f, ensure_ascii=False, indent=1)
    print('2/5 早期玩家快照（JSON 已匯出）:', len(E), '位')
    before = {t: cnt(c, t) for t in sorted(tables(c))}
    c.execute('BEGIN IMMEDIATE')
    try:
        for s in ACCT_SCHEMA.split(';'):            # 不用 executescript：它會先 COMMIT，破壞交易
            if s.strip():
                c.execute(s)
        if c.execute('SELECT COUNT(*) FROM acct_early').fetchone()[0] == 0:
            c.executemany('INSERT OR IGNORE INTO acct_early(acc_id, ts, had_char, lv, name) VALUES(?,?,?,?,?)',
                          [(e['acc_id'], e['ts'], e['had_char'], e['lv'], e['name']) for e in E])
            print('    acct_early 寫入', len(E))
        else:
            print('    acct_early 已存在（前次重置），不擴充名單')
        print('3/5 清除進度資料')
        have = tables(c); cleared = {}
        guards = guards_off(c)
        for t in ORDER:
            if t in have:
                cleared[t] = c.execute(f'DELETE FROM "{t}"').rowcount
        guards_on(c, guards)
        cleared['accounts.data'] = c.execute("UPDATE accounts SET data=NULL, lv=1 WHERE data IS NOT NULL OR lv<>1").rowcount
        if logout:
            cleared['sessions'] = c.execute('DELETE FROM sessions').rowcount
        for k, v in cleared.items():
            print(f'    {k:<16}-{v}')
        a, b = grant(c, now)
        print(f'4/5 補償：稱號 {TITLE} +{a}、外觀 {COS} +{b}')
        ep = c.execute("SELECT v FROM meta WHERE k='reset_epoch'").fetchone()
        ep = int(ep[0]) + 1 if ep else 1
        c.execute("INSERT OR REPLACE INTO meta VALUES('reset_epoch', ?)", (str(ep),))
        c.execute("INSERT OR REPLACE INTO meta VALUES('reset_info', ?)", (json.dumps({'epoch': ep, 'ts': now, 'backup': os.path.basename(dest), 'early': len(E), 'before': before}, ensure_ascii=False),))
        c.execute('COMMIT')
    except Exception:
        c.execute('ROLLBACK'); print('失敗，已回滾（資料庫未變動）'); raise
    print('5/5 reset_epoch =', ep)
    c.execute('PRAGMA wal_checkpoint(TRUNCATE)')
    if not novac:
        c.execute('VACUUM')      # 讓被刪除的舊存檔不留在資料庫檔案的空頁裡（舊資料只存在於備份檔）
    print('integrity:', c.execute('PRAGMA integrity_check').fetchone()[0])
    print('完成。回復方法：python3 tools/db_reset.py --db', p, 'restore', dest)
    return 0


def cmd_restore(p, args):
    if not args:
        print('用法：restore <備份檔>'); return 1
    src = os.path.abspath(args[0])
    t = sqlite3.connect(src); ok = t.execute('PRAGMA integrity_check').fetchone()[0]; t.close()
    if ok != 'ok':
        print('備份完整性檢查失敗：', ok); return 2
    print('注意：伺服器必須已停止（Ctrl+C 關閉 rank_server.py 視窗），否則它會繼續寫入舊連線。')
    if os.path.exists(p):
        keep = p + '.before-restore-' + time.strftime('%Y%m%d_%H%M%S')
        print('目前的庫另存 →', keep, backup(p, keep))   # 用備份 API，連同 WAL 內容一起保存
    for ext in ('-wal', '-shm'):
        if os.path.exists(p + ext):
            os.remove(p + ext)
    tmp = p + '.restoring'
    shutil.copy2(src, tmp); os.replace(tmp, p)
    print('restored', src, '->', p)
    print('下一步：verify 檢查筆數，然後重新啟動 rank_server.py')
    return 0


def cmd_verify(p, args):
    exp = opt(args, '--expect')
    c = connect(p); bad = []
    integ = c.execute('PRAGMA integrity_check').fetchone()[0]
    print('integrity', integ)
    if integ != 'ok':
        bad.append('integrity')
    if exp:
        e = connect(exp)
        for t in sorted(tables(e) | tables(c)):
            a, b = cnt(c, t), cnt(e, t)
            if a != b:
                bad.append(t); print(f'  {t:<22} now={a} expect={b}  MISMATCH')
        print('與', exp, '逐表比對：', 'ok' if not bad else '不一致 ' + ','.join(bad))
        return 0 if not bad else 4
    ep = c.execute("SELECT v FROM meta WHERE k='reset_epoch'").fetchone() if 'meta' in tables(c) else None
    report(c)
    if not ep:
        print('reset_epoch 未設定（尚未重置）'); return 0 if not bad else 4
    print('reset_epoch', ep[0])
    for t in ORDER:
        n = cnt(c, t)
        if n:
            bad.append(f'{t}={n}')
    n = c.execute("SELECT COUNT(*) FROM accounts WHERE data IS NOT NULL AND data<>''").fetchone()[0]
    if n:
        bad.append(f'accounts.data={n}')
    E = c.execute('SELECT COUNT(*) FROM acct_early').fetchone()[0]
    mt = c.execute('SELECT COUNT(*) FROM acct_early e WHERE NOT EXISTS(SELECT 1 FROM acct_titles t WHERE t.acc_id=e.acc_id AND t.tid=?)', (TITLE,)).fetchone()[0]
    mc = c.execute('SELECT COUNT(*) FROM acct_early e WHERE NOT EXISTS(SELECT 1 FROM acct_cos t WHERE t.acc_id=e.acc_id AND t.cid=?)', (COS,)).fetchone()[0]
    dt = c.execute('SELECT COUNT(*) FROM (SELECT acc_id FROM acct_titles WHERE tid=? GROUP BY acc_id HAVING COUNT(*)>1)', (TITLE,)).fetchone()[0]
    dc = c.execute('SELECT COUNT(*) FROM (SELECT acc_id FROM acct_cos WHERE cid=? GROUP BY acc_id HAVING COUNT(*)>1)', (COS,)).fetchone()[0]
    print(f'acct_early {E}；缺稱號 {mt}、缺外觀 {mc}；重複稱號 {dt}、重複外觀 {dc}')
    if mt or mc or dt or dc:
        bad.append('compensation')
    info = c.execute("SELECT v FROM meta WHERE k='reset_info'").fetchone()
    if info:
        B = json.loads(info[0]).get('before', {})
        for t in ('accounts', 'google_accounts', 'rel', 'feedback', 'reports', 'messages', 'settle', 'mk_admin'):
            if t in B and cnt(c, t) != B[t]:
                bad.append(f'{t} {B[t]}->{cnt(c, t)}')
        if 'accounts' in B and B['accounts'] > E and json.loads(info[0]).get('epoch') == 1:
            bad.append('acct_early<accounts')
    if 'mk_listings' in tables(c):
        tg = {r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type='trigger'")}
        bad += ['missing trigger ' + n for n in MK_GUARDS if n not in tg]
    print('verify', 'ok' if not bad else 'issues: ' + '; '.join(bad))
    return 0 if not bad else 4


def main(argv):
    args = list(argv)
    p = dbpath(args)
    if not args:
        print(__doc__); return 1
    if flag(args, '--keep-guilds'):                  # 3.0 起：保留公會（公會、成員、申請不清除）
        for t in ('gapps', 'gmembers', 'guilds'):
            if t in ORDER:
                ORDER.remove(t)
            RESET.pop(t, None)
            KEEP[t] = '公會保留（--keep-guilds）'
    m = args.pop(0)
    f = {'plan': cmd_plan, 'snapshot': cmd_snapshot, 'apply': cmd_apply, 'restore': cmd_restore, 'verify': cmd_verify}.get(m)
    if not f:
        print(__doc__); return 1
    return f(p, args)


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
