import { cloneElement, isValidElement } from 'react'
import { serialize } from './serialize.mjs'
import { wrapLayouts } from './tree.mjs'

// Only the compiler-proven, hook-free JSX shell is evaluated here. Each
// interactive component is rendered by React as the root of its own tree.
// The host remains an ordinary element from the original JSX. Its inner
// HTML comes exclusively from React's server renderer.
export function renderWidgets(components, data, actionData, count, render) {
  const page = components.at(-1)
  const shell = page.default(page.action ? {data,actionData,pending:false} : {data})
  const islands = []
  function visit(item) {
    if (islands.length === count) return item
    if (Array.isArray(item)) {
      let copy
      for (let i = 0; i < item.length && islands.length < count; i++) {
        const value = visit(item[i])
        if (item[i] !== value) (copy ??= item.slice())[i] = value
      }
      return copy ?? item
    }
    if (!isValidElement(item)) return item
    const child = item.props.children
    if (isValidElement(child) && typeof child.type === 'function') {
      const index = islands.length
      // A missing optional field and a prop explicitly set to undefined
      // are distinguishable. A one-item entry preserves the latter.
      islands.push(Object.keys(child.props).map(key =>
        child.props[key] === undefined ? [key] : [key,child.props[key]]))
      const __html = render(child, {identifierPrefix:'v' + index + '-'})
      return cloneElement(item, {
        'data-vessel-root':String(index), children:undefined, dangerouslySetInnerHTML:{__html}
      })
    }
    const children = visit(child)
    if (child === children) return item
    // These are fixed JSX siblings. Keep React's static-children key checks.
    return Array.isArray(children) ? cloneElement(item,null,...children) : cloneElement(item,null,children)
  }
  const view = visit(shell)
  if (islands.length !== count) throw new Error('The page no longer matches its compiled interactive components. Rebuild it.')
  return { markup:render(wrapLayouts(components,view)), state:serialize({islands}) }
}
