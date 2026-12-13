import { describe, expect, it } from 'vitest'
import { crc32, zipStore } from '../src/utils/zip'

describe('archive ZIP', () => {
  it('calcule le CRC-32 standard', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
  })

  it('écrit les en-têtes et la fin de répertoire', () => {
    const zip = zipStore([{ name: 'plan.dxf', data: new TextEncoder().encode('0\nEOF\n') }, { name: 'fond.png', data: new Uint8Array([1, 2, 3]) }])
    const v = new DataView(zip.buffer)
    expect(v.getUint32(0, true)).toBe(0x04034b50)
    expect(v.getUint32(zip.length - 22, true)).toBe(0x06054b50)
    expect(v.getUint16(zip.length - 12, true)).toBe(2)
  })
})
