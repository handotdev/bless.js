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
  const upload = __VESSEL_UPLOADS__ && multipart && encoding === 'multipart/form-data'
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
export function FormPage({ Page, data, actionData, navigate, limit }) {
  const [pending,setPending] = useState(false)
  useLayoutEffect(() => {
    let busy = false, live = true, clear
    async function onSubmit(event) {
      let post
      try { post = submission(event, limit) } catch { return }
      if (!post) return
      event.preventDefault()
      if (busy) return
      const {form, url, body} = post
      if (__VESSEL_UPLOADS__ && limit && body instanceof FormData) {
        clear?.()
        clear = checkFiles(form, body, limit)
        if (clear) return
      }
      busy = true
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
      clear?.()
      document.removeEventListener('submit',onSubmit)
    }
  }, [navigate, limit])
  return h(Page,{data,actionData,pending})
}

// Give feedback before uploading a file the listener will certainly refuse.
// This is a lower bound. The server counts every byte, including boundaries.
function checkFiles(form, body, limit) {
  let bytes = 0
  for (const value of body.values()) if (typeof value !== 'string') bytes += value.size
  if (bytes < limit) return
  // Include controls associated by form ID. Avoid clobbering app validation.
  for (const input of document.querySelectorAll('input[type="file"]')) {
    if (input.form !== form || !input.files.length || !input.willValidate || input.validity.customError) continue
    const message = 'Choose smaller files. The entire form must fit in ' + limit.toLocaleString() + ' bytes.'
    function clear(event) {
      if (event && event.target !== form && event.target.form !== form) return
      if (input.validationMessage === message) input.setCustomValidity('')
      document.removeEventListener('input',clear,true)
      document.removeEventListener('reset',clear,true)
    }
    document.addEventListener('input',clear,true)
    document.addEventListener('reset',clear,true)
    input.setCustomValidity(message)
    input.reportValidity()
    return clear
  }
}
