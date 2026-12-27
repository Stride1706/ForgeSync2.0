// Competitor gap-fill logic (2026-12-28). Pure, testable helpers.
// Honesty rules: NDIA/PRODA submission is NOT performed here (bulk file only,
// uploaded by an authorised person in myplace/PACE/PRODA); SCHADS output is
// indicative interpretation requiring payroll verification; AI note checks are
// local rule-based signals, never clinical decisions; integration exports are
// files/settings only — no credentials are collected or stored.
export type ClaimLine={participant:string;ndisNumber?:string;date:string;supportItem:string;hours:number;unitPrice:number;claimType?:string;abn?:string;invoiceRef?:string}
export type ClaimIssue={line:number;level:'block'|'warn';message:string}
export function validateClaimLines(lines:ClaimLine[],caps:Record<string,number>={}):ClaimIssue[]{
 const seen=new Map<string,number>();const out:ClaimIssue[]=[]
 lines.forEach((l,i)=>{
  const n=i+1
  if(!l.participant.trim())out.push({line:n,level:'block',message:'Participant name missing'})
  if(!/^\d{9}$/.test((l.ndisNumber??'').replace(/\s/g,'')))out.push({line:n,level:'warn',message:'NDIS number missing or not 9 digits — required for bulk upload'})
  if(!/^\d{4}-\d{2}-\d{2}$/.test(l.date)||Number.isNaN(Date.parse(l.date)))out.push({line:n,level:'block',message:'Service date must be YYYY-MM-DD'})
  else if(Date.parse(l.date)>Date.now()+864e5)out.push({line:n,level:'block',message:'Service date is in the future'})
  if(!/^\d{2}_\d{3}_\d{4}_\d_\d$/.test(l.supportItem.trim()))out.push({line:n,level:'warn',message:'Support item format looks unusual (expected NN_NNN_NNNN_N_N)'})
  if(!(l.hours>0)||l.hours>24)out.push({line:n,level:'block',message:'Hours must be >0 and ≤24 per line'})
  if(!(l.unitPrice>0))out.push({line:n,level:'block',message:'Unit price must be >0'})
  const cap=caps[l.supportItem.trim()]
  if(cap&&l.unitPrice>cap+0.001)out.push({line:n,level:'block',message:`Unit price $${l.unitPrice.toFixed(2)} exceeds configured cap $${cap.toFixed(2)}`})
  if(l.abn&&!/^\d{11}$/.test(l.abn.replace(/\s/g,'')))out.push({line:n,level:'warn',message:'Provider ABN should be 11 digits'})
  const key=[l.participant,l.date,l.supportItem,l.hours].join('|').toLowerCase()
  if(seen.has(key))out.push({line:n,level:'block',message:`Possible duplicate of line ${seen.get(key)}`});else seen.set(key,n)
 })
 return out
}
export function ndiaBulkRows(lines:ClaimLine[]){
 return lines.map(l=>({Participant:l.participant,'NDIS Number':l.ndisNumber??'','Service Date':l.date,'Support Item':l.supportItem,Hours:l.hours.toFixed(2),'Unit Price':l.unitPrice.toFixed(2),Total:(l.hours*l.unitPrice).toFixed(2),'Claim Type':l.claimType??'Standard','Provider ABN':l.abn??'','Invoice Reference':l.invoiceRef??''}))
}
export function parseClaimCsv(text:string):ClaimLine[]{
 const rows=text.trim().split(/\r?\n/).filter(Boolean);if(rows.length<2)return[]
 const head=rows[0].split(',').map(h=>h.trim().toLowerCase())
 const get=(c:string[],names:string[])=>{const i=head.findIndex(h=>names.includes(h));return i>=0?(c[i]??'').trim():''}
 return rows.slice(1).map(r=>{const c=r.split(',');return{participant:get(c,['participant','participant name']),ndisNumber:get(c,['ndis number','ndis']),date:get(c,['service date','date']),supportItem:get(c,['support item','support item number','code']),hours:Number(get(c,['hours','quantity']))||0,unitPrice:Number(get(c,['unit price','price','rate']))||0,abn:get(c,['provider abn','abn']),invoiceRef:get(c,['invoice reference','invoice'])}})
}
export type SchadsInput={startsAt:string;endsAt:string;baseRate:number;employment:'casual'|'part-time'|'full-time';sleepover?:boolean;brokenShift?:boolean;publicHoliday?:boolean;hoursThisWeekBefore?:number;restHoursBefore?:number}
export function interpretSchads(s:SchadsInput){
 const start=new Date(s.startsAt),end=new Date(s.endsAt);const hours=Math.max(0,(end.getTime()-start.getTime())/36e5)
 const warnings:string[]=[];let multiplier=1;const labels:string[]=[]
 const day=start.getDay(),hour=start.getHours()
 if(s.employment==='casual'){multiplier*=1.25;labels.push('Casual loading 25% (indicative)')}
 if(s.publicHoliday){multiplier*=2.5/(s.employment==='casual'?1.25:1);labels.push('Public holiday penalty — verify stream/level')}
 else if(day===0){multiplier*=1.75/(s.employment==='casual'?1.25:1);labels.push('Sunday penalty (indicative)')}
 else if(day===6){multiplier*=1.5/(s.employment==='casual'?1.25:1);labels.push('Saturday penalty (indicative)')}
 else if(hour>=20||hour<6){multiplier*=1.15;labels.push('Evening/night loading (indicative)')}
 if(hours>10)warnings.push('Shift over 10 hours — check overtime, breaks and fatigue rules')
 if((s.hoursThisWeekBefore??0)+hours>38)warnings.push('Week exceeds 38 hours — overtime may apply')
 if(s.restHoursBefore!==undefined&&s.restHoursBefore<10)warnings.push('Less than 10 hours rest before shift — SCHADS rest-break risk')
 if(s.brokenShift)warnings.push('Broken shift — allowance and minimum engagement rules may apply')
 if(s.sleepover)warnings.push('Sleepover — allowance, disturbance and active-hours rules apply; record disturbances separately')
 if(hours>0&&hours<2)warnings.push('Under 2 hours — minimum engagement may apply')
 return{hours:Math.round(hours*100)/100,multiplier:Math.round(multiplier*1000)/1000,estimatedPay:Math.round(hours*s.baseRate*multiplier*100)/100,labels,warnings}
}
export type NoteSignals={score:number;present:string[];missing:string[];riskFlags:string[]}
export function analyseNote(text:string):NoteSignals{
 const t=text.toLowerCase();const checks:[string,RegExp][]=[
  ['What support was provided',/support|assist|helped|provided|attended/],['Participant response/choice',/chose|choice|responded|enjoyed|declined|preferred/],
  ['Goal/outcome link',/goal|outcome|progress|independence|skill/],['Health/safety observation',/safe|health|pain|fall|incident|risk|well/],
  ['Times/duration',/\d{1,2}(:\d{2})?\s?(am|pm)|\d+\s?(min|hour)/],['Follow-up/next step',/follow|next|handover|monitor|review|book/]]
 const present=checks.filter(([,r])=>r.test(t)).map(([n])=>n);const missing=checks.filter(([,r])=>!r.test(t)).map(([n])=>n)
 const riskFlags:string[]=[]
 if(/fall|fell|injur|hospital|ambulance|000/.test(t))riskFlags.push('Possible incident — ensure incident report and notifications completed')
 if(/refused|missed|not given|medication error/.test(t))riskFlags.push('Medication refusal/missed dose mentioned — follow medication policy')
 if(/bruis|mark|abuse|neglect|unsafe|scared/.test(t))riskFlags.push('Safeguarding signal — escalate per policy, human review required')
 if(text.trim().length<80)riskFlags.push('Very short note — completeness risk for audit/claim evidence')
 return{score:Math.round(present.length/checks.length*100),present,missing,riskFlags}
}
export type VacantCandidate={name:string;credentials:string[];available:boolean;clash:boolean;distanceKm?:number;familiar:boolean;hoursThisWeek:number}
export function rankVacant(cands:VacantCandidate[],required:string[]){
 return cands.map(c=>{const missing=required.filter(r=>!c.credentials.map(x=>x.toLowerCase()).includes(r.toLowerCase()))
  let score=50;const reasons:string[]=[]
  if(!c.available){score=0;reasons.push('Not available')} if(c.clash){score=0;reasons.push('Shift clash — blocked')}
  if(missing.length){score=0;reasons.push(`Missing credential: ${missing.join(', ')}`)}
  if(score>0){if(c.familiar){score+=20;reasons.push('Knows participant')} if((c.distanceKm??99)<=10){score+=15;reasons.push('Close by')} else if((c.distanceKm??99)>40){score-=15;reasons.push('Long travel')}
   if(c.hoursThisWeek>38){score-=25;reasons.push('Fatigue/overtime risk')} else if(c.hoursThisWeek<20){score+=10;reasons.push('Capacity this week')}}
  return{...c,score:Math.max(0,Math.min(100,score)),reasons}}).sort((a,b)=>b.score-a.score)
}
export function emarSignals(stock:number,dosesPerDay:number,missedLast7:number,prnLast7:number){
 const days=dosesPerDay>0?Math.floor(stock/dosesPerDay):999;const flags:string[]=[]
 if(days<=7)flags.push(`Low stock: about ${days} day(s) left — reorder now`)
 if(missedLast7>=2)flags.push(`${missedLast7} missed/refused doses in 7 days — review with prescriber/pharmacist per policy`)
 if(prnLast7>=4)flags.push(`${prnLast7} PRN administrations in 7 days — check PRN protocol and effect recording`)
 return{daysOfStock:days,flags}
}
export function integrationRows(system:string,rows:{worker:string;date:string;hours:number;rate:number;code?:string}[]){
 return rows.map(r=>system==='Xero'?{ContactName:r.worker,InvoiceDate:r.date,Quantity:r.hours,UnitAmount:r.rate,AccountCode:r.code??'200',Description:'Care support — ForgeSync export'}
 :system==='MYOB'?{Customer:r.worker,Date:r.date,Quantity:r.hours,Price:r.rate,Account:r.code??'4-1000',Memo:'Care support — ForgeSync export'}
 :system==='Employment Hero'?{Employee:r.worker,Date:r.date,Hours:r.hours,PayRate:r.rate,PayCategory:r.code??'Ordinary',Source:'ForgeSync timesheet export'}
 :{Worker:r.worker,Date:r.date,Hours:r.hours,Rate:r.rate,Code:r.code??'',Source:'ForgeSync export'})
}
export function csvEscape(v:unknown){const s=String(v??'');return /[",\n]/.test(s)?`"${s.replace(/"/g,'""')}"`:s}
export function toCsv(rows:Record<string,unknown>[]){if(!rows.length)return'';const h=Object.keys(rows[0]);return[h.join(','),...rows.map(r=>h.map(k=>csvEscape(r[k])).join(','))].join('\n')}
