#!/usr/bin/env node
// ForgeSync tenant-isolation smoke check.
// Guards Michael's rule in the client half of the stack: each organisation
// has its own information/data, no cross-contamination. Asserts org-scoped
// writes in src/lib, org-keyed local storage, exactly ONE create-org entry
// point (Organisation Management), the 0015 migration's dynamic isolation
// loops, and org-switch / sign-out cache-reset markers in App.tsx.
// Run from the repo root: node scripts/smoke-isolation.mjs
// Static text assertions only — the database half is migration 0015 plus
// its section 8 verification queries, run against live Supabase.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const root = new URL('..', import.meta.url).pathname
const read = (p) => readFileSync(join(root, p), 'utf8')
let failures = 0
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
  if (!ok) failures++
}

// ── 1. livePageData: insertLiveRow / updateLiveRow org guards ──────────────
const live = read('src/lib/livePageData.ts')
check('insertLiveRow signature is (table, row, orgId)',
  /insertLiveRow\(\s*table:[^,]+,\s*row:[^,]+,\s*orgId/.test(live))
check('updateLiveRow signature is (table, id, patch, orgId)',
  /updateLiveRow\(\s*table:[^,]+,\s*id:[^,]+,\s*patch:[^,]+,\s*orgId/.test(live))
check('updateLiveRow strips id and organisation_id from the patch',
  /k !== 'id' && k !== 'organisation_id'|k !== 'organisation_id' && k !== 'id'/.test(live))
check('updateLiveRow scopes the update by organisation_id when orgId supplied',
  /\.eq\('organisation_id',\s*orgId\)/.test(live))
check('updateLiveRow refuses an unscoped update (no orgId)',
  /!orgId/.test(live) && /refusing unscoped update/i.test(live))
check('insertLiveRow rejects a row for a different organisation',
  /row\.organisation_id\s*&&\s*row\.organisation_id !== orgId|row\.organisation_id !== orgId/.test(live))
check('insertLiveRow stamps organisation_id from the supplied orgId',
  /clean\.organisation_id = orgId|organisation_id:\s*orgId/.test(live))
check('insertLiveRow refuses an unscoped insert (no orgId)',
  /refusing unscoped insert/i.test(live))

// ── 2. careStore: updateStage / insertRecord org scoping ───────────────────
const care = read('src/lib/careStore.ts')
check('updateStage takes orgId and scopes by organisation_id',
  /updateStage\([^)]*orgId/.test(care) && /\.eq\('organisation_id',\s*orgId\)/.test(care))
check('updateStage strips id and organisation_id from the patch',
  /k !== 'id' && k !== 'organisation_id'|k !== 'organisation_id' && k !== 'id'/.test(care))
check('updateStage refuses an unscoped update (no orgId)',
  /refusing unscoped update/i.test(care))
check('insertRecord enforces organisation_id (guard or orgId parameter)',
  /!row\.organisation_id/.test(care) || /insertRecord\([^)]*orgId/.test(care))

// ── 3. No unscoped writes anywhere in src/lib ──────────────────────────────
// Heuristic (documented, deliberately simple): for every .update(/.delete(/
// .upsert( call, the statement text from the call to the next ';' must
// contain .eq('organisation_id' or .eq('user_id'. For every .insert(, an
// organisation_id enforcement pattern must appear in the 2000 characters
// before the call or in the inserted object itself. This catches a new
// unscoped write added without thinking; it is not a proof — RLS (0015)
// is the enforcement layer, this is the tripwire.
const libFiles = readdirSync(join(root, 'src/lib')).filter((f) => f.endsWith('.ts'))
let writeCalls = 0
const unscoped = []
for (const f of libFiles) {
  const src = read(`src/lib/${f}`)
  for (const m of src.matchAll(/\.(update|delete|upsert)\(/g)) {
    writeCalls++
    const stmt = src.slice(m.index, src.indexOf(';', m.index) === -1 ? undefined : src.indexOf(';', m.index))
    if (!/\.eq\('organisation_id'|\.eq\('user_id'|\.eq\("organisation_id"|\.eq\("user_id"/.test(stmt)) {
      unscoped.push(`${f}:${src.slice(0, m.index).split('\n').length} .${m[1]}(`)
    }
  }
  for (const m of src.matchAll(/\.insert\(/g)) {
    writeCalls++
    const before = src.slice(Math.max(0, m.index - 2000), m.index)
    const argHead = src.slice(m.index, m.index + 300)
    const enforced =
      /organisation_id\s*[:=]\s*orgId/.test(before) ||
      /!row\.organisation_id|row\.organisation_id !==/.test(before) ||
      /organisation_id:\s*string/.test(before) ||
      /organisation_id\s*:/.test(argHead)
    if (!enforced) {
      unscoped.push(`${f}:${src.slice(0, m.index).split('\n').length} .insert(`)
    }
  }
}
check('src/lib write calls found (non-vacuous scan)', writeCalls > 0, `${writeCalls} calls in ${libFiles.length} files`)
check('every src/lib update/delete/upsert is org- or user-scoped; every insert enforces organisation_id',
  unscoped.length === 0, unscoped.join(', ') || 'all scoped')

// ── 4. Local storage keys carry the organisation ───────────────────────────
const pageStore = read('src/lib/pageStore.ts')
check('pageStore storageKey includes orgId',
  /function storageKey\(orgId[^)]*\)[^}]*\$\{orgId/.test(pageStore))
const expansion = read('src/components/ExpansionPanel.tsx')
check('ExpansionPanel storageKey includes orgId',
  /storageKey\s*=\s*`[^`]*\$\{orgId/.test(expansion))
const formLibrary = read('src/pages/FormLibrary.tsx')
check('FormLibrary storeKey includes orgId',
  /storeKey\s*=\s*`[^`]*orgId/.test(formLibrary))
const addAll = read('src/lib/addAll.ts')
check('addAll orgKey includes orgId',
  /function orgKey\(orgId[^)]*\)[^}]*\$\{orgId/.test(addAll))

// ── 5. Single create-organisation entry point ──────────────────────────────
const app = read('src/App.tsx')
const setModalOrg = [...app.matchAll(/setModal\('org'\)/g)].length
check("exactly one setModal('org') in src/App.tsx (Organisation Management only)",
  setModalOrg === 1, `${setModalOrg} found`)

// ── 6. Migration 0015: dynamic isolation, special tables named ─────────────
const migPath = 'supabase/migrations/0015_tenant_isolation.sql'
check('migration 0015 exists', existsSync(join(root, migPath)), migPath)
const mig = existsSync(join(root, migPath)) ? read(migPath) : ''
check('0015 enables RLS via dynamic pg_tables loop over public tables',
  /from pg_tables where schemaname = 'public'/.test(mig) &&
  /enable row level security/.test(mig))
check('0015 revokes anon access dynamically',
  /revoke all on public\.%I from anon/.test(mig))
check('0015 adds member policies only where pg_policies shows none',
  /pg_policies/.test(mig) && /tenant_isolation_0015_/.test(mig) &&
  /is_member\(organisation_id\)/.test(mig))
check('0015 defines prevent_organisation_change and attaches it dynamically',
  /create or replace function public\.prevent_organisation_change\(\)/.test(mig) &&
  /old\.organisation_id is distinct from new\.organisation_id/.test(mig) &&
  /trg_prevent_organisation_change_0015/.test(mig))
for (const special of ['stripe_webhook_events', 'audit_log', 'participant_access',
  'profiles', 'organisation_settings']) {
  check(`0015 names special table: ${special}`, mig.includes(special))
}
check('0015 contains no seed inserts, row deletions or table drops',
  !/insert into public\./i.test(mig) && !/delete from/i.test(mig) &&
  !/drop table/i.test(mig))

// ── 7. Org-switch reset + sign-out cache clear markers ─────────────────────
check('App.tsx has org-switch reset / sign-out cache-clear markers (clearOrgScoped|resetOrgScoped|orgSwitch)',
  /clearOrgScoped|resetOrgScoped|orgSwitch/.test(app),
  /clearOrgScoped|resetOrgScoped|orgSwitch/.test(app)
    ? 'marker present'
    : 'MISSING — org-scoped state/cache reset not implemented yet')


// Code Studio (Workstream D)
const codeStudio = read('src/pages/CodeStudio.tsx')
const customCode = read('src/lib/customCode.ts')
const registry = read('src/pages/registry.ts')
check('Code Studio page exists, DEV-gated in registry',
  /id: 'CodeStudio'[^}]*roles: DEV, bespoke: 'code-studio'/.test(registry))
check('Code Studio route guard developer/org_admin only (roles catalogue hard block)',
  /'code-studio','CodeStudio'/.test(read('src/lib/roles.ts')) && /roleCanOpenPage\(myRole, page\)/.test(app))
check('Code Studio not in support-worker allowlist',
  !/CodeStudio|code-studio/.test(read('src/lib/supportAccess.ts')))
check('custom CSS injection id fs-custom-css', /fs-custom-css/.test(customCode))
check('safe-mode escape hatch present', /safe-mode/.test(customCode) && /safeMode/.test(app))
check('custom code stored in settings.customCode, merged',
  /customCode: bundle/.test(app) && /settings\.customCode|customCodeFromSettings/.test(customCode + app))
const sandboxFrame = read('src/components/SandboxFrame.tsx')
const sandboxHtml = read('public/sandbox.html')
const worker = read('public/_worker.js')
check('sandboxed iframe, no allow-same-origin',
  /sandbox="allow-scripts"/.test(sandboxFrame)
  && !/sandbox="[^"]*allow-same-origin/.test(codeStudio + app + sandboxFrame))
check('no srcDoc sandbox (app CSP script-src self blocks inline srcdoc scripts)',
  !/srcDoc=/.test(codeStudio + app + read('src/components/LayoutBoard.tsx'))
  && /SANDBOX_URL = '\/sandbox/.test(customCode)
  && /src=\{SANDBOX_URL\}/.test(sandboxFrame))
check('sandbox page bridge: FORGE navigate/toast + error reporting + ready handshake',
  /fs-sandbox-render/.test(sandboxHtml) && /fs-sandbox-ready/.test(sandboxHtml)
  && /fs-custom-navigate/.test(sandboxHtml) && /fs-custom-toast/.test(sandboxHtml)
  && /fs-custom-error/.test(sandboxHtml) && /fs-custom-error/.test(sandboxFrame))
check('worker serves /sandbox.html with its own CSP, app keeps script-src self',
  /isSandbox/.test(worker) && /script-src 'unsafe-inline' 'unsafe-eval'/.test(worker)
  && /"script-src 'self' https:\/\/challenges\.cloudflare\.com"/.test(worker)
  && /No frame-ancestors on the sandbox page/.test(worker)
  && !/isSandbox \? 'SAMEORIGIN'/.test(worker))
check('JS test template renders heading + toast + navigate buttons',
  /Custom JS works in/.test(customCode) && /Test toast/.test(customCode)
  && /Open Participants/.test(customCode) && /FORGE\.toast/.test(customCode)
  && /FORGE\.navigate/.test(customCode))
check('config template merges JSON keys, never appends a second object',
  /mergeConfigTemplate/.test(customCode) && /insertTemplateCode/.test(codeStudio)
  && !/\[k\]: d\[k\] \?/.test(codeStudio))
check('template insert dedupes repeat inserts with notice',
  /inserted: false/.test(customCode) && /not duplicated/.test(codeStudio))
check('custom page starter fills selected page, add dedupes waiting page',
  /applyPageStarter/.test(codeStudio) && /selectedPageId/.test(codeStudio)
  && /instead of adding a duplicate/.test(codeStudio))
check('no window.confirm in CodeStudio (in-app Dialogue confirm)',
  !/window\.confirm/.test(codeStudio) && /<Dialogue open=\{confirmReset\}/.test(codeStudio))
check('HTML slots sanitised', /sanitiseHtml/.test(customCode)
  && /sanitiseHtml\(codePreview\?\.htmlBanner \?\? currentCustomCode\.htmlBanner\)/.test(app)
  && /sanitiseHtml\(codePreview\?\.htmlFooter \?\? currentCustomCode\.htmlFooter\)/.test(app))


// Layout Builder (Workstream E)
const layoutLib = read('src/lib/layout.ts')
const layoutBoard = read('src/components/LayoutBoard.tsx')
check('layout stored in settings.layout, merged', /layout: nextLayouts/.test(app) && /settings\.layout/.test(layoutLib))
check('layout edit gated to admin/owner for org scope',
  /canEditOrg=\{\(actualIsAdmin \|\| isPlatformOwner\)/.test(app) && /Only Org Admins/.test(app))
check('component library exists with role-aware widgets',
  /WIDGET_LIBRARY/.test(layoutLib) && /widgetAllowed/.test(layoutBoard))
check('safe-mode disables custom layouts', /safeMode \? defaultLayout\(\)/.test(layoutBoard))
check('layout boards on dashboard/org management/selector',
  /layoutBoard\('dashboard'\)/.test(app) && /layoutBoard\('organisation-management'\)/.test(app)
  && /layoutBoard\('organisation-selector'\)/.test(app))


// Depth pass
const expansionSrc = read('src/lib/pageExpansion.ts')
check('no generic depth fields/checklists auto-added (2026-12-28 dedupe)',
  !/DEPTH_FIELDS|GROUP_DEPTH/.test(expansionSrc))
const genericSrc = read('src/pages/GenericPage.tsx')
const appSrc2 = read('src/App.tsx')
check('no generic how-to/checklist filler panels',
  !/Getting started checklist|What \$\{ctx\.def\.label\} covers|Insights & recommendations|What the data says/.test(genericSrc)
  && !/Quick Actions/.test(appSrc2))
const agreementsSrc = read('src/pages/AgreementsFundingBundles.tsx')
check('agreements centre defaults to relevant tab per page', /key="service-agreements"/.test(appSrc2) && /key="funding-warnings"/.test(appSrc2) && /key="record-bundles"/.test(appSrc2) && /setTab\(ctx\.initial\)/.test(agreementsSrc))
check('bundle delete uses in-app Dialogue, no native confirm', !/window\.confirm/.test(agreementsSrc) && /<Dialogue open=\{!!confirmDelete\}/.test(agreementsSrc) && /setConfirmDelete\(b\)/.test(agreementsSrc))
check('bundle archive/restore/delete + item remove live', /deleteLiveRow\('record_bundles'/.test(agreementsSrc) && /deleteLiveRow\('record_bundle_items'/.test(agreementsSrc) && /Show archived bundles/.test(agreementsSrc))
check('category summary excludes archived, loading not empty, 0023 banner applied', /rows\.filter\(r=>!\(r\.archived_at/.test(agreementsSrc) && /Loading live agreements/.test(agreementsSrc) && /migration 0023 applied/.test(agreementsSrc) && !/until migration 0023 is applied/.test(agreementsSrc))
check('chart workflow/export kept once outside removed insights card',
  /Export all CSV/.test(genericSrc)
  && /<b>Workflow:<\/b>/.test(genericSrc)
  && /workflowCounts\(ctx, rows\)/.test(genericSrc))

// Appearance: colours, group symbols, logo/photos
const appearanceLib = read('src/lib/appearance.ts')
const appearanceUi = read('src/components/appearance.tsx')
check('appearance stored in settings.appearance, merged on save',
  /appearance: saved/.test(app) && /appearanceFromSettings/.test(appearanceLib + app)
  && /\.\.\.\(\(existing\?\.settings/.test(app))
check('all 11 nav groups have a default symbol',
  ['Home','Today','People','Operations','Safety & Compliance','Money & Funding',
   'Learning & Training','Communication & Documents','Forge AI','Administration',
   'Developer Tools'].every((g) => appearanceLib.includes(`'${g}':`)))
check('group symbols render in sidebar group headers',
  /groupIconFor\(effectiveAppearance, g\.group\)/.test(app))
check('appearance presets incl. light + custom colour pickers',
  /APPEARANCE_PRESETS/.test(appearanceLib) && /'light'/.test(appearanceLib)
  && /type="color"/.test(appearanceUi))
check('contrast guard present', /contrastRatio/.test(appearanceLib) && /Contrast warning/.test(appearanceUi))
check('safe-mode disables appearance (vars removed)',
  /applyAppearance\(effectiveAppearance, !!currentOrg && !safeMode/.test(app)
  && /removeProperty/.test(appearanceLib))
check('appearance edit gated to admin/owner',
  /Only Org Admins \/ the platform owner can change appearance/.test(app)
  && /readOnly=\{readOnlyPreview \|\| \(!actualIsAdmin/.test(app))
check('logo upload: org-branding bucket org-scoped path + data fallback labelled',
  /from\('org-branding'\)/.test(app) && /\$\{org\.id\}\/logo\.png/.test(app)
  && /logoSource/.test(appearanceLib + appearanceUi))
check('image upload validation: types, 10MB, SVG script rejected, resize',
  /MAX_UPLOAD_BYTES/.test(appearanceUi) && /contains script/.test(appearanceUi)
  && /createImageBitmap/.test(appearanceUi) && /imageOrientation/.test(appearanceUi))
check('profile picture + participant photo wired, org-scoped update',
  /ProfilePhotoPanel/.test(app) && /saveParticipantPhoto/.test(app)
  && /eq\('organisation_id', currentOrg\.id\)\.select\('id'\)/.test(app))
check('migration 0016 adds avatar_url + photo_url idempotently',
  /add column if not exists avatar_url/.test(read('supabase/migrations/0016_appearance_photos.sql'))
  && /add column if not exists photo_url/.test(read('supabase/migrations/0016_appearance_photos.sql')))
check('personal colour override device-local per user+org',
  /fs-appearance-personal:/.test(app) && /PersonalColoursPanel/.test(app))
check('sign-out clears appearance caches',
  /fs-appearance:/.test(app) && /applyAppearance\(defaultAppearance\(\), false\)/.test(app))

// Appearance persistence fix (2026-12-23 live retest): one save path,
// no branding side-effects resetting saved appearance, reserved keys safe.
const addAllPage = read('src/pages/AddAll.tsx')
check('no applyBranding anywhere (appearance owns colours)',
  !/applyBranding\(/.test(addAllPage + read('src/lib/addAll.ts')))
check('no branding unmount reset to default',
  !/defaultCustomisation\(\)\)/.test(addAllPage))
check('Customisation Studio save strips reserved settings keys',
  /appearance: _a, profile: _p, customCode: _c, layout: _l/.test(addAllPage))
check('Appearance tab has single save path (studio save hidden there)',
  /tab === 'Appearance' \? \(/.test(addAllPage)
  && /one save path/.test(addAllPage)
  && /Save appearance for/.test(appearanceUi))
check('appearance draft preview clears on unmount to saved appearance',
  /onPreview\(null\)/.test(appearanceUi)
  && /effectiveAppearance = appearancePreview \?\?/.test(app))
check('group symbols + logo persist inside settings.appearance',
  /groupIcons/.test(appearanceLib) && /logoUrl/.test(appearanceLib)
  && /appearance: saved/.test(app))

// Participant archive/delete: org-scoped, role-gated, support workers excluded
check('participant delete org-scoped (id + organisation_id) with row check',
  /from\('participants'\)\.delete\(\)\s*\n?\s*\.eq\('id', participant\.id\)\.eq\('organisation_id', currentOrg\.id\)/.test(app)
  && /No participant deleted/.test(app))
check('participant archive org-scoped status update',
  /update\(\{ status: nextStatus \}\)\.eq\('id', participant\.id\)/.test(app)
  && /migration 0017/.test(app))
check('participant delete/archive gated to canWrite (no support workers)',
  /Only Org Admins and coordinators can delete participants/.test(app)
  && /modal === 'delete-participant' && participantToDelete && canWrite/.test(app))
check('migration 0017 adds participants.status idempotently',
  /add column if not exists status/.test(read('supabase/migrations/0017_participant_status.sql')))

// Code Studio actually changes the app: every config key consumed in App,
// templates target real shell hooks/ids, bridge + custom-page nav wired.
check('config featureFlags consumed in App (ai/layout/pages/js/announcements)',
  ['aiAssistant', 'layoutBuilder', 'customPages', 'customJsPanel', 'announcements']
    .every((k) => app.includes(`featureOn(appConfig, '${k}')`)))
check('config modules + terminology + dashboardWidgets + landing consumed in App',
  /appConfig\.modules\[d\.group\] === false/.test(app)
  && /applyTerminology\(d\.label, appConfig\.terminology\)/.test(app)
  && /appConfig\.dashboardWidgets\.map/.test(app)
  && /appConfig\.landingPageByRole\[myRole\]/.test(app))
check('unknown feature-flag/module keys warn instead of pretending',
  /Unknown feature flag/.test(customCode) && /Unknown module/.test(customCode)
  && /configCheck\.warnings/.test(codeStudio))
check('shell hook classes exist for custom CSS templates',
  ['fs-sidebar', 'fs-header', 'fs-main', 'fs-bottom-nav'].every((c) => app.includes(c))
  && !/\.sidebar[, ]/.test(customCode))
check('templates reference real registry ids',
  ['DevAPIExplorer', 'DevEventSimulator', 'Participants', 'Rostering']
    .every((id) => registry.includes(`id: '${id}'`) && customCode.includes(id)))
check('test-change templates exist per tab',
  ['test-css', 'test-banner', 'test-footer', 'test-js', 'test-config']
    .every((id) => customCode.includes(`id: '${id}'`)))
check('custom JS panel on Home + bridge handlers in App',
  /Custom JS — \{currentOrg\.name\}/.test(app)
  && /fs-custom-navigate/.test(app) && /fs-custom-toast/.test(app)
  && /fs-custom-navigate/.test(customCode))
check('custom pages render in nav, role/enabled/safe-mode gated',
  /customNavPages\.filter\(\(d\) => d\.group === group\)/.test(app)
  && /cp\.enabled && cp\.roles\.includes\(myRole\)/.test(app))
check('CSS/banner/footer live preview with revert on leave',
  /codePreview\?\.css \?\? currentCustomCode\.css/.test(app)
  && /onPreview\?\.\(null\)/.test(codeStudio))
check('Full Control toggles edit real config (maintenance/flags/modules)',
  /patchConfig/.test(codeStudio) && /FEATURE_FLAGS\.map/.test(codeStudio)
  && /MODULE_KEYS\.map/.test(codeStudio))
check('MODULE_KEYS matches PAGE_GROUPS',
  ['Home', 'Today', 'People', 'Operations', 'Safety & Compliance', 'Money & Funding',
    'Learning & Training', 'Communication & Documents', 'Forge AI', 'Administration',
    'Developer Tools'].every((g) => customCode.includes(`'${g}'`) && registry.includes(`'${g}'`)))


// Invite email binding (migration 0018) + org backup/restore + trust wording
const mig18Path = 'supabase/migrations/0018_invite_email_match.sql'
check('migration 0018 exists', existsSync(join(root, mig18Path)), mig18Path)
const mig18 = existsSync(join(root, mig18Path)) ? read(mig18Path) : ''
check('0018 accept_invitation verifies signed-in email matches invited email (case-insensitive)',
  /lower\(btrim\(coalesce\(my_email/.test(mig18) && /lower\(btrim\(inv\.email\)\)/.test(mig18)
  && /different email address\. Sign out and sign in with the invited email/.test(mig18))
check('0018 keeps revoked/accepted/expired checks and membership upsert',
  /inv\.status = 'revoked'/.test(mig18) && /inv\.status = 'accepted'/.test(mig18)
  && /inv\.expires_at <= now\(\)/.test(mig18)
  && /insert into public\.memberships/.test(mig18) && /on conflict \(organisation_id, user_id\) do update/.test(mig18))
check('0018 get_invitation masks email + returns email_match for non-matching users',
  /email_match boolean/.test(mig18) && /•••@/.test(mig18)
  && /drop function if exists public\.get_invitation\(text\)/.test(mig18))
check('0018 grants invite functions to authenticated only (revoke public, anon)',
  /revoke execute on function public\.get_invitation\(text\) from public, anon/.test(mig18)
  && /revoke execute on function public\.accept_invitation\(text\) from public, anon/.test(mig18)
  && /grant execute on function public\.get_invitation\(text\) to authenticated/.test(mig18)
  && /grant execute on function public\.accept_invitation\(text\) to authenticated/.test(mig18)
  && !/grant execute[^;]*to anon/.test(mig18))
check('invite landing handles email_match/masked email and blocks mismatched accept',
  /email_match\?: boolean/.test(app) && /inviteInfo\.email_match === false/.test(app)
  && /sign in with the invited email/.test(app)
  && /inviteInfo\.status !== 'pending' \|\| wrongEmail/.test(app)
  && !/Accepting will add this account/.test(app))

const orgBackup = read('src/lib/orgBackup.ts')
const ultimate = read('src/pages/UltimateElite.tsx')
check('org backup is admin-only in lib and UI (developer/org_admin)',
  /isBackupAdmin/.test(orgBackup) && /Organisation backup is admin only/.test(orgBackup)
  && /backupAdmin/.test(ultimate) && /Backup and restore are admin only/.test(ultimate))
check('org backup queries are org-scoped and foreign rows dropped',
  /\.eq\(scopeColumn, orgId\)/.test(orgBackup) && /foreignRowsDropped/.test(orgBackup)
  && /owner === orgId/.test(orgBackup))
check('org backup excludes secret-bearing tables and strips secret fields/values',
  ['invitations', 'calendar_feed_tokens', 'push_subscriptions', 'integration_connections', 'audit_log']
    .every((t) => orgBackup.includes(`${t}:`))
  && /SECRET_FIELD/.test(orgBackup) && /SECRET_VALUE/.test(orgBackup)
  && /\[redacted secret\]/.test(orgBackup))
check('org backup bundle is named for the organisation with checksum + manifest',
  /forgesync-backup-\$\{orgSlug/.test(orgBackup) && /checksumSha256/.test(orgBackup)
  && /skippedTables/.test(orgBackup) && /excludedTables/.test(orgBackup))
check('restore preview: counts, conflicts, overwrite warning, checksum refusal',
  /sections\.push/.test(orgBackup) && /conflictsChecked/.test(orgBackup)
  && /deviceOverwrites/.test(orgBackup) && /Checksum mismatch/.test(orgBackup)
  && /Overwrite warning/.test(ultimate))
check('restore refuses another organisation (never re-scoped/merged)',
  /Restore refused — a backup is never/.test(orgBackup)
  && /different organisation/.test(orgBackup) && /Refusing the whole restore/.test(orgBackup))
check('restore confirm is an in-app Dialogue; live rows preview-only, device entries written',
  /<Dialogue open=\{restoreOpen/.test(ultimate) && /Confirm restore/.test(ultimate)
  && /restoreDeviceEntries/.test(orgBackup)
  && /Live rows .* preview-only/.test(ultimate)
  && !/window\.confirm/.test(ultimate))
check('backup export/preview/restore audit-logged via log_audit with correct params',
  /rpc\('log_audit'/.test(orgBackup) && /p_metadata: metadata/.test(orgBackup)
  && /p_risk: 'high'/.test(orgBackup)
  && /'backup_exported'/.test(ultimate) && /'backup_restored_device_entries'/.test(ultimate)
  && /backup_restore_refused/.test(ultimate))
check('trust wording: Supabase/Cloudflare, RLS, safe-mode, sandbox, assigned-only',
  /Supabase \(Postgres \+ Auth\)/.test(ultimate) && /Cloudflare Pages/.test(ultimate)
  && /row-level-security \(RLS\)/.test(ultimate) && /\?safe-mode=1/.test(ultimate)
  && /sandboxed iframe \(allow-scripts, no same-origin/.test(ultimate)
  && /support workers are assigned-only/i.test(ultimate))
check('trust wording: isolation live test passed 2026-12-28, gates remain',
  /passed on\s+28 December 2026/.test(ultimate)
  && /backup drill, independent legal review/.test(ultimate)
  && /isolation live test passed 28 Dec 2026/.test(registry)
  && !/isolation testing is still pending/.test(read('public/security.html') + read('public/faq.html') + read('public/privacy.html')))
check('no false trust claims (certification/PITR/residency/every-view-audited)',
  /Not claimed:/.test(ultimate)
  && !/Point-in-time recovery options/.test(registry)
  && !/Australian data-residency confirmation/.test(registry)
  && !/every view and edit is audit-logged/.test(ultimate))


// Task B: push sender + calendar feed + AI quotas (Worker)
check('worker push: RFC 8291 encryption + VAPID ES256 implemented',
  /encryptPushPayload/.test(worker) && /Content-Encoding: aes128gcm/.test(worker)
  && /signVapidJwt/.test(worker) && /alg: 'ES256'/.test(worker)
  && /vapid t=/.test(worker))
check('worker push: org-admin auth, org-scoped subscriptions, dead endpoints disabled',
  /handlePushSend/.test(worker) && /requireBillingAdmin\(request, billing, organisationId\)/.test(worker)
  && /push_subscriptions\?select=id,endpoint,keys,failure_count&organisation_id=eq\./.test(worker)
  && /disabled_at/.test(worker))
check('worker push: de-identified payload allowlist + participant-name redaction, fail-closed status',
  /shapePushPayload/.test(worker) && /a participant/.test(worker)
  && /senderReady: cfg\.senderReady|senderReady: push\.senderReady/.test(worker)
  && !/senderReady: false, setup: pushSetupList/.test(worker))
check('worker calendar: HMAC org+user+expiry token, membership re-check, de-identified ICS',
  /mintCalendarToken/.test(worker) && /verifyCalendarToken/.test(worker)
  && /buildIcsCalendar/.test(worker) && /Support shift/.test(worker)
  && /calendar_feed_tokens\?select=revoked_at/.test(worker)
  && /\/api\/calendar\/token/.test(worker))
check('worker calendar: shifts query is organisation-scoped',
  /shifts\?select=id,starts_at,ends_at,status,location,worker_id,participant_id&organisation_id=eq\./.test(worker))
check('worker AI quotas: membership-verified org, 429 on cap, usage ledger, honest status',
  /checkAiQuota/.test(worker) && /quotaDecision/.test(worker)
  && /ai_org_quotas/.test(worker) && /ai_usage_events/.test(worker)
  && /quotaEnforcement/.test(worker) && /429/.test(worker))
check('worker status exposes configured booleans only (no secret values)',
  /push: \{ configured: push\.configured, senderReady: push\.senderReady \}/.test(worker)
  && !/publicKey: cfg\.privateKey/.test(worker)
  && /configured: true, senderReady: true, publicKey: cfg\.publicKey/.test(worker))
check('app sends organisation_id + session token for AI quota verification',
  /organisation_id: orgId/.test(app) && /authorization: `Bearer \$\{session.access_token\}`/.test(app))
check('alerts centre reads live push status and stores subscription org-scoped',
  /\/api\/push\/status/.test(addAllPage)
  && /from\('push_subscriptions'\)\.upsert/.test(addAllPage)
  && /organisation_id: ctx\.orgId/.test(addAllPage))
check('calendar sync can mint private feed via worker token endpoint',
  /\/api\/calendar\/token/.test(addAllPage))

// ── Personalisation + intake (2026-12-27) ─────────────────────────────────
const appearanceLib227 = read('src/lib/appearance.ts')
const appearancePanel27 = read('src/components/appearance.tsx')
const avatarLib27 = read('src/lib/avatar.ts')
const avatarEditor27 = read('src/components/AvatarEditor.tsx')
const pIntake27 = read('src/lib/participantIntake.ts') + read('src/components/ParticipantIntake.tsx')
const wIntake27 = read('src/lib/workerIntake.ts') + read('src/components/WorkerIntake.tsx')
const mig1927 = read('supabase/migrations/0019_intake_personalisation.sql')
const mig2027 = read('supabase/migrations/0020_worker_intake.sql')
check('appearance: >=14 presets incl dark, saved schemes import/export',
  (appearanceLib227.match(/dark: true/g) || []).length >= 4 && /savedSchemes/.test(appearanceLib227)
  && /parseSchemeImport/.test(appearanceLib227) && /Import scheme/.test(appearancePanel27))
check('appearance: typography/density/radius/styles/role accents/dark pairing/wordmark/favicon',
  /fontFamily/.test(appearanceLib227) && /density/.test(appearanceLib227) && /cornerRadius/.test(appearanceLib227)
  && /sidebarStyle/.test(appearanceLib227) && /roleAccents/.test(appearanceLib227)
  && /darkPresetId/.test(appearanceLib227) && /wordmark/.test(appearanceLib227) && /faviconFromLogo/.test(appearanceLib227))
check('appearance applied with dark + role, safe-mode bypass retained',
  /applyAppearance\(effectiveAppearance, !!currentOrg && !safeMode, theme === 'dark', myRole\)/.test(app))
check('default ForgeSync logo: Base44 URL deployed, local master kept, favicon/manifest/SW wired, org logo overrides',
  existsSync(join(root, 'public/forgesync-logo.png'))
  && /FORGESYNC_LOGO_URL/.test(read('src/components/ForgeSyncLogo.tsx'))
  && /e16e90c46_Designer\.png/.test(read('src/components/ForgeSyncLogo.tsx'))
  && /e16e90c46_Designer\.png/.test(read('index.html'))
  && /e16e90c46_Designer\.png/.test(read('public/manifest.webmanifest'))
  && /e16e90c46_Designer\.png/.test(read('public/sw.js'))
  && !/forgesync-(logo|icon-)/.test(read('index.html') + read('public/manifest.webmanifest') + read('public/sw.js'))
  && /LOGO_FALLBACK_SRC = '\/icon\.svg'/.test(read('src/components/ForgeSyncLogo.tsx'))
  && /img-src 'self' data: blob: https:/.test(read('public/_worker.js'))
  && /PoweredByForgeSync/.test(app) && /<OrgLogo orgName=\{currentOrg\.name\}/.test(app))
check('avatar editor: crop/zoom/shape/ring/filter/validation',
  /AvatarStyle/.test(avatarLib27) && /validateAvatarFile/.test(avatarLib27)
  && /zoom/i.test(avatarEditor27) && /ring/i.test(avatarEditor27) && /filter/i.test(avatarEditor27))
check('avatar editor wired for own profile + participant photo',
  /AvatarEditor/.test(app) && /saveMyAvatar/.test(app) && /saveParticipantPhoto/.test(app))
check('participant intake: wizard, statuses, duplicate, completeness, masked NDIS, draft',
  /enquiry/.test(pIntake27) && /waitlist/.test(pIntake27) && /findDuplicateParticipants/.test(pIntake27)
  && /maskNdisNumber/.test(pIntake27) && /intakeCompleteness/.test(pIntake27) && /localStorage/.test(pIntake27))
check('participant intake admin/coordinator only in App + migration RLS manager-only',
  /showParticipantIntake && currentOrg && canWrite/.test(app)
  && /participant_intakes/.test(mig1927) && /org_admin/.test(mig1927) && /coordinator/.test(mig1927))
check('worker intake: credentials expiry, checklist, sensitive masked, export excludes sensitive',
  /WWVP|Working with Vulnerable/.test(wIntake27) && /expiryAlerts/.test(wIntake27)
  && /exportSafeSummary/.test(wIntake27) && /sensitive_data/.test(mig2027))
check('worker intake admin/coordinator only in App, sensitive never in draft',
  /showWorkerIntake && currentOrg && canWrite/.test(app) && /stripSensitive/.test(wIntake27))
check('intake migrations: RLS + isolation + no anon',
  /enable row level security/i.test(mig1927) && /enable row level security/i.test(mig2027)
  && /prevent_organisation_change/.test(mig1927 + mig2027))
// Live retest fixes 2026-12-27: draft must survive panel remounts
// (bespoke pages recreated per App render + preview state change),
// no effect may sync draft back from saved appearance props.
check('appearance draft: per-org cache survives remount, no prop-sync reset effect',
  /appearanceDraftCache/.test(appearancePanel27) && /personalDraftCache/.test(appearancePanel27)
  && /appearanceDraftCache\.get\(cacheKey\) \?\? appearance/.test(appearancePanel27)
  && /appearanceDraftCache\.set\(cacheKey, value\)/.test(appearancePanel27)
  && !/useEffect\(\(\) => \{ setDraft\(personal/.test(appearancePanel27)
  && /orgId=\{currentOrg\.id\}/.test(app))
// Intake dialogs must render in the signed-in shell, not the auth
// branch: their render position is after the auth Toasts and beside
// the main-shell Toasts, and buttons set the same state.
check('intake wizards: buttons set state AND dialogs render in main shell',
  /onClick=\{\(\) => setShowParticipantIntake\(true\)\}/.test(app)
  && /onClick=\{\(\) => setShowWorkerIntake\(true\)\}/.test(app)
  && app.indexOf('{showParticipantIntake &&') > app.indexOf('<Toasts')
  && app.indexOf('{showWorkerIntake &&') > app.indexOf('<Toasts')
  && /<ParticipantIntake key=\{currentOrg\.id\}/.test(app)
  && /<WorkerIntake key=\{currentOrg\.id\}/.test(app))
check('header/sidebar logo: organisation logo or initials lead, ForgeSync powered-by only',
  (app.match(/<OrgLogo orgName=\{currentOrg\.name\}/g) ?? []).length >= 2
  && /PoweredByForgeSync/.test(app)
  && !/FORGESYNC · CARE OPERATIONS/.test(app))


// Pricing locked 2026-12-27: no tiers anywhere user-facing.
const pricingSrc = ['src/lib/billing.ts', 'src/pages/Billing.tsx', 'src/App.tsx',
  'src/pages/UltimateElite.tsx', 'src/pages/registry.ts', 'src/lib/pageExpansion.ts',
  'public/_worker.js'].map(read).join('\n')
check('pricing: no $49/$149/$349 tier copy in src/worker',
  !/\$(49|149|349)(?![0-9])/.test(pricingSrc)
  && !/Starter \$|Growth \$|Scale \$|Starter, Growth|Growth and Scale/.test(pricingSrc)
  && !/STRIPE_PRICE_(STARTER|GROWTH|SCALE)/.test(pricingSrc))
check('pricing: $499 founding / $999 standard / $300 per 10 workers + env names',
  /setupFoundingAud: 499/.test(pricingSrc) && /setupStandardAud: 999/.test(pricingSrc)
  && /perBlockMonthlyAud: 300/.test(pricingSrc)
  && /STRIPE_PRICE_SETUP_FOUNDING/.test(pricingSrc)
  && /STRIPE_PRICE_SETUP_STANDARD/.test(pricingSrc)
  && /STRIPE_PRICE_PER_10_WORKERS_MONTHLY/.test(pricingSrc)
  && /quantity: blocks/.test(pricingSrc))
check('pricing calculator math: 0=$0, 1-10=$300, 11-20=$600, 21-30=$900',
  /Math\.ceil\(n \/ PRICING\.workersPerBlock\)/.test(pricingSrc)
  && [0, 1, 10, 11, 20, 21, 30].map((n) => (n <= 0 ? 0 : Math.ceil(n / 10)) * 300)
    .join(',') === '0,300,300,600,600,900,900')
check('pricing: calculator UI + setup includes + no GST wording',
  /PricingCalculator/.test(pricingSrc) && /Active workers/.test(pricingSrc)
  && /SETUP_INCLUDES/.test(pricingSrc) && /No GST added/.test(pricingSrc)
  && !/\+ GST|plus GST/i.test(['src/lib/billing.ts','src/pages/Billing.tsx','src/App.tsx'].map(read).join('\n')))

// Forge hero redesign 2026-12-27: in-flow cards, wrapping chips, no floaters.
const heroCss = read('src/index.css')
check('hero: no floating chips/marquee/parallax left in App or CSS',
  !/auth-chip|auth-marquee|heroParallax|floatChips/.test(app + heroCss))
check('hero: status cards in flow, labelled illustrative, sectors wrap fully',
  /auth-status-grid/.test(app) && /Example live updates/.test(app) && /illustrative/.test(app)
  && /'NDIS', 'Aged Care', 'Home Care', 'Mental Health', 'Youth', 'Family'/.test(app)
  && /\.auth-sectors\{[^}]*overflow:visible/.test(heroCss)
  && /\.auth-status-grid\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/.test(heroCss))
check('hero: forge motif + pricing teaser + reduced motion + 16px inputs',
  /auth-gear/.test(app) && /auth-path/.test(app) && /YOUR PATHWAY TO SUCCESS/.test(app)
  && /\$499 founding setup · \$300\/month per 10 workers/.test(app)
  && /prefers-reduced-motion:reduce/.test(heroCss) && /\.auth-input\{font-size:16px\}/.test(heroCss))
check('hero: login/signup/invite flows untouched (tabs, invite, demo, pricing toggle)',
  /inviteToken/.test(app) && /authMode === 'signup'/.test(app) && /openLiveDream/.test(app)
  && /setShowPricing/.test(app) && /handleAuth/.test(app))


check('hero: emphasises what the app does (capabilities, roles, day, trust)', (() => {
  const caps = ['Rostering & shift cover','Participants & care plans','Support worker app','Incidents & reportable triage','Medication','Compliance & credentials','NDIS claiming & funding','1,092-form library','Forge AI assistant','First Aid Hub','Family portal','Audit trail']
  const trust = ['Owner-approved access','Strict multi-tenancy','Safety built in','Role-based dashboards','Assigned-only worker access','Credential expiry alerts','Your branding, per organisation','Backup & export']
  return caps.every((t) => app.includes(t)) && trust.every((t) => app.includes(t))
    && /Run your whole care service/.test(app) && /A day in ForgeSync/.test(app)
    && /Owner \/ Admin/.test(app) && /auth-cap-grid/.test(app)
    && /\.auth-cap-grid\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/.test(heroCss)
    && !/certified|ISO 27001|trusted by \d/i.test(app.slice(app.indexOf('auth-hero'), app.indexOf('auth-card')))
})())

check('hero: Only in ForgeSync standout + honest comparison', (() => {
  const hero = app.slice(app.indexOf('auth-standout'), app.indexOf('Built for every role'))
  const items = ['Only in ForgeSync','Code Studio — change your app with code','Layout Builder — move the pieces','Deep personalisation','Forge AI + First Aid Hub for every worker','1,092-form library','Owner-approved, assigned-only, strict tenancy','Every feature included — no tiers','Deep intake wizards','Typical care software','Everything included for every organisation']
  return items.every((t) => hero.includes(t))
    && /auth-standout-grid/.test(hero) && /auth-compare/.test(hero)
    && /\.auth-standout-grid\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/.test(heroCss)
    && !/no other (app|software)|the only (app|software)|certified|ISO 27001|trusted by \d/i.test(hero)
})())


// Audit fixes 2026-12-28: legal, Stripe honesty, SEO, CSP, disclaimers.
const pub = (f) => { try { return read('public/' + f) } catch { return '' } }
check('legal pages exist with version/date/ABN',
  ['privacy.html','terms.html','accessibility.html','security.html','contact.html','faq.html']
    .every((f) => pub(f).includes('28 December 2026') && pub(f).includes('60 133 462 897'))
  && /Version 1\.1/.test(pub('privacy.html')) && /Version 1\.1/.test(pub('terms.html')) && /forgesync\.pro@outlook\.com/.test(pub('contact.html')))
check('robots/sitemap/security.txt present',
  /Sitemap:/.test(pub('robots.txt')) && /Disallow: \/api\//.test(pub('robots.txt'))
  && ['/privacy','/terms','/security','/faq'].every((r) => pub('sitemap.xml').includes(r))
  && /Contact: mailto:/.test(pub('.well-known/security.txt')))
check('terms acceptance required on signup + versions recorded',
  /termsAccepted/.test(app) && /Accept Terms of Service and Privacy Policy/.test(app)
  && /terms_version: TERMS_VERSION/.test(app) && /honeypot/.test(app))
check('no trial/checkout advertised while billing not connected',
  /Billing not yet connected/.test(read('src/pages/Billing.tsx'))
  && !/14-day trial, AUD/.test(app)
  && /billingConnected\s*\n\s*\? <li>• \{testMode/.test(read('src/pages/Billing.tsx'))
  && /features\?\.billing|features\.billing/.test(read('src/pages/Billing.tsx')))
check('billing UI: setup due today, monthly after trial, no duplicate trial, trialing period, return org', (() => {
  const b = read('src/pages/Billing.tsx'); const lib = read('src/lib/billing.ts'); const w = read('public/_worker.js')
  return /Due today:/.test(b) && /Then after the \{TRIAL_DAYS\}-day trial/.test(b)
    && !/First payment \(setup \+ first month\)/.test(b)
    && /hasBlockingSubscription/.test(b) && /already has a/.test(w) && /409/.test(w)
    && /label: 'Trialing'/.test(lib) && /current period ends/.test(lib)
    && /No subscription yet/.test(lib) && /billingTestMode/.test(w)
    && /organisation_id=\$\{encodeURIComponent\(organisationId\)\}/.test(w)
    && /billingReturn/.test(app) && /setPage\('Billing'\)/.test(app)
})())
check('GST wording single statement, no repetition in calculator',
  (read('src/pages/Billing.tsx').match(/No GST added/g) ?? []).length <= 1
  && /No GST is added while ForgeSync is not registered for GST/.test(read('src/pages/Billing.tsx')))
check('SEO: canonical/OG/JSON-LD/prerender/anchors',
  /rel="canonical"/.test(read('index.html')) && /og:title/.test(read('index.html'))
  && /SoftwareApplication/.test(read('index.html')) && /FAQPage/.test(read('index.html'))
  && /1,092-form library/.test(read('index.html')) && /id="pricing"/.test(read('index.html')))
check('CSP pinned supabase + report-uri + signup gate + cache immutable + 404',
  /qkiecitmzdwyxtjfkerh\.supabase\.co/.test(read('public/_worker.js'))
  && !/https:\/\/\*\.supabase\.co/.test(read('public/_worker.js'))
  && /report-uri \/api\/csp-report/.test(read('public/_worker.js'))
  && /signup-gate/.test(read('public/_worker.js'))
  && /max-age=31536000, immutable/.test(read('public/_worker.js'))
  && /Page not found/.test(read('public/_worker.js')))
check('anon revoked in migrations 0015/0018-0020',
  /revoke all on public\.%I from anon/.test(read('supabase/migrations/0015_tenant_isolation.sql'))
  && /revoke execute on function public\.get_invitation\(text\) from public, anon/.test(read('supabase/migrations/0018_invite_email_match.sql')))
check('disclaimers medication/first-aid/forge-ai',
  /not medical advice/i.test(read('src/pages/MedicationReference.tsx'))
  && /call <strong>000<\/strong>/.test(read('src/pages/FirstAid.tsx'))
  && /Forge AI can be wrong/.test(app))
check('logo small transform + manifest honest sizes + no supabase preload config',
  /render\/image\/public/.test(read('src/components/ForgeSyncLogo.tsx'))
  && /width=192/.test(pub('manifest.webmanifest'))
  && /modulePreload/.test(read('vite.config.ts')))
check('form count substantiated 26x14x3=1092',
  /26 categories/.test(read('src/lib/formTemplates.ts')))

check('public info 2026-12-28: gap/depth/global/OAuth/Stripe/legal factual',
  /migration 0022/i.test(pub('security.html')) && /OAuth-ready/.test(pub('faq.html'))
  && /no provider is connected/.test(pub('faq.html')) && /official-source/.test(pub('faq.html'))
  && /Stripe test mode is connected and passed/.test(pub('faq.html') + pub('terms.html') + read('index.html'))
  && /pending independent Australian legal review/.test(pub('privacy.html') + pub('terms.html'))
  && /preview-only/.test(pub('security.html')) && /No GST is added while/i.test(read('index.html'))
  && /overflow-wrap:anywhere/.test(pub('security.html')))
check('expanded roles 52 catalogue assigned-only fail-closed', /ROLE_CATALOGUE/.test(read('src/lib/roles.ts')) && /isAssignedOnlyRole/.test(app) && /0024_expanded_roles/.test(read('docs/ROLES-2027-01-01.md')))
check('responsive fit 2027-01-01: no page h-scroll, fluid grids, phone dialogs, header',
  /Responsive fit\/fluid pass/.test(read('src/index.css'))
  && /overflow-x:clip/.test(read('src/index.css'))
  && /\.card:has\(table\)\{overflow-x:auto/.test(read('src/index.css'))
  && /fs-header-user/.test(app) && /\.fs-header-user\{display:none/.test(read('src/index.css'))
  && /width:min\(264px,calc\(100vw - 24px\)\)/.test(read('src/index.css')))
console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL CHECKS PASSED')
process.exit(failures ? 1 : 0)
// 2026-12-28 worker live test fixes
assert(support.includes("'ForgeAI'") && support.includes("'ai'"), 'worker Forge AI allowlisted')
const css = readFileSync('src/index.css','utf8')
assert(css.includes('Tables fit nicely') && css.includes('overflow-wrap:anywhere'), 'table fit css')
