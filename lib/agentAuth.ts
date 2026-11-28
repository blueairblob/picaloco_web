/**
 * Shared server-side helpers for picaloco_agent's activation gate -- used by both
 * api/agent-auth.ts (DB password exchange) and api/agent-storage-*.ts (the Storage relay).
 *
 * Lives outside api/ deliberately: Vercel treats every file directly under api/ as its own route,
 * so shared code has to live elsewhere or it'd register as a broken endpoint of its own.
 */
import { createHash } from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// The schema-scoped client's generic params don't unify with the default (schema "public")
// SupabaseClient type -- `any` here rather than fighting the generics for an internal helper only
// ever constructed by createAdminClient() below.
type AdminClient = SupabaseClient<any, any, any, any, any>

export function createAdminClient(): AdminClient {
  const url = process.env.VITE_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey) {
    throw new Error('Server not configured: missing VITE_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
  }
  // `rat`, not `rat_migration` -- see api/agent-auth.ts's own docstring for why the conceptually
  // tidier schema doesn't actually work on this instance (confirmed live, 2026-09-11).
  return createClient(url, serviceKey, { db: { schema: 'rat' }, auth: { persistSession: false } })
}

/** sha256 hex of the trimmed, lower-cased key -- matches rat.agent_licenses.key_hash in SQL. */
export function hashAgentKey(key: string): string {
  return createHash('sha256').update(key.trim().toLowerCase()).digest('hex')
}

const UUID_SHAPE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

/** True if `key` is a real, non-revoked row in rat.agent_licenses (new hashed key, or an old
 * plain uuid key). Best-effort bumps last_used_at on success. */
export async function isValidAgentKey(admin: AdminClient, key: string): Promise<boolean> {
  const lookup = (column: string, value: string) =>
    admin.from('agent_licenses').select('id, revoked').eq(column, value).maybeSingle()

  let { data, error } = await lookup('key_hash', hashAgentKey(key))
  const trimmed = key.trim()
  // `key` is a uuid column: querying it with a non-uuid makes Postgres error, so only try
  // the legacy plain-key lookup for uuid-shaped input.
  // If the hash lookup itself errored (key_hash column or grant not there yet), still try the
  // legacy lookup so existing keys keep working.
  if ((error || !data) && UUID_SHAPE.test(trimmed)) {
    // Logged here only because the legacy lookup below replaces `error`; otherwise the final check logs it once.
    if (error) console.error('agent_licenses key_hash lookup failed:', error)
    ;({ data, error } = await lookup('key', trimmed.toLowerCase()))
  }

  if (error) {
    // Same reasoning as api/agent-auth.ts: a genuine query error (bad schema/grant/connection) is
    // logged, never conflated with "key not found" -- that conflation is exactly what made this
    // project's first live debugging pass (Session 19) so hard to diagnose.
    console.error('agent_licenses lookup failed:', error)
    return false
  }
  if (!data || data.revoked) {
    return false
  }

  admin
    .from('agent_licenses')
    .update({ last_used_at: new Date().toISOString() })
    .eq('id', data.id)
    .then(({ error: updateError }) => {
      if (updateError) console.error('agent_licenses last_used_at update failed:', updateError)
    })
  return true
}
