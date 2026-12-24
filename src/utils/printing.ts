import { downloadedFileName, isBrowserPrintable } from '@dash4/shared'
import { openFile } from '@/utils/files'

/**
 * Impression depuis ce poste : la fenêtre d'impression du navigateur propose les imprimantes installées
 * sur l'ordinateur, imprimantes réseau comprises. Le fichier est chargé dans un cadre caché de la page.
 */
export type PrintKind = 'pdf' | 'image' | 'other'

export function printKind(mime: string | null | undefined): PrintKind {
  if (mime === 'image/svg+xml') return 'image'
  if (!isBrowserPrintable(mime)) return 'other'
  return mime === 'application/pdf' ? 'pdf' : 'image'
}

/**
 * Page qui affiche l'image sur toute la largeur de la feuille et lance l'impression.
 * `page` (« A4 landscape ») : l'image est une feuille complète, imprimée sans marge à ce format.
 */
export function imagePrintHtml(src: string, title: string, page?: string): string {
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>@page { ${page ? `size: ${esc(page)}; margin: 0` : 'margin: 10mm'} } html, body { margin: 0 } img { display: block; max-width: 100%; max-height: 100vh; margin: 0 auto; object-fit: contain }</style>
</head><body><img src="${esc(src)}" alt=""></body></html>`
}

/**
 * Lance l'impression du fichier. PDF et images : fenêtre d'impression du navigateur ; autre format
 * (Word, Excel…) : le fichier est ouvert, à imprimer depuis son application. Rend `false` dans ce cas.
 */
export function printBlob(blob: Blob, fallbackName = 'document.pdf', page?: string): boolean {
  const name = downloadedFileName(blob, fallbackName)
  const kind = printKind(blob.type || guessMime(name))
  if (kind === 'other') {
    openFile(blob, name)
    return false
  }

  const url = URL.createObjectURL(kind === 'pdf' && blob.type !== 'application/pdf' ? new Blob([blob], { type: 'application/pdf' }) : blob)
  const frame = document.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.style.cssText = 'position: fixed; right: 0; bottom: 0; width: 0; height: 0; border: 0; visibility: hidden'
  const cleanup = () => {
    frame.remove()
    URL.revokeObjectURL(url)
  }
  const launch = () => {
    try {
      frame.contentWindow?.focus()
      frame.contentWindow?.print()
    } catch {
      // Navigateur qui refuse d'imprimer un cadre (Safari) : le fichier s'ouvre, à imprimer depuis l'onglet
      openFile(blob, name)
    }
    // Retirer le cadre trop tôt annule l'impression dans certains navigateurs
    setTimeout(cleanup, 5 * 60_000)
  }
  if (kind === 'pdf') {
    frame.addEventListener('load', () => setTimeout(launch, 300), { once: true })
    frame.src = url
  } else {
    frame.addEventListener('load', () => {
      const img = frame.contentDocument?.querySelector('img')
      if (img && !img.complete) img.addEventListener('load', launch, { once: true })
      else launch()
    }, { once: true })
    frame.srcdoc = imagePrintHtml(url, name, page)
  }
  document.body.appendChild(frame)
  return true
}

function guessMime(name: string): string | null {
  const ext = name.toLowerCase().split('.').pop()
  return ext === 'pdf' ? 'application/pdf' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : null
}
