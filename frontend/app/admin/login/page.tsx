"use client";
import {useEffect,useState,type FormEvent} from "react";
import {ShieldCheck,ArrowRight} from "lucide-react";
import NexoraMark from "@/components/NexoraMark";
import api,{key} from "@/lib/ownerApi";
export default function Login(){
 const [busy,set]=useState(false),[error,fail]=useState("");
 const [active,unlock]=useState(false),[revision,reset]=useState(0);
 useEffect(()=>{
  if(location.hostname==="localhost"&&location.port==="8080"){
   location.replace("http://127.0.0.1:8080/admin/login");return;
  }
  function restore(event:PageTransitionEvent){
   if(event.persisted){unlock(false);reset(n=>n+1);fail("");set(false)}
  }
  window.addEventListener("pageshow",restore);
  return ()=>window.removeEventListener("pageshow",restore);
 },[]);
 const fields={readOnly:!active,onPointerDown:()=>unlock(true),onFocus:()=>unlock(true)};
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(busy)return;
  const form=new FormData(e.currentTarget);
  set(true);fail("");
  try{
   const {data}=await api.post("/login",{email:form.get("admin_email"),password:form.get("admin_password")});
   sessionStorage.setItem(key,data.token);window.location.replace("/admin");
  }catch(err){fail((err as {response?:{data?:{message?:string}}}).response?.data?.message||"Cannot reach the admin service. Check the backend.");set(false)}
 }
 return <main className="oa-login"><section>
 <div className="oa-brand"><NexoraMark/>Nexora AI</div>
 <ShieldCheck size={32} color="#72ead2"/><h1>Admin sign in</h1>
 <p>Use your administrator credentials to manage Nexora.</p>
 <form key={revision} onSubmit={submit}>
 <label>Admin email<input {...fields} name="admin_email" type="email" required autoComplete="section-admin username" placeholder="Enter admin email"/></label>
 <label>Admin password<input {...fields} name="admin_password" type="password" required autoComplete="section-admin current-password" placeholder="Enter admin password"/></label>
 {error&&<p role="alert">{error}</p>}
 <button disabled={busy} className="oa-btn">{busy?"Signing in…":"Open admin console"}<ArrowRight size={17}/></button>
 </form>
 <a href="/login" onClick={e=>{if(location.hostname==="127.0.0.1"&&location.port==="8080"){e.preventDefault();location.assign("http://localhost:8080/login")}}}>Go to workspace sign in</a>
 </section></main>
}
