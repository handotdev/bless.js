import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile

import audit


class TestAudit(unittest.TestCase):
    def test_verify_allowlist_and_digest(self):
        with TemporaryDirectory() as temp:
            root = Path(temp)
            archive = root/'raw.zip'
            with ZipFile(archive,'w') as z:
                z.writestr('run.json', json.dumps({'schema':1}))
                z.writestr('traces/0000.gz',b'example')
                z.writestr('../outside','bad')
                z.writestr('logs/ignore.log','ignore')
                z.writestr('index.html','original')
            digest = 'sha256:' + hashlib.sha256(archive.read_bytes()).hexdigest()
            with self.assertRaisesRegex(ValueError,'digest'):
                audit.unpack(archive,root/'evidence','evidence','wrong')
            self.assertFalse((root/'evidence').exists())
            audit.unpack(archive,root/'evidence','evidence',digest)
            self.assertEqual((root/'evidence/traces/0000.gz').read_bytes(),b'example')
            self.assertFalse((root/'evidence/index.html').exists())
            self.assertFalse((root/'outside').exists())
            self.assertFalse((root/'evidence/logs').exists())

    def test_inconsistent_report(self):
        summary = dict(manifest='a', profile='smoke',sha='v',settings={}, host={},
                       requests=4, failures=0, rounds=1, labels={},results=[{'p50':10}], comparisons=[])
        audit.compare(summary,summary)
        with self.assertRaisesRegex(ValueError,'metrics'):
            audit.compare(summary, dict(summary, results=[{'p50':11}]))
        with self.assertRaisesRegex(ValueError,'manifest'):
            audit.compare(summary, dict(summary, manifest='b'))
        richer = dict(summary,results=[{'p50':10,'p95ByRound':[21]}],comparisons=[{'tailDelta':5}])
        with self.assertRaisesRegex(ValueError,'metrics'):
            audit.compare(richer,dict(richer,comparisons=[{'tailDelta':6}]))
        with self.assertRaisesRegex(ValueError,'metrics'):
            audit.compare(richer,dict(richer,results=[{'p50':10,'p95ByRound':[22]}]))
        with self.assertRaisesRegex(ValueError,'Missing metrics'):
            audit.compare(dict(summary,policy={'tailSlowdownPct':20}),summary)
