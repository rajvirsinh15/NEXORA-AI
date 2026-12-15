const db=require("../config/db"),bcrypt=require("bcrypt"),jwt=require("jsonwebtoken");
const mail=require("../utils/sendEmail");
const {limit,problem,issue,get,consume}=require("../utils/challenges");
const handler=fn=>async(req,res)=>{
 res.set("Cache-Control","no-store");
 try{
  const b=req.body||{},email=typeof b.email==="string"?b.email.trim().toLowerCase():"";
  limit("ip:"+req.ip,60,60000);
  if(email.length>100||!/^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/i.test(email))throw problem("Enter a valid email address.");
  const result=await fn({...b,email});
  res.json({success:true,...result});
 }catch(e){
  const status=e.publicStatus||500;
  res.status(status).json({success:false,message:e.publicStatus?e.message:"Unable to complete this request. Please try again."});
 }
};
function check(password){
 if(typeof password!=="string"||password.length<8||Buffer.byteLength(password)>72)throw problem("Use at least 8 characters and up to 72 bytes.");
}
async function lookup(email){
 const [rows]=await db.execute("SELECT * FROM users WHERE email=? LIMIT 1",[email]);return rows[0];
}
function ready(){
 if(!process.env.EMAIL_USER||!process.env.EMAIL_PASS)throw problem("Email delivery is not configured. Run Configure-Email.ps1 on the server.",503);
}
exports.register=handler(async({name,email,password,company})=>{
 if(!/@(gmail|icloud)\.com$/i.test(email.trim()))throw problem("Use a Gmail (@gmail.com) or iCloud Mail (@icloud.com) address.");
 ready();check(password);
 if(typeof name!=="string"||!name.trim()||name.trim().length>100)throw problem("Enter your name.");
 limit("join:"+email,10,900000);
 const user=await lookup(email);
 if(user?.is_verified||user&&user.status!=="active")throw problem("Unable to register. Try signing in or recovering your password.");
 return issue({email,name:name.trim(),company:typeof company==="string"?company.trim().slice(0,100)||null:null,password:await bcrypt.hash(password,12),purpose:"join"},mail);
});
exports.verifyEmail=handler(async({email,id,otp})=>{
 const p=consume({email,id,purpose:"join"},otp);
 const user=await lookup(email);
 if(user){
  const [r]=await db.execute("UPDATE users SET name=?, company_name=?, password=?, is_verified=1 WHERE id=? AND is_verified=0 AND status='active' AND role='user'",[p.name,p.company,p.password,user.id]);
  if(!r.affectedRows)throw problem("Unable to activate account. Try signing in.");
 }else await db.execute("INSERT INTO users(name,email,company_name,password,is_verified) VALUES(?,?,?,?,1)",[p.name,email,p.company,p.password]);
 return {};
});
exports.resend=handler(async({email,id,purpose})=>{
 ready();
 if(!["join","reset"].includes(purpose))throw problem("Invalid request.");
 const p=get({email,id,purpose});
 return issue(p,mail);
});
exports.forgotPassword=handler(async({email})=>{
 ready();
 const u=await lookup(email);
 return issue({email,purpose:"reset",userId:u?.id,skip:!u?.is_verified||u.status!=="active"},mail);
});
exports.resetPassword=handler(async({email,id,otp,password})=>{
 check(password);
 const p=consume({email,id,purpose:"reset"},otp);
 const [r]=await db.execute("UPDATE users SET password=? WHERE id=? AND email=? AND is_verified=1 AND status='active'",[await bcrypt.hash(password,12),p.userId,email]);
 if(!r.affectedRows)throw problem("Unable to update your password.");
 return {};
});
exports.login=handler(async({email,password})=>{
 limit("login:"+email,15,900000);
 const user=await lookup(email);
 if(!user||typeof password!=="string"||!await bcrypt.compare(password,user.password))throw problem("Incorrect email or password.");
 if(!user.is_verified)throw problem("Please register again with this email to complete verification.");
 if(user.status!=="active")throw problem("Account unavailable.",403);
 await db.execute("UPDATE users SET last_login=CURRENT_TIMESTAMP WHERE id=?",[user.id]);
 const role="user";
 const {id,name,status,company_name,is_verified,created_at,last_login}=user;
 const token=jwt.sign({id,email:user.email,role},process.env.JWT_SECRET,{expiresIn:"7d"});
 return {token,user:{id,name,email:user.email,role,status,company_name,is_verified,created_at,last_login}};
});
