import type { Badge, BadgeFieldSource, BadgeHolder, BadgeTemplate } from '@dash4/shared'

/** Personne exemple de l'aperçu, quand on n'en a choisi aucune dans l'annuaire. */
export const SAMPLE_PERSON: BadgeFieldSource = {
  firstname: 'Awa',
  lastname: 'Ndiaye',
  job_title: 'Responsable sécurité',
  department: 'Exploitation',
  division: 'Direction technique',
  company: 'Société exemple',
  employee_number: 'M-0042',
  phone: '77 000 00 00',
  email: 'awa.ndiaye@exemple.sn',
  blood_group: 'O+',
  emergency_contact: 'Moussa Ndiaye — 77 111 11 11',
  extra_1: 'Autre 1',
  extra_2: 'Autre 2',
}

/** Date AAAA-MM-JJ dans `months` mois (validité par défaut d'un modèle). */
export function inMonths(months: number, from: Date = new Date()): string {
  const d = new Date(from.getFullYear(), from.getMonth() + months, from.getDate())
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Données d'un champ pour l'aperçu : la personne (ou l'exemple), le badge et le modèle. */
export function badgeSource(template: Pick<BadgeTemplate, 'next_number_preview' | 'default_validity_months' | 'client' | 'project'>, person?: BadgeHolder | null, badge?: Badge | null): BadgeFieldSource {
  const base: BadgeFieldSource = person
    ? {
        firstname: person.firstname, lastname: person.lastname, job_title: person.job_title, department: person.department,
        division: person.division, company: person.company, employee_number: person.employee_number, phone: person.phone,
        email: person.email, blood_group: person.blood_group, emergency_contact: person.emergency_contact,
        extra_1: person.extra_1, extra_2: person.extra_2,
      }
    : badge
      ? { firstname: badge.firstname, lastname: badge.lastname, job_title: badge.job_title, department: badge.department, division: badge.division, company: badge.company, employee_number: badge.employee_number }
      : { ...SAMPLE_PERSON, company: template.client?.name ?? SAMPLE_PERSON.company }
  return {
    ...base,
    number: badge?.number ?? template.next_number_preview,
    valid_until: badge ? badge.valid_until : inMonths(template.default_validity_months ?? 12),
    project: badge?.project?.name ?? template.project?.name ?? null,
    client: badge?.client?.name ?? template.client?.name ?? null,
  }
}

/** Rectangle 3:4 (portrait) le plus grand, au centre d'une image `w` × `h` : le cadrage d'une photo d'identité. */
export function crop34(w: number, h: number): { sx: number; sy: number; sw: number; sh: number } {
  if (w <= 0 || h <= 0) return { sx: 0, sy: 0, sw: 0, sh: 0 }
  if (w * 4 > h * 3) {
    const sw = Math.round((h * 3) / 4)
    return { sx: Math.round((w - sw) / 2), sy: 0, sw, sh: h }
  }
  const sh = Math.round((w * 4) / 3)
  return { sx: 0, sy: Math.round((h - sh) / 2), sw: w, sh }
}
