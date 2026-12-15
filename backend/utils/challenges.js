// One local Node process. Restarting the service invalidates outstanding codes.
const {randomInt,randomBytes,createHmac,timingSafeEqual}=require("node:crypto");
const key=randomBytes(32),pending=new Map(),limits=new Map();
const digest=(id,otp)=>createHmac("sha256",key).update(id+"|"+otp).digest();
const problem=(message,status=400)=>Object.assign(new Error(message),{publicStatus:status});
function sweep(){
 for(const map of [pending,limits])for(const [k,v] of map)if(v.until<=Date.now())map.delete(k);
}
setInterval(sweep,60000).unref();
function limit(k,max,ms){
 let bucket=limits.get(k);
 if(!bucket||bucket.until<=Date.now()){bucket={count:0,until:Date.now()+ms};limits.set(k,bucket)}
 if(++bucket.count>max)throw problem("Too many requests. Please wait and try again.",429);
}
const slot=(purpose,email)=>purpose+"|"+email;
function get({email,purpose,id}){
 const p=pending.get(slot(purpose,email));
 if(!p||p.until<=Date.now()||p.id!==id)throw problem("This request has expired. Start again.");
 return p;
}
async function issue(data,send){
 const {purpose,email}=data,k=slot(purpose,email);
 limit("send:"+email,5,3600000);
 limit("cool:"+email,1,60000);
 const id=randomBytes(24).toString("hex"),code=String(randomInt(100000,1000000));
 const record={...data,id,hash:digest(id,code),left:5,until:Date.now()+600000};
 try{if(!data.skip)await send(email,code,purpose)}catch{
  limits.delete("cool:"+email);
  throw problem("Email delivery failed. Check the sender settings and try again.",503);
 }
 pending.set(k,record);
 return {id,expires:record.until};
}
function consume(input,code){
 const p=get(input),k=slot(p.purpose,p.email);
 if(!timingSafeEqual(p.hash,digest(p.id,String(code)))){
  if(--p.left<=0)pending.delete(k);
  throw problem(p.left?"Incorrect code. Attempts left "+p.left+".":"Attempt limit reached. Start again.");
 }
 pending.delete(k);
 if(p.skip)throw problem("Invalid request.");
 return p;
}
module.exports={limit,problem,issue,get,consume};
