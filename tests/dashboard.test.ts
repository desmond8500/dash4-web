import { describe, expect, it } from 'vitest'
import { barHeights, monthLabel, moveWidget, toggleWidget, trend } from '../src/utils/dashboard'

describe('tableau de bord', () => {
  it('réordonne et masque les widgets', () => {
    expect(moveWidget(['my_tasks', 'revenue', 'stock'], 'stock', -1)).toEqual(['my_tasks', 'stock', 'revenue'])
    expect(moveWidget(['my_tasks', 'revenue'], 'my_tasks', -1)).toEqual(['my_tasks', 'revenue'])
    const layout = toggleWidget({ order: ['stock'], hidden: [] }, 'stock')
    expect(layout.hidden).toEqual(['stock'])
    expect(toggleWidget(layout, 'stock').hidden).toEqual([])
  })

  it('prépare le graphique des encaissements', () => {
    expect(barHeights([0, 50, 100])).toEqual([0, 0.5, 1])
    expect(barHeights([0, 0])).toEqual([0, 0])
    expect(monthLabel('2026-11')).toContain('nov')
    expect(trend(120, 100)).toBe(20)
    expect(trend(50, 0)).toBeNull()
  })
})

describe('alertes prioritaires', () => {
  it("liste ce qui demande une action, les plus urgents d'abord, sans les zéros", async () => {
    const { priorityAlerts } = await import('../src/utils/dashboard')
    const alerts = priorityAlerts({
      my_tasks: { open: 33, overdue: 6, today: 5, items: [] },
      client_requests: { open: 6, new: 1, late: 5, reminders: 2 },
      receivables: { count: 14, amount: 5181405, overdue_count: 0, overdue_amount: 0 },
      stock: { low: 3, items: [] },
      expenses: { my_submitted: 0, my_to_reimburse: 0, my_submitted_amount: 0, to_validate: 2 },
    })
    expect(alerts.map((a) => [a.key, a.count, a.tone])).toEqual([
      ['my_tasks', 6, 'danger'],
      ['requests', 5, 'danger'],
      ['stock', 3, 'warn'],
      ['expenses', 2, 'info'],
    ])
    expect(alerts[2]!.to).toEqual({ name: 'stock', query: { low: '1' } })
    expect(priorityAlerts({})).toEqual([])
  })
})

describe('dispositions du tableau de bord', () => {
  it('lit la disposition gardée, Accueil par défaut', async () => {
    const { readDashboardStyle } = await import('../src/utils/dashboard')
    expect(readDashboardStyle({ getItem: () => 'cockpit' })).toBe('cockpit')
    expect(readDashboardStyle({ getItem: () => 'autre' })).toBe('accueil')
    expect(readDashboardStyle(null)).toBe('accueil')
  })

  it("répartit les chantiers et les tâches pour les anneaux", async () => {
    const { siteBuckets, taskSplit } = await import('../src/utils/dashboard')
    const b = siteBuckets([{ progress: 0 }, { progress: 35 }, { progress: 80 }, { progress: 100 }])
    expect(b.average).toBe(54)
    expect(b.parts.map((p) => p.value)).toEqual([2, 1, 1])
    expect(taskSplit({ open: 33, overdue: 6, today: 5 }).map((p) => p.value)).toEqual([6, 5, 22])
  })
})
