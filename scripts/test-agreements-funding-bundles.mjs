#!/usr/bin/env node
// Pure tests: compile the TS lib with the project's tsc to a temp dir.
import { execSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'
const out = mkdtempSync(join(tmpdir(), 'fs-afb-'))
execSync(`npx tsc src/lib/agreementsFundingBundles.ts --outDir ${out} --module nodenext --target es2022 --skipLibCheck`, { stdio: 'inherit' })
const m = await import(join(out, 'agreementsFundingBundles.js'))
let fail = 0; const check = (n, ok, d='') => { console.log(`${ok?'PASS':'FAIL'}  ${n}${d?' — '+d:''}`); if(!ok) fail++ }
const h = m.fundingHealth({ budget:10000, spent:8000, committed:1000, rosteredForecast:500,
  planStart:'2026-01-01', planEnd:'2026-12-31', now:new Date('2026-07-01') })
check('remaining after commitments', h.remainingAfterCommitted === 500)
check('critical at 5% remaining', h.level === 'critical', h.level)
check('threshold crossed 90', h.crossedThreshold === 90)
check('projected run-out set', !!h.projectedRunOut, h.projectedRunOut)
check('exhausted', m.fundingHealth({budget:100,spent:120}).level === 'exhausted')
check('unknown no budget', m.fundingHealth({budget:0}).level === 'unknown')
check('custom thresholds', m.fundingHealth({budget:100,spent:60,thresholds:[50]}).crossedThreshold === 50)
check('category guess SIL', m.guessCategory('Supported Independent Living agreement') === 'SIL')
check('category guess therapy', m.guessCategory('Occupational therapy sessions') === 'Therapy')
const hints = m.extractAgreementHints('Core supports $35,000 total, $70.00 per hour, 500 hours, 01/07/2026 to 30/06/2027 signed')
check('hints total/rate/units/dates', hints.total===35000 && hints.rate===70 && hints.units===500 && hints.startsOn==='2026-07-01' && hints.endsOn==='2027-06-30' && hints.signed)
check('unsigned alert', m.agreementAlerts({status:'sent',ends_on:'2027-01-01'}, new Date('2026-12-01')).includes('Not signed'))
const items=[{type:'shift_note',title:'n'},{type:'invoice',title:'i'},{type:'plan',title:'p'},{type:'agreement',title:'a',status:'signed'}]
check('bundle complete', m.bundleCompleteness(items,'Monthly participant pack').score===100)
check('bundle missing flagged', m.bundleCompleteness(items.slice(0,1),'Invoice pack').missing.length>0)
check('suggestions', m.suggestBundles(items.map(i=>({...i,date:new Date().toISOString().slice(0,10)}))).length>=3)
check('csv escape', m.toCsv([{a:'x,y'}]).includes('"x,y"'))
const zip = m.makeZip([{name:'a.txt',text:'hello'}]); const buf = Buffer.from(await zip.arrayBuffer())
check('zip magic + EOCD', buf.readUInt32LE(0)===0x04034b50 && buf.includes(Buffer.from([0x50,0x4b,0x05,0x06])))
check('categories include required', ['Core','Capacity Building','Capital','SIL','SDA','Support Coordination','Plan Management','Therapy','Transport','Respite','Employment','Other'].every(c=>m.AGREEMENT_CATEGORIES.includes(c)))
console.log(fail?`\n${fail} FAILURES`:'\nALL CHECKS PASSED'); process.exit(fail?1:0)
