import { createElement as h, useLayoutEffect, useState } from 'react'

// Only enhance a native POST to this exact page. Respect submitter overrides,
// other document targets, custom handlers and external endpoints.
// Browser validation and the normal submit event have already happened.
function submission(event, multipart) {
  const form = event.target
  if (event.defaultPrevented || !(form instanceof HTMLFormElement)) return
  const button = event.submitter
  // A field named "getAttribute" can shadow the form's DOM methods.
  const attr = name => button?.getAttribute('form'+name) ?? Element.prototype.getAttribute.call(form,name)
  const target = attr('target') ?? document.querySelector('base[target]')?.target
  if (target && target.toLowerCase() !== '_self') return
  if (attr('method')?.toLowerCase() !== 'post') return
  const encoding = attr('enctype')?.toLowerCase()
  const upload = multipart && encoding === 'multipart/form-data'
  if (encoding && !upload && encoding !== 'application/x-www-form-urlencoded') return
  const url = new URL(attr('action') || location.href, document.baseURI)
  if (url.origin !== location.origin || url.pathname !== location.pathname ||
      url.search !== location.search || url.hash !== location.hash || url.username || url.password) return
  const data = new FormData(form,button ?? undefined)
  if (upload) return { form, url, body:data }
  const crlf = value => value.replace(/\r\n?|\n/g,'\r\n')
  const body = new URLSearchParams()
  for (const [key, value] of data) {
    if (typeof value !== 'string') return
    body.append(crlf(key),crlf(value))
  }
  return { form, url, body }
}

// The listener lives exactly as long as this page. Navigation can supersede a
// pending action, but it must never initiate a second write or replay a POST.
export function FormPage({ Page, data, actionData, navigate, multipart }) {
  const [pending,setPending] = useState(false)
  useLayoutEffect(() => {
    let busy = false, live = true
    async function onSubmit(event) {
      let post
      try { post = submission(event, multipart) } catch { return }
      if (!post) return
      event.preventDefault()
      if (busy) return
      busy = true
      const {form, url, body} = post
      const {getAttribute,setAttribute,removeAttribute} = Element.prototype
      const prior = getAttribute.call(form,'aria-busy')
      setAttribute.call(form,'aria-busy','true')
      setPending(true)
      try {
        await navigate(url, 'refresh', body)
      } finally {
        if (prior === null) removeAttribute.call(form,'aria-busy')
        else setAttribute.call(form,'aria-busy',prior)
        busy = false
        if (live) setPending(false)
      }
    }
    document.addEventListener('submit',onSubmit)
    return () => {
      live = false
      document.removeEventListener('submit',onSubmit)
    }
  }, [navigate, multipart])
  return h(Page,{data,actionData,pending})
}
