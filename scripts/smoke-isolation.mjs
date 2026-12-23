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
check('Code Studio route guard developer/org_admin only',
  /'code-studio': \['developer', 'org_admin'\]/.test(app))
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
  && /SANDBOX_URL = '\/sandbox\.html'/.test(customCode)
  && /src=\{SANDBOX_URL\}/.test(sandboxFrame))
check('sandbox page bridge: FORGE navigate/toast + error reporting + ready handshake',
  /fs-sandbox-render/.test(sandboxHtml) && /fs-sandbox-ready/.test(sandboxHtml)
  && /fs-custom-navigate/.test(sandboxHtml) && /fs-custom-toast/.test(sandboxHtml)
  && /fs-custom-error/.test(sandboxHtml) && /fs-custom-error/.test(sandboxFrame))
check('worker serves /sandbox.html with its own CSP, app keeps script-src self',
  /isSandbox/.test(worker) && /script-src 'unsafe-inline' 'unsafe-eval'/.test(worker)
  && /"script-src 'self'"/.test(worker)
  && /frame-ancestors 'self' https:\/\/forgesync\.pages\.dev/.test(worker)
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
check('depth fields on every page (owner/review/next action/evidence/sector)',
  /DEPTH_FIELDS/.test(expansionSrc) && /sector_context/.test(expansionSrc) && /next_action/.test(expansionSrc))
check('group depth checklists present', /GROUP_DEPTH/.test(expansionSrc))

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
  /applyAppearance\(effectiveAppearance, !!currentOrg && !safeMode\)/.test(app)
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

console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL CHECKS PASSED')
process.exit(failures ? 1 : 0)
