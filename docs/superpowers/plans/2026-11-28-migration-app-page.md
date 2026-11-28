# Migration App Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build an admin-only `/admin/migration-app` page that offers the migration app download and issues, lists and revokes registration keys, with keys stored only as a hash.

**Architecture:**
- Admin-only SQL functions on `rat.agent_licenses` (F, Docker-tested) issue, list and revoke keys.
- `lib/agentAuth.ts` accepts both old plain keys and new hashed keys.
- The page uses small tested helpers and service wrappers, and is linked from the sidebar and from an admin-only card on Migration status.

**Tech Stack:** PostgreSQL 17 and pytest on Docker (F); Vite, React 19, TS, shadcn sidebar, React Query, vitest (W).

**Spec:** `picaloco_web/docs/superpowers/specs/2026-11-28-migration-app-page-design.md`

Repos: F = `/mnt/d/dev/PROJECTS/RAT_Trains_Project/work_picaloco_dev/filemaker_sync`, W = `/mnt/d/dev/PROJECTS/RAT_Trains_Project/work_picaloco_dev/picaloco_web`. Both are on branch `ai-volunteer`.

## Global Constraints

- **Key hash:** `encode(sha256(convert_to(lower(btrim(key)), 'UTF8')), 'hex')` in SQL. The same normalisation in Node: `createHash('sha256').update(key.trim().toLowerCase()).digest('hex')`.
- **SQL:**
  - new file `F/supabase/schema/add_agent_key_functions.sql`, idempotent, in `BEGIN`…`COMMIT`;
  - SECURITY DEFINER, `search_path ''`, EXECUTE for authenticated only, the table closed to anon and authenticated;
  - codes: 42501 when not admin, 22023 for a bad label, P0002 for an unknown id.
- **Label:** trimmed, 1–80 characters.
- **Copy, verbatim:**
  - `Get the migration app →`
  - `Install from Microsoft Store`
  - `Download for Windows (.exe)`
  - `The download isn't published yet. Ask the developer.`
  - `Windows may say it protected your PC: choose More info → Run anyway. If Norton quarantines it, restore the file and allow it.`
  - `Shown once. Paste it into the app: Help → Registration.`
  - `Revoke the key for {label}? The app using it stops syncing until it gets a new key.`
- **W checks:** `npm test`, `npm run lint` (the one existing ModelCheckQueuePage warning is allowed) and `npm run build` pass. Relative imports in `api/` and `lib/` end in `.js`.
- **Rules:**
  - never read `.env*`;
  - tests never touch the live DB;
  - stage files by path, never `.superpowers/`;
  - commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **A key pasted with spaces or upper case** still validates. Pinned in Task 2 (`isValidAgentKey` with `'  ABC…  '`).
2. **A non-uuid string sent to the agent endpoints** must give "not valid", never a server error. Today `.eq('key', x)` on a uuid column errors. Pinned in Task 2.
3. **A revoked new-style key** is refused. Pinned in Task 2.
4. **Two issues in a row** give different keys, and neither ever appears in `agent_keys()`. Pinned in Task 1.
5. **Leaving the page** loses the shown key: it lives in component state only, never in storage or the query cache. Pinned in Task 3 by review and the browser check.

---

### Task 1 (F): key functions

**Files:** Create `F/supabase/schema/add_agent_key_functions.sql`. Test `F/tests/test_agent_keys_schema.py`. Modify `F/tests/conftest.py` only if a fixture helper is needed.

**Interfaces:**
- **Produces, in SQL:**
  - columns `key_hash text UNIQUE`, `issued_by uuid`, `revoked_by uuid`, `revoked_at timestamptz` on `rat.agent_licenses`;
  - `key` becomes nullable with no default;
  - `rat.issue_agent_key(p_label text) → text`;
  - `rat.revoke_agent_key(p_id uuid) → void`;
  - `rat.agent_keys() → TABLE(id uuid, label text, created_at timestamptz, issued_by_email text, last_used_at timestamptz, revoked boolean, revoked_at timestamptz)`, newest first.
- **The table:** the file starts with `CREATE TABLE IF NOT EXISTS rat.agent_licenses (...)`, copied verbatim from `W/supabase_agent_licenses.sql`, so the tests and a fresh database both work.

- [ ] **Step 1:** Write the failing tests.
  - `test_issue_returns_key_stores_hash_only`: the returned key is uuid-shaped; the row has `key IS NULL`, `key_hash` = the sha256 of the lowercased key, the label and `issued_by` set.
  - `test_issue_twice_differs`.
  - `test_label_validation`: `'  '` and 81 characters each give 22023; the label is stored trimmed.
  - `test_agent_keys_never_returns_secret`: the result columns are exactly the 7 named, with the issuer's email.
  - `test_revoke_sets_fields_and_is_idempotent`: a second revoke keeps the first `revoked_at`.
  - `test_revoke_unknown_id_p0002`.
  - `test_non_admin_refused`: a volunteer and a stranger get 42501 on all three.
  - `test_old_plain_key_rows_untouched`: a row inserted the old way keeps its `key`.
  - `test_privileges`: anon and authenticated have no table privileges, and EXECUTE is for authenticated only.
- [ ] **Step 2:** Run `venv/bin/pytest tests/test_agent_keys_schema.py -q`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `venv/bin/pytest tests/ -q`. Expected: all pass.
- [ ] **Step 5:** Commit `feat: issue, list and revoke agent registration keys (hashed)`.

### Task 2 (W): key check accepts hashed keys

**Files:** Modify `W/lib/agentAuth.ts`. Create `W/lib/agentAuth.test.ts`.

**Interfaces:**
- **Produces:** `hashAgentKey(key: string): string` (exported). `isValidAgentKey(admin, key)` keeps its signature.
- **The check:**
  1. Look up by `key_hash = hashAgentKey(key)`.
  2. If nothing is found and the trimmed input is uuid-shaped (`/^[0-9a-f-]{36}$/i`), look up by `key = lower(trim(input))`.
  3. A revoked row, or no row, gives false. A query error is logged and gives false, as now.
  4. On a match, bump `last_used_at` by id, as now.

- [ ] **Step 1:** Write the failing tests, using a fake admin client recording `.from().select().eq()` calls.
  - `hashAgentKey` normalises case and spaces.
  - A new key (hash match) is valid.
  - An old key (plain match) is valid.
  - A key pasted with spaces or upper case is valid.
  - A non-uuid input never queries the `key` column, and is false.
  - Revoked is false.
  - A query error is false.
  - `last_used_at` is bumped only on success.
- [ ] **Step 2:** Run `npx vitest run lib/agentAuth.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement with `node:crypto`.
- [ ] **Step 4:** Run `npm test && npm run lint && npm run build`. Expected: pass.
- [ ] **Step 5:** Commit `feat: agent key check accepts hashed keys`.

### Task 3 (W): the Migration app page

**Files:**
- Create: `W/src/lib/migrationApp.ts` and its test, `W/src/services/agentKeyService.ts` and its test, `W/src/pages/MigrationAppPage.tsx`.
- Modify: `W/src/App.tsx` (route), `W/src/lib/roles.ts` and its test (an admin-only "Migration app" item right after Migration status in Archive workflow), `W/src/pages/AdminPage.tsx` (the admin-only card), `W/DEVOPS.md` §11 (keys are now issued on the page, and the SQL route stays for emergencies), `W/docs/ops-manual/facts.md`.

**Interfaces:**
- **Consumes:** Task 1's three RPCs; `useAdminSession`, `RequireAdmin`, `AdminSteps`, the shared `INPUT_CLASS`.
- **Produces in `migrationApp.ts`:**
  - `MIGRATION_APP: { version: string; storeUrl: string | null; downloadUrl: string | null }` = `{ version: '0.2.0', storeUrl: null, downloadUrl: null }`;
  - `installOptions(app): { store: boolean; download: boolean; none: boolean }`;
  - `labelError(raw: string): string | null`. It returns `'Give the PC a name.'` for blank and `'Use 80 characters or fewer.'` for more than 80, after trimming.
- **Produces in `agentKeyService.ts`:**
  - `issueKey(label: string): Promise<string>` (trims the label);
  - `revokeKey(id: string): Promise<void>`;
  - `listKeys(): Promise<AgentKey[]>`, where `AgentKey = { id: string; label: string | null; created_at: string; issued_by_email: string | null; last_used_at: string | null; revoked: boolean; revoked_at: string | null }`.
- **The page:**
  - It follows the spec's layout and copy.
  - The issued key lives only in component state and clears on unmount. Copy uses `navigator.clipboard`, with a "Copy failed — select and copy it by hand." fallback.
  - The keys list uses the query key `['agent-keys']`, refreshed after issue and revoke.
- **The card on Migration status:** it shows only when `useAdminSession().status === 'admin'` and links to `/admin/migration-app`.

- [ ] **Step 1:** Write the failing tests.
  - `installOptions` for each of the 4 combinations.
  - `labelError` cases.
  - The service RPC names and arguments: `issue_agent_key {p_label}`, `revoke_agent_key {p_id}`, `agent_keys`.
  - `menuSections('admin', …)` puts "Migration app" second, and the volunteer menu doesn't have it.
- [ ] **Step 2:** Run `npx vitest run src/lib src/services/agentKeyService.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement the helpers, the service, the page, the route, the menu item, the card and the docs.
- [ ] **Step 4:** Run `npm test && npm run lint && npm run build`. Expected: pass.
- [ ] **Step 5:** Commit `feat: Migration app page: download and registration keys`.
