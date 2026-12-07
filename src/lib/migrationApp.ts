// Where to get the migration app (picaloco_agent). Both links start unset; fill them in once the
// Store listing / GitHub release exists.
export type MigrationApp = { version: string; storeUrl: string | null; downloadUrl: string | null }

export const MIGRATION_APP: MigrationApp = { version: '0.2.0', storeUrl: null, downloadUrl: 'https://github.com/blueairblob/picaloco_agent/releases/download/v0.2.0/PicalocoAgent-Setup-0.2.0.exe' }

export function installOptions(app: MigrationApp): { store: boolean; download: boolean; none: boolean } {
  const store = !!app.storeUrl
  const download = !!app.downloadUrl
  return { store, download, none: !store && !download }
}

// The error for a registration-key label, or null when it is fine (trimmed, 1-80 characters).
export function labelError(raw: string): string | null {
  const n = raw.trim().length
  if (n === 0) return 'Give the PC a name.'
  if (n > 80) return 'Use 80 characters or fewer.'
  return null
}
