const fs=require("node:fs"),random=()=>require("node:crypto").randomBytes(32).toString("hex");
if(fs.existsSync(".env"))console.log("Existing private settings left untouched.");
else fs.writeFileSync(".env",["DB_SECRET="+random(),"ROOT_SECRET="+random(),"JWT_SECRET="+random(),"EMAIL_USER=","EMAIL_PASS=","GROQ_API_KEY=",""].join("\n"),{mode:0o600,flag:"wx"});
