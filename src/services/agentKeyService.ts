import { adminSupabase } from '@/lib/supabase/adminClient'

export interface AgentKey {
  id: string
  label: string | null
  created_at: string
  issued_by_email: string | null
  last_used_at: string | null
  revoked: boolean
  revoked_at: string | null
}

// Returns the new key text. It is the only time the key is visible.
export async function issueKey(label: string): Promise<string> {
  const { data, error } = await adminSupabase.rpc('issue_agent_key', { p_label: label.trim() })
  if (error) throw error
  return data as string
}

export async function revokeKey(id: string): Promise<void> {
  const { error } = await adminSupabase.rpc('revoke_agent_key', { p_id: id })
  if (error) throw error
}

export async function listKeys(): Promise<AgentKey[]> {
  const { data, error } = await adminSupabase.rpc('agent_keys')
  if (error) throw error
  return (data ?? []) as AgentKey[]
}
