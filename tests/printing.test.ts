import { describe, expect, it } from 'vitest'
import { imagePrintHtml, printKind } from '../src/utils/printing'

describe('impression depuis le poste', () => {
  it('imprime les PDF et les images dans le navigateur, ouvre les autres fichiers', () => {
    expect(printKind('application/pdf')).toBe('pdf')
    expect(printKind('image/png')).toBe('image')
    expect(printKind('image/tiff')).toBe('other')
    expect(printKind('application/vnd.openxmlformats-officedocument.wordprocessingml.document')).toBe('other')
    expect(printKind(null)).toBe('other')
  })

  it('échappe le titre et l’adresse de l’image', () => {
    const html = imagePrintHtml('blob:https://x/1"', 'Scan <1>.jpg')
    expect(html).toContain('<title>Scan &lt;1&gt;.jpg</title>')
    expect(html).toContain('src="blob:https://x/1&quot;"')
  })
})
