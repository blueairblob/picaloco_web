import { beforeEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.fn()
vi.mock('@/lib/supabase/adminClient', () => ({
  adminSupabase: { rpc: (...a: unknown[]) => rpc(...a) },
}))

import { issueKey, listKeys, revokeKey } from './agentKeyService'

beforeEach(() => rpc.mockReset())

describe('issueKey', () => {
  it('calls issue_agent_key with the trimmed label and returns the key', async () => {
    rpc.mockResolvedValue({ data: 'k-123', error: null })
    expect(await issueKey('  Office PC ')).toBe('k-123')
    expect(rpc).toHaveBeenCalledWith('issue_agent_key', { p_label: 'Office PC' })
  })
  it('throws on error', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'no' } })
    await expect(issueKey('x')).rejects.toBeTruthy()
  })
})

describe('revokeKey', () => {
  it('calls revoke_agent_key', async () => {
    rpc.mockResolvedValue({ data: null, error: null })
    await revokeKey('id-1')
    expect(rpc).toHaveBeenCalledWith('revoke_agent_key', { p_id: 'id-1' })
  })
  it('throws on error', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'no' } })
    await expect(revokeKey('id-1')).rejects.toBeTruthy()
  })
})

describe('listKeys', () => {
  it('calls agent_keys and returns rows', async () => {
    const rows = [{ id: 'a', label: 'L', created_at: 't', issued_by_email: null, last_used_at: null, revoked: false, revoked_at: null }]
    rpc.mockResolvedValue({ data: rows, error: null })
    expect(await listKeys()).toEqual(rows)
    expect(rpc).toHaveBeenCalledWith('agent_keys')
  })
  it('empty when null', async () => {
    rpc.mockResolvedValue({ data: null, error: null })
    expect(await listKeys()).toEqual([])
  })
})
