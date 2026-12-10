/**
 * Nom d'un PDF tel que l'API le donne : « Date - Type de document - Projet - Description.pdf ».
 * Date AAAA-MM-JJ (celle du jour si le document n'en a pas) ; `names` : le premier non vide
 * (projet, puis client) ; `description` : le titre du document, omis s'il répète le type ou le projet.
 * Caractères interdits retirés, morceaux vides ignorés.
 */
export function pdfName(
  date: string | null | undefined,
  type: string,
  names: (string | null | undefined)[],
  description?: string | null,
): string {
  const clean = (value: string | null | undefined): string =>
    (value ?? '').replace(/[\\/:*?"<>|\u0000-\u001F]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^[ -]+|[ -]+$/g, '')
  const day = (date ?? '').slice(0, 10) || new Date().toISOString().slice(0, 10)
  const name = names.map(clean).find((n) => n !== '') ?? ''
  let detail = clean(description)
  if ([name, clean(type)].some((p) => p.toLowerCase() === detail.toLowerCase())) detail = ''
  const parts = [clean(day), clean(type), name, detail].filter((p) => p !== '')

  return `${parts.join(' - ') || 'Document'}.pdf`
}

const REPORT_TYPES: Record<string, string> = {
  installation: "Rapport d'installation",
  maintenance: 'Rapport de maintenance',
  repair: 'Rapport de dépannage',
  visit: 'Rapport de visite technique',
  other: 'Rapport',
}

/** Type de rapport d'intervention selon le type de journal. */
export function journalReportType(type: string | null | undefined): string {
  return REPORT_TYPES[type ?? ''] ?? "Rapport d'intervention"
}
