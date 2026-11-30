"""db_reset 冪等性小測：python3 tools/test_db_reset.py（只用暫存資料庫）"""
import os, sys, sqlite3, tempfile, io, contextlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rank_server as rs
import db_reset as R

d = tempfile.mkdtemp(); p = os.path.join(d, 'game.db')
c = sqlite3.connect(p); c.executescript(rs.SCHEMA + rs.SCHEMA2 + getattr(rs, 'SCHEMA3', '') + getattr(rs, 'SCHEMA4', ''))
c.execute("INSERT INTO accounts(id,name,salt,hash,data,created,tag,disp,lv) VALUES(1,'a','s','h','OLD',1,'T1','A',30)")
c.execute("INSERT INTO accounts(id,name,salt,hash,created,tag,disp) VALUES(2,'b','s','h',2,'T2','B')")      # 沒有角色
c.execute("INSERT INTO chars(acc_id,S,ver,ep,lv,name) VALUES(1,'{}',5,1,30,'A')")
c.execute("INSERT INTO mail(acc_id,gold,state) VALUES(1,999,'new')")
c.execute("INSERT INTO google_accounts VALUES('g',1,'',1)"); c.execute("INSERT INTO rel VALUES(1,2,'friend',1)")
# v24 交易所：open 掛單（託管裝備）、已售出掛單、未領取／已領取的待領取、交易紀錄、管理稽核
c.execute("INSERT INTO items VALUES('G1-7',1,NULL,'SWORD_012',2,12,'market',0,1,1)")
c.execute("INSERT INTO mk_listings(id,seller,kind,gid,item,code,n,cat,qty,unit,total,fee,tax,state,created,expires) VALUES(1,1,'gear','G1-7','{}','SWORD_012','銅長劍','weapon',1,100,100,1,5,'open',1,2)")
c.execute("INSERT INTO mk_listings(id,seller,kind,item,code,n,cat,qty,unit,total,fee,tax,state,buyer,created,expires,closed) VALUES(2,1,'item','{}','MAT011','x','mat',5,10,50,1,3,'sold',2,1,2,3)")
c.execute("INSERT INTO mk_pending(acc_id,listing,reason,kind,gold,state,ts) VALUES(1,2,'sold','gold',47,'new',3)")
c.execute("INSERT INTO mk_pending(acc_id,listing,reason,kind,gold,item,code,n,qty,state,ts,claimed) VALUES(2,2,'bought','item',0,'{}','MAT011','x',5,'done',3,4)")
c.execute("INSERT INTO mk_log(acc_id,type,listing,ts) VALUES(1,'list',1,1)")
c.execute("INSERT INTO mk_admin(ts,actor,action,listing,acc_id,detail) VALUES(1,'cli','flag',NULL,NULL,'x')")
c.commit()
try:
    c.execute('DELETE FROM mk_listings'); raise SystemExit('guard trigger missing')
except sqlite3.DatabaseError:
    c.rollback()
c.close()
conf = ['--confirm', 'RESET-' + R.tw_day()]
q = lambda s: sqlite3.connect(p).execute(s).fetchone()[0]
with contextlib.redirect_stdout(io.StringIO()) as plan_out:
    assert R.main(['--db', p, 'plan']) == 0
assert not [l for l in plan_out.getvalue().splitlines() if 'mk_' in l and '未列管' in l], 'mk_* tables are explicitly planned'
assert q("SELECT COUNT(*) FROM mk_listings") == 2, 'plan is a dry run'
with contextlib.redirect_stdout(io.StringIO()):
    assert R.main(['--db', p, 'apply'] + conf) == 0
    sqlite3.connect(p).execute("INSERT INTO accounts(id,name,created,tag) VALUES(3,'c',3,'T3')").connection.commit()   # 重置後新註冊
    assert R.main(['--db', p, 'apply'] + conf) == 0
    assert R.main(['--db', p, 'verify']) == 0
assert q("SELECT COUNT(*) FROM acct_titles WHERE tid='pioneer'") == 2, 'title granted once per early player'
assert q("SELECT COUNT(*) FROM acct_cos WHERE cid='azure'") == 2
assert q("SELECT had_char FROM acct_early WHERE acc_id=2") == 0, 'no-char account is eligible'
assert q("SELECT COUNT(*) FROM acct_early WHERE acc_id=3") == 0, 'post-reset account not eligible'
assert q("SELECT COUNT(*) FROM chars") == 0 and q("SELECT COUNT(*) FROM mail") == 0
assert q("SELECT data IS NULL FROM accounts WHERE id=1") == 1 and q("SELECT hash FROM accounts WHERE id=1") == 'h'
assert q("SELECT COUNT(*) FROM google_accounts") == 1 and q("SELECT COUNT(*) FROM rel") == 1
assert q("SELECT v FROM meta WHERE k='reset_epoch'") == '2'
assert q("SELECT COUNT(*) FROM mk_listings") == 0 and q("SELECT COUNT(*) FROM mk_pending") == 0 and q("SELECT COUNT(*) FROM mk_log") == 0, 'market escrow / pending / log wiped with the characters'
assert q("SELECT COUNT(*) FROM items") == 0 and q("SELECT COUNT(*) FROM mk_admin") == 1, 'escrowed gear index wiped; admin audit kept'
assert q("SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND name IN ('tg_mkl_nodel','tg_mkp_nodel','tg_mkl_closed','tg_mkp_done')") == 4, 'guard triggers restored'
assert q("SELECT seq FROM sqlite_sequence WHERE name='mk_listings'") == 2, 'listing ids are not reused after reset'
os.environ['RANK_DB'] = p
import subprocess
a = subprocess.run([sys.executable, '-c', "import sys,os;sys.path.insert(0,sys.argv[1]);import rank_server as rs\nwith rs.tx() as c:\n r=rs.market_audit(c)\nprint(r['ok'],r['issues'])", os.path.dirname(os.path.abspath(__file__))], capture_output=True, text=True, env=dict(os.environ, RANK_DB=p))
assert a.stdout.startswith('True'), 'market audit clean after reset: ' + a.stdout + a.stderr
print('test_db_reset ok')
