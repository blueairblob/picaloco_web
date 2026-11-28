import { describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { hashAgentKey, isValidAgentKey } from './agentAuth.js'

const UUID = '123e4567-e89b-12d3-a456-426614174000'

type Row = { id: string; revoked: boolean } | null

function fakeAdmin(opts: { byHash?: Row; byKey?: Row; error?: boolean; hashError?: boolean }) {
  const lookups: { column: string; value: string }[] = []
  const updates: string[] = []
  const admin = {
    from() {
      return {
        select() {
          return {
            eq(column: string, value: string) {
              lookups.push({ column, value })
              return {
                maybeSingle: async () => {
                  if (opts.error || (opts.hashError && column === 'key_hash')) return { data: null, error: { message: 'boom' } }
                  const data = column === 'key_hash' ? opts.byHash ?? null : opts.byKey ?? null
                  return { data, error: null }
                },
              }
            },
          }
        },
        update() {
          return {
            eq(_c: string, id: string) {
              updates.push(id)
              return Promise.resolve({ error: null })
            },
          }
        },
      }
    },
  }
  return { admin: admin as never, lookups, updates }
}

describe('hashAgentKey', () => {
  it('matches the shared vector (also asserted in filemaker_sync tests)', () => {
    expect(hashAgentKey('  123E4567-E89B-12D3-A456-426614174000 ')).toBe(
      '986c0dc956dc822b5d8f698661b9eb1ef880786ff9043c16744d2a420e99e9bb',
    )
  })
  it('normalises case and surrounding spaces', () => {
    const want = createHash('sha256').update('abc').digest('hex')
    expect(hashAgentKey('  ABC ')).toBe(want)
    expect(hashAgentKey('abc')).toBe(want)
  })
})

describe('isValidAgentKey', () => {
  it('accepts a new key by hash', async () => {
    const f = fakeAdmin({ byHash: { id: 'r1', revoked: false } })
    expect(await isValidAgentKey(f.admin, 'some-new-key')).toBe(true)
    expect(f.lookups).toEqual([{ column: 'key_hash', value: hashAgentKey('some-new-key') }])
    expect(f.updates).toEqual(['r1'])
  })

  it('accepts an old uuid key by plain match', async () => {
    const f = fakeAdmin({ byKey: { id: 'r2', revoked: false } })
    expect(await isValidAgentKey(f.admin, UUID)).toBe(true)
    expect(f.lookups.map((l) => l.column)).toEqual(['key_hash', 'key'])
    expect(f.updates).toEqual(['r2'])
  })

  it('accepts a key pasted with spaces or upper case', async () => {
    const f = fakeAdmin({ byKey: { id: 'r3', revoked: false } })
    expect(await isValidAgentKey(f.admin, `  ${UUID.toUpperCase()} `)).toBe(true)
    expect(f.lookups[1]).toEqual({ column: 'key', value: UUID })
  })

  it('never queries the key column with a non-uuid input', async () => {
    const f = fakeAdmin({})
    expect(await isValidAgentKey(f.admin, 'not-a-uuid')).toBe(false)
    expect(f.lookups.map((l) => l.column)).toEqual(['key_hash'])
    expect(f.updates).toEqual([])
  })

  it('rejects a revoked key', async () => {
    const f = fakeAdmin({ byHash: { id: 'r4', revoked: true } })
    expect(await isValidAgentKey(f.admin, 'k')).toBe(false)
    expect(f.updates).toEqual([])
  })

  it('rejects on a query error', async () => {
    const f = fakeAdmin({ error: true })
    expect(await isValidAgentKey(f.admin, UUID)).toBe(false)
    expect(f.updates).toEqual([])
  })

  it('falls back to the plain lookup when the key_hash query errors', async () => {
    const f = fakeAdmin({ hashError: true, byKey: { id: 'r5', revoked: false } })
    expect(await isValidAgentKey(f.admin, UUID)).toBe(true)
    expect(f.lookups.map((l) => l.column)).toEqual(['key_hash', 'key'])
    expect(f.updates).toEqual(['r5'])
  })

  it('rejects a revoked plain key after a key_hash error', async () => {
    const f = fakeAdmin({ hashError: true, byKey: { id: 'r6', revoked: true } })
    expect(await isValidAgentKey(f.admin, UUID)).toBe(false)
    expect(f.updates).toEqual([])
  })

  it('does not treat 36 dashes as a uuid', async () => {
    const f = fakeAdmin({})
    expect(await isValidAgentKey(f.admin, '-'.repeat(36))).toBe(false)
    expect(f.lookups.map((l) => l.column)).toEqual(['key_hash'])
  })
})
