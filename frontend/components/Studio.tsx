"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {ArrowRight,BarChart3,BrainCircuit,Database,Download,Layers3,LineChart,MessageSquareText,Plus,RefreshCw,Search} from "lucide-react";
import api from "@/lib/api";
import WorkspaceShell from "./WorkspaceShell";

type Data = {id:number;name:string;original_filename?:string;row_count:number|null;column_count:number|null;file_size:number;status:string;created_at:string};
const workflows=[
 {key:"preprocessing",label:"Prepare data",icon:Layers3},
 {key:"analytics",label:"Analytics",icon:BarChart3},
 {key:"visualization",label:"Visualize",icon:LineChart},
 {key:"ml",label:"Train a model",icon:BrainCircuit},
 {key:"ask-nexora",label:"Ask Nexora",icon:MessageSquareText}
];
const fmt=(n:number|null)=>n==null?"—":Number(n).toLocaleString("en-IN");
const label=(d:Data)=>d.original_filename||d.name||"Dataset "+d.id;
const primary="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50";
const panel="rounded-2xl border border-slate-200 bg-white shadow-sm";
export default function Studio({reports=false}:{reports?:boolean}){
 const [list,setList]=useState<Data[]>([]);
 const [selected,select]=useState(0);
 const [loading,load]=useState(true);
 const [error,fail]=useState("");
 const [message,notify]=useState("");
 const [busy,setBusy]=useState(false);
 const [query,search]=useState("");
 const [tool,setTool]=useState("");
 const [revision,refresh]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();
  const params=new URLSearchParams(window.location.search);
  setTool(params.get("tool")||"");
  load(true);fail("");
  api.get("/upload/datasets",{signal:controller.signal}).then(({data})=>{
   if(!Array.isArray(data.datasets))throw Error();
   const rows:Data[]=data.datasets;
   setList(rows);
   select(prev=>rows.find(d=>d.id===(Number(params.get("id"))||prev))?.id??rows[0]?.id??0);
  }).catch(()=>{if(!controller.signal.aborted)fail("Could not load your datasets. Check the backend and refresh.")})
   .finally(()=>{if(!controller.signal.aborted)load(false)});
  return ()=>controller.abort();
 },[revision]);
 const [copy,change]=useState({heading:"Upload your first dataset",description:"Upload a dataset to explore your data, create charts and train models.",button:"Choose file",notice:""});
 useEffect(()=>{
  const c=new AbortController();
  api.get("/admin/users/workspace/live",{signal:c.signal}).then(({data})=>{if(!c.signal.aborted&&data?.heading)change(data)}).catch(()=>{});
  return ()=>c.abort();
 },[revision]);
 const active=list.find(d=>d.id===selected);
 useEffect(()=>{window.dispatchEvent(new CustomEvent("nexora:dataset",{detail:selected}))},[selected]);
 const workflow=workflows.find(w=>w.key===tool);
 const filtered=list.filter(d=>label(d).toLowerCase().includes(query.trim().toLowerCase()));
 async function download(){
  if(!active)return;
  setBusy(true);notify("");
  try{
   const result=await api.get("/reports/dataset/"+active.id+"/pdf",{responseType:"blob"});
   if(result.data.type!=="application/pdf")throw Error();
   const url=URL.createObjectURL(result.data);
   const a=document.createElement("a");a.href=url;a.download="Nexora-"+active.id+".pdf";a.click();
   setTimeout(()=>URL.revokeObjectURL(url),30000);
   notify("PDF download started.");
  }catch(e){
   const status=(e as {response?:{status?:number}}).response?.status;
   notify(status===413?"Direct export limit exceeded. Try a smaller CSV.":status===404?"Check the saved file or run analysis first.":"PDF export failed. Check the server and retry.");
  }finally{setBusy(false)}
 }
 return <WorkspaceShell title={reports?"Reports":"Dashboard"} eyebrow="Nexora AI / Workspace" datasetId={active?.id}
 actions={<><button aria-label="Refresh datasets" disabled={loading||busy} onClick={()=>refresh(revision+1)} className="rounded-xl border border-slate-200 p-3"><RefreshCw size={16} className={loading?"animate-spin":""}/></button>
 <Link className={primary} href="/datasets?upload=1"><Plus size={16}/>Upload</Link></>}>
 <div className="space-y-6">
 {!reports&&copy.notice&&<div role="status" className="break-words rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-indigo-900">{copy.notice}</div>}
 {loading?<p role="status">Loading datasets…</p>:error?<p role="alert" className="rounded-xl bg-red-50 p-5 text-red-800">{error}</p>:!active?
 <section className={panel+" break-words p-10 text-center"}><Database className="mx-auto text-indigo-600"/><h2 className="my-4 text-xl font-bold">{copy.heading}</h2><p className="mb-5">{copy.description}</p><Link className={primary} href="/datasets?upload=1">{copy.button}</Link></section>:
 <>
 {!reports&&<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
 {[
 ["Datasets",fmt(list.length)],["Recorded rows",fmt(list.reduce((n,d)=>n+Number(d.row_count||0),0))],
 ["Analyzed",fmt(list.filter(d=>d.status==="analyzed").length)],["Uploaded size",(list.reduce((n,d)=>n+Number(d.file_size||0),0)/1024).toLocaleString("en-IN",{maximumFractionDigits:1})+" KB"]
 ].map(([k,v])=><div key={k} className={panel+" p-5"}><p className="text-xs font-medium text-slate-500">{k}</p><p className="mt-2 text-xl font-bold tracking-tight tabular-nums">{v}</p></div>)}</div>}
 <section className="rounded-3xl bg-linear-to-br from-slate-950 via-indigo-950 to-indigo-900 p-6 text-white sm:p-8">
 <div className="flex flex-wrap items-center justify-between gap-5">
 <div className="min-w-0 flex-1"><label htmlFor="dataset" className="text-xs font-bold uppercase tracking-widest text-indigo-200">{reports?"Report source":workflow?"Choose a dataset for "+workflow.label:"Working dataset"}</label>
 <select id="dataset" disabled={busy} value={selected} onChange={e=>{select(Number(e.target.value));notify("");window.history.replaceState(window.history.state,"",window.location.pathname)}} className="my-3 block w-full max-w-xl truncate rounded-lg border border-white/25 bg-indigo-950 p-3 text-lg font-semibold">{list.map(d=><option key={d.id} value={d.id}>{label(d)} · #{d.id}</option>)}</select>
 <p className="text-sm text-indigo-100">{fmt(active.row_count)} rows · {fmt(active.column_count)} columns · {active.status}</p></div>
 <Link href={"/datasets/"+selected} className="flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-indigo-950">Open dataset <ArrowRight size={16}/></Link></div>
 {reports?<div className="mt-6"><p className="mb-4 text-sm text-indigo-100">CSV reports use the latest version and include its saved model when available. Limit of 5 MB, 20,000 rows and 60 columns. Other formats require saved analysis.</p><button className={primary} disabled={busy} onClick={download}><Download size={16}/>{busy?"Generating…":"Download PDF"}</button><p role="status" className="mt-3 text-sm">{message}</p></div>:
 <div className="mt-6 flex flex-wrap gap-2">{workflows.map(({key,label,icon:Icon})=><Link key={key} className={"inline-flex items-center gap-2 rounded-lg px-3 py-3 text-sm font-medium hover:bg-white/25 "+(tool===key?"bg-indigo-600":"bg-white/10")} href={"/datasets/"+selected+"/"+key}><Icon size={16}/>{label}</Link>)}
 <Link href={"/reports?id="+selected} className="rounded-lg bg-white/10 p-3 text-sm hover:bg-white/25">PDF report</Link></div>}
 </section>
 {!reports&&<Breakdown key={selected} id={selected}/>}
 <section className={panel+" overflow-hidden"}>
 <div className="flex flex-wrap items-center justify-between gap-3 p-5"><h2 className="font-bold">Your datasets</h2><label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm"><Search size={15}/><input aria-label="Search datasets" value={query} onChange={e=>search(e.target.value)} placeholder="Search files"/></label></div>
 {filtered.slice(0,8).map(d=><button key={d.id} disabled={busy} onClick={()=>{select(d.id);notify("");window.history.replaceState(window.history.state,"",window.location.pathname);window.scrollTo({top:0,behavior:"smooth"})}} aria-pressed={d.id===selected} className="flex w-full items-center gap-4 border-t border-slate-100 p-5 text-left text-sm hover:bg-slate-50 aria-pressed:bg-indigo-50"><Database size={17} className="shrink-0 text-indigo-600"/><span className="flex-1 truncate font-semibold">{label(d)} · #{d.id}</span><span className="hidden text-slate-500 sm:block">{fmt(d.row_count)} rows</span><span className="text-xs">{d.status}</span><ArrowRight size={15}/></button>)}
 {!filtered.length&&<p className="p-5">No matching files.</p>}
 <Link className="block border-t border-slate-100 p-5 text-sm font-semibold text-indigo-700" href="/datasets">View all datasets →</Link></section>
 </>}
 </div></WorkspaceShell>
}

function Breakdown({id}:{id:number}){
 const [records,setRecords]=useState<Record<string,unknown>[]>([]);
 const [fields,setFields]=useState<string[]>([]);
 const [field,choose]=useState("");
 const [note,setNote]=useState("Loading preview…");
 const [total,setTotal]=useState(0);
 useEffect(()=>{
  const request=new AbortController();
  api.get("/upload/datasets/"+id+"/preview",{signal:request.signal}).then(({data})=>{
   const p=data.preview;
   if(!p?.headers?.length||!p.rows?.length){setNote("No preview rows available.");return}
   setRecords(p.rows);setFields(p.headers);choose(p.headers[0]);setTotal(p.totalRows);setNote("");
  }).catch(()=>{if(!request.signal.aborted)setNote("Preview unavailable. Open the dataset to review the file.")});
  return ()=>request.abort();
 },[id]);
 const counts=new Map<string,number>();
 for(const row of records){
  const value=String(row[field]??"").trim()||"(Missing)";
  counts.set(value,(counts.get(value)||0)+1);
 }
 const groups=Array.from(counts).sort((a,b)=>b[1]-a[1]).slice(0,5);
 return <section className={panel+" p-6"}>
 <div className="flex flex-wrap items-center justify-between gap-4">
 <div><h2 className="font-bold">Most frequent values</h2>
 <p className="mt-1 text-xs text-slate-600">{note||("Original upload · "+(total>records.length?"first "+records.length+" of "+total:"all "+records.length)+" rows · "+counts.size+" distinct values")}</p></div>
 {!note&&<select aria-label="Group preview by column" value={field} onChange={e=>choose(e.target.value)} className="max-w-full rounded-lg border border-slate-200 px-3 py-2 text-sm">{fields.map((h,i)=><option key={i} value={h}>{h}</option>)}</select>}</div>
 {groups.map(([name,n])=><div key={name} className="mt-4 grid grid-cols-[minmax(0,1fr)_3fr_5rem] items-center gap-3 text-sm">
 <span title={name} className="truncate">{name}</span><div className="h-3 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-500" style={{width:(100*n/records.length)+"%"}}/></div>
 <span className="text-right tabular-nums">{n} · {Math.round(100*n/records.length)}%</span></div>)}
 </section>
}