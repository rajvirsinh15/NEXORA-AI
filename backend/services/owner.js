const db=require("../config/db");
const bcrypt=require("bcrypt");
const {randomBytes}=require("node:crypto");
const {limit,problem}=require("../utils/challenges");
const sessions=new Map();
const ttl=30*60*1000;
setInterval(()=>{for(const [k,v] of sessions)if(v.until<=Date.now())sessions.delete(k)},60000).unref();
async function init(){
 await db.query(`CREATE TABLE IF NOT EXISTS nexora_admins (
 id INT PRIMARY KEY, email VARCHAR(190) NOT NULL UNIQUE, password_hash VARCHAR(100) NOT NULL,
 generation INT UNSIGNED NOT NULL DEFAULT 1, last_login TIMESTAMP NULL DEFAULT NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
 ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
 await db.query(`CREATE TABLE IF NOT EXISTS nexora_admin_events (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, event_name VARCHAR(80) NOT NULL,
 target_id INT NULL, happened_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
 ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
}
function valid(password){
 if(typeof password!=="string"||password.trim().length<12||Buffer.byteLength(password)>72)
  throw problem("Use at least 12 characters and at most 72 bytes.");
}
async function create(email,password,reset=false){
 email=String(email||"").trim().toLowerCase();
 if(!/^[a-z0-9._%+-]+@(gmail|icloud)\.com$/.test(email)||email.length>190)throw problem("Enter a Gmail or iCloud Mail address.");
 valid(password);
 await init();
 const [users]=await db.execute("SELECT password FROM users WHERE email=?",[email]);
 if(users.length&&await bcrypt.compare(password,users[0].password))throw problem("Choose a password different from your workspace password.");
 const hash=await bcrypt.hash(password,12);
 if(reset){
  const [r]=await db.execute("UPDATE nexora_admins SET password_hash=?,generation=generation+1 WHERE id=1 AND email=?",[hash,email]);
  if(!r.affectedRows)throw problem("Enter the existing administrator email.");
 }else{
  await db.execute("INSERT INTO nexora_admins(id,email,password_hash) VALUES(1,?,?)",[email,hash]);
 }
}
function route(fn){return async(req,res,next)=>{
 res.set("Cache-Control","no-store");
 try{await fn(req,res,next)}catch(e){
  if(res.headersSent)return;
  res.status(e.publicStatus||503).json({message:e.publicStatus?e.message:"Admin service unavailable. Check setup and MySQL."});
 }
}}
const login=route(async(req,res)=>{
 limit("owner:"+req.ip,10,900000);
 const {email,password}=req.body||{};
 const [rows]=await db.query("SELECT id,email,password_hash,generation FROM nexora_admins WHERE id=1");
 const u=rows[0];
 if(!u||typeof password!=="string"||Buffer.byteLength(password)>72||!await bcrypt.compare(password,u.password_hash)||typeof email!=="string"||email.trim().toLowerCase()!==u.email)
  throw problem("Incorrect administrator email or password.",401);
 await db.query("UPDATE nexora_admins SET last_login=NOW() WHERE id=1");
 const token=randomBytes(32).toString("hex");
 sessions.set(token,{generation:u.generation,until:Date.now()+ttl});
 res.json({token});
});
const guard=route(async(req,res,next)=>{
 const key=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization||"")?.[1];
 const session=sessions.get(key);
 if(!session||session.until<=Date.now()){sessions.delete(key);throw problem("Sign in to administration.",401)}
 const [rows]=await db.execute("SELECT id,email,last_login FROM nexora_admins WHERE id=1 AND generation=?",[session.generation]);
 if(!rows.length){sessions.delete(key);throw problem("Session expired.",401)}
 session.until=Date.now()+ttl;
 req.owner=rows[0];req.ownerKey=key;
 next();
});
const logout=route(async(req,res)=>{sessions.delete(req.ownerKey);res.sendStatus(204)});
const summary=route(async(req,res)=>{
 const [users]=await db.query("SELECT id,name,email,status,is_verified,last_login,created_at FROM users ORDER BY id DESC");
 const [usage]=await db.query("SELECT COUNT(*) AS files,COALESCE(SUM(file_size),0) AS bytes FROM datasets");
 const [events]=await db.query("SELECT id,event_name,target_id,happened_at FROM nexora_admin_events ORDER BY id DESC LIMIT 30");
 res.json({owner:req.owner,users,usage:usage[0],events});
});
const status=route(async(req,res)=>{
 const id=Number(req.params.id),state=req.body?.status;
 if(!Number.isSafeInteger(id)||id<1||!["active","suspended"].includes(state))throw problem("Invalid user or action.");
 const c=await db.getConnection();
 try{
  await c.beginTransaction();
  const [r]=await c.execute("UPDATE users SET status=? WHERE id=? AND status<>?",[state,id,state]);
  if(!r.affectedRows)throw problem("User changed. Refresh and try again.",409);
  await c.execute("INSERT INTO nexora_admin_events (event_name,target_id) VALUES(?,?)",[state==="active"?"Account reactivated":"Account suspended",id]);
  await c.commit();
 }catch(e){await c.rollback();throw e}finally{c.release()}
 res.sendStatus(204);
});
const rotate=route(async(req,res)=>{
 limit("owner-password:"+req.ip,6,900000);
 const {current,password}=req.body||{};valid(password);
 const [rows]=await db.query("SELECT password_hash FROM nexora_admins WHERE id=1");
 if(typeof current!=="string"||!await bcrypt.compare(current,rows[0].password_hash))throw problem("Current password is incorrect.");
 if(current===password)throw problem("Enter a different new password.");
 const [users]=await db.execute("SELECT password FROM users WHERE email=?",[req.owner.email]);
 if(users.length&&await bcrypt.compare(password,users[0].password))throw problem("Use a different password from your workspace.");
 const [r]=await db.execute("UPDATE nexora_admins SET password_hash=?,generation=generation+1 WHERE id=1 AND password_hash=?",[await bcrypt.hash(password,12),rows[0].password_hash]);
 if(!r.affectedRows)throw problem("Sign in again.",401);
 sessions.clear();res.sendStatus(204);
});
module.exports={login,logout,guard,status,summary,rotate,create};
