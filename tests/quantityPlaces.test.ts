import { describe, expect, it } from 'vitest'
import { expandPlaces, placeKeyOf, placeOptions } from '../src/utils/quantityPlaces'

const site = {
  buildings: [{ id: 1, name: 'Bât A', levels: [
    { id: 10, name: 'RDC', rooms: [{ id: 100, name: 'Hall' }, { id: 101, name: 'Bureau' }] },
    { id: 11, name: 'R+1', rooms: [] },
  ] }],
} as never

describe('quantitatif sur plusieurs emplacements', () => {
  it('liste niveaux et pièces', () => {
    expect(placeOptions(site).map((p) => p.label)).toEqual(['Bât A › RDC', 'Bât A › RDC › Hall', 'Bât A › RDC › Bureau', 'Bât A › R+1'])
    expect(placeKeyOf({ level_id: 10, room_id: 100 })).toBe('r100')
    expect(placeKeyOf({ level_id: 11, room_id: null })).toBe('l11')
    expect(placeKeyOf({ level_id: null, room_id: null })).toBeNull()
  })

  it('crée une ligne par emplacement coché', () => {
    const rows = expandPlaces([
      { designation: 'Détecteur', quantity: 2, places: ['r100', 'r101', 'l11', 'r100', 'x9'] },
      { designation: 'Câble', quantity: 50, places: [] },
    ], placeOptions(site))
    expect(rows).toEqual([
      { designation: 'Détecteur', quantity: 2, level_id: 10, room_id: 100 },
      { designation: 'Détecteur', quantity: 2, level_id: 10, room_id: 101 },
      { designation: 'Détecteur', quantity: 2, level_id: 11, room_id: null },
      { designation: 'Câble', quantity: 50, level_id: null, room_id: null },
    ])
  })
})
