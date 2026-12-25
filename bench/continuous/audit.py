"""Download and replay a private benchmark run without executing artifact code."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import zipfile

import crosscheck

REPO = 'handotdev/vessel.js'
SCRIPT = Path(__file__).resolve().with_name('run.mjs')
ARCHIVE_LIMIT = 1024 ** 3
DATA = re.compile(r'(run|checks|build|incomplete)\.json|traces/[0-9]{4}\.(gz|json)')


def require(condition, error):
    if not condition:
        raise ValueError(error)


def command(path):
    return ['gh', 'api', 'repos/' + REPO + path]


def metadata(path):
    return json.loads(subprocess.check_output(command(path), timeout=45))


def unpack(path, destination, kind, digest):
    received = hashlib.sha256()
    with path.open('rb') as f:
        for block in iter(lambda: f.read(1024 * 1024), b''):
            received.update(block)
    require(digest == 'sha256:' + received.hexdigest(), 'Incorrect artifact digest')
    with zipfile.ZipFile(path) as bundle:
        require(sum(f.file_size for f in bundle.infolist()) <= ARCHIVE_LIMIT, 'Oversized contents')
        for item in bundle.infolist():
            name = item.filename
            if kind == 'report':
                if name not in ('summary.json','history.json'):
                    continue
            elif not DATA.fullmatch(name):
                continue
            out = destination / name
            out.parent.mkdir(parents=True,exist_ok=True)
            with bundle.open(item) as src, out.open('xb') as target:
                shutil.copyfileobj(src, target)


def download(item, dest, kind):
    require(not item['expired'] and 0 < item['size_in_bytes'] <= ARCHIVE_LIMIT, 'Expired or oversized artifact')
    path = '/actions/artifacts/' + str(int(item['id'])) + '/zip'
    with tempfile.TemporaryDirectory() as folder:
        archive = Path(folder) / 'artifact.zip'
        with archive.open('xb') as f:
            subprocess.run(command(path), check=True, stdout=f, timeout=300)
        unpack(archive, dest, kind, item['digest'])


def compare(original, replayed):
    for key in ('manifest','profile','sha','settings','host','requests','failures','rounds','labels'):
        require(original[key] == replayed[key], 'Mismatched ' + key)
    for section, fields, newer in [
        ('results', ('workload','id','count','invalid','errors','p50','p95','p99','rate','p50ByRound'),
         ('p95ByRound','peakDriverShare','peakSteal')),
        ('comparisons',('workload','candidate','against','delta','absoluteUs'),('tailDelta',))
    ]:
        # The first pilot predates per-round tail and driver diagnostics.
        # Require them on later reports, and check any values the original included.
        if 'tailSlowdownPct' in original.get('policy',{}):
            require(all(k in row for k in newer for row in original[section]
                        if section != 'comparisons' or row.get('status') != 'invalid'),
                    'Missing metrics in ' + section)
        fields += tuple(k for k in newer if any(k in row for row in original[section]))
        def records(summary):
            return [[row.get(k) for k in fields] for row in summary[section]]
        require(records(original) == records(replayed), 'Changed replay metrics in ' + section)


def audit(run_id, folder):
    path = '/actions/runs/' + str(run_id)
    run = metadata(path)
    require(run['path'] == '.github/workflows/benchmarks.yml' and run['status'] == 'completed',
            'Expected a completed Vessel performance workflow')
    items = metadata(path + '/artifacts?per_page=100')['artifacts']
    pairs = {}
    for item in items:
        match = re.fullmatch(r'vessel-(report|evidence)-(monitor|check|control)-(x64|arm64)-' + str(run_id) + r'-(\d+)',item['name'])
        if match:
            kind, profile, arch, attempt = match.groups()
            pairs.setdefault((profile,arch,int(attempt)),{})[kind] = item
    require(pairs, 'No retained measurements')
    profile, arch, attempt = max(pairs, key=lambda key:key[2])
    expected = ('x64','arm64') if profile in ('monitor','control') else ('x64',)
    folder.mkdir(parents=True,exist_ok=False)
    audit_log = {'run':run_id, 'commit':run['head_sha'], 'profile':profile, 'archives':{}}
    reports = []
    for arch in expected:
        dest = folder / arch
        attempts = [v for p,a,v in pairs if p == profile and a == arch]
        require(attempts, 'Missing architecture ' + arch)
        pair = pairs[(profile,arch,max(attempts))]
        require(set(pair)=={'report','evidence'},'Incomplete archive pair for '+arch)
        for kind,item in pair.items():
            print('Downloading',item['name'],flush=True)
            download(item,dest/kind,kind)
            audit_log['archives'][item['name']] = item['digest']
        original = json.loads((dest/'report/summary.json').read_text())
        require(original['host']['arch']==arch and original['profile']==profile, 'Wrong profile or architecture')
        if run['event'] != 'pull_request':
            require(original['sha']==run['head_sha'],'Unexpected revision')
        history = json.loads((dest/'report/history.json').read_text())
        require(history[-1]['manifest']==original['manifest'],'Wrong history')
        previous = dest/'previous.json'
        previous.write_text(json.dumps(history[:-1]))
        subprocess.run(['node',str(SCRIPT),'replay',str(dest/'evidence'),str(dest/'verified'),str(previous)], check=True)
        replayed = json.loads((dest/'verified/summary.json').read_text())
        compare(original,replayed)
        if not original['failures']:
            crosscheck.export(dest/'verified/blocks.csv', crosscheck.verify(dest))
        entries = json.loads((dest/'verified/history.json').read_text())
        reports.append(dict(summary=replayed,history=entries))
        print('Verified', arch, original['requests'], 'requests and all published timing metrics.',flush=True)
    template = SCRIPT.with_name('report.html').read_text()
    payload = json.dumps(reports,allow_nan=False).replace('<',r'\u003c')
    (folder/'index.html').write_text(template.replace('/*DATA*/null',payload))
    (folder/'audit.json').write_text(json.dumps(audit_log,indent=2)+'\n')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('run_id',type=int)
    parser.add_argument('destination',type=Path)
    args=parser.parse_args()
    audit(args.run_id,args.destination)
