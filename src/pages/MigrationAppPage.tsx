import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AdminSteps } from '@/components/admin/AdminSteps'
import { INPUT_CLASS } from '@/components/search/filterFields'
import { installOptions, labelError, MIGRATION_APP } from '@/lib/migrationApp'
import { mapReviewError } from '@/services/dataFixService'
import { issueKey, listKeys, revokeKey } from '@/services/agentKeyService'

const box = 'rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6'
const btn =
  'rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--foreground)] hover:border-[var(--accent)] disabled:opacity-50'

const SIGN_IN_AGAIN = "You're signed out or no longer an admin. Sign in again."
function failMessage(e: unknown): string {
  const r = mapReviewError((e ?? {}) as { code?: string; message?: string; status?: number })
  return r === 'forbidden' || r === 'signed-out' ? SIGN_IN_AGAIN : 'Something went wrong. Try again.'
}

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString() : '—')

export function MigrationAppPage() {
  const qc = useQueryClient()
  const keys = useQuery({ queryKey: ['agent-keys'], queryFn: listKeys })
  const opts = installOptions(MIGRATION_APP)
  const [label, setLabel] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [touched, setTouched] = useState(false)
  const labelMsg = labelError(label)
  // The key lives only in this component's state: leaving the page discards it.
  const [shown, setShown] = useState<{ label: string; key: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)

  async function onIssue(e: FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (labelMsg) return
    setShown(null)
    setBusy(true)
    try {
      const key = await issueKey(label)
      setShown({ label: label.trim(), key })
      setCopied(false)
      setCopyFailed(false)
      setError(null)
      setLabel('')
      setTouched(false)
      await qc.invalidateQueries({ queryKey: ['agent-keys'] })
    } catch (e) {
      setError(failMessage(e))
    }
    setBusy(false)
  }

  async function onRevoke(id: string, name: string | null) {
    if (
      !window.confirm(
        `Revoke the key for ${name ?? 'this PC'}? The app using it stops syncing until it gets a new key.`,
      )
    )
      return
    setBusy(true)
    try {
      await revokeKey(id)
      setError(null)
      await qc.invalidateQueries({ queryKey: ['agent-keys'] })
    } catch (e) {
      setError(failMessage(e))
    }
    setBusy(false)
  }

  async function copy() {
    if (!shown) return
    try {
      await navigator.clipboard.writeText(shown.key)
      setCopied(true)
      setCopyFailed(false)
    } catch {
      setCopied(false)
      setCopyFailed(true)
    }
  }

  const rows = keys.data ?? []

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-8 px-6 py-10">
      <div>
        <AdminSteps />
        <h1 className="text-3xl font-semibold tracking-tight text-[var(--foreground)]">Migration app</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          The Windows tool that copies FileMaker into this archive. Version {MIGRATION_APP.version}.
        </p>
      </div>

      <section className={`${box} flex flex-col gap-3`}>
        <h2 className="text-lg font-medium text-[var(--foreground)]">1. Install</h2>
        <div className="flex flex-wrap gap-3">
          {opts.store && (
            <a href={MIGRATION_APP.storeUrl!} target="_blank" rel="noopener noreferrer" className={btn}>
              Install from Microsoft Store
            </a>
          )}
          {opts.download && (
            <a href={MIGRATION_APP.downloadUrl!} target="_blank" rel="noopener noreferrer" className={btn}>
              Download for Windows (.exe)
            </a>
          )}
        </div>
        {opts.none && (
          <p className="text-sm text-[var(--muted)]">The download isn't published yet. Ask the developer.</p>
        )}
        {opts.download && (
          <p className="text-sm text-[var(--muted)]">
            If your browser says the file "isn't commonly downloaded", open its downloads list, choose … → Keep, then
            Show more → Keep anyway. Windows may say it protected your PC: choose More info → Run anyway. If Norton
            quarantines it, restore the file and allow it.
          </p>
        )}
      </section>

      <section className={`${box} flex flex-col gap-3`}>
        <h2 className="text-lg font-medium text-[var(--foreground)]">2. Get a registration key</h2>
        <form onSubmit={onIssue} className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-[16rem] flex-1 flex-col gap-1 text-sm text-[var(--muted)]">
            Name of the PC
            <input
              type="text"
              placeholder="e.g. RAT office PC"
              value={label}
              onChange={(e) => {
                setLabel(e.target.value)
                setTouched(true)
              }}
              className={INPUT_CLASS}
              aria-invalid={touched && labelMsg ? true : undefined}
            />
          </label>
          <button type="submit" disabled={busy || labelMsg !== null} className={btn}>
            Issue key
          </button>
        </form>
        {touched && labelMsg && (
          <p role="alert" className="text-sm text-[var(--foreground)]">
            {labelMsg}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-[var(--foreground)]">
            {error}
          </p>
        )}
        {shown && (
          <div className="flex flex-col gap-3 rounded-xl border border-[var(--accent)] p-4">
            <p className="text-sm text-[var(--foreground)]">
              Registration key for <strong>{shown.label}</strong>
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <code className="break-all rounded-lg bg-[var(--background)] px-3 py-2 text-[var(--foreground)]">
                {shown.key}
              </code>
              <button type="button" onClick={copy} className={btn}>
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button type="button" onClick={() => setShown(null)} className={btn}>
                Done
              </button>
            </div>
            {copyFailed && (
              <p role="alert" className="text-sm text-[var(--foreground)]">
                Copy failed — select and copy it by hand.
              </p>
            )}
            <p className="text-sm text-[var(--muted)]">Shown once. Paste it into the app: Help → Registration.</p>
          </div>
        )}
      </section>

      <section className={`${box} flex flex-col gap-2`}>
        <h2 className="text-lg font-medium text-[var(--foreground)]">3. Run it</h2>
        <ol className="list-decimal pl-5 text-sm text-[var(--foreground)]">
          <li>Set/Config (FileMaker connection)</li>
          <li>Test FileMaker Connection</li>
          <li>Test Supabase Connection</li>
          <li>Check Sync (dry run)</li>
          <li>Sync</li>
        </ol>
        <p className="text-sm text-[var(--muted)]">
          Results show on{' '}
          <Link to="/admin" className="text-[var(--accent)] hover:underline">
            Migration status
          </Link>
          .
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium text-[var(--foreground)]">Keys</h2>
        {keys.isError && <div className={`${box} text-center text-[var(--muted)]`}>Something went wrong. Please try again.</div>}
        {keys.isLoading && <div className={`${box} text-center text-[var(--muted)]`}>Loading…</div>}
        {!keys.isLoading && !keys.isError && (
          <div className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
            <table className="w-full text-left text-sm text-[var(--foreground)]">
              <thead className="text-[var(--muted)]">
                <tr>
                  <th className="p-3 font-medium">Label</th>
                  <th className="p-3 font-medium">Issued</th>
                  <th className="p-3 font-medium">Last used</th>
                  <th className="p-3 font-medium">Status</th>
                  <th className="p-3 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((k) => (
                  <tr key={k.id} className="border-t border-[var(--border)]">
                    <td className="p-3">{k.label ?? '—'}</td>
                    <td className="p-3">
                      {fmt(k.created_at)}
                      {k.issued_by_email ? ` by ${k.issued_by_email}` : ''}
                    </td>
                    <td className="p-3">{fmt(k.last_used_at)}</td>
                    <td className="p-3">{k.revoked ? 'Revoked' : 'Active'}</td>
                    <td className="p-3">
                      {!k.revoked && (
                        <button type="button" disabled={busy} className={btn} onClick={() => void onRevoke(k.id, k.label)}>
                          Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
