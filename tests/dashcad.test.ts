import { describe, expect, it } from 'vitest'
import { dashcadOrigin, dashcadUrl } from '../src/utils/dashcad'

describe('DashCAD', () => {
  it("est servi par l'API, sauf adresse donnée", () => {
    expect(dashcadUrl('https://api.dash4.yonkou.info/api', undefined)).toBe('https://api.dash4.yonkou.info/dashcad/index.html')
    expect(dashcadUrl('http://localhost:8000/api', undefined)).toBe('http://localhost:8000/dashcad/index.html')
    expect(dashcadUrl('https://api.dash4.yonkou.info/api', 'http://localhost:5174/dashcad/index.html')).toBe('http://localhost:5174/dashcad/index.html')
    expect(dashcadOrigin('https://api.dash4.yonkou.info/dashcad/index.html')).toBe('https://api.dash4.yonkou.info')
  })
})
