const PHOTO_PLACEHOLDER = '{{PHOTO}}'

const escapeAttr = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;')

/**
 * Builds the document for an AI-generated scene: puts the photo in, and adds a strict
 * Content-Security-Policy so the scene can't load anything except that one photo.
 */
export function buildSceneDocument(
  html: string,
  photoUrl: string | null,
  baseHref: string = window.location.href,
): string {
  const abs = photoUrl ? new URL(photoUrl, baseHref).href : null
  const imgSource = !abs ? "'none'" : abs.startsWith('blob:') ? 'blob:' : new URL(abs).origin
  const csp = [
    "default-src 'none'",
    "style-src 'unsafe-inline'",
    `img-src data: ${imgSource}`,
    'font-src data:',
    "script-src 'none'",
    "frame-src 'none'",
    "form-action 'none'",
    "base-uri 'none'",
  ].join('; ')
  const head = `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="viewport" content="width=device-width, initial-scale=1">${abs ? '' : '<style>img{display:none!important}</style>'}`

  let doc = html.split(PHOTO_PLACEHOLDER).join(abs ? escapeAttr(abs) : '')
  // the policy must come first, before anything in the scene can load
  if (/<head[^>]*>/i.test(doc)) doc = doc.replace(/<head[^>]*>/i, (m) => `${m}${head}`)
  else if (/<html[^>]*>/i.test(doc)) doc = doc.replace(/<html[^>]*>/i, (m) => `${m}<head>${head}</head>`)
  else doc = `<!DOCTYPE html><html><head>${head}</head><body>${doc}</body></html>`
  return doc
}
