import { describe, expect, it } from 'vitest'
import type { Task } from '@dash4/shared'
import { visibleMenu } from '../src/menu'
import { fromApiDateTime, initials, isOnDay, isoWeekNumber, moveToDay, planningRows, planningStats, tasksOfDay, taskStatusSeverity, timeRange, toApiDateTime, weekDays } from '../src/utils/tasks'

const task = (id: number, starts_at: string | null, ends_at: string | null = null, assignees: Array<{ id: number; full_name: string }> = []) =>
  ({ id, starts_at, ends_at, assignees }) as unknown as Task

describe('tâches et planning', () => {
  it('donne les jours de la semaine, du lundi au dimanche', () => {
    expect(weekDays(new Date(2026, 10, 19))).toEqual(['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22'])
    expect(weekDays(new Date(2026, 10, 22))[0]).toBe('2026-11-16')
  })

  it('place une tâche sur plusieurs jours et affiche ses heures', () => {
    const t = task(1, '2026-11-20T08:00:00', '2026-11-23T17:30:00')
    expect(isOnDay(t, '2026-11-21')).toBe(true)
    expect(isOnDay(t, '2026-11-24')).toBe(false)
    expect(timeRange(t, '2026-11-20')).toBe('Dès 08:00')
    expect(timeRange(t, '2026-11-21')).toBe('Toute la journée')
    expect(timeRange(t, '2026-11-23')).toBe("Jusqu'à 17:30")
    expect(timeRange(task(2, '2026-11-20T08:30:00', '2026-11-20T12:00:00'))).toBe('08:30 – 12:00')
  })

  it('déplace un créneau sur un autre jour en gardant l\'heure et la durée', () => {
    expect(moveToDay(task(1, '2026-11-20T22:00:00', '2026-11-21T02:00:00'), '2026-11-25')).toEqual({ starts_at: '2026-11-25 22:00', ends_at: '2026-11-26 02:00' })
    expect(moveToDay(task(1, '2026-11-20T08:00:00'), '2026-11-25')).toEqual({ starts_at: '2026-11-25 08:00', ends_at: null })
    expect(toApiDateTime(fromApiDateTime('2026-11-23T08:30:00'))).toBe('2026-11-23 08:30')
  })

  it('range le planning par personne, les tâches non affectées en dernier', () => {
    const rows = planningRows([
      task(1, null, null, [{ id: 2, full_name: 'Moussa Ndiaye' }, { id: 3, full_name: 'Awa Fall' }]),
      task(2, null),
    ])
    expect(rows.map((r) => r.person?.full_name ?? 'aucune')).toEqual(['Awa Fall', 'Moussa Ndiaye', 'aucune'])
    expect(rows[0]!.tasks.map((t) => t.id)).toEqual([1])
    expect(taskStatusSeverity('blocked')).toBe('danger')
  })

  it('numérote la semaine, range les tâches du jour par heure et compte celles de la semaine', () => {
    expect(isoWeekNumber(new Date(2026, 11, 8))).toBe(50)
    expect(isoWeekNumber(new Date(2027, 0, 1))).toBe(53) // vendredi 1er janvier 2027 : dernière semaine de 2026
    expect(isoWeekNumber(new Date(2026, 0, 1))).toBe(1)
    expect(initials('Awa Ndiaye Fall')).toBe('AF')
    expect(initials('Moussa')).toBe('MO')
    expect(initials(null)).toBe('?')
    const day = tasksOfDay([task(1, '2026-11-20T14:00:00'), task(2, '2026-11-20T08:00:00'), task(3, '2026-11-21T08:00:00')], '2026-11-20')
    expect(day.map((t) => t.id)).toEqual([2, 1])
    const st = (id: number, value: string, is_overdue = false) => ({ id, status: { value }, is_overdue }) as unknown as Task
    expect(planningStats([st(1, 'in_progress'), st(1, 'in_progress'), st(2, 'blocked', true), st(3, 'done', true), st(4, 'todo')])).toEqual({
      total: 4, inProgress: 1, blocked: 1, done: 1, late: 1,
    })
  })

  it('montre Tâches et Planning avec un droit sur les tâches', () => {
    const labels = (permissions: string[]) => visibleMenu((p) => p.some((x) => permissions.includes(x))).map((e) => e.label)
    expect(labels(['tasks.view.own'])).toEqual(expect.arrayContaining(['Tâches', 'Planning']))
    expect(labels(['journals.view.own'])).toContain('Journaux')
    expect(labels(['clients.view'])).not.toContain('Planning')
  })
})

describe('tableau des tâches', () => {
  it('range par statut, urgentes puis par échéance, sans les annulées', async () => {
    const { boardColumns } = await import('../src/utils/tasks')
    const t = (id: number, status: string, due: string | null, high = false) =>
      ({ id, status: { value: status }, priority: { value: high ? 'high' : 'normal' }, due_date: due }) as never
    const cols = boardColumns([t(1, 'todo', '2026-12-20'), t(2, 'todo', null), t(3, 'todo', '2026-12-30', true), t(4, 'cancelled', null), t(5, 'done', null)])
    expect(cols.todo.map((x) => x.id)).toEqual([3, 1, 2])
    expect(cols.done.map((x) => x.id)).toEqual([5])
    expect(cols.cancelled).toEqual([])
  })
})
