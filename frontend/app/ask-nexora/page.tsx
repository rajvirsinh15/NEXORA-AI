"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import WorkspaceShell from "@/components/WorkspaceShell";
import api from "@/lib/api";
export default function Page(){
 const [list,setList]=useState<{id:number;original_filename:string;name:string}[]>([]);
 const [status,setStatus]=useState("Loading datasets…");
 useEffect(()=>{api.get("/upload/datasets").then(({data})=>{
 setList(data.datasets);setStatus(data.datasets.length?"Select a file to resume its conversation.":"Upload a CSV to start.");
 }).catch(()=>setStatus("Could not load your datasets."))},[]);
 return <WorkspaceShell title="Ask Nexora" eyebrow="Conversations">
 <h2 className="mb-4 text-lg font-semibold">{status}</h2>
 {list.map(d=><Link key={d.id} className="mb-3 block rounded-xl border border-slate-200 bg-white p-5 text-indigo-800" href={"/datasets/"+d.id+"/ask-nexora"}>{d.original_filename||d.name} · #{d.id} →</Link>)}
 <Link href="/datasets?upload=1" className="text-indigo-700">Upload a CSV</Link></WorkspaceShell>
}
