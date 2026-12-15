"use client";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {useEffect,useRef,useState} from "react";
import {MessageSquareText,Send,X,Maximize2,Trash2} from "lucide-react";
import api from "@/lib/api";

type Meta={name:string;label:string;sourceKey:string;count:number;columns:string[];model?:string};
type Turn={question:string;answer:string;evidence:string;mode:string;chart?:{key:string;value:number}[]};
const pageOf=(path:string)=>path.split("/").filter(Boolean).at(-1)||"dashboard";
function Bars({items}:{items:NonNullable<Turn["chart"]>}){
 const max=Math.max(1,...items.map(x=>Math.abs(x.value)));
 return <div className="my-3 space-y-2 border-t border-slate-200 pt-3">{items.map(x=><div key={x.key}>
 <div className="flex justify-between gap-3 text-xs"><span className="truncate">{x.key}</span><b>{x.value.toLocaleString("en-US",{maximumFractionDigits:4})}</b></div>
 <div className="mt-1 h-2 rounded-full bg-slate-100"><div style={{width:Math.abs(x.value)*100/max+"%"}} className={"h-full rounded-full "+(x.value<0?"bg-rose-500":"bg-indigo-500")}/></div></div>)}</div>
}
export function Chat({id,compact=false}:{id:string;compact?:boolean}){
 const page=pageOf(usePathname());
 const [meta,setMeta]=useState<Meta>();
 const [turns,setTurns]=useState<Turn[]>([]);
 const [pending,setPending]=useState("");
 const [busy,setBusy]=useState(false);
 const [cloud,setCloud]=useState(false);
 const [text,setText]=useState("");
 const [error,setError]=useState("");
 const [check,setCheck]=useState("");
 async function probe(){
  if(busy||!cloud)return;
  setBusy(true);setCheck("Testing Groq with a synthetic question…");
  try{const {data}=await api.post("/ai/test-groq",{confirm:true});setCheck(data.message)}
  catch{setCheck("Cannot reach the Nexora test endpoint. Restart the updated backend.")}
  finally{setBusy(false)}
 }
 const feed=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const c=new AbortController();
  api.get("/ai/snapshot/"+id,{signal:c.signal}).then(({data})=>{setMeta(data.meta);setTurns(data.history||[])}).catch(e=>{if(!c.signal.aborted)setError(e.response?.data?.message||"Cannot load dataset.")});
  return ()=>c.abort();
 },[id]);
 useEffect(()=>{if(feed.current)feed.current.scrollTop=feed.current.scrollHeight},[turns,busy]);
 async function send(input:string){
  const question=input.trim();
  if(!question||!meta||busy)return;
  setBusy(true);setPending(question);setError("");setText("");
  try{
   const [{data}]=await Promise.all([
    api.post("/ai/ask/"+id,{question,page,cloud,sourceKey:meta.sourceKey}),
    new Promise<void>(resolve=>setTimeout(resolve,1000))
   ]);
   setTurns(a=>[...a.slice(-49),data]);
  }catch(e:any){setText(question);setError(e.response?.data?.message||"Could not send your question. Retry.")}
  finally{setPending("");setBusy(false)}
 }
 async function clear(){
  if(!meta||busy||!confirm("Permanently clear the saved chat for this dataset version?"))return;
  setBusy(true);
  try{await api.delete("/ai/history/"+id,{data:{sourceKey:meta.sourceKey}});setTurns([]);setError("")}
  catch{setError("Could not clear chat. Reload and retry.")}finally{setBusy(false)}
 }
 const sales=meta?.columns.includes("revenue")&&meta.columns.includes("city");
 const prompts=[...(page==="ml"?["Why was this model selected?"]:[]),...(page==="preprocessing"?["What changed during preprocessing?"]:[]),...(sales?["Total revenue by city"]:[]),"Check data quality","Explain my model","What should I do next?","Summarize my dataset"];
 return <section className={"mx-auto flex min-h-0 max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 "+(compact?"h-full":"h-[min(78dvh,900px)] min-h-[440px]")}>
 <header className="flex shrink-0 items-center gap-3 bg-slate-950 p-4 text-white"><div className="min-w-0 flex-1">
 <p className="truncate font-semibold">{meta?.name||(error?"Unavailable":"Loading…")}</p>
 <p className="text-xs text-indigo-200">{meta&&meta.label+" · "+meta.count+" rows · "+meta.columns.length+" columns"}</p></div>
 {turns.length>0&&<button disabled={busy} title="Clear this chat" aria-label="Clear this chat" onClick={clear} className="p-2"><Trash2 size={16}/></button>}</header>
 <div aria-live="polite" ref={feed} className="min-h-0 flex-1 overflow-y-auto bg-slate-50 p-4">
 {!turns.length&&!pending&&meta&&<div className="mx-auto max-w-xl py-3"><h2 className="text-xl font-semibold tracking-tight">What would you like to check?</h2>
 <p className="mt-2 text-sm leading-6 text-slate-600">Ask about this dataset, your saved model or a Nexora feature. Use exact field names for calculations.</p>
 <div className="mt-4 flex flex-wrap gap-2">{meta.columns.slice(0,12).map(c=><button key={c} onClick={()=>setText(v=>(v+" "+c).trim().slice(0,500))} className="rounded-lg bg-indigo-100 px-2 py-1 text-xs text-indigo-800">{c}</button>)}</div></div>}
 {turns.map((t,i)=><article key={i} className="mb-5 space-y-3 break-words text-sm leading-6">
 <p className="ml-auto w-fit max-w-[90%] rounded-2xl rounded-br-sm bg-indigo-600 px-4 py-2 text-white">{t.question}</p>
 <div className="max-w-[96%] rounded-2xl rounded-bl-sm border border-slate-200 bg-white p-4">
 <strong className="text-indigo-700">Nexora</strong><p className="whitespace-pre-wrap">{t.answer}</p>
 {t.chart&&t.chart.every(x=>x.value>=0)&&<Bars items={t.chart}/>}
 {t.chart&&<Link href={"/datasets/"+id+"/visualization"} className="text-indigo-700">Open chart builder →</Link>}
 {t.evidence==="Nexora guide"&&<nav className="mt-3 flex flex-wrap gap-3 text-xs font-semibold text-indigo-700"><Link href={"/datasets/"+id+"/preprocessing"}>Prepare data</Link><Link href={"/datasets/"+id+"/ml"}>Machine Learning</Link><Link href={"/reports?id="+id}>Reports</Link></nav>}
 <p className="mt-3 border-t border-slate-100 pt-2 text-xs text-slate-500">{t.evidence} · {t.mode}</p></div></article>)}
 {pending&&<div className="space-y-3 text-sm">
 <p className="ml-auto w-fit max-w-[90%] break-words rounded-2xl rounded-br-sm bg-indigo-600 px-4 py-2 leading-6 text-white">{pending}</p>
 <div role="status" className="flex w-fit items-center gap-3 rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-4 py-3 text-indigo-700">
 <span className="font-medium">Nexora is thinking…</span>
 <span aria-hidden="true" className="flex gap-1">{[0,1,2].map(i=><span key={i} className="h-1.5 w-1.5 rounded-full bg-indigo-500 motion-safe:animate-bounce" style={{animationDelay:(i*140)+"ms"}}/>)}</span>
 </div></div>}
 </div>
 {error&&<p role="alert" className="bg-amber-50 p-2 text-sm">{error} <button className="underline" onClick={()=>location.reload()}>Reload</button></p>}
 <footer className="shrink-0 space-y-2 border-t border-slate-200 p-3">
 <div className="flex gap-2 overflow-x-auto pb-1">{prompts.map(q=><button key={q} disabled={!meta||busy} onClick={()=>send(q)} className="shrink-0 rounded-full border border-indigo-200 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50">{q}</button>)}</div>
 <form onSubmit={e=>{e.preventDefault();send(text)}} className="flex items-center rounded-xl border border-slate-300 p-2 focus-within:border-indigo-500">
 <textarea aria-label="Ask Nexora" rows={2} maxLength={500} value={text} disabled={busy} onChange={e=>setText(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();send(text)}}} className="min-w-0 flex-1 resize-none p-1 text-sm outline-none" placeholder="Ask about this data or Nexora…"/>
 <button disabled={!meta||!text.trim()||busy} aria-label="Send" className="rounded-xl bg-indigo-600 p-3 text-white disabled:opacity-40"><Send size={18}/></button></form>
 {meta?.model&&<label className="block text-xs leading-5"><input type="checkbox" checked={cloud} onChange={e=>setCloud(e.target.checked)}/> Allow Groq ({meta.model}) to interpret unmatched questions using your text, page, column names and prior measure.</label>}
 {cloud&&<div className="flex items-center gap-2 text-xs"><button type="button" disabled={busy} onClick={probe} className="shrink-0 rounded-lg bg-indigo-700 px-3 py-2 font-semibold text-white disabled:opacity-50">Test Groq</button><span role="status">{check||"Uses a sample question only"}</span></div>}
 <p className="text-xs text-slate-500">{cloud?"Groq optional":"Local only"} · History saved in MySQL · Latest 50 shown</p>
 </footer></section>
}
export function AssistantDock(){
 const path=usePathname();
 const [open,setOpen]=useState(false);
 const [selected,select]=useState("");
 const [list,setList]=useState<{id:number;name:string}[]>([]);
 const [failed,fail]=useState(false);
 const fixed=path.match(/^\/datasets\/(\d+)/)?.[1];
 const active=fixed||selected;
 useEffect(()=>{
  setOpen(false);setList([]);select("");fail(false);
  const choose=(e:Event)=>select(String((e as CustomEvent).detail||""));
  const show=()=>setOpen(true);
  window.addEventListener("nexora:dataset",choose);
  window.addEventListener("nexora:open",show);
  return ()=>{window.removeEventListener("nexora:dataset",choose);window.removeEventListener("nexora:open",show)};
 },[path]);
 useEffect(()=>{
  if(!open||fixed)return;
  const c=new AbortController();
  api.get("/upload/datasets",{signal:c.signal}).then(({data})=>setList(data.datasets||[])).catch(()=>{if(!c.signal.aborted)fail(true)});
  return ()=>c.abort();
 },[open,fixed]);
 if(!/^\/(dashboard|datasets|reports|settings|analytics|ai-models|profile|search)(\/|$)/.test(path)||path.endsWith("/ask-nexora"))return null;
 return open?<aside aria-label="Ask Nexora" className="nx-dock fixed bottom-3 right-3 z-[90] flex h-[min(760px,92dvh)] w-[min(440px,94vw)] flex-col rounded-3xl border border-slate-200 bg-white p-2 text-slate-950 shadow-2xl">
 <div className="flex items-center gap-2 px-2 py-2"><strong className="flex-1 text-sm">Ask Nexora</strong>
 {active&&<Link className="p-2" aria-label="Full page" href={"/datasets/"+active+"/ask-nexora"}><Maximize2 size={16}/></Link>}
 <button aria-label="Close" className="p-2" onClick={()=>setOpen(false)}><X size={18}/></button></div>
 {!fixed&&<select aria-label="Chat dataset" className="mb-2 rounded-lg border border-slate-200 p-2 text-sm" value={selected} onChange={e=>select(e.target.value)}><option value="">Choose a dataset</option>{list.map(d=><option key={d.id} value={d.id}>{d.name} · #{d.id}</option>)}</select>}
 {active?<div className="min-h-0 flex-1"><Chat key={active} id={active} compact/></div>:<div className="p-4 text-sm">{failed?"Could not load datasets.":"Select a CSV above, or upload one to get started."}<Link href="/datasets?upload=1" className="mt-3 block text-indigo-700">Upload dataset →</Link></div>}
 </aside>:<button onClick={()=>setOpen(true)} className="fixed bottom-5 right-5 z-[45] flex items-center gap-2 rounded-full bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-lg hover:bg-indigo-700" aria-label="Ask Nexora"><MessageSquareText size={20}/><span className="hidden sm:inline">Ask Nexora</span></button>;
}
