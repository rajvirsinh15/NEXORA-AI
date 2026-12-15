const fs=require("node:fs"),mailer=require("nodemailer");
async function configure(){
 const user=process.env.NX_MAIL_USER||"",pass=(process.env.NX_MAIL_PASS||"").replace(/\s/g,"");
 if(!/^[a-z0-9.+_-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(user)||! /^[a-z0-9]{16}$/i.test(pass))throw Error();
 const old=fs.readFileSync(".env","utf8");
 await mailer.createTransport({service:"gmail",auth:{user,pass},connectionTimeout:15000,greetingTimeout:10000,socketTimeout:20000}).verify();
 const next=old.replace(/^[ \t]*(?:export[ \t]+)?EMAIL_(USER|PASS)[ \t]*=.*$/gm,"").trimEnd()+'\nEMAIL_USER="'+user+'"\nEMAIL_PASS="'+pass+'"\n';
 const tmp=".env.mail-"+require("node:crypto").randomUUID();
 try{fs.writeFileSync(tmp,next,{mode:0o600,flag:"wx"});fs.renameSync(tmp,".env")}
 finally{fs.rmSync(tmp,{force:true})}
}
configure().catch(()=>{console.error("Could not verify or save Gmail settings. Check the address, App Password and network.");process.exitCode=1});
