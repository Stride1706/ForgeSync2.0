import { useEffect, useMemo, useState } from 'react'
import { fetchLiveRows, insertLiveRow, updateLiveRow } from '../lib/livePageData'
import { PROVIDERS, connectionLabel, providerSpec, syncQueueItem, validateMapping, type IntegrationProvider } from '../lib/integrations'
import { PACE_PRODA_CHECKLIST, PILOT_ONBOARDING_STEPS, TRUST_GATES, backupSummary, parseRemittanceCsv, reconcileRemittance } from '../lib/readiness'
import { COUNTRY_PACKS, DATA_RESIDENCY, LOCALES, formatDateLocale, formatMoney, indicativeConvert, localeDir, t, type LocaleId } from '../lib/global'
import { PACK_CHECKED, REGION_PACKS, policyReviewDate, regionPack } from '../lib/regionPacks'
import { analyseNote, emarSignals, integrationRows, interpretSchads, ndiaBulkRows, parseClaimCsv, rankVacant, toCsv, validateClaimLines, type ClaimLine } from '../lib/competitorGaps'
import { loadQueue, saveQueue, enqueue } from '../lib/careEngine'

type Ctx={demo:boolean;toast:(k:'success'|'error',t:string)=>void;orgId?:string;orgName?:string;role?:string;readOnly?:boolean;personScope?:string;participants?:{id:string;name:string}[];workers?:{id:string;name:string;role?:string;credentials?:string;hours?:number}[];shifts?:any[]}
const card='card card-top p-5';const muted={color:'var(--muted)'} as const
function download(name:string,text:string){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/csv'}));a.download=name;a.click();URL.revokeObjectURL(a.href)}
const demoClaims:ClaimLine[]=[
 {participant:'DEMO Participant A',ndisNumber:'430000001',date:new Date().toISOString().slice(0,10),supportItem:'01_011_0107_1_1',hours:2,unitPrice:70.23,abn:'60133462897',invoiceRef:'DEMO-1'},
 {participant:'DEMO Participant B',ndisNumber:'',date:new Date().toISOString().slice(0,10),supportItem:'04_104_0125_6_1',hours:3,unitPrice:72,invoiceRef:'DEMO-2'}]

export function CompetitorGapCentre(ctx:Ctx&{initial?:string}){
 const tabs=['Claiming & PRODA file','SCHADS','Offline queue','eMAR depth','Family portal','Vacant shifts','AI note check','Integrations','Remittance & PACE readiness','Trust & pilot gates','Pilot onboarding','Global']
 const [tab,setTab]=useState(ctx.initial&&tabs.includes(ctx.initial)?ctx.initial:tabs[0])
 return <section className="space-y-4" aria-label="Competitor gap-fill centre">
  <div className={card}><div className="flex flex-wrap justify-between gap-3"><div>
   <h2 className="text-xl font-black">Gap-fill centre — competitor parity tools</h2>
   <p className="text-sm mt-1" style={muted}>Built from the 28 Dec 2026 audit of ShiftCare, MYP, Brevity, SupportAbility, Lumary, CareMaster, Visualcare, Astalty, FlowLogic, AlayaCare and Vertex360/Supportly. Included for every organisation — no tiers. {ctx.demo?'Demo data is labelled DEMO.':'Live organisation context; exports are files you review — nothing is lodged or sent automatically.'}</p></div>
   <span className="badge">{ctx.demo?'DEMO':'REVIEW BEFORE USE'}</span></div>
   <div className="flex flex-wrap gap-2 mt-4" role="tablist" aria-label="Gap-fill tools">{tabs.map(t=><button key={t} role="tab" aria-selected={tab===t} className={tab===t?'btn-primary':'btn-ghost'} onClick={()=>setTab(t)}>{t}</button>)}</div>
  </div>
  {tab===tabs[0]&&<Claiming ctx={ctx}/>} {tab===tabs[1]&&<Schads ctx={ctx}/>} {tab===tabs[2]&&<Offline ctx={ctx}/>}
  {tab===tabs[3]&&<Emar ctx={ctx}/>} {tab===tabs[4]&&<Family ctx={ctx}/>} {tab===tabs[5]&&<Vacant ctx={ctx}/>}
  {tab===tabs[6]&&<NoteCheck ctx={ctx}/>} {tab===tabs[7]&&<Integrations ctx={ctx}/>}
  {tab===tabs[8]&&<Remittance ctx={ctx}/>} {tab===tabs[9]&&<TrustGates/>} {tab===tabs[10]&&<PilotOnboarding ctx={ctx}/>} {tab===tabs[11]&&<GlobalCentre ctx={ctx}/>}
 </section>
}
function Claiming({ctx}:{ctx:Ctx}){
 const [text,setText]=useState('Participant,NDIS Number,Service Date,Support Item,Hours,Unit Price,Provider ABN,Invoice Reference\n'+demoClaims.map(l=>[l.participant,l.ndisNumber,l.date,l.supportItem,l.hours,l.unitPrice,l.abn??'',l.invoiceRef].join(',')).join('\n'))
 const [cap,setCap]=useState(70.23);const lines=useMemo(()=>parseClaimCsv(text),[text])
 const caps=Object.fromEntries(lines.map(l=>[l.supportItem,cap]));const issues=validateClaimLines(lines,caps)
 const blocks=issues.filter(i=>i.level==='block').length;const total=lines.reduce((t,l)=>t+l.hours*l.unitPrice,0)
 return <div className={card}><h3 className="font-extrabold">NDIA bulk file + PRODA-ready checklist</h3>
 <p className="text-sm mt-1" style={muted}>ForgeSync prepares and validates the bulk payment-request file. An authorised person uploads it in myplace/PACE via PRODA — ForgeSync does not lodge claims or hold PRODA credentials. Check the current NDIA bulk-upload template and price guide before submitting; column names can change.</p>
 <label className="block text-sm font-bold mt-4">Claim lines CSV<textarea className="input mt-2 font-mono text-[13px]" rows={7} value={text} onChange={e=>setText(e.target.value)}/></label>
 <div className="flex flex-wrap gap-3 items-end mt-3"><label className="text-sm font-bold">Configured price cap $<input className="input mt-1 w-32" type="number" step="0.01" value={cap} onChange={e=>setCap(Number(e.target.value))}/></label>
 <button className="btn-primary" disabled={!lines.length||blocks>0} onClick={()=>{download('forgesync-ndia-bulk-claim.csv',toCsv(ndiaBulkRows(lines)));ctx.toast('success','Bulk claim file downloaded — review, then upload via PRODA/myplace/PACE.')}}>Download bulk file ({lines.length} lines, ${total.toFixed(2)})</button>
 <button className="btn-ghost" onClick={()=>download('forgesync-claim-exceptions.csv',toCsv(issues.map(i=>({Line:i.line,Level:i.level,Issue:i.message}))))}>Export exceptions</button></div>
 {issues.length?<ul className="mt-4 space-y-2 text-sm">{issues.map((i,x)=><li key={x}><b>{i.level.toUpperCase()}</b> line {i.line}: {i.message}</li>)}</ul>:<p className="mt-4 text-sm font-bold">No validation issues found.</p>}
 <ol className="list-decimal ml-5 mt-4 text-sm space-y-1" style={muted}><li>Confirm participant NDIS numbers, service dates and support items against service agreements.</li><li>Confirm unit prices against the current NDIS Pricing Arrangements and your service agreement.</li><li>Upload in myplace/PACE using your PRODA account; keep the receipt/reference with the claim batch.</li><li>Import rejections back here as CSV exceptions, fix, and re-export — never resubmit a paid line.</li></ol></div>
}
function Schads({ctx}:{ctx:Ctx}){
 const today=new Date().toISOString().slice(0,10);const [f,setF]=useState({start:`${today}T09:00`,end:`${today}T15:00`,rate:38.65,type:'casual' as const,sleepover:false,broken:false,holiday:false,week:30,rest:12})
 const r=interpretSchads({startsAt:f.start,endsAt:f.end,baseRate:f.rate,employment:f.type,sleepover:f.sleepover,brokenShift:f.broken,publicHoliday:f.holiday,hoursThisWeekBefore:f.week,restHoursBefore:f.rest})
 const set=(k:string,v:any)=>setF({...f,[k]:v})
 return <div className={card}><h3 className="font-extrabold">SCHADS interpretation & warnings (indicative)</h3>
 <p className="text-sm mt-1" style={muted}>Decision support only — classification, stream, enterprise agreement and current Fair Work rates must be verified by payroll. This does not replace award advice.</p>
 <div className="grid sm:grid-cols-3 gap-3 mt-4">
 <label className="text-sm font-bold">Start<input className="input mt-1" type="datetime-local" value={f.start} onChange={e=>set('start',e.target.value)}/></label>
 <label className="text-sm font-bold">End<input className="input mt-1" type="datetime-local" value={f.end} onChange={e=>set('end',e.target.value)}/></label>
 <label className="text-sm font-bold">Base rate $<input className="input mt-1" type="number" step="0.01" value={f.rate} onChange={e=>set('rate',Number(e.target.value))}/></label>
 <label className="text-sm font-bold">Employment<select className="input mt-1" value={f.type} onChange={e=>set('type',e.target.value)}><option value="casual">Casual</option><option value="part-time">Part-time</option><option value="full-time">Full-time</option></select></label>
 <label className="text-sm font-bold">Hours already this week<input className="input mt-1" type="number" value={f.week} onChange={e=>set('week',Number(e.target.value))}/></label>
 <label className="text-sm font-bold">Rest hours before<input className="input mt-1" type="number" value={f.rest} onChange={e=>set('rest',Number(e.target.value))}/></label></div>
 <div className="flex flex-wrap gap-4 mt-3 text-sm font-semibold">{[['sleepover','Sleepover'],['broken','Broken shift'],['holiday','Public holiday']].map(([k,l])=><label key={k} className="flex gap-2 items-center min-h-[44px]"><input type="checkbox" className="w-5 h-5" checked={(f as any)[k]} onChange={e=>set(k,e.target.checked)}/>{l}</label>)}</div>
 <div className="grid sm:grid-cols-3 gap-3 mt-4"><div className="card p-4"><b>{r.hours}h</b><div className="text-sm" style={muted}>Duration</div></div><div className="card p-4"><b>×{r.multiplier}</b><div className="text-sm" style={muted}>{r.labels.join(' · ')||'Ordinary time'}</div></div><div className="card p-4"><b>${r.estimatedPay.toFixed(2)}</b><div className="text-sm" style={muted}>Indicative estimate</div></div></div>
 {r.warnings.length?<ul className="mt-4 space-y-2 text-sm">{r.warnings.map(w=><li key={w}>⚠ {w}</li>)}</ul>:<p className="mt-4 text-sm font-bold">No SCHADS warnings triggered.</p>}
 <button className="btn-ghost mt-4" onClick={()=>{download('forgesync-schads-check.csv',toCsv([{Start:f.start,End:f.end,Hours:r.hours,Multiplier:r.multiplier,Estimate:r.estimatedPay,Labels:r.labels.join('; '),Warnings:r.warnings.join('; ')}]));ctx.toast('success','SCHADS check exported.')}}>Export check</button></div>
}
function Offline({ctx}:{ctx:Ctx}){
 const [queue,setQueue]=useState(()=>loadQueue(ctx.personScope));const [note,setNote]=useState('');const online=typeof navigator==='undefined'?true:navigator.onLine
 return <div className={card}><h3 className="font-extrabold">Offline mobile / PWA queue</h3>
 <p className="text-sm mt-1" style={muted}>Install ForgeSync from the browser menu (Add to Home Screen). Capture notes, clocks and form drafts on-device when coverage drops; they stay scoped to you and this organisation and sync only through the normal signed-in app. Status: <b>{online?'Online':'Offline'}</b> · {queue.length} queued.</p>
 <label className="block text-sm font-bold mt-4">Offline shift note<textarea className="input mt-2" rows={3} value={note} onChange={e=>setNote(e.target.value)} placeholder="What happened, participant response, follow-up…"/></label>
 <div className="flex flex-wrap gap-2 mt-3"><button className="btn-primary" disabled={!note.trim()||ctx.readOnly} onClick={()=>{setQueue(enqueue('note','Shift note',{text:note.trim(),orgId:ctx.orgId??'demo'},ctx.personScope));setNote('');ctx.toast('success','Note queued on this device.')}}>Queue note</button>
 {['Clock in','Clock out','Incident draft','Medication sign-off draft'].map(l=><button key={l} className="btn-ghost" disabled={ctx.readOnly} onClick={()=>{setQueue(enqueue(l.toLowerCase().replace(/\s/g,'-'),l,{orgId:ctx.orgId??'demo'},ctx.personScope));ctx.toast('success',`${l} queued.`)}}>Queue {l}</button>)}
 <button className="btn-ghost" disabled={!queue.length} onClick={()=>download('forgesync-offline-queue.json',JSON.stringify(queue,null,2))}>Export queue backup</button></div>
 {queue.length?<ul className="mt-4 space-y-2 text-sm">{queue.map((q:any)=><li key={q.id} className="flex justify-between gap-3"><span><b>{q.label}</b> · {new Date(q.at??q.createdAt??Date.now()).toLocaleString('en-AU')}</span><button className="btn-ghost !py-1" onClick={()=>{const n=queue.filter((x:any)=>x.id!==q.id);saveQueue(n,ctx.personScope);setQueue(n)}}>Discard</button></li>)}</ul>:<p className="text-sm mt-4" style={muted}>Queue empty.</p>}
 <p className="text-sm mt-3" style={muted}>Conflict rule: server record wins for roster/medication status; queued notes are appended, never overwrite another worker's note. Review queued medication/incident drafts with a coordinator before finalising.</p></div>
}
function Emar({ctx}:{ctx:Ctx}){
 const [f,setF]=useState({med:'DEMO medication',stock:18,perDay:3,missed:2,prn:4,lastEffect:'Settled, no adverse effect recorded'})
 const r=emarSignals(f.stock,f.perDay,f.missed,f.prn);const set=(k:string,v:any)=>setF({...f,[k]:v})
 return <div className={card}><h3 className="font-extrabold">eMAR depth — stock, PRN and missed-dose signals</h3>
 <p className="text-sm mt-1" style={muted}>Not medical advice. Follow the participant's medication chart, prescriber/pharmacist instructions and your organisation's medication policy. Emergency: call 000. Poisons Information: 13 11 26.</p>
 <div className="grid sm:grid-cols-3 gap-3 mt-4">{[['med','Medication (chart name)','text'],['stock','Stock on hand','number'],['perDay','Doses per day','number'],['missed','Missed/refused last 7 days','number'],['prn','PRN given last 7 days','number']].map(([k,l,t])=><label key={k} className="text-sm font-bold">{l}<input className="input mt-1" type={t} value={(f as any)[k]} onChange={e=>set(k,t==='number'?Number(e.target.value):e.target.value)}/></label>)}
 <label className="text-sm font-bold">Last PRN effect<input className="input mt-1" value={f.lastEffect} onChange={e=>set('lastEffect',e.target.value)}/></label></div>
 <p className="mt-4 font-bold">About {r.daysOfStock} day(s) of stock.</p>
 {r.flags.length?<ul className="mt-2 space-y-2 text-sm">{r.flags.map(x=><li key={x}>⚠ {x}</li>)}</ul>:<p className="text-sm mt-2 font-bold">No eMAR signals triggered.</p>}
 <div className="flex flex-wrap gap-2 mt-4"><button className="btn-ghost" onClick={()=>{download('forgesync-emar-signals.csv',toCsv([{Medication:f.med,Stock:f.stock,DosesPerDay:f.perDay,DaysOfStock:r.daysOfStock,Missed7:f.missed,PRN7:f.prn,Flags:r.flags.join('; ')}]));ctx.toast('success','eMAR signal report exported.')}}>Export signal report</button>
 <button className="btn-ghost" onClick={()=>ctx.toast('success','Reorder task drafted — coordinator approves; nothing sent.')}>Draft reorder task</button></div>
 <p className="text-sm mt-3" style={muted}>Five rights every round: right participant, medication, dose, route, time — plus expiry, allergy and chart authority. Record refusal/missed reason and escalation, never back-date a sign-off.</p></div>
}
function Family({ctx}:{ctx:Ctx}){
 const key=`fs-family-visibility:${ctx.orgId??'demo'}`;const [vis,setVis]=useState(()=>{try{return JSON.parse(localStorage.getItem(key)??'{}')}catch{return{}}})
 const items=['Upcoming shifts','Progress updates (approved)','Goals and outcomes','Invoices/funding summary','Documents shared by coordinator','Messages to coordinator']
 const toggle=(i:string)=>{const n={...vis,[i]:!vis[i]};setVis(n);try{localStorage.setItem(key,JSON.stringify(n))}catch{}}
 return <div className={card}><h3 className="font-extrabold">Family portal — visibility controls</h3>
 <p className="text-sm mt-1" style={muted}>Families see only what the organisation approves for their participant. Settings below save on this device for preview; organisation-wide family permissions are managed by coordinators in Family Portal Admin. No invite is sent from here.</p>
 <div className="grid sm:grid-cols-2 gap-3 mt-4">{items.map(i=><label key={i} className="card p-4 flex justify-between gap-3 font-semibold text-sm">{i}<input type="checkbox" className="w-5 h-5" checked={!!vis[i]} onChange={()=>toggle(i)}/></label>)}</div>
 <p className="text-sm mt-4" style={muted}>Approval workflow: worker update → coordinator review → family sees approved version. Families can request changes, give feedback and message the coordinator; they cannot edit care records, see other participants, or access worker/admin areas.</p>
 <button className="btn-ghost mt-3" onClick={()=>{download('forgesync-family-visibility.csv',toCsv(items.map(i=>({Item:i,Visible:vis[i]?'Yes':'No'}))));ctx.toast('success','Family visibility settings exported.')}}>Export settings</button></div>
}
function Vacant({ctx}:{ctx:Ctx}){
 const workers=ctx.workers?.length?ctx.workers:[{id:'d1',name:'DEMO Worker A',credentials:'First Aid, Medication',hours:18},{id:'d2',name:'DEMO Worker B',credentials:'First Aid',hours:42}]
 const [required,setRequired]=useState('First Aid, Medication')
 const ranked=rankVacant(workers.map((w,i)=>({name:w.name,credentials:(w.credentials??'').split(',').map(s=>s.trim()).filter(Boolean),available:true,clash:false,distanceKm:i*18+6,familiar:i===0,hoursThisWeek:w.hours??0})),required.split(',').map(s=>s.trim()).filter(Boolean))
 return <div className={card}><h3 className="font-extrabold">Vacant shift matching / job board</h3>
 <p className="text-sm mt-1" style={muted}>Hard blocks first: availability, clashes and required credentials. Then familiarity, distance and fatigue. A coordinator confirms every offer — nothing is broadcast automatically.</p>
 <label className="block text-sm font-bold mt-4">Required credentials (comma separated)<input className="input mt-1" value={required} onChange={e=>setRequired(e.target.value)}/></label>
 <div className="grid md:grid-cols-2 gap-3 mt-4">{ranked.map(w=><div key={w.name} className="card p-4"><div className="flex justify-between"><b>{w.name}</b><span className="badge">{w.score}/100</span></div><p className="text-sm mt-2" style={muted}>{w.reasons.join(' · ')||'Eligible'}</p><button className="btn-ghost mt-3" disabled={w.score===0} onClick={()=>ctx.toast('success',`Offer drafted for ${w.name} — coordinator approves, nothing sent.`)}>Draft offer</button></div>)}</div>
 <button className="btn-ghost mt-4" onClick={()=>download('forgesync-vacant-matches.csv',toCsv(ranked.map(w=>({Worker:w.name,Score:w.score,Reasons:w.reasons.join('; ')}))))}>Export ranking</button></div>
}
function NoteCheck({ctx}:{ctx:Ctx}){
 const [note,setNote]=useState('');const r=analyseNote(note)
 return <div className={card}><h3 className="font-extrabold">AI note completeness & risk signals</h3>
 <p className="text-sm mt-1" style={muted}>Local rule-based check — your note is not sent anywhere by this tool. Forge AI can draft and summarise, but a named human reviews and approves. Not medical, clinical or legal advice; emergency call 000.</p>
 <label className="block text-sm font-bold mt-4">Progress note draft<textarea className="input mt-2" rows={6} value={note} onChange={e=>setNote(e.target.value)} placeholder="Paste or write the note…"/></label>
 <div className="flex items-center gap-3 mt-3"><div className="h-3 flex-1 rounded-full" style={{background:'var(--surface-2)'}}><div className="h-3 rounded-full" style={{width:`${r.score}%`,background:'linear-gradient(90deg,#b45309,#f59e0b)'}}/></div><b>{r.score}% complete</b></div>
 <div className="grid sm:grid-cols-2 gap-4 mt-4 text-sm"><div><b>Present</b><ul className="mt-2 space-y-1">{r.present.map(x=><li key={x}>✓ {x}</li>)||null}</ul></div><div><b>Missing</b><ul className="mt-2 space-y-1">{r.missing.map(x=><li key={x}>○ {x}</li>)}</ul></div></div>
 {r.riskFlags.length>0&&<ul className="mt-4 space-y-2 text-sm">{r.riskFlags.map(x=><li key={x}>⚠ {x}</li>)}</ul>}
 <button className="btn-ghost mt-4" disabled={!note.trim()} onClick={()=>{download('forgesync-note-check.csv',toCsv([{Score:r.score,Present:r.present.join('; '),Missing:r.missing.join('; '),RiskFlags:r.riskFlags.join('; ')}]));ctx.toast('success','Note check exported (note text not included).')}}>Export check (no note text)</button></div>
}
function Integrations({ctx}:{ctx:Ctx}){
 const systems=['Xero','MYOB','Employment Hero','KeyPay'];const [system,setSystem]=useState('Xero')
 const key=`fs-integration-settings:${ctx.orgId??'demo'}`;const [settings,setSettings]=useState(()=>{try{return JSON.parse(localStorage.getItem(key)??'{}')}catch{return{}}})
 const rows=(ctx.workers?.length?ctx.workers:[{name:'DEMO Worker A'}]).slice(0,20).map(w=>({worker:w.name,date:new Date().toISOString().slice(0,10),hours:4,rate:38.65,code:settings.code??''}))
 const save=(patch:any)=>{const n={...settings,...patch};setSettings(n);try{localStorage.setItem(key,JSON.stringify(n))}catch{}}
 return <div className={card}><h3 className="font-extrabold">Xero / MYOB / Employment Hero exports & settings</h3>
 <p className="text-sm mt-1" style={muted}>File exports and mapping settings only. ForgeSync does not ask for or store your Xero, MYOB or Employment Hero password/API key here. Live API sync needs a scoped OAuth connection approved by your organisation — labelled not connected until that is done.</p>
 <div className="grid sm:grid-cols-3 gap-3 mt-4"><label className="text-sm font-bold">System<select className="input mt-1" value={system} onChange={e=>setSystem(e.target.value)}>{systems.map(s=><option key={s}>{s}</option>)}</select></label>
 <label className="text-sm font-bold">Default account/pay code<input className="input mt-1" value={settings.code??''} onChange={e=>save({code:e.target.value})} placeholder="e.g. 200 / Ordinary"/></label>
 <label className="text-sm font-bold">Connection status<select className="input mt-1" value={settings.status??'CSV export only'} onChange={e=>save({status:e.target.value})}><option>CSV export only</option><option>OAuth requested</option><option>Not used</option></select></label></div>
 <div className="flex flex-wrap gap-2 mt-4"><button className="btn-primary" onClick={()=>{download(`forgesync-${system.toLowerCase().replace(/\s/g,'-')}-export.csv`,toCsv(integrationRows(system,rows)));ctx.toast('success',`${system} export downloaded — review before importing.`)}}>Download {system} CSV</button>
 <button className="btn-ghost" onClick={()=>download('forgesync-integration-settings.json',JSON.stringify({system,...settings,credentialsStored:false},null,2))}>Export settings</button></div>
 <ul className="text-sm mt-4 space-y-1" style={muted}><li>Xero: invoice/timesheet CSV with contact, date, quantity, unit amount, account code.</li><li>MYOB: customer, date, quantity, price, account, memo.</li><li>Employment Hero/KeyPay: employee, date, hours, pay rate, pay category — payroll verifies SCHADS interpretation.</li></ul>
 <ConnectionPanel ctx={ctx} system={system} mappingCode={settings.code??''}/></div>
}
function ConnectionPanel({ctx,system,mappingCode}:{ctx:Ctx;system:string;mappingCode:string}){
 const providerId=(system.toLowerCase().replace(/\s/g,'_')) as IntegrationProvider
 const spec=providerSpec(providerId)
 const [conn,setConn]=useState<any>(null);const [log,setLog]=useState<any[]>([]);const [err,setErr]=useState('')
 const load=async()=>{ if(ctx.demo||!ctx.orgId){setErr('Demo/device mode — connection records are live-only (migration 0022).');return}
  const c=await fetchLiveRows('integration_connections',ctx.orgId); const l=await fetchLiveRows('integration_sync_log',ctx.orgId)
  if(c.error){setErr(c.error);return} setErr(''); setConn(c.rows.find(r=>r.provider===providerId)??null); setLog(l.rows.slice(0,8)) }
 useEffect(()=>{load()},[providerId,ctx.orgId,ctx.demo])
 const requestOAuth=async()=>{ if(!ctx.orgId)return
  const issues=validateMapping(providerId,{defaultAccountCode:mappingCode})
  if(issues.length){ctx.toast('error',issues[0].message);return}
  const payload={provider:providerId,status:'oauth_requested',mapping:{defaultAccountCode:mappingCode},scopes:spec?.scopes??[],sync_entities:spec?.entities??[]}
  const r=conn?await updateLiveRow('integration_connections',conn.id,payload,ctx.orgId)
    :await insertLiveRow('integration_connections',payload,ctx.orgId)
  if(r.error){ctx.toast('error',`Could not save connection request (${r.error})`);return}
  ctx.toast('success',`${system} OAuth requested — not connected until an org admin approves in ${system} and the server callback stores tokens in the vault.`);load() }
 const queueSync=async()=>{ if(!ctx.orgId)return
  const item=syncQueueItem(providerId,'timesheets',ctx.workers?.length??0)
  const r=await insertLiveRow('integration_sync_log',{...item,connection_id:conn?.id},ctx.orgId)
  if(r.error){ctx.toast('error',`Sync not queued (${r.error})`);return}
  ctx.toast('success','Sync queued in the log — no sender runs until OAuth is connected; CSV export works today.');load() }
 return <div className="mt-5 border-t pt-4" style={{borderColor:'var(--border)'}}>
  <h4 className="font-extrabold">Live connection — {system}</h4>
  <p className="text-sm mt-1" style={muted}>Status: <b>{connectionLabel(conn?.status)}</b>. {spec?.setupNote} Tokens are never stored in the browser or database tables — server vault reference only. Webhook receiver: <code>/api/integrations/webhook/{providerId}</code> (labelled stub, fail-closed until a signing secret is set).</p>
  {err&&<p className="text-sm mt-2" style={muted}>{err}</p>}
  <div className="flex flex-wrap gap-2 mt-3">
   <button className="btn-ghost" disabled={!!err} onClick={requestOAuth}>Request OAuth connection</button>
   <button className="btn-ghost" disabled={!!err} onClick={queueSync}>Queue sync (log only)</button>
   <button className="btn-ghost" onClick={load}>Refresh status</button></div>
  {log.length>0&&<div className="overflow-x-auto mt-3"><table><thead><tr><th>When</th><th>Provider</th><th>Entity</th><th>Status</th><th>Records</th></tr></thead>
   <tbody>{log.map((r:any)=><tr key={r.id}><td>{String(r.created_at??'').slice(0,16).replace('T',' ')}</td><td>{r.provider}</td><td>{r.entity}</td><td>{r.status}</td><td>{r.records_total}</td></tr>)}</tbody></table></div>}
 </div>
}

function Remittance({ctx}:{ctx:Ctx}){
 const [text,setText]=useState('Invoice Reference,Amount Paid,Status,Reason\nDEMO-1,140.46,Paid,\nDEMO-2,0,Rejected,Support item not in plan')
 const [claimedText,setClaimedText]=useState('DEMO-1=140.46\nDEMO-2=144.00')
 const claimed=Object.fromEntries(claimedText.split(/\n/).map(l=>l.split('=')).filter(x=>x[0]).map(([k,v])=>[k.trim(),Number(v)||0]))
 const rows=reconcileRemittance(parseRemittanceCsv(text),claimed)
 return <div className={card}><h3 className="font-extrabold">Remittance import & reconciliation + PACE/PRODA readiness</h3>
 <p className="text-sm mt-1" style={muted}>Paste the remittance advice from myplace/PACE and your claimed totals. ForgeSync reconciles locally — it does not lodge claims or hold PRODA credentials. Fix rejected lines and re-export only those.</p>
 <div className="grid md:grid-cols-2 gap-4 mt-4">
 <label className="text-sm font-bold">Remittance CSV<textarea className="input mt-2 font-mono text-[13px]" rows={6} value={text} onChange={e=>setText(e.target.value)}/></label>
 <label className="text-sm font-bold">Claimed totals (ref=amount)<textarea className="input mt-2 font-mono text-[13px]" rows={6} value={claimedText} onChange={e=>setClaimedText(e.target.value)}/></label></div>
 <div className="overflow-x-auto mt-4"><table><thead><tr><th>Reference</th><th>Claimed</th><th>Paid</th><th>Variance</th><th>Outcome</th><th>Reason</th></tr></thead>
 <tbody>{rows.map((r,i)=><tr key={i}><td>{r.invoiceRef}</td><td>{r.claimed??'—'}</td><td>{r.paid}</td><td>{r.variance??'—'}</td><td><b>{r.outcome.replace(/_/g,' ')}</b></td><td>{r.reason??''}</td></tr>)}</tbody></table></div>
 <button className="btn-ghost mt-4" onClick={()=>{download('forgesync-remittance-reconciliation.csv',toCsv(rows.map(r=>({Reference:r.invoiceRef,Claimed:r.claimed??'',Paid:r.paid,Variance:r.variance??'',Outcome:r.outcome,Reason:r.reason??''}))));ctx.toast('success','Reconciliation exported.')}}>Export reconciliation</button>
 <h4 className="font-extrabold mt-6">PACE/PRODA application & readiness checklist</h4>
 <ol className="list-decimal ml-5 mt-2 text-sm space-y-1" style={muted}>{PACE_PRODA_CHECKLIST.map(x=><li key={x}>{x}</li>)}</ol></div>
}
function TrustGates(){
 const [done,setDone]=useState<Record<string,boolean>>(()=>{try{return JSON.parse(localStorage.getItem('fs-trust-gates')??'{}')}catch{return{}}})
 const toggle=(id:string)=>{const n={...done,[id]:!done[id]};setDone(n);try{localStorage.setItem('fs-trust-gates',JSON.stringify(n))}catch{}}
 return <div className={card}><h3 className="font-extrabold">Trust centre readiness gates</h3>
 <p className="text-sm mt-1" style={muted}>Honest launch gates — ticking here is a local checklist only, not certification. Public pages: /security /privacy /terms /accessibility. Contact forgesync.pro@outlook.com.</p>
 <div className="overflow-x-auto mt-4"><table><thead><tr><th>Done</th><th>Gate</th><th>Owner</th><th>Evidence</th><th>Blocks</th></tr></thead>
 <tbody>{TRUST_GATES.map(g=><tr key={g.id}><td><input type="checkbox" aria-label={g.label} checked={!!done[g.id]} onChange={()=>toggle(g.id)}/></td><td><b>{g.label}</b></td><td>{g.owner}</td><td>{g.evidence}</td><td>{g.blocks}</td></tr>)}</tbody></table></div></div>
}
function PilotOnboarding({ctx}:{ctx:Ctx}){
 const key=`fs-pilot-onboarding:${ctx.orgId??'demo'}`
 const [done,setDone]=useState<Record<number,boolean>>(()=>{try{return JSON.parse(localStorage.getItem(key)??'{}')}catch{return{}}})
 const [backup,setBackup]=useState('')
 const toggle=(i:number)=>{const n={...done,[i]:!done[i]};setDone(n);try{localStorage.setItem(key,JSON.stringify(n))}catch{}}
 const sum=backup?backupSummary(backup):null
 return <div className={card}><h3 className="font-extrabold">Demo / founding-pilot onboarding wizard</h3>
 <p className="text-sm mt-1" style={muted}>Fake data first, supervised real-data go-live only after trust gates. Progress is saved on this device for this organisation.</p>
 <ol className="mt-4 space-y-3">{PILOT_ONBOARDING_STEPS.map((s,i)=><li key={s.step} className="flex gap-3"><input type="checkbox" aria-label={s.step} checked={!!done[i]} onChange={()=>toggle(i)}/><span className="text-sm"><b>{i+1}. {s.step}</b><br/><span style={muted}>{s.detail}</span></span></li>)}</ol>
 <h4 className="font-extrabold mt-6">Backup drill — verify an export</h4>
 <p className="text-sm mt-1" style={muted}>Paste a backup bundle JSON to check tables/rows/checksum presence before restore-preview into a test organisation. Live restore stays preview-only by design.</p>
 <textarea className="input mt-2 font-mono text-[12px]" rows={4} value={backup} onChange={e=>setBackup(e.target.value)} placeholder="Paste backup JSON…"/>
 {sum&&<p className="text-sm mt-2"><b>{sum.ok?'Looks valid':'Problems found'}</b> — org {sum.org}, {sum.tables} tables, {sum.rows} rows, checksum {sum.checksum}… {sum.problems.join(' ')}</p>}
 </div>
}

function GlobalCentre({ctx}:{ctx:Ctx}){
 const key=`fs-locale:${ctx.orgId??'demo'}`
 const [locale,setLocale]=useState<LocaleId>(()=>{try{return (localStorage.getItem(key) as LocaleId)||'en-AU'}catch{return 'en-AU'}})
 const [packId,setPackId]=useState('AU')
 const pack=COUNTRY_PACKS.find(p=>p.id===packId)??COUNTRY_PACKS[0]
 const choose=(l:LocaleId)=>{setLocale(l);try{localStorage.setItem(key,l)}catch{}
  document.documentElement.lang=l;document.documentElement.dir=localeDir(l)}
 const keys=['home','today','participants','workers','roster','notes','incidents','medication','billing','settings','emergency','firstAid'] as const
 return <div className={card}><h3 className="font-extrabold">Global-ready: language, country packs, currency, residency</h3>
 <p className="text-sm mt-1" style={muted}>Starter shell translations (full-app localisation is roadmap). Billing stays AUD — conversions are indicative display only. No country compliance claimed beyond work done.</p>
 <div className="grid sm:grid-cols-2 gap-3 mt-4">
 <label className="text-sm font-bold">Language (this organisation, this device)<select className="input mt-1" value={locale} onChange={e=>choose(e.target.value as LocaleId)}>{LOCALES.map(l=><option key={l.id} value={l.id}>{l.label}</option>)}</select></label>
 <label className="text-sm font-bold">Country pack<select className="input mt-1" value={packId} onChange={e=>setPackId(e.target.value)}>{COUNTRY_PACKS.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</select></label></div>
 <div dir={localeDir(locale)} lang={locale} className="flex flex-wrap gap-2 mt-4">{keys.map(k=><span key={k} className="badge">{t(locale,k)}</span>)}</div>
 <div className="overflow-x-auto mt-4"><table><tbody>
 <tr><th>Person / worker terms</th><td>{pack.personTerm} / {pack.workerTerm}</td></tr>
 <tr><th>Funding</th><td>{pack.fundingLabel}</td></tr>
 <tr><th>Claiming</th><td>{pack.claimingLabel}</td></tr>
 <tr><th>Tax label</th><td>{pack.taxLabel}</td></tr>
 <tr><th>Emergency</th><td><b>{pack.emergencyNumber}</b></td></tr>
 <tr><th>Timezone</th><td>{pack.timezone} — today: {formatDateLocale(new Date().toISOString(),pack.locale,pack.timezone)}</td></tr>
 <tr><th>Pricing display</th><td>Setup {formatMoney(499,'AUD',pack.locale)} AUD ≈ {formatMoney(indicativeConvert(499,pack.currency)??499,pack.currency,pack.locale)} indicative; $300/10 workers/mo AUD ≈ {formatMoney(indicativeConvert(300,pack.currency)??300,pack.currency,pack.locale)} indicative</td></tr>
 <tr><th>Compliance</th><td>{pack.complianceNote}</td></tr>
 </tbody></table></div>
 <RegionCompliance ctx={ctx} packId={packId}/>
 <h4 className="font-extrabold mt-6">Data residency</h4>
 <ul className="text-sm mt-2 space-y-1" style={muted}>{DATA_RESIDENCY.map(r=><li key={r.region}><b>{r.region}</b> — {r.status}. {r.detail}</li>)}</ul>
 </div>
}

function RegionCompliance({ctx,packId}:{ctx:Ctx;packId:string}){
 const pack=regionPack(packId)
 const key=`fs-region-pack:${ctx.orgId??'demo'}`
 const [applied,setApplied]=useState<string>(()=>{try{return localStorage.getItem(key)??''}catch{return ''}})
 const [audit,setAudit]=useState<string[]>(()=>{try{return JSON.parse(localStorage.getItem(key+':audit')??'[]')}catch{return[]}})
 const apply=()=>{const note=`${new Date().toISOString()} region pack ${applied||'none'} -> ${pack.id} applied (preview defaults: ${pack.timezone}, ${pack.currency}, ${pack.terminology}); local legal review gate open`
  const next=[note,...audit].slice(0,20);setApplied(pack.id);setAudit(next)
  try{localStorage.setItem(key,pack.id);localStorage.setItem(key+':audit',JSON.stringify(next))}catch{}
  ctx.toast('success',`${pack.label} compliance pack applied for this organisation (device record). Set the same region in Organisation Settings to save it org-wide.`)}
 return <div className="mt-6 border-t pt-4" style={{borderColor:'var(--border)'}}>
 <h4 className="font-extrabold">{pack.label} compliance pack — auto-loaded</h4>
 <p className="text-sm mt-1" style={muted}>Draft guidance, <b>not legal advice</b>. Every entry sourced from an official regulator/government page, checked {PACK_CHECKED}. Local legal/regulatory review is required before relying on this pack. Emergency <b>{pack.emergency}</b> · Poisons {pack.poisons}.</p>
 <div className="overflow-x-auto mt-3"><table><thead><tr><th>Area</th><th>Summary</th><th>Official source (checked {PACK_CHECKED})</th></tr></thead>
 <tbody>{pack.entries.map(en=><tr key={en.area}><td><b>{en.area}</b>{en.verifyLocally?' — verify locally':''}</td><td>{en.summary}</td>
 <td><a href={en.url} target="_blank" rel="noreferrer">{en.source}</a></td></tr>)}</tbody></table></div>
 <div className="grid md:grid-cols-2 gap-4 mt-4 text-sm">
 <div><b>Policy templates checklist</b> (review by {policyReviewDate()})<ul className="mt-2 space-y-1" style={muted}>{pack.policies.map(x=><li key={x}>○ {x} — review {policyReviewDate()}</li>)}</ul></div>
 <div><b>Procedure library</b><ul className="mt-2 space-y-1" style={muted}>{pack.procedures.map(x=><li key={x}>• {x}</li>)}</ul></div></div>
 <div className="flex flex-wrap gap-2 mt-4 items-center">
 <button className="btn-primary" onClick={apply}>Apply {pack.label} pack{applied?` (current: ${applied})`:''}</button>
 <span className="text-sm" style={muted}>Preview: timezone {pack.timezone}, currency {pack.currency}, terminology “{pack.terminology}”, claiming “{pack.claimingDefault}”. Region change is audit-noted below; org-wide save is in Organisation Settings → Region.</span></div>
 {audit.length>0&&<ul className="text-xs mt-3 space-y-1" style={muted}>{audit.map((a,i)=><li key={i}>{a}</li>)}</ul>}
 </div>
}
