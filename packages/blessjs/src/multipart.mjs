// Bound the number of parts before asking Fetch to allocate strings and
// Files. Leave all header, filename and binary decoding to the native parser.
export async function multipartFields(request, bytes, type, maxFields) {
  const match = /^multipart\/form-data\s*;\s*boundary=(?:"([^"]+)"|([^\s;]+))$/i.exec(type)
  const boundary = match?.[1] ?? match?.[2]
  if (!boundary || !/^[\w'()+,./:=? -]{1,70}$/.test(boundary) || boundary.endsWith(' '))
    throw new Response(null, { status:400 })
  const data = bytes ?? Buffer.from(await request.clone().arrayBuffer())
  const marker = Buffer.from('--' + boundary)
  let parts = 0
  for (let i = data.indexOf(marker); i !== -1; i = data.indexOf(marker, i + marker.length)) {
    const end = i + marker.length
    if (data[end] === 13 && data[end+1] === 10 && ++parts > maxFields)
      throw new Response(null, { status:413 })
  }
  let form
  try { form = await request.clone().formData() }
  catch { throw new Response(null, { status:400 }) }
  let count = 0
  for (const _ of form) if (++count > maxFields) throw new Response(null, { status:413 })
  return form
}
