import hashlib
import io
import json
import unittest
from unittest.mock import patch
import zipfile
import history


def archive(data):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, 'w') as z:
        z.writestr('history.json', json.dumps(data))
    return buffer.getvalue()


class TestHistory(unittest.TestCase):
    def setUp(self):
        self.index = [{'sha': 'a' * 40, 'arch':'arm64', 'profile':'monitor'}]
        self.payload = archive(self.index)
        self.item = dict(name='vessel-report-monitor-arm64-111-1', expired=False, id=4,
                         workflow_run={'id':111, 'head_branch':'main'}, size_in_bytes=len(self.payload),
                         digest='sha256:' + hashlib.sha256(self.payload).hexdigest())
        self.run = dict(id=111,path='.github/workflows/benchmarks.yml', head_branch='main',
                        head_repository={'full_name': 'owner/repo'}, event='push',
                        conclusion='success', head_sha='a'*40)

    def download(self, **args):
        responses = [json.dumps({'workflow_runs':[dict(self.run, **args)]}),
                     json.dumps({'artifacts':[self.item]}), self.payload]
        with patch.object(history, 'api', side_effect=responses):
            return history.fetch('monitor','arm64','owner/repo')

    def test_success(self):
        self.assertEqual(self.download(), self.index)

    def test_untrusted_runs_and_wrong_architecture(self):
        for change in [dict(event='pull_request'), dict(path='another.yml'), dict(conclusion='failure'),
                       dict(head_repository={'full_name':'other/repo'}), dict(head_branch='feature')]:
            self.assertEqual(self.download(**change), [])
        self.item['name']='vessel-report-monitor-x64-111-1'
        self.assertEqual(self.download(), [])

    def test_damaged_and_mislabelled_archives(self):
        with self.assertRaises(ValueError):
            self.download(head_sha='b'*40)
        self.payload+=b'bad'
        with self.assertRaises(ValueError):
            self.download()
