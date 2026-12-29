import { describe, expect, it } from 'vitest'
import { invoicePdfName, journalReportType, pdfName } from '../src/utils/pdfNames'

describe('pdfName', () => {
  it('nomme « Date - Type - Projet - Description », comme l’API', () => {
    expect(pdfName('2026-12-01T00:00:00Z', 'Devis', ['Hôtel Teranga', 'SARL Diop'], 'Vidéosurveillance'))
      .toBe('2026-12-01 - Devis - Hôtel Teranga - Vidéosurveillance.pdf')
    expect(pdfName('2026-12-09', journalReportType('maintenance'), ['Hôtel Teranga'], 'Caméras hall'))
      .toBe('2026-12-09 - Rapport de maintenance - Hôtel Teranga - Caméras hall.pdf')
  })

  it('met le client à la place du projet absent et omet une description répétée', () => {
    expect(pdfName('2026-12-02', 'Proposition technique', [null, 'SARL Diop'], 'Alarme : RDC'))
      .toBe('2026-12-02 - Proposition technique - SARL Diop - Alarme RDC.pdf')
    expect(pdfName('2026-12-04', 'Facture', ['Hôtel Teranga'], 'Facture')).toBe('2026-12-04 - Facture - Hôtel Teranga.pdf')
    expect(pdfName('2026-12-03', 'Devis', ['Hôtel Teranga'], 'hôtel teranga')).toBe('2026-12-03 - Devis - Hôtel Teranga.pdf')
  })

  it('date du jour sans date de document ; caractères interdits retirés', () => {
    expect(pdfName(null, 'CV', ['Awa'])).toMatch(/^\d{4}-\d{2}-\d{2} - CV - Awa\.pdf$/)
    expect(pdfName('2026-12-09T10:00:00Z', 'Facture', [null, '', 'Alarme A/B'])).toBe('2026-12-09 - Facture - Alarme A B.pdf')
  })

  it('nomme une facture « Date - Facture Référence - Projet », sans son titre', () => {
    const invoice = { issued_at: '2026-12-04', number: 'FAC-2026-0001', title: 'Acompte 50 %', project: { name: 'Hôtel Teranga' }, client: { name: 'SARL Diop' } }
    expect(invoicePdfName(invoice)).toBe('2026-12-04 - Facture FAC-2026-0001 - Hôtel Teranga.pdf')
    expect(invoicePdfName({ ...invoice, project: null })).toBe('2026-12-04 - Facture FAC-2026-0001 - SARL Diop.pdf')
    expect(invoicePdfName({ ...invoice, number: null })).toBe('2026-12-04 - Facture brouillon - Hôtel Teranga.pdf')
  })

  it('donne le type de rapport selon le journal', () => {
    expect(journalReportType('repair')).toBe('Rapport de dépannage')
    expect(journalReportType(undefined)).toBe("Rapport d'intervention")
  })
})
