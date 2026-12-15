"use client";
import NexoraWave from "@/components/NexoraWave";

import Link from "next/link";
import {useRouter} from "next/navigation";
import {useEffect,useState,type FormEvent} from "react";
import {ArrowRight,Eye,EyeOff,MailCheck,LoaderCircle} from "lucide-react";
import {signIn} from "next-auth/react";
import api from "@/lib/api";
import NexoraMark from "./NexoraMark";
import Appearance from "./Appearance";
type Ticket={id:string;email:string;purpose:"join"|"reset";expires:number;retry:number};
const key="nexora-email-request";
export default function Access({mode,google}:{mode:"login"|"register"|"forgot-password";google:boolean}){
 const router=useRouter(),login=mode==="login";
 const [ticket,setTicket]=useState<Ticket|null>(null),[now,time]=useState(0);
 const [email,setEmail]=useState(""),[password,setPassword]=useState(""),[name,setName]=useState(""),[otp,code]=useState("");
 const [company,setCompany]=useState("");
 const [visible,show]=useState(false),[busy,wait]=useState(false),[error,fail]=useState(""),[info,note]=useState("");
 const [active,activate]=useState(false);
 const [revision,refresh]=useState(0);
 const loginFields=login?{readOnly:!active,onFocus:()=>activate(true),onPointerDown:()=>activate(true)}:{};
 useEffect(()=>{
  if(!login)return;
  const clear=()=>{refresh(n=>n+1);activate(false);setEmail("");setPassword("");show(false);fail("");wait(false)};
  const restore=(e:PageTransitionEvent)=>{if(e.persisted)clear()};
  window.addEventListener("pageshow",restore);
  return ()=>window.removeEventListener("pageshow",restore);
 },[login]);
 const verify=!!ticket,join=!verify&&mode==="register",forgot=!verify&&mode==="forgot-password";
 const reset=verify&&ticket?.purpose==="reset";
 useEffect(()=>{
  if(login)return;
  try{
   const t=JSON.parse(sessionStorage.getItem(key)||"null");
   if(t?.id&&t.expires>Date.now()&&t.purpose===(mode==="register"?"join":"reset")){
    time(Date.now());setEmail(t.email);setTicket(t);
   }
  }catch{}
 },[login,mode]);
 useEffect(()=>{
  if(!verify)return;
  time(Date.now());const timer=setInterval(()=>time(Date.now()),1000);return ()=>clearInterval(timer);
 },[verify]);
 const remaining=Math.max(0,Math.ceil(((ticket?.expires||0)-now)/1000)),retry=Math.max(0,Math.ceil(((ticket?.retry||0)-now)/1000));
 async function send(e?:FormEvent<HTMLFormElement>,resend=false){
  e?.preventDefault();if(busy)return;
  const fields=login&&e?new FormData(e.currentTarget):null;
  const address=fields?String(fields.get("username")??"").trim():email.trim();
  const secret=fields?String(fields.get("password")??""):password;
  if(login&&(!address||!secret)){fail("Enter your email and password.");return}
  if(join&&!/@(gmail|icloud)\.com$/i.test(email.trim())){fail("Use a Gmail (@gmail.com) or iCloud Mail (@icloud.com) address.");return}
  wait(true);fail("");note("");
  try{
   const task=resend?"resend-code":reset?"reset-password":verify?"verify-email":mode;
   const {data}=await api.post("/auth/"+task,{email:address,name:join?name:undefined,company:join?company:undefined,password:forgot||resend||verify&&!reset?undefined:secret,otp:verify&&!resend?otp:undefined,id:ticket?.id,purpose:ticket?.purpose});
   if(login){
    localStorage.setItem("token",data.token);localStorage.setItem("user",JSON.stringify(data.user));
    setPassword("");setEmail("");show(false);activate(false);router.replace(data.user.role==="admin"?"/admin":"/dashboard");return;
   }
   if(verify&&!resend){sessionStorage.removeItem(key);router.replace("/login");setPassword("");code("");return}
   const t:Ticket={id:data.id,expires:data.expires,email:email.trim(),retry:Date.now()+60000,purpose:ticket?.purpose??(join?"join":"reset")};
   sessionStorage.setItem(key,JSON.stringify(t));
   if(resend){code("");setTicket(t);time(Date.now());note("Use the newest code in your inbox.")}
   else {setPassword("");setEmail(t.email);setName("");setCompany("");show(false);time(Date.now());setTicket(t);}
  }catch(err){
   fail((err as {response?:{data?:{message?:string}}}).response?.data?.message||"Could not complete your request. Check your connection and try again.");
  }finally{wait(false)}
 }
 const title=verify?(reset?"Reset password":"Verify email"):login?"Sign in":join?"Create your account":"Forgot your password?";
 function restart(){
  sessionStorage.removeItem(key);setTicket(null);setPassword("");code("");show(false);fail("");note("");
 }
 return <main className="nx-access">
 <header><Link href="/"><NexoraMark/> Nexora AI</Link><Appearance/></header>
 <section className="nx-entry">
 <aside>
 <small>NEXORA AI &nbsp; / &nbsp; DATA WORKSPACE</small>
 <h2>Explore your<br/> <em>data.</em></h2>
 <p>Prepare datasets, build charts and compare models in one workspace.</p>
 <NexoraWave/>
 </aside>
 <article>
 {verify?<MailCheck size={38}/>:login?null:<small>{join?"NEW WORKSPACE":"ACCOUNT RECOVERY"}</small>}
 <h1>{title}</h1>
 <p>{verify?<>{reset?"If your account is active, check ":"Enter the six-digit code sent to "}<strong>{email}</strong>. Keep this tab open.</>:login?null:join?"We’ll send a verification code to your email.":"Enter your account email to request a recovery code."}</p>
 <form key={verify?"code":revision} className={login?"nx-manual":undefined} autoComplete="on" onSubmit={send}>
 {join&&<label>Full name<input autoComplete="name" required maxLength={100} value={name} onChange={e=>setName(e.target.value)} placeholder="Your name"/></label>}
 {join&&<label>Company (optional)<input autoComplete="organization" maxLength={100} value={company} onChange={e=>setCompany(e.target.value)} placeholder="Organization or university"/></label>}
 {!verify&&<label>Email address<input {...loginFields} name="username" type="email" autoComplete={login?"username":"email"} required maxLength={100} value={login?undefined:email} onChange={e=>{if(!login)setEmail(e.target.value)}} placeholder="Enter your email address"/>{join&&<span>Gmail and iCloud Mail only</span>}</label>}
 {verify&&<label>Verification code<input className="nx-digits" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required placeholder="000000" value={otp} onChange={e=>code(e.target.value.replace(/\D/g,"").slice(0,6))}/><span aria-live="off">{remaining?"Expires in "+Math.floor(remaining/60)+":"+String(remaining%60).padStart(2,"0"):"Code expired. Start again."}</span></label>}
 {(join||login||reset)&&<div><label htmlFor="nx-secret">{reset?"New password":"Password"}</label><div className="nx-pass"><input {...loginFields} name="password" id="nx-secret" type={visible?"text":"password"} autoComplete={login?"current-password":"new-password"} required minLength={login?1:8} value={login?undefined:password} onChange={e=>{if(!login)setPassword(e.target.value)}} placeholder={login?"Enter your password":"At least 8 characters"}/><button type="button" aria-label={visible?"Hide password":"Show password"} onClick={()=>show(!visible)}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button></div></div>}
 {login&&<Link href="/forgot-password">Forgot password?</Link>}
 {error&&<div role="alert">{error}</div>}{info&&<p role="status">{info}</p>}
 <button className="nx-submit" disabled={busy||(verify&&!remaining)}>{busy?<><LoaderCircle className="animate-spin" size={18}/> Please wait…</>:<>{login?"Sign in":verify?(reset?"Update password":"Verify email"):"Send verification code"}<ArrowRight size={18}/></>}</button>
 {verify&&<div className="nx-again"><button type="button" disabled={busy} onClick={restart}>Start again</button><button type="button" disabled={busy||!!retry||!remaining} onClick={()=>send(undefined,true)}>{retry?"Resend in "+retry+"s":"Resend code"}</button></div>}
 {google&&login&&<button type="button" onClick={()=>signIn("google",{callbackUrl:"/dashboard"})}>Continue with Google</button>}
 </form>
 <p className="nx-bottom">{login?<>New to Nexora? <Link href="/register">Create an account</Link></>:<Link href="/login">Back to sign in</Link>}</p>
 {login&&<div className="mt-5 text-center"><a href="/admin/login" onClick={e=>{if(location.hostname==="localhost"&&location.port==="8080"){e.preventDefault();location.assign("http://127.0.0.1:8080/admin/login")}}}>Admin sign in →</a></div>}</article></section></main>
}
