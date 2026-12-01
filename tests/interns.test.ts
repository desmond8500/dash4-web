import { describe, expect, it } from 'vitest'
import { visibleMenu } from '../src/menu'
import { internProgress, internSeverity } from '../src/utils/interns'

describe('stagiaires', () => {
  it('colore l’état du stage', () => {
    expect(internSeverity('current')).toBe('success')
    expect(internSeverity('upcoming')).toBe('info')
    expect(internSeverity('done')).toBe('secondary')
  })

  it('calcule l’avancement du stage', () => {
    expect(internProgress('2026-01-01', '2026-01-31', new Date(2025, 11, 20))).toBe(0)
    expect(internProgress('2026-01-01', '2026-01-31', new Date(2026, 1, 5))).toBe(100)
    expect(internProgress('2026-01-01', '2026-01-31', new Date(2026, 0, 16, 12))).toBe(50)
    expect(internProgress('2026-01-31', '2026-01-01')).toBe(0)
  })

  it('montre le menu Stagiaires avec interns.view seulement', () => {
    const labels = (perms: string[]) => visibleMenu((needed) => needed.some((p) => perms.includes(p))).map((e) => e.label)
    expect(labels(['interns.view'])).toContain('Stagiaires')
    expect(labels(['projects.view'])).not.toContain('Stagiaires')
  })
})
