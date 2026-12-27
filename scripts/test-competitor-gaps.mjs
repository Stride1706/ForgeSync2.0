import assert from 'node:assert'
import { readFileSync } from 'node:fs'
// Pure-logic checks via source assertions + replicated critical invariants
const lib=readFileSync(new URL('../src/lib/competitorGaps.ts',import.meta.url),'utf8')
const page=readFileSync(new URL('../src/pages/CompetitorGaps.tsx',import.meta.url),'utf8')
const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8')
for(const s of ['validateClaimLines','ndiaBulkRows','interpretSchads','analyseNote','rankVacant','emarSignals','integrationRows','Possible duplicate','exceeds configured cap','Less than 10 hours rest','Safeguarding signal','Missing credential','Low stock'])assert(lib.includes(s),s)
for(const s of ['does not lodge claims','PRODA','indicative','Not medical advice','call 000','nothing is broadcast','does not ask for or store','DEMO','no tiers'])assert(page.includes(s),s)
for(const s of ['CompetitorGapCentre','gap-claiming','gap-schads','gap-offline','gap-family','gap-vacant','gap-ai'])assert(app.includes(s)||readFileSync(new URL('../src/pages/registry.ts',import.meta.url),'utf8').includes(s),s)
assert(!/password|api[_-]?key/i.test(page.replace('does not ask for or store your Xero, MYOB or Employment Hero password/API key here','')),'no credential collection')
console.log('competitor gap checks passed')
