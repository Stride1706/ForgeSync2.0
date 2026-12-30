// Service agreements by category, funding run-out warnings, record bundles.
// Pure helpers (unit-tested in scripts/test-agreements-funding-bundles.mjs).
export const AGREEMENT_CATEGORIES = [
  'Core','Capacity Building','Capital','SIL','SDA','Support Coordination',
  'Plan Management','Therapy','Transport','Respite','Employment','Other',
] as const
export type AgreementCategory = typeof AGREEMENT_CATEGORIES[number] | string
export const DEFAULT_THRESHOLDS = [90,75,50,25,10]

export interface FundingInput {
  budget: number; spent?: number; committed?: number; rosteredForecast?: number
  planStart?: string | null; planEnd?: string | null; now?: Date
  thresholds?: number[]; recentSpend?: number; recentDays?: number
}
export interface FundingHealth {
  budget:number; spent:number; committed:number; rostered:number; used:number
  remaining:number; remainingAfterCommitted:number; usedPct:number; remainingPct:number
  daysElapsed:number|null; daysRemaining:number|null; burnPerDay:number
  projectedRunOut:string|null; runOutBeforePlanEnd:boolean
  level:'ok'|'watch'|'warning'|'critical'|'exhausted'|'unknown'
  crossedThreshold:number|null; nextThreshold:number|null; message:string
}
const DAY=86400000
const d=(s?:string|null)=>{ if(!s) return null; const t=new Date(s.length<=10?s+'T00:00:00':s); return isNaN(t.getTime())?null:t }
export function fundingHealth(i:FundingInput):FundingHealth{
  const now=i.now??new Date(); const budget=Math.max(0,i.budget||0)
  const spent=Math.max(0,i.spent||0), committed=Math.max(0,i.committed||0), rostered=Math.max(0,i.rosteredForecast||0)
  const used=spent+committed+rostered
  const remaining=budget-spent, remainingAfterCommitted=budget-used
  const usedPct=budget?used/budget*100:0, remainingPct=budget?Math.max(0,remainingAfterCommitted)/budget*100:0
  const start=d(i.planStart), end=d(i.planEnd)
  const daysElapsed=start?Math.max(0,Math.floor((now.getTime()-start.getTime())/DAY)):null
  const daysRemaining=end?Math.ceil((end.getTime()-now.getTime())/DAY):null
  let burn=0
  if(i.recentSpend&&i.recentDays) burn=i.recentSpend/i.recentDays
  else if(daysElapsed&&daysElapsed>0&&spent>0) burn=spent/daysElapsed
  else if(start&&end&&budget>0){ const total=(end.getTime()-start.getTime())/DAY; if(total>0) burn=budget/total }
  let projectedRunOut:string|null=null
  if(budget>0&&remainingAfterCommitted<=0) projectedRunOut=now.toISOString().slice(0,10)
  else if(burn>0&&remainingAfterCommitted>0) projectedRunOut=new Date(now.getTime()+remainingAfterCommitted/burn*DAY).toISOString().slice(0,10)
  const runOutBeforePlanEnd=!!(projectedRunOut&&end&&new Date(projectedRunOut)<end)
  const thresholds=[...(i.thresholds?.length?i.thresholds:DEFAULT_THRESHOLDS)].sort((a,b)=>b-a)
  const crossed=thresholds.filter(t=>usedPct>=t)
  const crossedThreshold=crossed.length?Math.max(...crossed):null
  const nextThreshold=thresholds.find(t=>usedPct<t)??null
  let level:FundingHealth['level']='ok'
  if(!budget) level='unknown'
  else if(remainingAfterCommitted<=0) level='exhausted'
  else if(remainingPct<=10||(runOutBeforePlanEnd&&daysRemaining!==null&&daysRemaining<=30)) level='critical'
  else if(remainingPct<=25||runOutBeforePlanEnd) level='warning'
  else if(remainingPct<=50) level='watch'
  const message=!budget?'No budget loaded — add the plan/agreement total to enable warnings.'
    :level==='exhausted'?'Funding exhausted on spent + committed + rostered forecast.'
    :projectedRunOut?`Projected run-out ${projectedRunOut}${runOutBeforePlanEnd?' — before plan end':''}. ${remainingPct.toFixed(0)}% remains after commitments.`
    :`${remainingPct.toFixed(0)}% remains after commitments.`
  return {budget,spent,committed,rostered,used,remaining,remainingAfterCommitted,usedPct,remainingPct,
    daysElapsed,daysRemaining,burnPerDay:burn,projectedRunOut,runOutBeforePlanEnd,level,
    crossedThreshold,nextThreshold,message}
}
export function agreementAlerts(a:{status?:string;ends_on?:string|null;signed_at?:string|null;archived_at?:string|null},now=new Date()):string[]{
  const out:string[]=[]; if(a.archived_at||a.status==='ended') return out
  if(a.status!=='signed'&&!a.signed_at) out.push('Not signed')
  const end=d(a.ends_on)
  if(end){ const days=Math.ceil((end.getTime()-now.getTime())/DAY)
    if(days<0) out.push(`Expired ${Math.abs(days)}d ago`)
    else if(days<=30) out.push(`Expires in ${days}d`)
    else if(days<=60) out.push(`Expires in ${days}d (renewal window)`) }
  else out.push('No end date')
  return out
}
export function guessCategory(text:string):string{
  const t=text.toLowerCase()
  const rules:[string,RegExp][]=[
    ['SIL',/\bsil\b|supported independent/],['SDA',/\bsda\b|specialist disability accommodation/],
    ['Support Coordination',/support coordination|coordinator/],['Plan Management',/plan management|plan manager/],
    ['Therapy',/therapy|therapist|occupational|physio|speech|psycholog/],
    ['Transport',/transport|travel|kilometre| km\b/],['Respite',/respite|short.?term accommodation|\bsta\b/],
    ['Employment',/employment|job|workplace|des\b/],['Capital',/capital|assistive technology|equipment|home modification/],
    ['Capacity Building',/capacity building|improved daily|improved relationships|health and wellbeing/],
    ['Core',/core|daily living|social and community|assistance with/],
  ]
  return rules.find(([,r])=>r.test(t))?.[0]??'Other'
}
export function extractAgreementHints(text:string){
  const money=[...text.matchAll(/\$\s?([\d,]+(?:\.\d{2})?)/g)].map(m=>Number(m[1].replace(/,/g,''))).filter(n=>n>0)
  const dates=[...text.matchAll(/\b(20\d{2}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/20\d{2})\b/g)].map(m=>{
    if(m[1].includes('/')){const [dd,mm,yy]=m[1].split('/');return `${yy}-${mm.padStart(2,'0')}-${dd.padStart(2,'0')}`} return m[1]})
  const hours=text.match(/([\d,.]+)\s*(hours?|hrs?|units?)\b/i)
  const rate=text.match(/\$\s?([\d,.]+)\s*(?:\/|per)\s*(hour|hr|unit|day|week|km)/i)
  return { category:guessCategory(text), total:money.length?Math.max(...money):undefined,
    rate:rate?Number(rate[1].replace(/,/g,'')):undefined, unit:rate?rate[2].toLowerCase():undefined,
    units:hours?Number(hours[1].replace(/,/g,'')):undefined,
    startsOn:dates[0], endsOn:dates.length>1?dates[dates.length-1]:undefined,
    signed:/signed|signature|executed/i.test(text) }
}
export type BundleItemType='shift_note'|'invoice'|'plan'|'agreement'|'incident'|'form'|'document'|'claim'|'other'
export interface BundleItemLike{type:string;title:string;participantId?:string|null;category?:string|null;date?:string|null;status?:string|null}
export function bundleCompleteness(items:BundleItemLike[],kind:string){
  const has=(t:string)=>items.some(i=>i.type===t)
  const checks:{label:string;ok:boolean}[]=[]
  const add=(label:string,ok:boolean)=>checks.push({label,ok})
  add('At least one item',items.length>0)
  if(/monthly|invoice|audit|plan review/i.test(kind)){
    add('Shift notes included',has('shift_note'))
    add('Invoice/claim included',has('invoice')||has('claim'))
    add('Plan included',has('plan'))
    add('Signed agreement included',items.some(i=>i.type==='agreement'&&/signed|active/i.test(i.status??'')))
  }
  if(/audit/i.test(kind)) add('Incidents reviewed/included or none in range',has('incident')||items.length>0)
  const missing=checks.filter(c=>!c.ok).map(c=>c.label)
  return {checks,missing,score:checks.length?Math.round(checks.filter(c=>c.ok).length/checks.length*100):100}
}
export function suggestBundles(items:BundleItemLike[],now=new Date()){
  const month=now.toISOString().slice(0,7)
  const inMonth=items.filter(i=>(i.date??'').startsWith(month))
  const types=(arr:BundleItemLike[])=>[...new Set(arr.map(i=>i.type))]
  return [
    {kind:'Monthly participant pack',name:`Monthly pack ${month}`,items:inMonth,types:types(inMonth)},
    {kind:'Invoice pack',name:`Invoice pack ${month}`,items:items.filter(i=>['invoice','claim','shift_note'].includes(i.type)),types:['invoice','shift_note']},
    {kind:'Audit pack',name:'Audit pack',items:items.filter(i=>['agreement','plan','incident','form','document'].includes(i.type)),types:['agreement','plan','incident']},
    {kind:'Plan review pack',name:'Plan review pack',items:items.filter(i=>['plan','agreement','shift_note','invoice'].includes(i.type)),types:['plan','agreement','shift_note']},
  ].filter(s=>s.items.length>0)
}
export function csvEscape(v:unknown){const s=String(v??'');return /[",\n]/.test(s)?`"${s.replace(/"/g,'""')}"`:s}
export function toCsv(rows:Record<string,unknown>[]){
  if(!rows.length) return ''
  const keys=Object.keys(rows[0]); return [keys.join(','),...rows.map(r=>keys.map(k=>csvEscape(r[k])).join(','))].join('\n')
}
// Minimal stored (no compression) ZIP writer — bundle manifest + text extracts.
const CRC_TABLE=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})()
function crc32(bytes:Uint8Array){let c=0xffffffff;for(const b of bytes)c=CRC_TABLE[(c^b)&0xff]^(c>>>8);return (c^0xffffffff)>>>0}
export function makeZip(files:{name:string;text:string}[]):Blob{
  const enc=new TextEncoder(); const chunks:BlobPart[]=[]; const central:BlobPart[]=[]; let offset=0
  for(const f of files){
    const name=enc.encode(f.name.replace(/[^\w.\- /]/g,'_')); const data=enc.encode(f.text); const crc=crc32(data)
    const h=new DataView(new ArrayBuffer(30))
    h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(8,0,true)
    h.setUint32(14,crc,true);h.setUint32(18,data.length,true);h.setUint32(22,data.length,true);h.setUint16(26,name.length,true)
    chunks.push(h.buffer,name as BlobPart,data as BlobPart)
    const c=new DataView(new ArrayBuffer(46))
    c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true)
    c.setUint32(16,crc,true);c.setUint32(20,data.length,true);c.setUint32(24,data.length,true)
    c.setUint16(28,name.length,true);c.setUint32(42,offset,true)
    central.push(c.buffer,name as BlobPart)
    offset+=30+name.length+data.length
  }
  const centralSize=central.reduce((n,p)=>n+(p instanceof ArrayBuffer?p.byteLength:(p as Uint8Array).length),0)
  const end=new DataView(new ArrayBuffer(22))
  end.setUint32(0,0x06054b50,true);end.setUint16(8,files.length,true);end.setUint16(10,files.length,true)
  end.setUint32(12,centralSize,true);end.setUint32(16,offset,true)
  return new Blob([...chunks,...central,end.buffer],{type:'application/zip'})
}
