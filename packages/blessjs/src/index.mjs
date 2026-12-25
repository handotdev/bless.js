import { createElement, useSyncExternalStore } from 'react'

// A normal anchor also works before hydration, with a modifier or without JS.
export function Link(props) {
  return createElement('a', { ...props, 'data-bless-link': '' })
}

// React reads the server snapshot during hydration, then switches to the
// browser snapshot. New components on a client navigation start ready.
const subscribe = () => () => {}
const browser = () => true
const server = () => false

export function useHydrated() {
  return useSyncExternalStore(subscribe, browser, server)
}
