#!/usr/bin/env node
// ForgeSync modernisation smoke check (2026-12-23).
// Asserts: 179 registry pages, unique ids/labels, every page in a declared
// group, every group non-empty, role-nav sanity (support worker / family
// default-deny preserved), and exactly ONE create-organisation entry point
// (Organisation Management). Run: node scripts/smoke-modernisation.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const root = new URL('..', import.meta.url).pathname
const read = (p) => readFileSync(join(root, p), 'utf8')
let failures = 0
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
  if (!ok) failures++
}

// ── Registry parse ─────────────────────────────────────────────────────────
const registry = read('src/pages/registry.ts')
const groupsBlock = registry.match(/PAGE_GROUPS[^=]*=\s*\[([\s\S]*?)\]/)[1]
const PAGE_GROUPS = [...groupsBlock.matchAll(/'([^']+)'/g)].map((m) => m[1])
const ROLE_SETS = {
  DEV: ['developer', 'org_admin'],
  FIN: ['developer', 'org_admin', 'coordinator'],
  COORD: ['developer', 'org_admin', 'coordinator'],
  STAFF: ['developer', 'org_admin', 'coordinator', 'support_worker'],
  FAMILY: ['developer', 'org_admin', 'coordinator', 'family', 'participant'],
  ALL_ROLES: ['developer', 'org_admin', 'coordinator', 'support_worker', 'participant', 'family'],
}
const pages = []
for (const line of registry.split('\n')) {
  const m = line.match(/\{ id: '([^']+)', label: '([^']+)', group: '([^']+)'/)
  if (!m) continue
  const rolesMatch = line.match(/roles: (\w+)/)
  const bespokeMatch = line.match(/bespoke: '([^']+)'/)
  const datasetMatch = line.match(/dataset: '([^']+)'/)
  pages.push({
    id: m[1], label: m[2], group: m[3],
    roles: rolesMatch ? ROLE_SETS[rolesMatch[1]] : undefined,
    bespoke: bespokeMatch?.[1], dataset: datasetMatch?.[1],
  })
}
check('179 registry pages', pages.length === 179, `${pages.length} found`)
check('unique page ids', new Set(pages.map((p) => p.id)).size === pages.length)
check('unique page labels', new Set(pages.map((p) => p.label)).size === pages.length)
check('every page in a declared group', pages.every((p) => PAGE_GROUPS.includes(p.group)),
  [...new Set(pages.filter((p) => !PAGE_GROUPS.includes(p.group)).map((p) => p.group))].join(','))
for (const g of PAGE_GROUPS) {
  const n = pages.filter((p) => p.group === g).length
  check(`group non-empty: ${g}`, n > 0, `${n} pages`)
}
check('11 IA groups', PAGE_GROUPS.length === 11, PAGE_GROUPS.join(' / '))

// ── Role nav (mirrors App.tsx roleAllowed) ─────────────────────────────────
const support = read('src/lib/supportAccess.ts')
const allowBlock = support.match(/SUPPORT_WORKER_REGISTRY_PAGES = \[([\s\S]*?)\]/)[1]
const SW_ALLOW = new Set([...allowBlock.matchAll(/'([^']+)'/g)].map((m) => m[1]))
const roleAllowed = (role, p) => {
  if (role === 'support_worker') return SW_ALLOW.has(p.id) && (!p.roles || p.roles.includes(role))
  if (role === 'participant' || role === 'family') {
    return !!p.roles?.includes(role) ||
      ['Home', 'FamilyDashboard', 'NotificationsCenter', 'AccessibilityCentre'].includes(p.id)
  }
  return !p.roles || p.roles.includes(role)
}
const counts = {}
for (const role of ['developer', 'org_admin', 'coordinator', 'support_worker', 'family', 'participant']) {
  counts[role] = pages.filter((p) => roleAllowed(role, p)).length
}
console.log('Role nav counts:', counts)
check('org_admin sees all 179', counts.org_admin === 179)
check('coordinator sees fewer than org_admin', counts.coordinator < counts.org_admin)
check('support_worker nav is a small allowlist', counts.support_worker > 20 && counts.support_worker < 60,
  `${counts.support_worker} pages`)
const swPages = pages.filter((p) => roleAllowed('support_worker', p))
check('support worker: no Administration pages', !swPages.some((p) => p.group === 'Administration'))
check('support worker: no Developer Tools pages', !swPages.some((p) => p.group === 'Developer Tools'))
const swMoney = swPages.filter((p) => p.group === 'Money & Funding').map((p) => p.id)
check('support worker: Money & Funding only own timesheets/expenses',
  swMoney.every((id) => ['Timesheets', 'MileageExpenses'].includes(id)), swMoney.join(',') || 'none')
check('support worker cannot see Organisation Management/Selector',
  !swPages.some((p) => ['OrganizationManagement', 'OrganizationSelector'].includes(p.id)))
const famPages = pages.filter((p) => roleAllowed('family', p))
check('family default-deny stays small', famPages.length < 25, `${famPages.length} pages`)
check('family: no Administration creation pages',
  !famPages.some((p) => ['OrganizationManagement', 'OrganizationSelector'].includes(p.id)))

// ── Single create-organisation place ───────────────────────────────────────
const srcFiles = []
const walk = (dir) => {
  for (const name of readdirSync(join(root, dir))) {
    const rel = `${dir}/${name}`
    if (statSync(join(root, rel)).isDirectory()) walk(rel)
    else if (/\.(ts|tsx)$/.test(name)) srcFiles.push(rel)
  }
}
walk('src')
const allSrc = srcFiles.map((f) => [f, read(f)])
const setModalOrg = allSrc.flatMap(([f, s]) =>
  [...s.matchAll(/setModal\('org'\)/g)].map(() => f))
check("setModal('org') has exactly one call site", setModalOrg.length === 1, setModalOrg.join(','))
const app = read('src/App.tsx')
const orgPageIdx = app.indexOf('function OrganisationsPage()')
const selectorIdx = app.indexOf('function OrganisationSelectorPage()')
const setModalIdx = app.indexOf("setModal('org')")
check("the one call site is inside OrganisationsPage",
  setModalIdx > orgPageIdx && (selectorIdx === -1 || setModalIdx < selectorIdx))
check('no generic createLabel for organisations dataset',
  !allSrc.some(([, s]) => /createLabel: 'Create organisation'/.test(s)))
check('organisations dataset canCreate:false',
  /canCreate: false/.test(read('src/lib/pageExpansion.ts')))
check('GenericPage suppresses organisations-dataset create',
  /page\.dataset !== 'organisations'/.test(read('src/pages/GenericPage.tsx')))
const createButtons = allSrc.flatMap(([f, s]) =>
  [...s.matchAll(/Create organisation/g)].map(() => f))
check("'Create organisation' text only in App.tsx (Org Management CTA + modal title/button)",
  createButtons.every((f) => f === 'src/App.tsx') && createButtons.length === 3,
  `${createButtons.length} occurrences in ${[...new Set(createButtons)].join(',')}`)
check('no direct-create button on no-organisation screen',
  !/Create organisation directly/.test(app))
check('owner zero-membership route to Organisation Management exists',
  /isPlatformOwner &&\s*\n?\s*\(page === 'OrganizationManagement'/.test(app) &&
  /id === 'OrganizationManagement'\) return true/.test(app))
check('Selector is bespoke switch/manage (no generic create modal)',
  pages.find((p) => p.id === 'OrganizationSelector')?.bespoke === 'organisation-selector')
check('no REBUILD / Wave 1 labelling in shell',
  !/REBUILD|Wave 1/.test(app) && !/ForgeSync Rebuild/.test(read('index.html')))
// Every bespoke screen key must have a top-level renderPage case, or nav
// clicks fall through to the dashboard (Organisation Selector bug, 2026-12-23).
const bespokeKeys = [...new Set(pages.map((p) => p.bespoke).filter(Boolean))]
const missingCases = bespokeKeys.filter((b) => !app.includes(`case '${b}':`))
check('every bespoke page has a renderPage case', missingCases.length === 0,
  missingCases.length ? `missing: ${missingCases.join(',')}` : `${bespokeKeys.length} bespoke keys routed`)

// Deduplication: merged duplicate ids must resolve via PAGE_ALIASES to a
// live page, must not exist as registry pages, and must be unreferenced in
// src outside the alias map itself.
const registrySrc = read('src/pages/registry.ts')
const aliasBlock = registrySrc.match(/PAGE_ALIASES[^=]*= \{([^}]*)\}/)?.[1] ?? ''
const aliases = [...aliasBlock.matchAll(/(\w+): '(\w+)'/g)].map((m) => [m[1], m[2]])
check('dedupe alias map present', aliases.length >= 8, `${aliases.length} aliases`)
for (const [from, to] of aliases) {
  check(`alias ${from} -> ${to} resolves`, pages.some((p) => p.id === to) && !pages.some((p) => p.id === from))
  const refs = allSrc.filter(([f, src]) => f !== 'src/pages/registry.ts' && new RegExp(`\\b${from}\\b`).test(src))
  check(`removed id ${from} unreferenced outside alias map`, refs.length === 0,
    refs.map(([f]) => f).join(','))
}
check('App go() resolves aliases', /resolvePageId\(id\)/.test(app))

// Organisation-first branding (2026-12-27): org logo/initials lead in the
// shell even with no uploaded logo; ForgeSync is a small powered-by mark.
check('powered-by component exists with ForgeSync logo',
  /export function PoweredByForgeSync/.test(read('src/components/ForgeSyncLogo.tsx')) &&
  /Powered by <span[^>]*>ForgeSync<\/span>/.test(read('src/components/ForgeSyncLogo.tsx')))
check('shell leads with organisation logo/initials, not ForgeSync tile',
  (app.match(/<OrgLogo orgName=\{currentOrg\.name\}/g) ?? []).length >= 2 &&
  !/FORGESYNC · CARE OPERATIONS/.test(app))
check('powered-by mark in sidebar, header, studio, appearance and org cards',
  /PoweredByForgeSync dark compact className="mt-1\.5"/.test(app) &&
  /PoweredByForgeSync/.test(read('src/pages/AddAll.tsx')) &&
  /PoweredByForgeSync/.test(read('src/components/appearance.tsx')) &&
  /PoweredByForgeSync/.test(read('src/components/organisation.tsx')))

console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL CHECKS PASSED')
process.exit(failures ? 1 : 0)
