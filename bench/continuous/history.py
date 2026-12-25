"""Fetch a compact index only from completed main runs of this workflow.

Use the read-only token in a separate CI step. No archive member is executed or extracted.
An unavailable index must be visible, without preventing a fresh measurement.
"""
import hashlib
import io
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import zipfile

LIMIT = 8 * 1024 * 1024


def api(path):
    return subprocess.check_output(['gh', 'api', 'repos/' + os.environ['GITHUB_REPOSITORY'] + path],
                                   timeout=30, stderr=subprocess.PIPE)


def history(source, archive):
    if len(archive) > LIMIT or source.get('digest') != 'sha256:' + hashlib.sha256(archive).hexdigest():
        raise ValueError('Unexpected archive size or digest')
    with zipfile.ZipFile(io.BytesIO(archive)) as bundle:
        files = [f for f in bundle.infolist() if f.filename == 'history.json']
        if len(files) != 1 or files[0].file_size > LIMIT:
            raise ValueError('Missing or oversized history')
        data = json.loads(bundle.read(files[0]))
    if not isinstance(data, list) or not 1 <= len(data) <= 180:
        raise ValueError('Incorrect history format')
    return data


def fetch(profile, arch, repo):
    if profile not in ('check','monitor') or arch not in ('x64','arm64'):
        raise ValueError('Unknown configuration')
    expected = 'vessel-report-' + profile + '-' + arch + '-'
    # Scan this workflow's completed main runs, not the account's newest artifacts.
    # Unrelated PR and release uploads must not evict the last compatible history.
    runs = json.loads(api('/actions/workflows/benchmarks.yml/runs?branch=main&status=success&per_page=30'))
    for record in runs['workflow_runs']:
        if (record['path'] != '.github/workflows/benchmarks.yml'
                or record['head_branch'] != 'main' or record['head_repository']['full_name'] != repo
                or record['event'] not in ('push','workflow_dispatch')
                or record['conclusion'] != 'success'):
            continue
        run_id = int(record['id'])
        sources = json.loads(api('/actions/runs/' + str(run_id) + '/artifacts?per_page=100'))['artifacts']
        for item in sorted(sources, key=lambda s: int(s['id']), reverse=True):
            if (item['expired'] or item['size_in_bytes'] > LIMIT
                    or not re.fullmatch(expected + str(run_id) + r'-\d+',item['name'])):
                continue
            data = history(item, api('/actions/artifacts/' + str(int(item['id'])) + '/zip'))
            if data[-1]['sha'] != record['head_sha'] or data[-1]['arch'] != arch or data[-1]['profile'] != profile:
                raise ValueError('History provenance mismatch')
            return data
    return []


if __name__ == '__main__':
    profile, arch, destination = sys.argv[1:]
    try:
        records = fetch(profile, arch, os.environ['GITHUB_REPOSITORY'])
    except (KeyError, TypeError, ValueError, OSError, subprocess.SubprocessError, zipfile.BadZipFile) as exc:
        print('::warning::Benchmark history unavailable (' + type(exc).__name__ + '). Starting a fresh report.')
        records = []
    print('Loaded',len(records),'previous runs')
    with Path(destination).open('x', encoding='utf-8') as f:
        json.dump(records, f)
