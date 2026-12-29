import { describe, expect, it } from 'vitest'
import { visibleMenu } from '../src/menu'
import {
  documentError,
  emailFilesError,
  fileIcon,
  fileSize,
  formatDate,
  fromApiDate,
  mapsUrl,
  normalizeUrl,
  periodLabel,
  projectStatusSeverity,
  toApiDate,
  childrenInScope,
  nestedProjects,
} from '../src/utils/projects'

describe('projets', () => {
  it('affiche la période du projet', () => {
    expect(formatDate('2026-12-01')).toBe('01/12/2026')
    expect(periodLabel('2026-12-01', '2027-01-15')).toBe('du 01/12/2026 au 15/01/2027')
    expect(periodLabel('2026-12-01', null)).toBe('à partir du 01/12/2026')
    expect(periodLabel(null, '2027-01-15')).toBe("jusqu'au 15/01/2027")
    expect(periodLabel(null, null)).toBe('')
  })

  it('envoie les dates du calendrier sans décalage de fuseau', () => {
    expect(toApiDate(new Date(2026, 11, 1))).toBe('2026-12-01')
    expect(toApiDate(null)).toBeNull()
    expect(fromApiDate('2026-12-01')?.getDate()).toBe(1)
  })

  it('ouvre la carte sur le GPS, sinon sur l\'adresse', () => {
    expect(mapsUrl(14.67, -17.43, 'Dakar')).toBe('https://www.google.com/maps/search/?api=1&query=14.67,-17.43')
    expect(mapsUrl(null, null, 'Dakar Plateau')).toBe('https://www.google.com/maps/search/?api=1&query=Dakar%20Plateau')
    expect(mapsUrl(null, null, null)).toBeNull()
  })

  it('colore les statuts', () => {
    expect(projectStatusSeverity('in_progress')).toBe('info')
    expect(projectStatusSeverity('completed')).toBe('success')
    expect(projectStatusSeverity('cancelled')).toBe('danger')
  })

  it('montre le menu Projets avec projects.view ou projects.view.own', () => {
    const menuFor = (permissions: string[]) =>
      visibleMenu((wanted) => wanted.some((p) => permissions.includes(p))).map((e) => e.to)
    expect(menuFor(['projects.view.own'])).toContain('/projets')
    expect(menuFor(['clients.view'])).not.toContain('/projets')
  })
})

describe('documents et liens', () => {
  it('refuse avant l\'envoi les formats dangereux et les fichiers trop lourds', () => {
    expect(documentError({ name: 'plan.PDF', size: 1000 })).toBeNull()
    expect(documentError({ name: 'plan.dwg', size: 1000 })).toBeNull()
    expect(documentError({ name: 'virus.exe', size: 10 })).toBe('Format non accepté (exe).')
    expect(documentError({ name: 'page.html', size: 10 })).toBe('Format non accepté (html).')
    expect(documentError({ name: 'gros.pdf', size: 21 * 1024 * 1024 })).toBe('Le fichier dépasse 20 Mo.')
  })

  it('affiche la taille et l\'icône des fichiers', () => {
    expect(fileSize(850)).toBe('850 o')
    expect(fileSize(12 * 1024)).toBe('12 Ko')
    expect(fileSize(3.4 * 1024 * 1024)).toBe('3,4 Mo')
    expect(fileIcon('devis.pdf')).toBe('pi pi-file-pdf')
    expect(fileIcon('photo.JPG')).toBe('pi pi-image')
  })

  it('complète une adresse web sans https://', () => {
    expect(normalizeUrl(' drive.google.com/x ')).toBe('https://drive.google.com/x')
    expect(normalizeUrl('http://intranet.local')).toBe('http://intranet.local')
  })
})

describe('résumé du projet', () => {
  it('liste les tâches ouvertes avec échéance, les plus proches en premier', async () => {
    const { upcomingTasks } = await import('../src/utils/projects')
    const t = (id: number, status: string, due: string | null) => ({ id, status: { value: status }, due_date: due })
    expect(upcomingTasks([t(1, 'todo', '2026-12-20'), t(2, 'done', '2026-12-01'), t(3, 'in_progress', '2026-12-10'), t(4, 'todo', null)]).map((x) => x.id)).toEqual([3, 1])
  })

  it("donne l'échéance en clair", async () => {
    const { dueLabel } = await import('../src/utils/projects')
    const today = new Date(2026, 11, 12)
    expect(dueLabel('2026-12-11', today)).toEqual({ text: 'En retard', tone: 'late' })
    expect(dueLabel('2026-12-12', today)).toEqual({ text: "Aujourd'hui", tone: 'soon' })
    expect(dueLabel('2026-12-13', today)).toEqual({ text: 'Demain', tone: 'soon' })
    expect(dueLabel('2027-01-15', today).text).toBe('15 janv.')
  })
})

describe('sous-projets dans la liste', () => {
  const child = (id: number, status: string) => ({ id, name: `S${id}`, status: { value: status, label: status }, client_branding: false, client: null, manager: null, start_date: null, end_date: null }) as never

  it('liste les sous-projets sous leur parent, sauf pendant une recherche ou un filtre personnel', () => {
    expect(nestedProjects({ search: '', mine: false, favorite: false })).toBe(true)
    expect(nestedProjects({ search: 'hôtel', mine: false, favorite: false })).toBe(false)
    expect(nestedProjects({ search: '', mine: true, favorite: false })).toBe(false)
    expect(nestedProjects({ search: '', mine: false, favorite: true })).toBe(false)
  })

  it('garde les sous-projets du même onglet que la liste', () => {
    const list = [child(1, 'in_progress'), child(2, 'completed'), child(3, 'on_hold'), child(4, 'cancelled')]
    expect(childrenInScope(list, 'active').map((c) => c.id)).toEqual([1, 3])
    expect(childrenInScope(list, 'completed').map((c) => c.id)).toEqual([2, 4])
    expect(childrenInScope(list, 'all')).toHaveLength(4)
    expect(childrenInScope(undefined, 'all')).toEqual([])
  })
})

describe('pièces jointes d’un e-mail', () => {
  it('refuse un format interdit, plus de 10 fichiers ou plus de 18 Mo au total', () => {
    const mo = 1024 * 1024
    expect(emailFilesError([{ name: 'plan.dwg', size: mo }], 18 * mo)).toBeNull()
    expect(emailFilesError([{ name: 'virus.exe', size: 1 }], 1)).toMatch(/^virus\.exe : Format non accepté/)
    expect(emailFilesError(Array.from({ length: 11 }, () => ({ name: 'a.pdf', size: 1 })), 11)).toMatch(/10 fichiers/)
    expect(emailFilesError([], 19 * mo)).toMatch(/18 Mo/)
  })
})
