"use strict";
const fs=require("node:fs");
const path=require("node:path");
const router=require("./services/nexoraRouter");
const usable=id=>typeof id==="string"&&/^[a-z0-9_./-]{1,120}$/i.test(id)&&!(/whisper|tts|guard|moderation|safeguard|prompt-guard|embed|speech|audio|orpheus|compound/i.test(id));
function candidates(data,current){
 const ids=[...new Set(data.filter(v=>v.active!==false&&usable(v.id)).map(v=>v.id))];
 const preferred=[current,"llama-3.3-70b-versatile","llama-3.1-8b-instant","openai/gpt-oss-20b","qwen/qwen3-32b","openai/gpt-oss-120b"];
 return [...new Set([...preferred.filter(x=>ids.includes(x)),...ids])];
}
async function select(){
 const key=process.env.GROQ_API_KEY?.trim();
 if(!key){console.log("GROQ_API_KEY missing in backend .env");return}
 const res=await fetch("https://api.groq.com/openai/v1/models",{headers:{Authorization:"Bearer "+key},signal:AbortSignal.timeout(12000)});
 if(!res.ok){console.log("Model list HTTP",res.status,({401:"Check your API key privately.",403:"Account access denied.",429:"Rate limit. Retry later.",404:"Model list endpoint unavailable."})[res.status]||"Groq unavailable.");return}
 const data=await res.json();
 if(!Array.isArray(data.data)){console.log("Unexpected model list format");return}
 const ids=candidates(data.data,router.model());
 console.log("Chat candidates:",ids.join(", ")||"none");
 const old=process.env.NEXORA_CHAT_MODEL;
 try{
  for(const id of ids.slice(0,4)){
   process.env.NEXORA_CHAT_MODEL=id;
   try{
    const trace={};
    const task=await router.route("Calculate total revenue by city using sum, column revenue and group city.",["revenue","city"],"analytics",null,trace);
    if(task==="sum revenue by city"){console.log("Verified:",trace.model,"using",trace.transport);return id}
    console.log(id,"returned an unexpected calculation.");
   }catch(e){
    const reason=router.explain(e);
    console.log(id,reason);
    if(/HTTP (401|429|5\d\d)|Network|timed out|DNS/.test(reason))break;
   }
  }
 }finally{if(old===undefined)delete process.env.NEXORA_CHAT_MODEL;else process.env.NEXORA_CHAT_MODEL=old}
}
function update(text,id){
 if(!usable(id))throw Error("Invalid model");
 const setting='NEXORA_CHAT_MODEL="'+id+'"';
 return /^\s*NEXORA_CHAT_MODEL\s*=/m.test(text)?text.replace(/^[ \t]*NEXORA_CHAT_MODEL[ \t]*=.*$/gm,setting):text.trimEnd()+"\r\n"+setting+"\r\n";
}
async function main(){
 const file=path.join(__dirname,".env");
 require("dotenv").config({path:file,quiet:true});
 const id=await select();
 if(!id){console.log("No verified model. Configuration unchanged.");process.exitCode=1;return}
 const tmp=file+".chat-"+process.pid;
 try{
  fs.writeFileSync(tmp,update(fs.readFileSync(file,"utf8"),id),{flag:"wx",mode:0o600});
  fs.renameSync(tmp,file);
 }finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}
 console.log("Saved chat model:",id);
}
if(require.main===module)main().catch(e=>{console.log("Check failed:",e.code==="EPERM"?"Cannot update .env":router.explain(e));process.exitCode=1});
module.exports={candidates,update,select};
