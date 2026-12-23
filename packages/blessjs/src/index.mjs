import { createElement } from 'react'

// A normal anchor also works before hydration, with a modifier or without JS.
export function Link(props) {
  return createElement('a', { ...props, 'data-bless-link': '' })
}
