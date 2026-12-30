import { useEffect, useMemo, useState } from 'react'
import { fetchLiveRows, insertLiveRow, updateLiveRow, deleteLiveRow } from '../lib/livePageData'
import { Dialogue } from '../components/widgets'
import {
  AGREEMENT_CATEGORIES, DEFAULT_THRESHOLDS, agreementAlerts, bundleCompleteness,
  extractAgreementHints, fundingHealth, makeZip, suggestBundles, toCsv,
} from '../lib/agreementsFundingBundles'

type Ctx = { demo:boolean; toast:(k:'success'|'error',t:string)=>void; orgId?:string; orgName?:string;
  role?:string; readOnly?:boolean; participants?:{id:string;name:string}[]; shifts?:any[]; incidents?:any[] }
const card='card card-top p-5'; const muted={color:'var(--muted)'} as const
const money=(n:number)=>'$'+Number(n||0).toLocaleString('en-AU',{maximumFractionDigits:2})
const uid=()=>Math.random().toString(36).slice(2,10)
function download(name:string,blob:Blob){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500)}
const dlCsv=(name:string,rows:Record<string,unknown>[])=>download(name,new Blob([toCsv(rows)],{type:'text/csv'}))
function useLocal<T>(key:string,init:T){
  const [v,setV]=useState<T>(()=>{try{const s=localStorage.getItem(key);return s?JSON.parse(s):init}catch{return init}})
  useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(v))}catch{}},[key,v])
  return [v,setV] as const
}
async function sha256(buf:ArrayBuffer){try{const h=await crypto.subtle.digest('SHA-256',buf);return [...new Uint8Array(h)].map(b=>b.toString(16).padStart(2,'0')).join('')}catch{return ''}}
async function extractText(file:File):Promise<string>{
  if(/text|csv|json|markdown/.test(file.type)||/\.(txt|md|csv|json)$/i.test(file.name)) return (await file.text()).slice(0,60000)
  if(/pdf/i.test(file.type)||/\.pdf$/i.test(file.name)){
    const buf=new Uint8Array(await file.arrayBuffer()); let s=''
    for(let i=0;i<buf.length;i++) s+=String.fromCharCode(buf[i])
    const parts=[...s.matchAll(/\(([^()]{2,200})\)\s*Tj/g)].map(m=>m[1].replace(/\\([()\\])/g,'$1'))
    const tj=[...s.matchAll(/\[((?:\([^()]*\)[^\]]*)+)\]\s*TJ/g)].map(m=>[...m[1].matchAll(/\(([^()]*)\)/g)].map(x=>x[1]).join(''))
    const text=[...parts,...tj].join('\n').trim()
    return text?text.slice(0,60000):'[PDF loaded — no embedded text found (scanned PDF?). Enter details manually; OCR is not run in-browser.]'
  }
  return '[File metadata loaded. Text extraction supports PDF (embedded text), TXT, MD, CSV and JSON in-browser.]'
}

export function AgreementsFundingBundlesCentre(ctx:Ctx&{initial?:string}){
  const tabs=['Service agreements','Funding warnings','Bundles']
  const [tab,setTab]=useState(ctx.initial&&tabs.includes(ctx.initial)?ctx.initial:tabs[0])
  useEffect(()=>{if(ctx.initial&&tabs.includes(ctx.initial))setTab(ctx.initial)},[ctx.initial]) // page entry defaults to its relevant tab
  const manager=['developer','org_admin','coordinator'].includes(ctx.role??'org_admin')
  if(!manager) return <div className={card}><h2 className="font-black text-xl">Agreements, funding & bundles</h2>
    <p className="text-sm mt-2" style={muted}>Coordinator/admin only — agreements and funding are finance records. Support workers keep assigned-participant access only.</p></div>
  return <section className="space-y-4" aria-label="Agreements funding bundles centre">
    <div className={card}><h2 className="text-xl font-black">Service agreements, funding warnings & bundles</h2>
    <p className="text-sm mt-1" style={muted}>Load agreements by category, get warned before funding runs out, and bundle shift notes, invoices, plans and more. {ctx.demo?'DEMO data labelled.':'Live tables are in place (migration 0023 applied); device-local labelled fallback only if a live save fails. Nothing is sent automatically.'}</p>
    <div className="flex flex-wrap gap-2 mt-4" role="tablist">{tabs.map(t=><button key={t} role="tab" aria-selected={tab===t} className={tab===t?'btn-primary':'btn-ghost'} onClick={()=>setTab(t)}>{t}</button>)}</div></div>
    {tab===tabs[0]&&<Agreements ctx={ctx}/>}
    {tab===tabs[1]&&<Funding ctx={ctx}/>}
    {tab===tabs[2]&&<Bundles ctx={ctx}/>}
  </section>
}

function useLive(ctx:Ctx){
  const [data,setData]=useState<Record<string,any[]>>({}); const [errors,setErrors]=useState<Record<string,string>>({})
  const [loading,setLoading]=useState(!ctx.demo)
  const load=async()=>{
    if(ctx.demo||!ctx.orgId){setLoading(false);return}
    setLoading(true)
    const tables=['service_agreements','funding_plans','progress_notes','invoices','care_plans','incidents','documents','claims','record_bundles','record_bundle_items']
    const out:Record<string,any[]>={}; const err:Record<string,string>={}
    await Promise.all(tables.map(async t=>{const r=await fetchLiveRows(t,ctx.orgId!);out[t]=r.rows;if(r.error)err[t]=r.error}))
    setData(out);setErrors(err);setLoading(false)
  }
  useEffect(()=>{load()},[ctx.orgId,ctx.demo]) // eslint-disable-line
  return {data,errors,loading,reload:load}
}
const demoAgreements=[
 {id:'demo-a1',participant_id:'demo-p1',participant_name:'DEMO Participant A',title:'DEMO Core supports agreement',category:'Core',provider_name:'DEMO Provider',status:'signed',starts_on:'2026-07-01',ends_on:'2027-06-30',rate:70,unit:'hour',units:500,total_value:35000,spent:26000,committed:3000,signed_at:'2026-06-28',signed_by:'DEMO nominee'},
 {id:'demo-a2',participant_id:'demo-p2',participant_name:'DEMO Participant B',title:'DEMO Therapy agreement',category:'Therapy',provider_name:'DEMO Therapy Co',status:'sent',starts_on:'2026-10-01',ends_on:'2027-01-15',rate:193.99,unit:'hour',units:40,total_value:7759.6,spent:6200,committed:800},
]
const demoFunding=[
 {id:'demo-f1',participant_id:'demo-p1',participant_name:'DEMO Participant A',funding_type:'NDIS Core Supports',category:'Core',budget:35000,spent:26000,committed:3000,plan_start:'2026-07-01',plan_end:'2027-06-30',management:'plan'},
 {id:'demo-f2',participant_id:'demo-p2',participant_name:'DEMO Participant B',funding_type:'NDIS Capacity Building',category:'Therapy',budget:7759.6,spent:6200,committed:800,plan_start:'2026-10-01',plan_end:'2027-01-15',management:'plan'},
]

function Agreements({ctx}:{ctx:Ctx}){
  const live=useLive(ctx)
  const [local,setLocal]=useLocal<any[]>(`fs-agreements:${ctx.orgId??'demo'}`,[])
  const [q,setQ]=useState('');const [cat,setCat]=useState('All');const [status,setStatus]=useState('All');const [sort,setSort]=useState('ends')
  const [sel,setSel]=useState<any|null>(null);const [showArchived,setShowArchived]=useState(false)
  const blank={participant_id:'',participant_name:'',title:'',category:'Core',custom_category:'',provider_name:ctx.orgName??'',status:'draft',starts_on:'',ends_on:'',rate:'',unit:'hour',units:'',total_value:'',spent:0,committed:0,signed_by:'',signed_at:'',notes:'',file_name:'',file_mime:'',file_size_bytes:'',file_sha256:'',extracted_text:''}
  const [f,setF]=useState<any>(blank);const [editing,setEditing]=useState<string|null>(null)
  const liveRows=live.data.service_agreements??[]
  const rows=(ctx.demo?demoAgreements:[...liveRows,...local.map(r=>({...r,_local:true}))])
    .map(r=>({...r,participant_name:r.participant_name||ctx.participants?.find(p=>p.id===r.participant_id)?.name||r.participant_id||'—'}))
  const filtered=rows.filter(r=>(showArchived||!(r.archived_at||r.status==='archived'||r.status==='ended'))
    &&(cat==='All'||r.category===cat)&&(status==='All'||r.status===status)
    &&JSON.stringify(r).toLowerCase().includes(q.toLowerCase()))
    .sort((a,b)=>sort==='ends'?String(a.ends_on??'9999').localeCompare(String(b.ends_on??'9999'))
      :sort==='value'?Number(b.total_value||0)-Number(a.total_value||0)
      :sort==='category'?String(a.category).localeCompare(String(b.category))
      :String(a.participant_name).localeCompare(String(b.participant_name)))
  const byCat=useMemo(()=>{const m=new Map<string,{n:number;total:number;spent:number}>()
    rows.filter(r=>!(r.archived_at||r.status==='archived'||r.status==='ended')).forEach(r=>{const c=r.category||'Other';const x=m.get(c)??{n:0,total:0,spent:0};x.n++;x.total+=Number(r.total_value||0);x.spent+=Number(r.spent||0);m.set(c,x)});return [...m]},[rows.length]) // eslint-disable-line
  async function onFile(file:File){
    const [text,hash]=await Promise.all([extractText(file),file.arrayBuffer().then(sha256)])
    const hints=extractAgreementHints(text+' '+file.name)
    setF((p:any)=>({...p,file_name:file.name,file_mime:file.type,file_size_bytes:file.size,file_sha256:hash,extracted_text:text,
      title:p.title||file.name.replace(/\.[^.]+$/,''),category:hints.category,
      total_value:p.total_value||hints.total||'',rate:p.rate||hints.rate||'',unit:hints.unit||p.unit,
      units:p.units||hints.units||'',starts_on:p.starts_on||hints.startsOn||'',ends_on:p.ends_on||hints.endsOn||'',
      status:hints.signed?'signed':p.status}))
    ctx.toast('success','Agreement loaded — check extracted category/amounts/dates before saving.')
  }
  async function save(){
    if(ctx.readOnly) return
    const payload={...f,participant_name:ctx.participants?.find(p=>p.id===f.participant_id)?.name||f.participant_name,
      rate:f.rate===''?null:Number(f.rate),units:f.units===''?null:Number(f.units),
      total_value:f.total_value===''?((Number(f.rate)||0)*(Number(f.units)||0)||null):Number(f.total_value),
      spent:Number(f.spent)||0,committed:Number(f.committed)||0,
      file_size_bytes:f.file_size_bytes===''?null:Number(f.file_size_bytes),
      starts_on:f.starts_on||null,ends_on:f.ends_on||null,signed_at:f.signed_at?new Date(f.signed_at).toISOString():null}
    if(!payload.participant_id&&!ctx.demo){ctx.toast('error','Choose a participant first.');return}
    if(ctx.demo){ctx.toast('success','DEMO only — not saved.');return}
    const dbPayload={...payload};delete dbPayload.participant_name
    if(editing&&!String(editing).startsWith('local-')){
      const r=await updateLiveRow('service_agreements',editing,dbPayload,ctx.orgId)
      if(r.error){ctx.toast('error',r.error);return}
    }else if(editing){
      setLocal(local.map(r=>r.id===editing?{...payload,id:editing}:r))
    }else{
      const r=await insertLiveRow('service_agreements',dbPayload,ctx.orgId)
      if(r.error){ setLocal([{...payload,id:'local-'+uid()},...local])
        ctx.toast('success','Saved on this device (labelled LOCAL) — live save failed: '+r.error) }
      else ctx.toast('success','Agreement saved live.')
    }
    setF(blank);setEditing(null);live.reload()
  }
  async function archive(r:any){
    if(ctx.readOnly||ctx.demo)return
    if(r._local||String(r.id).startsWith('local-')) setLocal(local.map(x=>x.id===r.id?{...x,status:'archived',archived_at:new Date().toISOString()}:x))
    else{const e=await updateLiveRow('service_agreements',r.id,{status:'archived',archived_at:new Date().toISOString()},ctx.orgId);if(e.error){ctx.toast('error',e.error);return}}
    ctx.toast('success','Agreement archived.');live.reload()
  }
  const set=(k:string,v:any)=>setF({...f,[k]:v})
  return <div className="space-y-4">
    {live.errors.service_agreements&&<div className={card} role="alert"><b>Live agreements unavailable:</b> <span className="text-sm">{live.errors.service_agreements}</span><div className="text-sm mt-1" style={muted}>Device-local agreements below are labelled LOCAL. Migration 0023 is applied — check connection/permissions, then reload.</div></div>}
    {live.loading&&!ctx.demo?<div className={card} role="status">Loading live agreements…</div>:<div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">{byCat.map(([c,x])=><button key={c} className={card+' text-left'} onClick={()=>setCat(c)}>
      <b>{c}</b><div className="text-sm" style={muted}>{x.n} agreement(s) · {money(x.total)} total · {money(x.spent)} spent</div></button>)}</div>}
    <div className={card}><h3 className="font-extrabold">{editing?'Edit':'Load / add'} service agreement</h3>
      <label className="block text-sm font-bold mt-3">Load file (PDF/TXT/CSV/JSON — metadata + in-browser text extraction, file itself is not uploaded here)
      <input className="input mt-1" type="file" accept=".pdf,.txt,.md,.csv,.json" onChange={e=>e.target.files?.[0]&&onFile(e.target.files[0])}/></label>
      {f.file_name&&<p className="text-sm mt-2">{f.file_name} · {f.file_size_bytes} bytes · SHA-256 {String(f.file_sha256).slice(0,16)}…</p>}
      <div className="grid sm:grid-cols-3 gap-3 mt-3">
        <label className="text-sm font-bold">Participant<select className="input mt-1" value={f.participant_id} onChange={e=>set('participant_id',e.target.value)}>
          <option value="">Choose…</option>{(ctx.participants??[]).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label className="text-sm font-bold">Title<input className="input mt-1" value={f.title} onChange={e=>set('title',e.target.value)}/></label>
        <label className="text-sm font-bold">Category<select className="input mt-1" value={f.category} onChange={e=>set('category',e.target.value)}>
          {AGREEMENT_CATEGORIES.map(c=><option key={c}>{c}</option>)}</select></label>
        {f.category==='Other'&&<label className="text-sm font-bold">Custom category<input className="input mt-1" value={f.custom_category} onChange={e=>set('custom_category',e.target.value)}/></label>}
        <label className="text-sm font-bold">Provider<input className="input mt-1" value={f.provider_name} onChange={e=>set('provider_name',e.target.value)}/></label>
        <label className="text-sm font-bold">Status<select className="input mt-1" value={f.status} onChange={e=>set('status',e.target.value)}>
          {['draft','sent','signed','active','expired','ended','archived'].map(s=><option key={s}>{s}</option>)}</select></label>
        <label className="text-sm font-bold">Starts<input className="input mt-1" type="date" value={f.starts_on??''} onChange={e=>set('starts_on',e.target.value)}/></label>
        <label className="text-sm font-bold">Ends / expiry<input className="input mt-1" type="date" value={f.ends_on??''} onChange={e=>set('ends_on',e.target.value)}/></label>
        <label className="text-sm font-bold">Rate $<input className="input mt-1" type="number" step="0.01" value={f.rate} onChange={e=>set('rate',e.target.value)}/></label>
        <label className="text-sm font-bold">Unit<select className="input mt-1" value={f.unit} onChange={e=>set('unit',e.target.value)}>
          {['hour','session','day','week','km','item','each'].map(u=><option key={u}>{u}</option>)}</select></label>
        <label className="text-sm font-bold">Hours / units<input className="input mt-1" type="number" step="0.01" value={f.units} onChange={e=>set('units',e.target.value)}/></label>
        <label className="text-sm font-bold">Total value $<input className="input mt-1" type="number" step="0.01" value={f.total_value} onChange={e=>set('total_value',e.target.value)} placeholder="auto rate × units"/></label>
        <label className="text-sm font-bold">Spent $<input className="input mt-1" type="number" step="0.01" value={f.spent} onChange={e=>set('spent',e.target.value)}/></label>
        <label className="text-sm font-bold">Committed $<input className="input mt-1" type="number" step="0.01" value={f.committed} onChange={e=>set('committed',e.target.value)}/></label>
        <label className="text-sm font-bold">Signed by<input className="input mt-1" value={f.signed_by} onChange={e=>set('signed_by',e.target.value)}/></label>
        <label className="text-sm font-bold">Signed date<input className="input mt-1" type="date" value={String(f.signed_at??'').slice(0,10)} onChange={e=>set('signed_at',e.target.value)}/></label>
      </div>
      <label className="block text-sm font-bold mt-3">Notes<textarea className="input mt-1" rows={2} value={f.notes} onChange={e=>set('notes',e.target.value)}/></label>
      {f.extracted_text&&<details className="mt-3"><summary className="font-bold text-sm cursor-pointer">Extracted text (check before relying on it)</summary>
        <pre className="text-xs whitespace-pre-wrap mt-2 max-h-64 overflow-auto">{f.extracted_text}</pre></details>}
      <div className="flex flex-wrap gap-2 mt-4"><button className="btn-primary" disabled={ctx.readOnly} onClick={save}>{editing?'Save changes':'Save agreement'}</button>
      {editing&&<button className="btn-ghost" onClick={()=>{setEditing(null);setF(blank)}}>Cancel edit</button>}</div>
    </div>
    <div className={card}><div className="flex flex-wrap gap-3 items-end">
      <label className="text-sm font-bold flex-1 min-w-[180px]">Search<input className="input mt-1" value={q} onChange={e=>setQ(e.target.value)} placeholder="participant, provider, file…"/></label>
      <label className="text-sm font-bold">Category<select className="input mt-1" value={cat} onChange={e=>setCat(e.target.value)}><option>All</option>{AGREEMENT_CATEGORIES.map(c=><option key={c}>{c}</option>)}</select></label>
      <label className="text-sm font-bold">Status<select className="input mt-1" value={status} onChange={e=>setStatus(e.target.value)}><option>All</option>{['draft','sent','signed','active','expired','ended','archived'].map(s=><option key={s}>{s}</option>)}</select></label>
      <label className="text-sm font-bold">Sort<select className="input mt-1" value={sort} onChange={e=>setSort(e.target.value)}>
        <option value="ends">Expiry soonest</option><option value="participant">Participant</option><option value="category">Category</option><option value="value">Value</option></select></label>
      <label className="flex gap-2 items-center text-sm font-bold min-h-[44px]"><input type="checkbox" className="w-5 h-5" checked={showArchived} onChange={e=>setShowArchived(e.target.checked)}/>Show archived</label>
      <button className="btn-ghost" onClick={()=>dlCsv('service-agreements.csv',filtered.map(r=>({Participant:r.participant_name,Title:r.title,Category:r.category,Provider:r.provider_name,Status:r.status,Starts:r.starts_on,Ends:r.ends_on,Rate:r.rate,Unit:r.unit,Units:r.units,Total:r.total_value,Spent:r.spent,Committed:r.committed,File:r.file_name,Alerts:agreementAlerts(r).join('; ')})))}>Export CSV</button>
      <button className="btn-ghost" onClick={()=>window.print()}>Print</button></div>
      {live.loading?<p className="mt-4 text-sm">Loading…</p>:!filtered.length?<p className="mt-4 text-sm" style={muted}>No agreements match. Load one above.</p>:
      <div className="overflow-x-auto mt-4"><table><thead><tr><th>Participant</th><th>Category</th><th>Status</th><th>Ends</th><th>Total / spent</th><th>Alerts</th><th></th></tr></thead>
      <tbody>{filtered.map(r=>{const h=fundingHealth({budget:Number(r.total_value||0),spent:Number(r.spent||0),committed:Number(r.committed||0),planStart:r.starts_on,planEnd:r.ends_on})
        return <tr key={r.id}><td><b>{r.participant_name}</b><div className="text-xs" style={muted}>{r.title||r.file_name||''}{r._local?' · LOCAL':''}</div></td>
        <td>{r.category||'Other'}{r.custom_category?` (${r.custom_category})`:''}</td><td>{r.status}</td><td>{r.ends_on??'—'}</td>
        <td>{money(r.total_value)} / {money(r.spent)}<div className="text-xs" style={muted}>{h.remainingPct.toFixed(0)}% left{h.projectedRunOut?` · run-out ${h.projectedRunOut}`:''}</div></td>
        <td>{agreementAlerts(r).join('; ')||'—'}</td>
        <td><div className="flex gap-1 flex-wrap"><button className="btn-ghost !py-1" onClick={()=>setSel(r)}>Detail</button>
        <button className="btn-ghost !py-1" disabled={ctx.readOnly} onClick={()=>{setEditing(r.id);setF({...blank,...r});window.scrollTo({top:0,behavior:'smooth'})}}>Edit</button>
        <button className="btn-ghost !py-1" disabled={ctx.readOnly} onClick={()=>archive(r)}>Archive</button></div></td></tr>})}</tbody></table></div>}
    </div>
    {sel&&<div className={card}><div className="flex justify-between gap-3"><h3 className="font-extrabold">{sel.title||'Agreement'} — {sel.participant_name}</h3>
      <button className="btn-ghost !py-1" onClick={()=>setSel(null)}>Close</button></div>
      <pre className="text-xs whitespace-pre-wrap mt-3">{JSON.stringify({...sel,extracted_text:sel.extracted_text?String(sel.extracted_text).slice(0,2000):undefined},null,2)}</pre></div>}
  </div>
}

function Funding({ctx}:{ctx:Ctx}){
  const live=useLive(ctx)
  const [thresholdText,setThresholdText]=useLocal<string>(`fs-funding-thresholds:${ctx.orgId??'demo'}`,DEFAULT_THRESHOLDS.join(','))
  const thresholds=thresholdText.split(/[,\s]+/).map(Number).filter(n=>n>0&&n<=100)
  const agreements=ctx.demo?demoAgreements:(live.data.service_agreements??[])
  const plans=ctx.demo?demoFunding:(live.data.funding_plans??[])
  const rosteredFor=(pid:string,category?:string)=>{
    const now=Date.now(); const rate=agreements.find((a:any)=>a.participant_id===pid&&(!category||a.category===category))?.rate
    if(!rate) return 0
    return (ctx.shifts??[]).filter((s:any)=>s.participant_id===pid&&new Date(s.starts_at).getTime()>now&&!/cancel/i.test(s.status))
      .reduce((sum:number,s:any)=>sum+Math.max(0,(new Date(s.ends_at).getTime()-new Date(s.starts_at).getTime())/3600000)*Number(rate),0)
  }
  const lines=[
    ...plans.map((p:any)=>({key:'plan-'+p.id,source:'Funding plan',participant:p.participant_name||ctx.participants?.find(x=>x.id===p.participant_id)?.name||p.participant_id,
      category:p.category||p.funding_type,budget:Number(p.budget||0),spent:Number(p.spent||0),committed:Number(p.committed||0),
      rostered:Number(p.rostered_forecast||0)||rosteredFor(p.participant_id,p.category),start:p.plan_start,end:p.plan_end})),
    ...agreements.filter((a:any)=>Number(a.total_value)>0&&!a.archived_at).map((a:any)=>({key:'agr-'+a.id,source:'Service agreement',
      participant:a.participant_name||ctx.participants?.find(x=>x.id===a.participant_id)?.name||a.participant_id,category:a.category,
      budget:Number(a.total_value||0),spent:Number(a.spent||0),committed:Number(a.committed||0),
      rostered:rosteredFor(a.participant_id,a.category),start:a.starts_on,end:a.ends_on})),
  ].map(l=>({...l,health:fundingHealth({budget:l.budget,spent:l.spent,committed:l.committed,rosteredForecast:l.rostered,planStart:l.start,planEnd:l.end,thresholds})}))
   .sort((a,b)=>a.health.remainingPct-b.health.remainingPct)
  const alerts=lines.filter(l=>l.health.level!=='ok'&&l.health.level!=='unknown')
  const tone=(lvl:string)=>lvl==='exhausted'||lvl==='critical'?'#dc2626':lvl==='warning'?'#d97706':lvl==='watch'?'#ca8a04':'#16a34a'
  return <div className="space-y-4">
    <div className={card}><h3 className="font-extrabold">Funding run-out warnings</h3>
      <p className="text-sm mt-1" style={muted}>Budget vs spent + committed + rostered forecast (future shift hours × agreement rate, estimate). Burn rate from spend since plan start. Check against PACE/plan manager before acting — this is a warning tool, not the funding source of truth.</p>
      <label className="block text-sm font-bold mt-3 max-w-sm">Alert thresholds — % used (comma separated)
        <input className="input mt-1" value={thresholdText} onChange={e=>setThresholdText(e.target.value)}/></label>
      <div className="flex flex-wrap gap-2 mt-3">
        <span className="badge">{alerts.length} warning(s)</span>
        <span className="badge">{lines.filter(l=>l.health.runOutBeforePlanEnd).length} run out before plan end</span>
        <button className="btn-ghost" onClick={()=>dlCsv('funding-warnings.csv',lines.map(l=>({Participant:l.participant,Category:l.category,Source:l.source,Budget:l.budget,Spent:l.spent,Committed:l.committed,RosteredForecast:Math.round(l.rostered),RemainingAfterCommitments:Math.round(l.health.remainingAfterCommitted),RemainingPct:l.health.remainingPct.toFixed(1),BurnPerDay:l.health.burnPerDay.toFixed(2),ProjectedRunOut:l.health.projectedRunOut,PlanEnd:l.end,DaysRemaining:l.health.daysRemaining,Level:l.health.level,Message:l.health.message})))}>Export warnings CSV</button>
        <button className="btn-ghost" onClick={()=>window.print()}>Print</button></div></div>
    {live.loading&&!ctx.demo?<div className={card} role="status">Loading live funding…</div>:!lines.length?<div className={card}><p className="text-sm" style={muted}>No funding plans or valued agreements yet. Load a service agreement with a total, or add funding plans, and warnings appear here and on the agreement list.</p></div>:
    <div className="grid lg:grid-cols-2 gap-3">{lines.map(l=><div key={l.key} className={card} style={{borderColor:tone(l.health.level)}}>
      <div className="flex justify-between gap-3"><div><b>{l.participant}</b><div className="text-sm" style={muted}>{l.category} · {l.source}</div></div>
      <span className="badge" style={{color:tone(l.health.level)}}>{l.health.level.toUpperCase()}</span></div>
      <div className="h-3 rounded-full mt-3 overflow-hidden" style={{background:'var(--surface-2)'}} role="progressbar" aria-valuenow={Math.round(l.health.usedPct)}>
        <div style={{width:`${Math.min(100,l.health.usedPct)}%`,height:'100%',background:tone(l.health.level)}}/></div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 text-sm">
        <span>Budget<b className="block">{money(l.budget)}</b></span><span>Spent<b className="block">{money(l.spent)}</b></span>
        <span>Committed<b className="block">{money(l.committed)}</b></span><span>Rostered est.<b className="block">{money(l.rostered)}</b></span>
        <span>Left after all<b className="block">{money(l.health.remainingAfterCommitted)}</b></span>
        <span>Remaining<b className="block">{l.health.remainingPct.toFixed(0)}%</b></span>
        <span>Burn/day<b className="block">{money(l.health.burnPerDay)}</b></span>
        <span>Days to plan end<b className="block">{l.health.daysRemaining??'—'}</b></span></div>
      <p className="text-sm mt-3"><b>{l.health.message}</b></p>
      <p className="text-xs mt-1" style={muted}>Threshold crossed: {l.health.crossedThreshold?l.health.crossedThreshold+'% used':'none'} · Next: {l.health.nextThreshold?l.health.nextThreshold+'%':'—'} · Plan end {l.end??'—'}</p>
    </div>)}</div>}
  </div>
}

function Bundles({ctx}:{ctx:Ctx}){
  const live=useLive(ctx)
  const [localBundles,setLocalBundles]=useLocal<any[]>(`fs-bundles:${ctx.orgId??'demo'}`,[])
  const [name,setName]=useState('');const [kind,setKind]=useState('Monthly participant pack')
  const [pid,setPid]=useState('');const [cat,setCat]=useState('All');const [from,setFrom]=useState('');const [to,setTo]=useState('')
  const [picked,setPicked]=useState<Record<string,boolean>>({});const [sel,setSel]=useState<any|null>(null);const [showArchivedBundles,setShowArchivedBundles]=useState(false)
  const [confirmDelete,setConfirmDelete]=useState<any|null>(null);const [deleting,setDeleting]=useState(false)
  const pname=(id?:string)=>ctx.participants?.find(p=>p.id===id)?.name||id||'—'
  const catalogue=useMemo(()=>{
    if(ctx.demo) return [
      {key:'demo-note',type:'shift_note',source_table:'progress_notes',source_id:'demo-note',title:'DEMO shift note',participantId:'demo-p1',category:'Core',date:new Date().toISOString().slice(0,10),status:'submitted',body:'DEMO note body'},
      {key:'demo-inv',type:'invoice',source_table:'invoices',source_id:'demo-inv',title:'DEMO invoice INV-1',participantId:'demo-p1',category:'Core',date:new Date().toISOString().slice(0,10),status:'sent',body:'DEMO invoice'},
      {key:'demo-plan',type:'plan',source_table:'care_plans',source_id:'demo-plan',title:'DEMO care plan',participantId:'demo-p1',category:'Core',date:'2026-07-01',status:'active',body:'DEMO plan'},
      {key:'demo-agr',type:'agreement',source_table:'service_agreements',source_id:'demo-a1',title:'DEMO Core agreement',participantId:'demo-p1',category:'Core',date:'2026-07-01',status:'signed',body:'DEMO agreement'},
    ]
    const d=live.data; const items:any[]=[]
    ;(d.progress_notes??[]).forEach((r:any)=>items.push({key:'note-'+r.id,type:'shift_note',source_table:'progress_notes',source_id:r.id,title:String(r.body??'Shift note').slice(0,80),participantId:r.participant_id,category:'',date:String(r.created_at??'').slice(0,10),status:r.source,body:r.body}))
    ;(d.invoices??[]).forEach((r:any)=>items.push({key:'inv-'+r.id,type:'invoice',source_table:'invoices',source_id:r.id,title:`Invoice ${r.number??r.id} ${money(r.amount)}`,participantId:r.participant_id,category:'',date:String(r.issued_at??r.created_at??'').slice(0,10),status:r.status,body:JSON.stringify(r,null,2)}))
    ;(d.care_plans??[]).forEach((r:any)=>items.push({key:'plan-'+r.id,type:'plan',source_table:'care_plans',source_id:r.id,title:r.title,participantId:r.participant_id,category:'',date:String(r.created_at??'').slice(0,10),status:r.status,body:r.body??''}))
    ;(d.service_agreements??[]).forEach((r:any)=>items.push({key:'agr-'+r.id,type:'agreement',source_table:'service_agreements',source_id:r.id,title:r.title||`${r.category??''} agreement`,participantId:r.participant_id,category:r.category,date:r.starts_on,status:r.status,body:r.extracted_text||JSON.stringify(r,null,2)}))
    ;(d.incidents??ctx.incidents??[]).forEach((r:any)=>items.push({key:'inc-'+r.id,type:'incident',source_table:'incidents',source_id:r.id,title:r.title||r.summary||'Incident',participantId:r.participant_id,category:r.severity,date:String(r.occurred_at??r.created_at??'').slice(0,10),status:r.status,body:r.description??r.summary??''}))
    ;(d.documents??[]).forEach((r:any)=>items.push({key:'doc-'+r.id,type:'document',source_table:'documents',source_id:r.id,title:r.title,participantId:r.participant_id,category:r.category,date:String(r.created_at??'').slice(0,10),status:r.status,body:`File: ${r.file_name??''}\nStorage path (private): ${r.storage_path??''}`}))
    ;(d.claims??[]).forEach((r:any)=>items.push({key:'claim-'+r.id,type:'claim',source_table:'claims',source_id:r.id,title:`Claim ${r.support_item??''} ${money(r.total)}`,participantId:r.participant_id,category:'',date:r.service_date,status:r.status,body:JSON.stringify(r,null,2)}))
    return items
  },[live.data,ctx.demo]) // eslint-disable-line
  const visible=catalogue.filter(i=>(!pid||i.participantId===pid)&&(cat==='All'||i.category===cat||i.type===cat)
    &&(!from||(i.date??'')>=from)&&(!to||(i.date??'')<=to))
  const chosen=visible.filter(i=>picked[i.key])
  const allBundles=[...(live.data.record_bundles??[]).map((b:any)=>({...b,items:(live.data.record_bundle_items??[]).filter((x:any)=>x.bundle_id===b.id)
      .map((x:any)=>({key:x.id,itemId:x.id,type:x.item_type,title:x.title,participantId:x.participant_id,category:x.category,date:x.item_date,status:x.status,body:x.metadata?.body??''}))})),
    ...localBundles]
  const bundles=allBundles.filter((b:any)=>showArchivedBundles||b.status!=='archived')
  async function create(items:any[],bundleName:string,bundleKind:string){
    if(ctx.readOnly)return
    if(!items.length){ctx.toast('error','Pick at least one item.');return}
    const bundle={id:'local-'+uid(),name:bundleName||`${bundleKind} ${new Date().toISOString().slice(0,10)}`,kind:bundleKind,
      participant_id:pid||items[0]?.participantId||null,category:cat==='All'?null:cat,date_from:from||null,date_to:to||null,
      status:'draft',items,created_at:new Date().toISOString()}
    if(ctx.demo){setLocalBundles([bundle,...localBundles]);ctx.toast('success','DEMO bundle created on this device.');return}
    const r=await insertLiveRow('record_bundles',{name:bundle.name,kind:bundle.kind,participant_id:bundle.participant_id,
      category:bundle.category,date_from:bundle.date_from,date_to:bundle.date_to,status:'draft'},ctx.orgId)
    if(r.error||!r.row){setLocalBundles([bundle,...localBundles]);ctx.toast('success','Bundle saved on this device (labelled LOCAL) — live save failed, check connection/permissions.');return}
    for(const [idx,i] of items.entries())
      await insertLiveRow('record_bundle_items',{bundle_id:r.row.id,item_type:i.type,source_table:i.source_table,source_id:String(i.source_id??''),
        title:i.title,participant_id:i.participantId||null,category:i.category||null,item_date:i.date||null,status:i.status||null,
        metadata:{body:String(i.body??'').slice(0,20000)},sort_order:idx},ctx.orgId)
    ctx.toast('success','Bundle saved live.');setPicked({});live.reload()
  }
  async function setBundleStatus(b:any,status:string){
    if(ctx.readOnly)return
    if(String(b.id).startsWith('local-')) setLocalBundles(localBundles.map(x=>x.id===b.id?{...x,status}:x))
    else{const r=await updateLiveRow('record_bundles',b.id,{status},ctx.orgId);if(r.error){ctx.toast('error',r.error);return}live.reload()}
    ctx.toast('success',status==='archived'?'Bundle archived.':'Bundle restored.')}
  async function deleteBundle(b:any){
    if(ctx.readOnly||deleting)return
    setDeleting(true)
    if(String(b.id).startsWith('local-')) setLocalBundles(localBundles.filter(x=>x.id!==b.id))
    else{
      for(const i of (live.data.record_bundle_items??[]).filter((x:any)=>x.bundle_id===b.id)){
        const r=await deleteLiveRow('record_bundle_items',i.id,ctx.orgId);if(r.error){setDeleting(false);ctx.toast('error',r.error);return}}
      const r=await deleteLiveRow('record_bundles',b.id,ctx.orgId);if(r.error){setDeleting(false);ctx.toast('error',r.error);return}
      live.reload()}
    if(sel?.id===b.id)setSel(null);setConfirmDelete(null);setDeleting(false);ctx.toast('success','Bundle deleted.')}
  async function removeBundleItem(b:any,i:any,idx:number){
    if(ctx.readOnly)return
    if(String(b.id).startsWith('local-')){
      const nb={...b,items:b.items.filter((_:any,x:number)=>x!==idx)}
      setLocalBundles(localBundles.map(x=>x.id===b.id?nb:x));setSel(nb)}
    else{
      const r=await deleteLiveRow('record_bundle_items',i.itemId||i.key,ctx.orgId)
      if(r.error){ctx.toast('error',r.error);return}
      ctx.toast('success','Item removed from bundle.');live.reload()}}
  function exportBundle(b:any,format:'csv'|'zip'|'print'){
    const rows=b.items.map((i:any,idx:number)=>({Bundle:b.name,Kind:b.kind,Participant:pname(b.participant_id||i.participantId),
      Order:idx+1,Type:i.type,Title:i.title,Category:i.category??'',Date:i.date??'',Status:i.status??''}))
    if(format==='csv') dlCsv(`${b.name.replace(/\W+/g,'-')}-manifest.csv`,rows)
    else if(format==='zip') download(`${b.name.replace(/\W+/g,'-')}.zip`,makeZip([
      {name:'manifest.csv',text:toCsv(rows)},
      {name:'completeness.txt',text:bundleCompleteness(b.items,b.kind).checks.map(c=>`${c.ok?'[x]':'[ ]'} ${c.label}`).join('\n')},
      ...b.items.map((i:any,idx:number)=>({name:`${String(idx+1).padStart(2,'0')}-${i.type}-${String(i.title).slice(0,40)}.txt`,
        text:`${i.title}\nType: ${i.type}\nDate: ${i.date??''}\nStatus: ${i.status??''}\n\n${i.body??''}`}))]))
    else window.print()
  }
  const suggestions=suggestBundles(visible)
  return <div className="space-y-4">
    <div className={card}><h3 className="font-extrabold">Organise into bundles</h3>
      <p className="text-sm mt-1" style={muted}>Filter by participant/category/date, tick items (shift notes, invoices, plans, agreements, incidents, documents, claims), then create a named bundle. Export manifest CSV, a ZIP of text extracts, or print/PDF. Sharing stays manual — review before sending anywhere.</p>
      <div className="grid sm:grid-cols-3 gap-3 mt-3">
        <label className="text-sm font-bold">Participant<select className="input mt-1" value={pid} onChange={e=>setPid(e.target.value)}>
          <option value="">All participants</option>{(ctx.participants??[]).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label className="text-sm font-bold">Category / type<select className="input mt-1" value={cat} onChange={e=>setCat(e.target.value)}>
          <option>All</option>{AGREEMENT_CATEGORIES.map(c=><option key={c}>{c}</option>)}
          {['shift_note','invoice','plan','agreement','incident','document','claim'].map(c=><option key={c}>{c}</option>)}</select></label>
        <label className="text-sm font-bold">Bundle kind<select className="input mt-1" value={kind} onChange={e=>setKind(e.target.value)}>
          {['Monthly participant pack','Invoice pack','Audit pack','Plan review pack','Custom'].map(k=><option key={k}>{k}</option>)}</select></label>
        <label className="text-sm font-bold">From<input className="input mt-1" type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
        <label className="text-sm font-bold">To<input className="input mt-1" type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>
        <label className="text-sm font-bold">Bundle name<input className="input mt-1" value={name} onChange={e=>setName(e.target.value)} placeholder={`${kind} — ${pid?pname(pid):'all'}`}/></label>
      </div>
      <label className="flex gap-2 items-center text-sm font-bold mt-4 min-h-[44px]"><input type="checkbox" className="w-5 h-5" checked={showArchivedBundles} onChange={e=>setShowArchivedBundles(e.target.checked)}/>Show archived bundles</label>
      {live.loading&&!ctx.demo&&<p className="text-sm mt-2" role="status">Loading live records and bundles…</p>}
      {suggestions.length>0&&<div className="flex flex-wrap gap-2 mt-4"><span className="text-sm font-bold">Auto-suggest:</span>
        {suggestions.map(s=><button key={s.kind} className="btn-ghost" disabled={ctx.readOnly}
          onClick={()=>create(s.items.map((i:any)=>visible.find(v=>v.key===i.key)||i),s.name+(pid?` — ${pname(pid)}`:''),s.kind)}>
          {s.kind} ({s.items.length})</button>)}</div>}
      <div className="mt-4 space-y-1 max-h-96 overflow-auto">
        {visible.length?visible.map(i=><label key={i.key} className="flex gap-3 items-start p-2 rounded-lg" style={{background:'var(--surface-2)'}}>
          <input type="checkbox" className="w-5 h-5 mt-0.5" checked={!!picked[i.key]} onChange={e=>setPicked({...picked,[i.key]:e.target.checked})}/>
          <span className="text-sm"><b>{i.type.replace('_',' ')}</b> · {i.title}<span className="block" style={muted}>{pname(i.participantId)} · {i.category||'—'} · {i.date||'no date'} · {i.status||''}</span></span></label>)
        :<p className="text-sm" style={muted}>{live.loading&&!ctx.demo?'Loading records…':'No records match these filters yet.'}</p>}
      </div>
      <button className="btn-primary mt-4" disabled={ctx.readOnly||!chosen.length} onClick={()=>create(chosen,name,kind)}>
        Create bundle ({chosen.length} item{chosen.length===1?'':'s'})</button>
    </div>
    <div className="grid lg:grid-cols-2 gap-3">{bundles.map((b:any)=>{const c=bundleCompleteness(b.items??[],b.kind)
      return <div key={b.id} className={card}><div className="flex justify-between gap-3">
        <div><b>{b.name}</b><div className="text-sm" style={muted}>{b.kind} · {pname(b.participant_id)} · {(b.items??[]).length} items{String(b.id).startsWith('local-')?' · LOCAL':''}</div></div>
        <span className="badge">{b.status==='archived'?'Archived · ':''}{c.score}% complete</span></div>
        <ul className="text-sm mt-3 space-y-1">{c.checks.map(x=><li key={x.label}>{x.ok?'✅':'⚠️'} {x.label}</li>)}</ul>
        {c.missing.length>0&&<p className="text-sm mt-2"><b>Missing:</b> {c.missing.join(', ')}</p>}
        <div className="flex flex-wrap gap-2 mt-3">
          <button className="btn-ghost" onClick={()=>setSel(sel?.id===b.id?null:b)}>Items</button>
          <button className="btn-ghost" onClick={()=>exportBundle(b,'csv')}>Manifest CSV</button>
          <button className="btn-ghost" onClick={()=>exportBundle(b,'zip')}>ZIP extracts</button>
          <button className="btn-ghost" onClick={()=>exportBundle(b,'print')}>Print / PDF</button>
          {b.status==='archived'
            ?<button className="btn-ghost" disabled={ctx.readOnly} onClick={()=>setBundleStatus(b,'draft')}>Restore</button>
            :<button className="btn-ghost" disabled={ctx.readOnly} onClick={()=>setBundleStatus(b,'archived')}>Archive</button>}
          <button className="btn-ghost" disabled={ctx.readOnly} onClick={()=>setConfirmDelete(b)}>Delete bundle</button>
        </div>
        {sel?.id===b.id&&<ul className="text-sm mt-3 space-y-1">{(b.items??[]).map((i:any,idx:number)=><li key={idx}>
          {idx+1}. <b>{i.type}</b> — {i.title} <span style={muted}>({i.date||'no date'})</span>
          <button className="btn-ghost !py-0 ml-2" disabled={ctx.readOnly} onClick={()=>removeBundleItem(b,i,idx)}>Remove</button>
        </li>)}</ul>}
      </div>})}</div>
    {live.loading&&!ctx.demo?<div className={card} role="status">Loading bundles…</div>:!bundles.length&&<div className={card}><p className="text-sm" style={muted}>{allBundles.length?'No bundles match — archived bundles are hidden.':'No bundles yet — use an auto-suggest pack or tick items above.'}</p></div>}
    <Dialogue open={!!confirmDelete} title="Delete bundle?" size="small" dirty={false}
      onClose={()=>{if(!deleting)setConfirmDelete(null)}}
      footer={<>
        <button className="btn-ghost" disabled={deleting} onClick={()=>setConfirmDelete(null)}>Cancel</button>
        <button className="btn-primary" disabled={!confirmDelete||deleting||ctx.readOnly}
          onClick={()=>confirmDelete&&deleteBundle(confirmDelete)}>{deleting?'Deleting…':'Delete bundle'}</button>
      </>}>
      {confirmDelete&&<p className="text-sm">Delete bundle <b>“{confirmDelete.name}”</b> and its item list? Source records are not deleted.</p>}
    </Dialogue>
  </div>
}

export function FundingAlertStrip(ctx:Ctx&{go?:(id:string)=>void}){
  const live=useLive(ctx)
  if(!['developer','org_admin','coordinator'].includes(ctx.role??'')) return null
  const lines=[...(ctx.demo?demoFunding:(live.data.funding_plans??[])).map((p:any)=>({name:p.participant_name||ctx.participants?.find(x=>x.id===p.participant_id)?.name||'Participant',cat:p.category||p.funding_type,
      h:fundingHealth({budget:Number(p.budget||0),spent:Number(p.spent||0),committed:Number(p.committed||0),planStart:p.plan_start,planEnd:p.plan_end})})),
    ...(ctx.demo?demoAgreements:(live.data.service_agreements??[])).filter((a:any)=>Number(a.total_value)>0).map((a:any)=>({name:a.participant_name||ctx.participants?.find(x=>x.id===a.participant_id)?.name||'Participant',cat:a.category,
      h:fundingHealth({budget:Number(a.total_value||0),spent:Number(a.spent||0),committed:Number(a.committed||0),planStart:a.starts_on,planEnd:a.ends_on})}))]
    .filter(l=>['warning','critical','exhausted'].includes(l.h.level)).sort((a,b)=>a.h.remainingPct-b.h.remainingPct)
  if(!lines.length) return null
  return <div className={card} role="alert" style={{borderColor:'#d97706'}}>
    <div className="flex flex-wrap justify-between gap-3"><b>⚠ Funding run-out warnings ({lines.length})</b>
    <button className="btn-ghost !py-1" onClick={()=>ctx.go?.('FundingTracker')}>Open Funding Tracker</button></div>
    <ul className="text-sm mt-2 space-y-1">{lines.slice(0,5).map((l,i)=><li key={i}><b>{l.name}</b> · {l.cat}: {l.h.message}</li>)}</ul>
  </div>
}
