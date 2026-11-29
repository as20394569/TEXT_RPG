"""db_reset 冪等性小測：python3 tools/test_db_reset.py（只用暫存資料庫）"""
import os, sys, sqlite3, tempfile, io, contextlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rank_server as rs
import db_reset as R

d = tempfile.mkdtemp(); p = os.path.join(d, 'game.db')
c = sqlite3.connect(p); c.executescript(rs.SCHEMA + rs.SCHEMA2)
c.execute("INSERT INTO accounts(id,name,salt,hash,data,created,tag,disp,lv) VALUES(1,'a','s','h','OLD',1,'T1','A',30)")
c.execute("INSERT INTO accounts(id,name,salt,hash,created,tag,disp) VALUES(2,'b','s','h',2,'T2','B')")      # 沒有角色
c.execute("INSERT INTO chars(acc_id,S,ver,ep,lv,name) VALUES(1,'{}',5,1,30,'A')")
c.execute("INSERT INTO mail(acc_id,gold,state) VALUES(1,999,'new')")
c.execute("INSERT INTO google_accounts VALUES('g',1,'',1)"); c.execute("INSERT INTO rel VALUES(1,2,'friend',1)")
c.commit(); c.close()
conf = ['--confirm', 'RESET-' + R.tw_day()]
q = lambda s: sqlite3.connect(p).execute(s).fetchone()[0]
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
print('test_db_reset ok')
