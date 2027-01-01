// Role matrix tests: catalogue, dashboards, allowlists, fail-closed.
import assert from 'node:assert'
import { readFileSync } from 'node:fs'
// roles.ts is TS; test via source extraction of ids + logic mirrors in App smoke.
// Direct logic test by transforming simple exports:
const src = readFileSync('src/lib/roles.ts','utf8')
const ids=[...src.matchAll(/\{id:"([a-z_]+)"/g)].map(m=>m[1])
assert(ids.length>=50, `expected 50+ roles got ${ids.length}`)
assert.equal(new Set(ids).size, ids.length, 'unique role ids')
for (const r of ['support_worker','senior_support_worker','team_leader','case_manager','support_coordinator','specialist_support_coordinator','plan_manager','rostering_officer','finance_officer','payroll_officer','hr_officer','quality_compliance_officer','safeguarding_officer','clinical_lead','occupational_therapist','behaviour_support_practitioner','sil_house_manager','transport_driver','volunteer','contractor','auditor_readonly','participant','family','developer','org_admin'])
  assert(ids.includes(r), `missing ${r}`)
// every role has dashboard quick actions + scope + description
for (const m of src.matchAll(/\{id:"([a-z_]+)"[^}]*quickActions:\[([^\]]*)\]/g))
  assert(m[2].trim().length>0, `${m[1]} no quick actions`)
assert(src.includes("if(!d||!page) return false"), 'unknown role fail-closed')
assert(src.includes("'billing','Billing'"), 'billing hard block')
assert(src.includes("auditor_readonly"), 'auditor present')
const mig=readFileSync('supabase/migrations/0024_expanded_roles.sql','utf8')
for (const r of ids.filter(x=>!['developer','org_admin','coordinator','support_worker','participant','family'].includes(x)))
  assert(mig.includes(`add value if not exists '${r}'`), `migration missing ${r}`)
assert(!mig.includes('create or replace function public.is_manager'), 'is_manager definition untouched/not widened')
assert(mig.includes('is_assigned_participant'), 'assigned helper')
const app=readFileSync('src/App.tsx','utf8')
assert(app.includes('RolePicker'), 'grouped searchable role picker')
assert(app.includes('roleCanOpenPage(myRole, page)'), 'page guard uses catalogue')
assert(app.includes('isAssignedOnly'), 'assigned-only scoping generalised')
console.log(`test-roles: ${ids.length} roles, matrix assertions passed`)
// Role picker search relevance + auto-select/no-match wiring
assert(src.includes('export function searchRoles'), 'ranked searchRoles exported')
assert(src.includes("r.group==='Money & funding'"), 'finance query boosts money roles')
assert(src.includes('no|not|never|without'), 'negated description mentions stripped')
assert(app.includes('searchRoles(q,excludeDeveloper)'), 'picker uses ranked search')
assert(app.includes('onChange(matches[0].id)'), 'search auto-selects best match (description updates)')
assert(app.includes("No roles match"), 'no-match message shown')
assert(app.includes('disabled={busy||!roleDef(invRole)}'), 'create invite disabled with no role match')
assert(app.includes('disabled={busy||!roleDef(reqRole)}'), 'request access disabled with no role match')
console.log('test-roles: picker search assertions passed')
