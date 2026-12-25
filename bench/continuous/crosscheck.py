"""Recalculate successful monitor runs from the binary traces without the Node analyzer."""
import argparse
from collections import defaultdict
from csv import DictWriter
from gzip import GzipFile
from hashlib import sha256
from io import BytesIO
from json import loads
from math import isclose
from pathlib import Path
from statistics import median
from struct import Struct

RECORD = Struct('<IIIIHBB')
MAX_RECORDS = 8_388_608


def require(ok, detail):
    if not ok:
        raise ValueError(detail)


def same(a, b):
    if a is None or b is None:
        return a is b
    return isclose(a, b, abs_tol=1e-8, rel_tol=1e-12)


def timings(data, head):
    # Dispatch offsets are whole microseconds. Response times are in 10 ns ticks.
    require(1 <= head['clients'] <= 128, 'Bad client count')
    require(1 <= head['scheduled'] <= MAX_RECORDS and len(data) == head['scheduled'] * RECORD.size,
            'Incorrect record count')
    done = [0] * head['clients']
    previous = -1
    ticks = []
    size = reused = 0
    cutoff = head['durationMs'] * 1000
    elapsed = head['elapsed_ms'] * 100000
    for at, first, total, nbytes, status, lane, flag in RECORD.iter_unpack(data):
        require(previous <= at < cutoff and 0 < first <= total and at*100 + total <= elapsed+100,
                'Invalid dispatch or elapsed time')
        require(lane < len(done) and done[lane] <= (at+1)*100, 'Overlapping or unknown client')
        require(flag in (0, 8) and status == 200 and 0 < nbytes <= 1_000_000 and
                total <= head['timeoutMs']*100000, 'Expected a validated response')
        done[lane] = at*100 + total
        previous = at
        size += nbytes
        reused += flag // 8
        ticks.append(total)
    require(all(done), 'Missing client')
    ticks.sort()
    values = dict(validated=len(ticks), bytes=size, reused=reused,
                  valid_per_second=len(ticks)*1000/head['elapsed_ms'])
    for percentile in (50, 95, 99):
        rank = (percentile*len(ticks)+99)//100
        values[f'p{percentile}_us'] = ticks[rank-1]/100
    return values


def scan(folder, index, item, summary):
    stem = folder / 'evidence' / 'traces' / f'{index:04d}'
    meta = loads(stem.with_suffix('.json').read_bytes())['result']
    compressed = stem.with_suffix('.gz').read_bytes()
    require(sha256(compressed).hexdigest() == meta['trace_sha256'], stem)
    with GzipFile(fileobj=BytesIO(compressed)) as stream:
        head = loads(stream.readline(16384))
        data = stream.read(RECORD.size*MAX_RECORDS + 1)
    require(head['format'] == 'vessel-monitor-1' and all(head[k] == meta[k] for k in head), stem)
    require(sha256(data).hexdigest() == head['samples_sha256'], stem)
    require(head['identity'] == dict(manifest=summary['manifest'], index=str(index), id=item['id'],
                                     round=str(item['round']), position=str(item['position'])), stem)
    require((head['workload'], head['server']) == (item['workload'], item['adapter']), stem)
    require(all(head[k] == v for k, v in summary['settings'].items()), stem)
    require(head['elapsed_ms'] >= head['durationMs'] and head['warmupCount'] > 0, stem)
    require(meta['errors'] == meta['invalid'] == 0, stem)
    values = timings(data, head)
    for key, value in values.items():
        require(same(meta[key], value), f'{stem} {key}')
    return dict(round=item['round'], position=item['position'], id=item['id'], workload=item['workload'],
                started=head['start_utc'], issued=head['scheduled'], elapsed_ms=head['elapsed_ms'],
                driver_cpu_cores=head['driver_cpu_ms']/head['elapsed_ms'], **values)


def check_groups(rows, settings, builds, summary):
    labels = set(builds)
    candidates = [key for key, record in builds.items() if record['role'] == 'candidate']
    peers = [key for key, record in builds.items() if record['role'] == 'peer']
    require(candidates and labels == set(candidates + peers + ['reference-'+c for c in candidates]),
            'Unexpected target roles')
    groups = defaultdict(list)
    order = defaultdict(list)
    for row in rows:
        groups[row['workload'], row['id']].append(row)
        order[row['workload'], row['round']].append(row['id'])
    for workload in settings['workloads']:
        for index in range(1, settings['rounds']+1):
            ids = order[workload, index]
            require(len(ids) == len(labels) and set(ids) == labels, 'Missing or duplicate target')
            require(all(abs(ids.index(c)-ids.index('reference-'+c)) == 1 for c in candidates),
                    'Nonadjacent Vessel versions')
            if index % 2 == 0:
                require(ids == order[workload, index-1][::-1], 'Unbalanced order')
    keys = [(r['workload'], r['id']) for r in summary['results']]
    require(len(groups) == len(keys) and set(groups) == set(keys), 'Unexpected results')
    for result in summary['results']:
        blocks = groups[result['workload'], result['id']]
        require([b['round'] for b in blocks] == list(range(1, settings['rounds']+1)), 'Round mismatch')
        require(result['count'] == sum(b['issued'] for b in blocks), 'Count mismatch')
        for p in ('p50', 'p95'):
            if p+'ByRound' in result:
                require(result[p+'ByRound'] == [b[p+'_us'] for b in blocks], p+' rounds')
        for out, key in [('p50','p50_us'), ('p95','p95_us'), ('p99','p99_us'), ('rate','valid_per_second')]:
            sparse = out == 'p99' and any(b['validated'] < 1000 for b in blocks)
            estimate = None if sparse else median(b[key] for b in blocks)
            require(same(result[out], estimate), f'{result["id"]} {out}')
    expected = {(w, c, other) for w in settings['workloads'] for c in candidates
                for other in peers + ['reference-'+c]}
    pairs = [(p['workload'], p['candidate'], p['against']) for p in summary['comparisons']]
    require(len(pairs) == len(expected) and set(pairs) == expected, 'Unexpected paired comparisons')
    for pair in summary['comparisons']:
        left = groups[pair['workload'], pair['candidate']]
        right = groups[pair['workload'], pair['against']]
        for metric, field in [('p50_us','delta'), ('p95_us','tailDelta')]:
            if field == 'tailDelta' and field not in pair:  # Original pilot had p50 only.
                continue
            delta = median(100*(a[metric]/b[metric]-1) for a, b in zip(left, right))
            require(same(pair[field], delta), 'Mismatch in '+field)
        diff = median(a['p50_us']-b['p50_us'] for a, b in zip(left, right))
        require(same(pair['absoluteUs'], diff), 'Paired difference mismatch')


def verify(folder):
    folder = Path(folder)
    run = loads((folder/'evidence/run.json').read_bytes())
    build = loads((folder/'evidence/build.json').read_bytes())
    summary = loads((folder/'report/summary.json').read_bytes())
    require(not (folder/'evidence/incomplete.json').exists(), 'Incomplete run')
    require(build['sha'] == summary['sha'] and run['host'] == summary['host'], 'Wrong report')
    require(summary['failures'] == 0, 'Only completed runs with zero failures can be cross-checked')
    settings = run['config']['profiles'][run['profile']]
    labels = set(build['builds'])
    n = settings['rounds'] * len(settings['workloads']) * len(labels)
    traces = folder/'evidence/traces'
    require(len(run['schedule']) == n == len(list(traces.glob('*.gz'))) == len(list(traces.glob('*.json'))),
            'Incomplete trace set')
    rows = [dict(profile=run['profile'], os=run['host']['os'], arch=run['host']['arch'],
                 commit=build['sha'], manifest=summary['manifest'], **scan(folder, i, block, summary))
            for i, block in enumerate(run['schedule'])]
    check_groups(rows, settings, build['builds'], summary)
    total = sum(b['issued'] for b in rows)
    require(total == summary['requests'], 'Total request count mismatch')
    print(f'Independently checked {n} blocks and {total:,} validated requests.', flush=True)
    return rows


def export(path, rows):
    with Path(path).open('x', encoding='utf8', newline='') as f:
        csv = DictWriter(f, fieldnames=list(rows[0]))
        csv.writeheader()
        csv.writerows(rows)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('run', type=Path, help='directory with evidence/ and report/')
    parser.add_argument('--csv', type=Path, help='new CSV file for per-block statistics')
    args = parser.parse_args()
    checked = verify(args.run)
    if args.csv:
        export(args.csv, checked)
