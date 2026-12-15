// Encrypted local backup for the single-machine Docker Compose deployment.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const {spawn,execFileSync}=require("node:child_process");
const {pipeline}=require("node:stream/promises");
const {Writable}=require("node:stream");
const magic=Buffer.from("NXBKP001");
const names=["source.tar.gz","database.sql","files.tar.gz"];
const pass=process.env.NEXORA_ARCHIVE_SECRET;
delete process.env.NEXORA_ARCHIVE_SECRET;
function derive(salt){
 if(!pass||pass.length<16)throw Error("Use at least 16 characters.");
 return crypto.scryptSync(pass,salt,32,{N:65536,r:8,p:1,maxmem:128*1024*1024});
}
async function encrypt(input,output,name){
 const salt=crypto.randomBytes(16),iv=crypto.randomBytes(12);
 const cipher=crypto.createCipheriv("aes-256-gcm",derive(salt),iv);
 cipher.setAAD(Buffer.from(name));
 fs.writeFileSync(output,Buffer.concat([magic,salt,iv]),{flag:"wx",mode:0o600});
 await pipeline(input,cipher,fs.createWriteStream(output,{flags:"a"}));
 fs.appendFileSync(output,cipher.getAuthTag());
}
async function decrypt(input,name,output){
 const size=fs.statSync(input).size;
 if(size<=52)throw Error("Empty or truncated backup");
 const fd=fs.openSync(input,"r"),header=Buffer.alloc(36),tag=Buffer.alloc(16);
 try{fs.readSync(fd,header,0,36,0);fs.readSync(fd,tag,0,16,size-16)}finally{fs.closeSync(fd)}
 if(!header.subarray(0,8).equals(magic))throw Error("Invalid archive");
 const decipher=crypto.createDecipheriv("aes-256-gcm",derive(header.subarray(8,24)),header.subarray(24));
 decipher.setAAD(Buffer.from(name));decipher.setAuthTag(tag);
 const sink=output?fs.createWriteStream(output,{flags:"wx",mode:0o600}):new Writable({write(c,e,cb){cb()}});
 await pipeline(fs.createReadStream(input,{start:36,end:size-17}),decipher,sink);
}
function compose(...args){
 return execFileSync("docker",["compose",...args],{encoding:"utf8",stdio:["ignore","pipe","inherit"]});
}
async function capture(dir,name,cmd,...args){
 const target=path.join(dir,name+".nxenc");
 const p=spawn(cmd,args,{stdio:["ignore","pipe","inherit"]});
 const exit=new Promise((resolve,reject)=>{
  p.once("error",reject);p.once("close",code=>code===0?resolve():reject(Error(name+" failed with exit code "+code)));
 });
 try{await Promise.all([exit,encrypt(p.stdout,target,name)])}
 catch(e){p.kill();throw e}
 await decrypt(target,name);
 console.log("Verified "+name);
}
async function main(){
 const [, ,mode,folder]=process.argv;
 if(!pass||pass.length<16)throw Error("Use at least 16 characters.");
 if(!folder)throw Error("Missing folder.");
 const root=fs.realpathSync(folder);
 if(mode==="decrypt"){
  if(!fs.existsSync(path.join(root,"COMPLETE")))throw Error("Incomplete set.");
  const dest=path.join(root,"decrypted-"+Date.now());
  fs.mkdirSync(dest,{mode:0o700});
  try{for(const n of names)await decrypt(path.join(root,n+".nxenc"),n,path.join(dest,n))}
  catch(e){fs.rmSync(dest,{recursive:true,force:true});throw e}
  console.log("Private files decrypted to "+dest);return;
 }
 if(mode!=="backup")throw Error("Unsupported operation");
 process.chdir(root);
 for(const file of [".env","compose.yaml","backend/server.js","frontend/package.json"])if(!fs.existsSync(file))throw Error("Missing "+file);
 const running=compose("ps","--services","--status","running").trim().split(/\s+/);
 if(!["db","api","web","gateway"].every(s=>running.includes(s)))throw Error("Start the four Nexora Docker services first.");
 const dir=path.join(path.dirname(root),"Nexora-Private-"+new Date().toISOString().replace(/[:.]/g,"-"));
 fs.mkdirSync(dir,{mode:0o700});
 console.log("Private destination "+dir);
 await capture(dir,names[0],"tar","-czf","-","--exclude=.git","--exclude=node_modules","--exclude=.venv","--exclude=.next","--exclude=__pycache__",".");
 try{
  compose("stop","gateway","api");
  await capture(dir,names[1],"docker","compose","exec","-T","db","sh","-c",'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysqldump -uroot --single-transaction --quick --no-tablespaces --set-gtid-purged=OFF --hex-blob "$MYSQL_DATABASE"');
  await capture(dir,names[2],"docker","compose","run","--rm","--no-deps","-T","api","tar","-czf","-","uploads","ml/models");
  fs.writeFileSync(path.join(dir,"COMPLETE"),"Nexora encrypted snapshot v1\n");
 }finally{
  compose("start","api","gateway");
 }
 console.log("Backup complete. Keep the entire folder and passphrase separately.");
}
module.exports={encrypt,decrypt};
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1});
