import { describe, expect, it } from 'vitest'
import { journalReportType, pdfName } from '../src/utils/pdfNames'

describe('pdfName', () => {
  it('nomme « Date - Type - Nom du projet », le premier nom non vide tenant lieu de projet', () => {
    expect(pdfName('2026-12-09', 'Devis', 'Hôtel Teranga', 'Vidéosurveillance')).toBe('2026-12-09 - Devis - Hôtel Teranga.pdf')
    expect(pdfName('2026-12-09T10:00:00Z', 'Facture', null, '', 'Alarme A/B')).toBe('2026-12-09 - Facture - Alarme A B.pdf')
    expect(pdfName(null, 'CV', 'Awa')).toMatch(/^\d{4}-\d{2}-\d{2} - CV - Awa\.pdf$/)
  })

  it('donne le type de rapport selon le journal', () => {
    expect(journalReportType('repair')).toBe('Rapport de dépannage')
    expect(journalReportType(undefined)).toBe("Rapport d'intervention")
  })
})
