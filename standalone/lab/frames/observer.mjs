// Add timestamps at the existing observer and the two existing frames.
// The write and the end-to-end stopwatch stay in the original positions.
import {replace} from '../../vessel/shared.mjs'

export function instrument(source){
  let s=source
  const change=(before,after)=>{s=replace(s,before,after)}
  change('  await page.evaluate(heading => {',[
    '  const beforeArm = performance.now()',
    '  const armed = await page.evaluate(heading => {'
  ].join('\n'))
  change('        requestAnimationFrame(() => requestAnimationFrame(() => resolve({',[
    '        const observed = performance.now()',
    '        requestAnimationFrame(() => {',
    '          const first = performance.now()',
    '          requestAnimationFrame(() => resolve({',
    '            observed, first, second: performance.now(), state: {'
  ].join('\n'))
  change('        })))\n      })\n      observer.observe(document.body,',[
    '            }',
    '          }))',
    '        })',
    '      })',
    '      observer.observe(document.body,'
  ].join('\n'))
  change('    })\n  }, heading)\n  const start = performance.now()',[
    '    })',
    '    return performance.now()',
    '  }, heading)',
    '  const start = performance.now()'
  ].join('\n'))
  change('  const after = await page.evaluate(() => window.benchRepaint)',[
    '  const write = performance.now() - start',
    '  const observation = await page.evaluate(() => window.benchRepaint)'
  ].join('\n'))
  change('  assert.deepEqual(after, { heading, query: "blue", button, matches: 1 },',[
    '  const { state: after, observed, first, second } = observation ?? {}',
    '  assert.deepEqual(after, { heading, query: "blue", button, matches: 1 },'
  ].join('\n'))
  change('  return ms\n}\n\nexport async function devTrial',[
    '  return {elapsed:ms, write:round(write), arm:round(start-beforeArm),',
    '    change:round(observed-armed), first:round(first-observed), second:round(second-first)}',
    '}',
    '',
    'export async function devTrial'
  ].join('\n'))
  return s
}
