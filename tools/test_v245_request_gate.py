"""No production DB access: request-schema validation against isolated module state."""
import importlib.util
import os
import pathlib
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
TMP = tempfile.TemporaryDirectory(prefix='ao-v245-gate-')
os.environ['RANK_DB'] = str(pathlib.Path(TMP.name) / 'test.db')
os.environ['RANK_GAME_DIR'] = str(ROOT)
spec = importlib.util.spec_from_file_location('v245_server_gate', ROOT / 'tools/rank_server.py')
server = importlib.util.module_from_spec(spec)
spec.loader.exec_module(server)


class RequestGate(unittest.TestCase):
    def test_removed_title_action_rejected_from_town(self):
        with self.assertRaises(server.Err):
            server.log_check([['a', 'setTitle', 'old', 0, 0]])

    def test_removed_title_action_rejected_from_play(self):
        with self.assertRaises(server.Err):
            server.play_act(['setTitle', 'old', 0])

    def test_all_retired_actions_rejected(self):
        for action in server.RETIRED_ACTIONS:
            with self.subTest(action=action):
                with self.assertRaises(server.Err):
                    server.log_check([['a', action, None, 0, 0]])
                with self.assertRaises(server.Err):
                    server.play_act([action, None, 0])

    def test_current_title_actions_not_retired(self):
        self.assertNotIn('ttlShow', server.RETIRED_ACTIONS)
        self.assertNotIn('ttlCat', server.RETIRED_ACTIONS)

    def test_client_cannot_forge_replay_rule_marker(self):
        with self.assertRaises(server.Err):
            server.log_check([['k', 'seed', 'drop', 0, '24.5']])
        with self.assertRaises(server.Err):
            server.play_act(['k', 'legacy', 0])

    def test_boss_craft_secret_roll_registered(self):
        self.assertIn('bcraft6', server.PLAY_SROLL)
        with self.assertRaises(server.Err):
            server.play_act(['bcraft6', 'SWORD|10', 0])
        self.assertEqual(server.log_check([['x', 'bcraft6', 'SWORD|10', 0, 0]]), (0, 1))

    def test_no_live_database_created(self):
        self.assertEqual(server.DBP, str(pathlib.Path(TMP.name) / 'test.db'))
        self.assertFalse(pathlib.Path(server.DBP).exists())


if __name__ == '__main__':
    unittest.main()
