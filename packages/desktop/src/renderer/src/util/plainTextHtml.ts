/** Printable markup for plain-text and configuration documents, which bypass Muya. */
export const plainTextHtml = (text: string, dir: string): string => {
  // The print container assigns this as innerHTML, so the text must stay inert.
  const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  return `<pre dir="${dir === 'rtl' || dir === 'auto' ? dir : 'ltr'}" style="margin:0;white-space:pre-wrap;overflow-wrap:anywhere;color:#000;background:#fff;font:12px/1.5 'DejaVu Sans Mono',Consolas,monospace">\n${escaped}</pre>`
}
