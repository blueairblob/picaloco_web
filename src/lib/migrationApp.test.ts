import { describe, expect, it } from 'vitest'
import { installOptions, labelError, MIGRATION_APP } from './migrationApp'

describe('MIGRATION_APP', () => {
  it('points at the v0.2.0 GitHub release', () => {
    expect(MIGRATION_APP).toEqual({ version: '0.2.0', storeUrl: null, downloadUrl: 'https://github.com/blueairblob/picaloco_agent/releases/download/v0.2.0/PicalocoAgent-Setup-0.2.0.exe' })
  })
})

describe('installOptions', () => {
  const v = '0.2.0'
  it('neither link: none', () => {
    expect(installOptions({ version: v, storeUrl: null, downloadUrl: null })).toEqual({ store: false, download: false, none: true })
  })
  it('store only', () => {
    expect(installOptions({ version: v, storeUrl: 'https://s', downloadUrl: null })).toEqual({ store: true, download: false, none: false })
  })
  it('download only', () => {
    expect(installOptions({ version: v, storeUrl: null, downloadUrl: 'https://d' })).toEqual({ store: false, download: true, none: false })
  })
  it('both', () => {
    expect(installOptions({ version: v, storeUrl: 'https://s', downloadUrl: 'https://d' })).toEqual({ store: true, download: true, none: false })
  })
})

describe('labelError', () => {
  it('blank', () => {
    expect(labelError('')).toBe('Give the PC a name.')
    expect(labelError('   ')).toBe('Give the PC a name.')
  })
  it('too long after trimming', () => {
    expect(labelError('a'.repeat(81))).toBe('Use 80 characters or fewer.')
    expect(labelError(' ' + 'a'.repeat(80) + ' ')).toBeNull()
  })
  it('ok', () => {
    expect(labelError('Office PC')).toBeNull()
  })
})
