# Migration app download page: design

Date: 2026-11-28. Status: approved in conversation (user, 2026-11-28).
Repos: `picaloco_web` (W) for the page, and `filemaker_sync` (F) for the SQL and its Docker tests.

## Intent

An admin should be able to get the migration app (`picaloco_agent`, the five-button Windows tool) onto RAT's FileMaker PC from the website, get it working, and run an update (delta sync) or a full migration. The results then show on Migration status. This is an admin-only job.

Today the app isn't published anywhere, and registration keys are made by hand in SQL (DEVOPS §11). Both get in the way.

## Decisions (user)

- **Keys:** the page issues a registration key on the spot.
- **Distribution:** use the Microsoft Store (MSIX, signed by Microsoft) once the MSIX spike is confirmed, with a GitHub download as the fallback until then.
  - The spike so far: the package builds, and inside it the DSN is visible, the FileMaker driver loads and settings can be read. A real connection with FileMaker open is still to be confirmed, on RAT's PC or once a FileMaker licence is in place.
- **Everything is admin-only.**

## Design

### Page and entry points

- **The page:** a new `/admin/migration-app` page, admin-only (`RequireAdmin`).
- **Sidebar:** a "Migration app" item in Archive workflow, right after Migration status, for admins only.
- **Migration status:** `/admin` stays public, per ruling R6. It gains a "Get the migration app →" card that only signed-in admins see.

### The page, top to bottom

1. **Install.**
   - The page shows the app version (from a constant).
   - An "Install from Microsoft Store" button appears only when a Store link is set.
   - A "Download for Windows (.exe)" button appears when a download link is set.
   - If neither is set, it says "The download isn't published yet. Ask the developer."
   - Under the download button, a short warning: Windows may say it protected your PC (choose More info → Run anyway), and Norton may quarantine it (restore and allow the file). The warning shows only for the `.exe` route.
2. **Get a registration key.**
   - A label field (required, trimmed, 1–80 characters) and an Issue key button.
   - The new key is shown once in a box with Copy and Done, with the text "Shown once. Paste it into the app: Help → Registration." It is never stored in the browser and is cleared when you leave the page.
3. **Run it:** Set/Config (FileMaker connection) → Test FileMaker Connection → Test Supabase Connection → Check Sync (dry run) → Sync. Results show on Migration status, with a link.
4. **Keys:** a table of label, issued (date and by whom), last used, and status (Active or Revoked), plus a Revoke button.
   - Revoke asks for confirmation: "Revoke the key for {label}? The app using it stops syncing until it gets a new key."
   - The key itself is never shown after it is issued.

Links are kept in one place, `src/lib/migrationApp.ts`: `{ version: '0.2.0', storeUrl: string | null, downloadUrl: string | null }`. Both start as `null`; the GitHub release gets published, and its link filled in, as a separate step that needs the user's go-ahead.

### Keys in the database (F: `supabase/schema/add_agent_key_functions.sql`)

- **`rat.agent_licenses` gains** these nullable columns:
  - `key_hash text UNIQUE`: the sha256 hex of the key text;
  - `issued_by uuid`, `revoked_by uuid`, `revoked_at timestamptz`.
- **`key` becomes nullable** (`DROP NOT NULL`, and the default is dropped). New keys store only `key_hash`, so the key exists only in the issuer's browser for that moment. Existing rows keep their `key` and keep working.
- **`rat.issue_agent_key(p_label text) → text`** (admin only):
  - it makes a random key (a uuid) and stores its hash with the label and `issued_by = auth.uid()`;
  - it returns the key text once;
  - a blank or too-long label (over 80 characters) gives 22023.
- **`rat.revoke_agent_key(p_id uuid) → void`** (admin only):
  - it sets `revoked`, `revoked_by` and `revoked_at`;
  - revoking twice is a no-op that keeps the first `revoked_at`;
  - an unknown id gives P0002.
- **`rat.agent_keys() → TABLE(id, label, created_at, issued_by_email, last_used_at, revoked, revoked_at)`** (admin only). It never returns `key` or `key_hash`.
- **Function style:** all SECURITY DEFINER, `search_path ''`, EXECUTE for authenticated only. The table stays closed to anon and authenticated.
- **Tests:** Docker postgres tests in `tests/test_agent_keys_schema.py`. The test applies `picaloco_web/supabase_agent_licenses.sql`'s table, or an equivalent CREATE in the new file guarded by `IF NOT EXISTS`, then the new file.

### The key check (W: `lib/agentAuth.ts`)

`isValidAgentKey` matches when either `key = <input>` (old keys) or `key_hash = sha256hex(<input>)` (new keys), and neither is revoked. It bumps `last_used_at` as now. The existing function tests are extended to cover both kinds of key.

### Order of rollout

1. The user applies `add_agent_key_functions.sql` to oci.
2. Deploy W. Old keys keep working the whole time. This order matters because the new W code reads `key_hash`.
3. Later, with the user's go-ahead: publish the GitHub release and set `downloadUrl`. Once the Store listing exists, set `storeUrl`.

## Non-goals

- The Store listing itself, the MSIX packaging in `picaloco_agent`, and code signing.
- App version reporting per key.
- Any change to the app (`picaloco_agent`).

## Testing

- **F:** issue, revoke and list as admin versus non-admin; a key is never returned by the list; the hash is stored and the key column is null for new keys; revoking twice; label validation.
- **W:**
  - vitest for `lib/agentAuth.ts` (old and new keys, revoked);
  - a pure helper deciding which install buttons show;
  - a pure helper validating the label;
  - the service wrappers;
  - `npm test`, lint and build all pass;
  - a browser check of the page.
