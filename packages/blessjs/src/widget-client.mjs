import { createElement, useEffect } from 'react'
import { hydrateRoot } from 'react-dom/client'

// This entry deliberately has no router, prefetcher, loader replay or page
// import. Ordinary links and forms elsewhere in the document stay native.
export function hydrate(components) {
  const { islands } = JSON.parse(document.getElementById('__bless').textContent)
  const roots = document.getElementById('bless').querySelectorAll('[data-vessel-root]')
  let remaining = roots.length
  function Widget({index}) {
    useEffect(() => {
      if (!--remaining) document.documentElement.dataset.blessReady = 'true'
    }, [])
    return createElement(components[index],Object.fromEntries(islands[index]))
  }
  if (roots.length !== components.length || roots.length !== islands.length)
    throw new Error('The interactive components do not match this page. Reload to get the current version.')
  roots.forEach((host,index) => {
    if (host.getAttribute('data-vessel-root') !== String(index))
      throw new Error('Unexpected interactive component order.')
    hydrateRoot(host,createElement(Widget,{index}),{identifierPrefix:'v' + index + '-'})
  })
}
