import { createElement } from 'react'

export function pageTree(components, data) {
  let tree = createElement(components.at(-1).default, { data })
  for (let i = components.length - 2; i >= 0; i--)
    tree = createElement(components[i].default, null, tree)
  return tree
}
