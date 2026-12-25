import copy
import unittest

from crosscheck import RECORD, check_groups, timings


class TestCrosscheck(unittest.TestCase):
    def test_trace_percentiles_and_time_units(self):
        head = dict(clients=1, scheduled=20, durationMs=10, elapsed_ms=10, timeoutMs=1000)
        samples = b''.join(RECORD.pack(i*100, 50, (20-i)*100, 10, 200, 0, 8) for i in range(20))
        result = timings(samples, head)
        self.assertEqual((result['p50_us'], result['p95_us'], result['p99_us']), (10, 19, 20))
        self.assertEqual(result['valid_per_second'], 2000)
        self.assertEqual(result['bytes'], 200)
        self.assertEqual(result['reused'], 20)
        for damaged in (samples[:-1], samples[:20]+samples[:20]+samples[40:], samples[:-1]+bytes([4])):
            with self.assertRaises(ValueError):
                timings(damaged, head)

    def test_order_failure_and_paired_changes(self):
        builds = {'a': {'role':'candidate'}, 'reference-a': {'role':'reference'}}
        settings = dict(rounds=2, workloads=['ssr'])
        rows = [dict(id=name, workload='ssr', round=index, issued=900, validated=900,
                     p50_us=value, p95_us=value*2, p99_us=value*3, valid_per_second=100)
                for index, name, value in [(1,'a',100), (1,'reference-a',200),
                                           (2,'reference-a',400), (2,'a',300)]]
        results = [dict(workload='ssr', id=name, count=1800, p50=value, p95=value*2, p99=None, rate=100)
                   for name, value in [('a',200),('reference-a',300)]]
        pair = dict(workload='ssr', candidate='a', against='reference-a',
                    delta=-37.5, tailDelta=-37.5, absoluteUs=-100)
        report = dict(results=results, comparisons=[pair])
        check_groups(rows, settings, builds, report)
        with self.assertRaisesRegex(ValueError, 'Unbalanced'):
            check_groups(rows[:2]+rows[:1:-1], settings, builds, report)
        with self.assertRaisesRegex(ValueError, 'Unexpected paired'):
            check_groups(rows, settings, builds, dict(report, comparisons=[]))
        for key in ['delta','tailDelta','absoluteUs']:
            wrong = copy.deepcopy(report)
            wrong['comparisons'][0][key] = -33.33
            with self.assertRaises(ValueError):
                check_groups(rows, settings, builds, wrong)
        results[0]['p99'] = 300
        with self.assertRaisesRegex(ValueError,'p99'):
            check_groups(rows, settings, builds, report)
