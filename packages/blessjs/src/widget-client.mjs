import { createElement, useEffect } from 'react'
import { hydrateRoot } from 'react-dom/client'

// This entry deliberately has no router, prefetcher, loader replay or page
// import. Ordinary links and forms elsewhere in the document stay native.
export function hydrate(components) {
  const { islands } = JSON.parse(document.getElementById('__bless').textContent)
  // A component may render arbitrary descendants. Only the outer markers
  // belong to the compiler, even if a widget reuses the attribute name.
  const marker = '[data-vessel-root]'
  const roots = [...document.getElementById('bless').querySelectorAll(marker)]
    .filter(node=>!node.parentElement.closest(marker))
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
