// Replay the same edit on macOS and inside a clean Linux container.
// Both operations go through the browser. The private JSON is imported
// exclusively by load, while the stylesheet stays in the public graph.
import assert from 'node:assert/strict'

export async function editInputs(tabs,source,put) {
  const theme = value => ':root { --sleeve: '+value+' }'
  const album = greeting => JSON.stringify({greeting,internal:'TEST_ROOT_INPUT_e330d2'})
  const page = `import "../theme.css"
import type { PageProps } from "blessjs"
import album from "../album.json"
export function load() { return { greeting: album.greeting } }
` + source.replace('function Page()', 'function Page({ data }: PageProps<typeof load>)')
          .replace(/const greeting = "[^"]*"/, 'const greeting = data.greeting')
  const check = async (color,greeting) => {
    for(const tab of tabs) {
      await tab.waitForFunction(tone=>getComputedStyle(document.documentElement).getPropertyValue('--sleeve').trim()===tone,color)
      await tab.getByRole('heading',{name:greeting+', world.',exact:true}).waitFor()
      assert.equal(await tab.title(),greeting+', world. · Vessel')
      assert.equal(await tab.locator('button span').innerText(),'✦ 2')
      assert.ok(!(await tab.content()).includes('TEST_ROOT_INPUT_e330d2'))
    }
  }
  put('theme.css',theme('paper'))
  put('album.json',album('Morning'))
  put('app/page.tsx',page)
  await check('paper','Morning')
  put('theme.css',theme('ink'))
  await check('ink','Morning')
  put('album.json',album('Evening'))
  await check('ink','Evening')
}
