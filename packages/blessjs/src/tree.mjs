import { createElement } from 'react'

export function pageTree(components, data, actionData) {
  const page = components.at(-1)
  const view = createElement(page.default, page.action ? { data, actionData, pending:false } : { data })
  return wrapLayouts(components,view)
}

export function wrapLayouts(components,tree) {
  for (let i = components.length - 2; i >= 0; i--)
    tree = createElement(components[i].default, null, tree)
  return tree
}
