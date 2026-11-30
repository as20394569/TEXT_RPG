"""Tests use disposable SQLite fixtures, never production files."""
import json
import shutil
import sqlite3
import tempfile
import unittest
from pathlib import Path
from contextlib import contextmanager, closing
from v245_asset_compare import compare, connect_ro, digest


@contextmanager
def fixture_db(path):
    with closing(sqlite3.connect(path)) as c:
        with c:
            yield c


class AssetCompareTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.a = Path(self.tmp.name) / 'a.db'
        self.b = Path(self.tmp.name) / 'b.db'
        with fixture_db(self.a) as c:
            c.execute('CREATE TABLE chars(acc_id INTEGER PRIMARY KEY,S TEXT)')
            c.execute('CREATE TABLE mk_pending(id INTEGER PRIMARY KEY, acc_id INTEGER,qty INTEGER,state TEXT)')
            c.execute('INSERT INTO chars VALUES(?,?)', (1, json.dumps({'name': 'private-test', 'lv': 5, 'exp': 30, 'gold': 500, 'gear': [{'u': 1, 'p': 9, 'sock': ['g1'], 'aff': [{'v': 7}]}], 'items': {'ore': 3}, 'main': {'step': 2}, 'ach': {'a1': 1}})))
            c.execute("INSERT INTO mk_pending VALUES(1,1,3,'new')")
        shutil.copy2(self.a, self.b)

    def tearDown(self):
        self.tmp.cleanup()

    def change(self, fn):
        with fixture_db(self.b) as c:
            s = json.loads(c.execute('SELECT S FROM chars').fetchone()[0])
            fn(s)
            c.execute('UPDATE chars SET S=?', (json.dumps(s),))

    def test_unchanged_copy_and_no_pii(self):
        before = digest(self.a)
        result = compare(self.a, self.b)
        self.assertEqual(result['status'], 'PASS')
        self.assertNotIn('private-test', json.dumps(result))
        self.assertEqual(digest(self.a), before)

    def test_ro_connection_rejects_writes(self):
        with closing(connect_ro(self.a)) as c:
            with self.assertRaises(sqlite3.OperationalError):
                c.execute('DELETE FROM chars')

    def test_gear_and_socket_mutations_detected(self):
        self.change(lambda s: s['gear'][0].update(p=0, sock=[], aff=[]))
        result = compare(self.a, self.b)
        for cat in ('equipment_all_properties', 'enhancement', 'sockets'):
            self.assertFalse(result['categories'][cat]['equal'])

    def test_currency_item_quest_loss_detected(self):
        self.change(lambda s: s.update(lv=1, exp=0, gold=0, items={}, main={}, ach={}))
        result = compare(self.a, self.b)
        for cat in ('level_experience', 'gold', 'items', 'quests', 'achievements_collection'):
            self.assertFalse(result['categories'][cat]['equal'])

    def test_pending_asset_loss_detected(self):
        with fixture_db(self.b) as c:
            c.execute('DELETE FROM mk_pending')
        self.assertEqual(compare(self.a, self.b)['status'], 'FAIL')

    def test_missing_character_detected(self):
        with fixture_db(self.b) as c:
            c.execute('DELETE FROM chars')
        self.assertEqual(compare(self.a, self.b)['characters']['missing'], 1)


if __name__ == '__main__':
    unittest.main()
