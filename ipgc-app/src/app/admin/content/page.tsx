"use client";
import {useState} from "react";
import {defaults,type ContentRow} from "../../../lib/content-editor";
import "../workshops/workshop-admin.css";
type Snapshot=ContentRow &{action?:string;created_at?:string};
type Listing={current:ContentRow[];history:Snapshot[];role:string};
export default function ContentEditor(){
 const [email,setEmail]=useState(""),[code,setCode]=useState(""),[token,setToken]=useState(""),[sent,setSent]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const [data,setData]=useState<Listing|null>(null),[page,setPage]=useState<keyof typeof defaults>("about"),[field,setField]=useState<"title"|"intro">("intro"),[instruction,setInstruction]=useState(""),[draft,setDraft]=useState<string|null>(null),[expected,setExpected]=useState(0);
 const history=(data?.history||[]).filter(r=>r.page===page&&r.field===field);
 const latest=Math.max(0,...history.map(r=>r.version));
 const fallback=(defaults[page] as Record<string,string>)[field]||"";
 const current=data?.current.find(r=>r.page===page&&r.field===field)?.value??fallback;
 async function api(body:unknown,t=token){const r=await fetch("/api/content-editor",{method:"POST",headers:{"content-type":"application/json",...(t?{authorization:"Bearer "+t}:{})},body:JSON.stringify(body)});const d=await r.json();if(!r.ok)throw Error(d.error||"Request failed");return d;}
 async function run(fn:()=>Promise<void>){setBusy(true);setMessage("");try{await fn()}catch(e){setMessage(e instanceof Error?e.message:"Request failed")}finally{setBusy(false)}}
 async function refresh(t=token){setData(await api({action:"list"},t));setDraft(null);}
 return <main className="wa-page"><header><a href="/">IPGC</a><span>Content editor</span></header><div className="wa-wrap"><h1>Website content</h1>
 {!data?<form className="wa-panel wa-login" onSubmit={e=>{e.preventDefault();void run(async()=>{if(!sent){await api({action:"request",email});setSent(true);setMessage("Check your email for a code.");}else{const d=await api({action:"verify",email,code});await refresh(d.token);setToken(d.token);setCode("");}})}}><h2>Sign in</h2><label>Email<input type="email" required value={email} disabled={sent||busy} onChange={e=>setEmail(e.target.value)}/></label>{sent&&<label>Email code<input required value={code} inputMode="numeric" onChange={e=>setCode(e.target.value)}/></label>}<button disabled={busy}>{sent?"Verify":"Send code"}</button></form>:
 <section className="wa-panel"><div className="wa-between"><h2>Prepare an update</h2><button disabled={busy} onClick={()=>{setToken("");setData(null);setDraft(null);setSent(false);setInstruction("");}}>Sign out</button></div>
 <div className="wa-fields"><label>Page<select value={page} disabled={busy} onChange={e=>{setPage(e.target.value as keyof typeof defaults);setField("intro");setDraft(null)}}>{Object.keys(defaults).map(p=><option key={p}>{p}</option>)}</select></label><label>Content field<select value={field} disabled={busy} onChange={e=>{setField(e.target.value as "title"|"intro");setDraft(null)}}><option value="intro">Introduction</option>{page!=="home"&&<option value="title">Title</option>}</select></label></div>
 <h3>Current content</h3><p>{current}</p><label>Tell AI what to change<textarea rows={4} maxLength={4000} value={instruction} onChange={e=>setInstruction(e.target.value)}/></label>
 <div className="wa-buttons"><button disabled={busy||!instruction.trim()} onClick={()=>void run(async()=>{const d=await api({action:"prepare",page,field,instruction,current});setExpected(latest);setDraft(d.value);})}>Prepare with AI</button><button disabled={busy} onClick={()=>{setExpected(latest);setDraft(current)}}>Edit manually</button><button disabled={busy} onClick={()=>void run(()=>refresh())}>Refresh</button></div>
 {draft!==null&&<div className="wa-publish"><h3>Review replacement</h3><textarea aria-label="Replacement text" rows={5} maxLength={field==="title"?120:2000} value={draft} onChange={e=>setDraft(e.target.value)}/><div className="wa-buttons"><button disabled={busy||!draft.trim()} onClick={()=>void run(async()=>{await api({action:"publish",change:{page,field,value:draft,expected},confirm:true});await refresh();setMessage("Published. Open the website to verify.");})}>Confirm &amp; publish</button><button disabled={busy} onClick={()=>setDraft(null)}>Cancel</button></div></div>}
 <p><a href={page==="home"?"/":"/"+page} target="_blank" rel="noreferrer">View public page</a></p>
 <h3>Version history</h3>{history.length===0&&<p>No changes yet.</p>}{history.map(v=><div key={v.version} className="wa-publish"><strong>Version {v.version} · {v.action}</strong><p>{v.value??"Original website text"}</p>{data.role==="owner"&&v.version!==latest&&<button disabled={busy} onClick={()=>{if(window.confirm("Restore this version?"))void run(async()=>{await api({action:"rollback",page,field,expected:latest,restore:v.version,confirm:true});await refresh();setMessage("Version restored.");})}}>Restore</button>}</div>)}{data.role==="owner"&&latest>0&&<button disabled={busy} onClick={()=>{if(window.confirm("Restore original website text?"))void run(async()=>{await api({action:"rollback",page,field,expected:latest,restore:0,confirm:true});await refresh();setMessage("Original text restored.");})}}>Restore original text</button>}</section>}
 {message&&<p className="wa-notice" role="status">{message}</p>}</div></main>
}
