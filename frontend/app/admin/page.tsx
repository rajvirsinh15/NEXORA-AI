"use client";
import {useEffect,useState,type FormEvent} from "react";
import {LayoutDashboard,Users,Settings2,History,ShieldCheck,LogOut,RefreshCw} from "lucide-react";
import NexoraMark from "@/components/NexoraMark";
import DashboardEditor from "@/components/DashboardEditor";
import api,{key} from "@/lib/ownerApi";
type User={id:number;name:string;email:string;status:string;is_verified:number;last_login:string|null};
type Summary={owner:{email:string};users:User[];usage:{files:number;bytes:string};events:{id:number;event_name:string;target_id:number;happened_at:string}[]};
const tabs=[["Overview",LayoutDashboard],["Users",Users],["Dashboard content",Settings2],["Account activity",History],["Security",ShieldCheck]] as const;
const date=(d:string|null)=>d?new Date(d).toLocaleString("en-IN"):"Never";
function leave(){sessionStorage.removeItem(key);window.location.replace("/admin/login")}
export default function Console(){
 const [data,set]=useState<Summary|null>(null),[tab,select]=useState(0),[search,query]=useState(""),[filter,status]=useState("all"),[msg,note]=useState(""),[busy,wait]=useState(false),[offset,page]=useState(0);
 async function load(){
  const {data}=await api.get<Summary>("/summary");set(data);page(0)
 }
 async function run(fn:()=>Promise<void>){
  if(busy)return;wait(true);note("");
  try{await fn()}catch(e){note((e as {response?:{data?:{message?:string}}}).response?.data?.message||"Request failed. Check the backend and retry.")}finally{wait(false)}
 }
 useEffect(()=>{
  if(!sessionStorage.getItem(key)){leave();return}
  void run(load);
  const check=(e:PageTransitionEvent)=>{if(e.persisted)window.location.reload()};
  const timer=setInterval(()=>{if(Date.now()-last>1800000)leave()},15000);
  let last=Date.now();
  const update=()=>{last=Date.now()};
  window.addEventListener("pageshow",check);window.addEventListener("pointerdown",update);window.addEventListener("keydown",update);
  return ()=>{clearInterval(timer);window.removeEventListener("pageshow",check);window.removeEventListener("pointerdown",update);window.removeEventListener("keydown",update)}
 },[]);
 async function logout(){try{await api.post("/logout")}catch{}finally{leave()}}
 function change(u:User){
  const suspend=u.status==="active";
  if(!window.confirm((suspend?"Suspend":"Reactivate")+" access for "+u.email+"?"))return;
  void run(async()=>{await api.patch("/"+u.id+"/status",{status:suspend?"suspended":"active"});await load();note("Account updated.")})
 }
 function rotate(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const f=new FormData(e.currentTarget);
  if(f.get("password")!==f.get("again")){note("New passwords do not match.");return}
  void run(async()=>{await api.put("/password",{current:f.get("current"),password:f.get("password")});leave()})
 }
 if(!data)return <main className="oa-login"><section><p>{msg||"Checking administrator access…"}</p>{msg&&<button className="oa-btn" onClick={leave}>Return to sign in</button>}</section></main>;
 const active=data.users.filter(u=>u.status==="active").length;
 const matching=data.users.filter(u=>(filter==="all"||filter===u.status)&&(u.email+" "+u.name).toLowerCase().includes(search.toLowerCase().trim()));
 const list=tab===0?data.users.slice(0,5):matching.slice(offset,offset+15);
 return <div className="oa-layout"><aside>
 <div className="oa-brand"><NexoraMark/>Nexora AI</div><small>ADMINISTRATION</small>
 <nav>{tabs.map(([label,Icon],i)=><button key={label} aria-pressed={tab===i} onClick={()=>{select(i);note("")}}><Icon size={17}/>{label}</button>)}</nav>
 <footer><small>ADMINISTRATOR</small><p>{data.owner.email}</p><button onClick={logout}><LogOut size={16}/>Sign out</button></footer>
 </aside><main>
 <header><div><small>CONTROL CENTER</small><h1>{tabs[tab][0]}</h1></div>{tab!==2&&<button className="oa-action" disabled={busy} onClick={()=>run(load)}><RefreshCw size={15}/>Refresh</button>}</header>
 {msg&&<p role="status" className="oa-msg">{msg}</p>}
 {tab===0&&<div className="oa-cards">{[["Workspace users",data.users.length],["Active",active],["Suspended",data.users.length-active],["Uploads",data.usage.files],["Uploaded size",(Number(data.usage.bytes)/1048576).toFixed(2)+" MB"]].map(([k,v])=><div key={k}><p>{k}</p><strong>{v}</strong></div>)}</div>}
 {tab<=1&&<section className="oa-box">
 <header><h2>{tab===0?"Newest accounts":"User directory"}</h2>{tab===0?<button onClick={()=>select(1)}>View all →</button>:<span>{matching.length} results</span>}</header>
 {tab===1&&<div className="oa-filters"><input aria-label="Search" placeholder="Search by name or email" value={search} onChange={e=>{query(e.target.value);page(0)}}/><select aria-label="Account status" value={filter} onChange={e=>{status(e.target.value);page(0)}}><option value="all">All statuses</option><option value="active">Active</option><option value="suspended">Suspended</option></select></div>}
 <div className="oa-scroll"><table><thead><tr><th>Account</th><th>Status</th><th>Verified</th><th>Last login</th><th>Access</th></tr></thead>
 <tbody>{list.map(u=><tr key={u.id}><td><b>{u.name}</b><p>#{u.id} · {u.email}</p></td><td><span className={u.status==="active"?"oa-green":"oa-red"}>{u.status}</span></td><td>{u.is_verified?"Yes":"No"}</td><td>{date(u.last_login)}</td><td><button disabled={busy} className="oa-action" onClick={()=>change(u)}>{u.status==="active"?"Suspend":"Reactivate"}</button></td></tr>)}</tbody></table></div>
 {!list.length&&<p>No matching users.</p>}
 {tab===1&&matching.length>15&&<header><button disabled={!offset} onClick={()=>page(offset-15)}>Previous</button><span>Page {1+offset/15}</span><button disabled={offset+15>=matching.length} onClick={()=>page(offset+15)}>Next</button></header>}
 </section>}
 {tab===2&&<DashboardEditor/>}
 {tab===3&&<section className="oa-box"><h2>Recent access changes</h2><p>Last 30 suspensions and reactivations</p>{!data.events.length&&<p>No access changes recorded yet.</p>}{data.events.map(e=><div className="oa-event" key={e.id}><strong>{e.event_name} · User #{e.target_id}</strong><p>{date(e.happened_at)}</p></div>)}</section>}
 {tab===4&&<section className="oa-box"><h2>Change admin password</h2><p>{data.owner.email} · Changing the password signs out all admin sessions.</p><form onSubmit={rotate}>
 <label>Current password<input type="password" autoComplete="current-password" name="current" required/></label>
 <label>New password<input type="password" autoComplete="new-password" placeholder="At least 12 characters" minLength={12} name="password" required/></label>
 <label>Confirm new password<input type="password" autoComplete="new-password" name="again" required/></label>
 <button disabled={busy} className="oa-btn">Change password and sign out</button></form></section>}
 </main></div>
}
