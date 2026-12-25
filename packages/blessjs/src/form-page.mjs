import { createElement as h, useLayoutEffect, useState } from 'react'

// Only enhance a native POST to this exact page. Respect submitter overrides,
// other document targets, custom handlers, file forms and external endpoints.
// Browser validation and the normal submit event have already happened.
function submission(event) {
  const form = event.target
  if (event.defaultPrevented || !(form instanceof HTMLFormElement)) return
  const button = event.submitter
  const attr = name => button?.getAttribute('form'+name) ?? form.getAttribute(name)
  const target = attr('target') ?? document.querySelector('base[target]')?.target
  if (target && target.toLowerCase() !== '_self') return
  if (attr('method')?.toLowerCase() !== 'post') return
  const encoding = attr('enctype')
  if (encoding && encoding.toLowerCase() !== 'application/x-www-form-urlencoded') return
  const url = new URL(attr('action') || location.href, document.baseURI)
  if (url.origin !== location.origin || url.pathname !== location.pathname ||
      url.search !== location.search || url.hash !== location.hash || url.username || url.password) return
  const body = new URLSearchParams()
  for (const [key, value] of new FormData(form,button ?? undefined)) {
    if (typeof value !== 'string') return
    body.append(key, value.replace(/\r\n?|\n/g,'\r\n'))
  }
  return { form, url, body }
}

// The listener lives exactly as long as this page. Navigation can supersede a
// pending action, but it must never initiate a second write or replay a POST.
export function FormPage({ Page, data, actionData, navigate }) {
  const [pending,setPending] = useState(false)
  useLayoutEffect(() => {
    let busy = false, live = true
    async function onSubmit(event) {
      let post
      try { post = submission(event) } catch { return }
      if (!post) return
      event.preventDefault()
      if (busy) return
      busy = true
      const {form, url, body} = post
      const prior = form.getAttribute('aria-busy')
      form.setAttribute('aria-busy','true')
      setPending(true)
      try {
        await navigate(url, 'refresh', body)
      } finally {
        if (prior === null) form.removeAttribute('aria-busy')
        else form.setAttribute('aria-busy',prior)
        busy = false
        if (live) setPending(false)
      }
    }
    document.addEventListener('submit',onSubmit)
    return () => {
      live = false
      document.removeEventListener('submit',onSubmit)
    }
  }, [navigate])
  return h(Page,{data,actionData,pending})
}
