"""Isolated server metadata, strict replay and maintenance tests; no live DB writes."""
import io
import json
import sqlite3
import tempfile
import threading
import unittest
import urllib.request
import urllib.error
from contextlib import closing
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
import rank_server as rs


class MetadataTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dbp = str(Path(self.tmp.name) / 'test.db')
        self.oldpath = rs.DBP
        self.oldtl = rs.TL
        rs.DBP = self.dbp
        rs.TL = threading.local()
        rs.init_db()
        self.c = rs.db()
        self.c.execute("INSERT INTO accounts(id,name,created,tag) VALUES(1,'fixture',1,'F0001')")
        self.c.execute("INSERT INTO chars(acc_id,S,ver,ep,lv,gold) VALUES(1,?,1,1,10,100)", (json.dumps({'name': 'private', 'cls': 'mage', 'pid': 'fixture', 'lv': 10, 'gold': 100, 'items': {'gem_w': 2}}),))
        self.c.execute('INSERT INTO play_runs(acc_id,run,ver0,S0,ui0,rng0,tseq0,lastT0,log,tm,k,last,vt,started,updated) VALUES(1,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                       ('fixture-run', 1, '{}', '{}', '[1,2,3,4]', 0, 1, '[["k","a","b",1]]', '[0]', 0, '{"chunk":{"h":"trusted-checkpoint"}}', 0, 1, 1))

    def tearDown(self):
        con = getattr(rs.TL, 'c', None)
        if con:
            con.close()
        rs.DBP = self.oldpath
        rs.TL = self.oldtl
        self.tmp.cleanup()

    def row(self):
        return self.c.execute('SELECT * FROM play_runs').fetchone()

    def worker(self, result):
        return SimpleNamespace(run=None, k=-1, call=lambda job, timeout: result)

    def test_init_twice_only_metadata_and_preserves_owned_old_gems(self):
        before = self.c.execute('SELECT S FROM chars').fetchone()[0]
        rs.init_db()
        rs.init_db()
        self.assertEqual(self.c.execute('SELECT S FROM chars').fetchone()[0], before)
        self.assertIn('rules_version', [r['name'] for r in self.c.execute('PRAGMA table_info(play_runs)')])

    def test_verified_profile_metadata_only_and_idempotent(self):
        before = dict(self.row())
        w = self.worker({'ok': True, 'h': 'trusted-checkpoint', 'rulesVersion': '24.1'})
        rs.play_open(w, self.row())
        after = dict(self.row())
        self.assertEqual(after.pop('rules_version'), '24.1')
        before.pop('rules_version')
        self.assertEqual(before, after)
        rs.play_open(w, self.row())
        self.assertEqual(self.row()['rules_version'], '24.1')

    def test_hash_mismatch_rejected_without_settle_or_run_delete(self):
        before = dict(self.row())
        before_s = self.c.execute('SELECT S FROM chars').fetchone()[0]
        for response in ({'ok': True, 'h': 'wrong', 'rulesVersion': '24.1'},
                         {'ok': False, 'h': 'trusted-checkpoint', 'rulesVersion': '24.1'},
                         {'ok': True, 'h': 'trusted-checkpoint', 'rulesVersion': 'attacker'}):
            with self.assertRaises(rs.Err) as caught:
                rs.play_open(self.worker(response), self.row())
            self.assertEqual(caught.exception.code, 503)
        self.assertEqual(dict(self.row()), before)
        self.assertEqual(self.c.execute('SELECT S FROM chars').fetchone()[0], before_s)
        self.assertEqual(self.c.execute('SELECT COUNT(*) FROM play_done').fetchone()[0], 0)

    def test_known_profile_cannot_change_even_with_matching_hash(self):
        self.c.execute("UPDATE play_runs SET rules_version='24.4'")
        with self.assertRaises(rs.Err):
            rs.play_open(self.worker({'ok': True, 'h': 'trusted-checkpoint', 'rulesVersion': '24.1'}), self.row())
        self.assertEqual(self.row()['rules_version'], '24.4')

    def test_internal_worker_receives_only_db_rules_and_expected_hash(self):
        jobs = []
        w = SimpleNamespace(run=None, k=-1, call=lambda job, timeout: (jobs.append(job) or {'ok': True, 'h': 'trusted-checkpoint', 'rulesVersion': '24.4'}))
        rs.play_open(w, self.row())
        self.assertEqual(jobs[0]['expectedH'], 'trusted-checkpoint')
        self.assertIsNone(jobs[0]['rulesVersion'])

    def test_old_client_cannot_open_new_run(self):
        with patch.object(rs, 'play_gate', return_value={'id': 1}), patch.object(rs.SIM, 'ok', True), patch.object(rs.SIM, 'ver', '24.5'):
            for gv in ('24.4', '', None):
                with self.assertRaises(rs.Err) as caught:
                    rs.play_start({'gv': gv})
                self.assertEqual(caught.exception.code, 426)

    def test_maintenance_http_denies_asset_routes_before_auth_or_body(self):
        before = self.c.execute('SELECT S FROM chars').fetchone()[0]
        before_run = dict(self.row())
        class QuietHandler(rs.H):
            def log_message(self, *args):
                pass
        server = rs.ThreadingHTTPServer(('127.0.0.1', 0), QuietHandler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        with patch.object(rs, 'flags', return_value=dict(rs.DEFAULT_FLAGS, maintenance=True, auth=True, play=True, market=False)):
            thread.start()
            base = 'http://127.0.0.1:' + str(server.server_port)
            try:
                for route in ('char/create', 'char/sync', 'char/ticket', 'play/start', 'play/step', 'market/sell', 'market/buy', 'market/claim', 'mail/claim', 'daily/claim', 'guild/create', 'acc/save', 'xfer', 'acct/cos/sel', 'acct/title/show'):
                    request = urllib.request.Request(base + '/api/' + route, data=b'not-json', method='POST')
                    with self.assertRaises(urllib.error.HTTPError) as caught:
                        urllib.request.urlopen(request, timeout=3)
                    self.assertEqual(caught.exception.code, 503)
                    self.assertEqual(json.loads(caught.exception.read())['error'], 'maintenance')
                    caught.exception.close()
                with urllib.request.urlopen(base + '/api/config', timeout=3) as response:
                    self.assertTrue(json.load(response)['flags']['maintenance'])
            finally:
                server.shutdown()
                server.server_close()
                thread.join(timeout=3)
        self.assertEqual(self.c.execute('SELECT S FROM chars').fetchone()[0], before)
        self.assertEqual(dict(self.row()), before_run)
        self.assertFalse(rs.maintenance_blocks('/api/acc/login'))
        self.assertFalse(rs.maintenance_blocks('/api/char/state'))
        self.assertFalse(rs.maintenance_blocks('/api/play/state'))

    def test_read_state_auth_remains_available_when_play_disabled(self):
        with patch.object(rs, 'flags', return_value=dict(rs.DEFAULT_FLAGS, maintenance=True, auth=True, play=False)), patch.object(rs, 'auth', return_value={'id': 1}):
            self.assertEqual(rs.play_gate({}, read_only=True)['id'], 1)
            with self.assertRaises(rs.Err):
                rs.play_gate({})

    def test_maintenance_char_state_does_not_issue_seed_or_claim_session(self):
        self.c.execute("UPDATE chars SET rng='[1,2,3,4]',ui='{}',seeds='{}',sess=NULL,sess_ts=NULL")
        before = dict(self.c.execute('SELECT * FROM chars').fetchone())
        with patch.object(rs, 'flags', return_value=dict(rs.DEFAULT_FLAGS, maintenance=True, auth=True, play=False)), patch.object(rs, 'auth', return_value={'id': 1}):
            status, result = rs.char_get({'fresh': 1, 'claim': 1, 'sid': 'maintenance-cannot-claim'})
        self.assertEqual(status, 200)
        self.assertTrue(result['exists'])
        self.assertIsNone(result['next'])
        self.assertEqual(dict(self.c.execute('SELECT * FROM chars').fetchone()), before)

    def test_maintenance_all_registered_economy_and_guild_mutations_blocked(self):
        for key in rs.ECON:
            self.assertTrue(rs.maintenance_blocks('/api/' + key), key)
        for key in rs.ONLINE:
            if key.startswith('guild/') and key not in ('guild/info', 'guild/list', 'guild/search'):
                self.assertTrue(rs.maintenance_blocks('/api/' + key), key)
        for path in ('/api/acc/login', '/api/acc/google', '/api/acc/load', '/api/acct/cos', '/api/acct/titles', '/api/char/state', '/api/play/state', '/api/gm/check'):
            self.assertFalse(rs.maintenance_blocks(path), path)


if __name__ == '__main__':
    unittest.main()
