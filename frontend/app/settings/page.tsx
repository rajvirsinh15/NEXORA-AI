"use client";
import {useEffect,useState} from "react";
import WorkspaceShell from "@/components/WorkspaceShell";
export default function Settings(){
 const [name,setName]=useState("");
 const [email,setEmail]=useState("");
 const [confirm,setConfirm]=useState(false);
 useEffect(()=>{try{const u=JSON.parse(localStorage.getItem("user")||"{}");setName(u.name);setEmail(u.email)}catch{}},[]);
 return <WorkspaceShell title="Settings" eyebrow="Account">
 <section className="max-w-xl rounded-2xl border border-slate-200 bg-white p-7">
 <h2 className="text-lg font-semibold">{name||"Local account"}</h2><p className="mb-6 break-all text-slate-600">{email}</p>
 <h3 className="border-t border-slate-200 pt-5 font-semibold">Browser session</h3>
 <p className="my-3 text-sm text-slate-600">Signing out removes your login from this browser. Your datasets stay in MySQL and local storage on the server.</p>
 <button className="rounded-xl bg-indigo-600 px-4 py-2 text-white" onClick={()=>{if(!confirm)return setConfirm(true);localStorage.removeItem("token");localStorage.removeItem("user");window.location.replace("/login")}}>{confirm?"Confirm sign out":"Sign out"}</button>
 {confirm&&<button className="ml-4" onClick={()=>setConfirm(false)}>Cancel</button>}
 </section></WorkspaceShell>
}
