const db=require("./config/db");
const {create}=require("./services/owner");
(async()=>{
 const {NX_ADMIN_EMAIL:email,NX_ADMIN_PASS:password,NX_ADMIN_CONFIRM:confirm}=process.env;
 if(password!==confirm)throw Object.assign(Error("Passwords do not match."),{publicStatus:400});
 await create(email,password,process.argv.includes("--reset"));
 console.log("Administrator saved. Sign in at http://localhost:8080/admin/login");
})().catch(e=>{
 console.error(e.publicStatus?e.message:e.code==="ER_DUP_ENTRY"?"An administrator already exists. Use the existing login or run Configure-Admin.ps1 -Reset.":"Setup failed. Check MySQL permissions and connection. "+(e.code||""));
 process.exitCode=1;
}).finally(()=>db.end());
