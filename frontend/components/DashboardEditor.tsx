"use client";
import {useState,useEffect} from "react";
import api from "@/lib/ownerApi";
type Copy={heading:string;description:string;button:string;notice:string};
type Row=Copy&{revision:number;published_at:string;editor:number};
type Data={rows:Row[];defaults:Copy};
const url="/workspace/dashboard";
const fields=[["heading","Heading",70],["description","Description",200],["button","Upload button",28],["notice","Announcement for all dashboards (optional)",180]] as const;
export default function DashboardEditor(){
 const [data,setData]=useState<Data|null>(null),[draft,setDraft]=useState<Copy|null>(null),[msg,note]=useState(""),[busy,wait]=useState(false);
 async function load(message=""){
  wait(true);
  try{const {data}=await api.get<Data>(url);setData(data);setDraft(data.rows[0]||data.defaults);note(message)}
  catch{note("Cannot read dashboard settings. Check admin access and MySQL permissions.")}
  finally{wait(false)}
 }
 useEffect(()=>{void load()},[]);
 async function save(){
  if(!data||!draft)return;
  wait(true);
  try{await api.put(url,{...draft,revision:data.rows[0]?.revision??0})}
  catch(e){
   const status=(e as {response?:{status?:number}}).response?.status;
   note(status===409?"Another admin published first. Reload before editing.":status===400?"Use plain text without angle brackets. Only the announcement may be blank.":"Publish failed. Check your admin access and connection.");wait(false);return
  }
  await load("Published. Refresh the dashboard to see the changes.")
 }
 return <section id="content" className="mb-8 rounded-2xl border border-white/15 bg-[#10162c] p-6">
 <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">Dashboard content</h2><button disabled={busy} onClick={()=>load()} className="text-sm text-violet-200">Reload published text</button></div>
 <p className="my-3 text-sm text-slate-300">The upload prompt appears when a workspace has no datasets. An announcement appears for everyone.</p>
 {msg&&<p role="status" className="my-4 rounded-lg bg-white/10 p-3">{msg}</p>}
 {data&&draft&&<><div className="grid gap-6 xl:grid-cols-2">
 <form onSubmit={e=>{e.preventDefault();void save()}}><fieldset disabled={busy}>
 {fields.map(([key,label,max])=><label key={key} className="mb-3 block text-sm">{label}<input required={key!=="notice"} maxLength={max} value={draft[key]} onChange={e=>{setDraft({...draft,[key]:e.target.value});note("")}} className="mt-1 block w-full rounded-lg border border-white/20 bg-[#080b1c] p-3 text-white"/></label>)}
 <button className="rounded-lg bg-violet-600 px-4 py-3 font-semibold disabled:opacity-50" disabled={busy}>Publish changes</button>
 <button type="button" onClick={()=>{setDraft(data.defaults);note("Default text loaded. Publish to apply.")}} className="ml-4 text-sm">Use defaults</button></fieldset></form>
 <div className="min-w-0"><p className="mb-3 text-sm text-violet-200">Preview</p>
 <div className="break-words rounded-xl bg-slate-100 p-4 text-[#16213a]">
 {draft.notice&&<div className="mb-3 rounded-lg bg-indigo-100 p-3">{draft.notice}</div>}
 <div className="rounded-xl bg-white px-4 py-10 text-center"><strong className="text-xl">{draft.heading}</strong><p className="my-4">{draft.description}</p><span className="inline-block max-w-full rounded-lg bg-indigo-600 px-4 py-3 text-white">{draft.button}</span></div></div>
 <details className="mt-4"><summary className="cursor-pointer">Recent versions ({data.rows.length})</summary>
 {data.rows.map(row=><button type="button" disabled={busy} key={row.revision} onClick={()=>{setDraft(row);note("Version "+row.revision+" loaded into preview. Publish to restore.")}} className="block w-full border-b border-white/10 py-3 text-left text-sm">v{row.revision} · {new Date(row.published_at).toLocaleString()} · {row.editor<0?"Administrator":"Legacy editor #"+row.editor} · Load</button>)}</details></div>
 </div></>}
 </section>
}
