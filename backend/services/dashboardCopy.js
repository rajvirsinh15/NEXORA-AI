const db=require("../config/db");
const defaults={heading:"Upload your first dataset",description:"Upload a dataset to explore your data, create charts and train models.",button:"Choose file",notice:""};
const lengths={heading:70,description:200,button:28,notice:180};
let ready;
async function init(){
 if(!ready)ready=db.query(`CREATE TABLE IF NOT EXISTS nexora_dashboard_versions (
 revision INT UNSIGNED PRIMARY KEY, editor INT NOT NULL,
 heading VARCHAR(70) NOT NULL, description VARCHAR(200) NOT NULL,
 button VARCHAR(28) NOT NULL, notice VARCHAR(180) NOT NULL,
 published_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
 ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`).catch(e=>{ready=null;throw e});
 await ready;
}
async function read(req,res,history){
 res.set("Cache-Control","no-store");
 try{
  await init();
  const [rows]=await db.query(history?
   "SELECT revision,editor,published_at,heading,description,button,notice FROM nexora_dashboard_versions ORDER BY revision DESC LIMIT 10":
   "SELECT heading,description,button,notice FROM nexora_dashboard_versions ORDER BY revision DESC LIMIT 1");
  res.json(history?{rows,defaults}:rows[0]||defaults);
 }catch{res.sendStatus(503)}
}
async function publish(req,res){
 const body=req.body||{},v=body.revision;
 if(!Number.isSafeInteger(v)||v<0||v>=4294967295)return res.sendStatus(400);
 const values=[];
 for(const [key,max] of Object.entries(lengths)){
  const field=body[key];
  if(typeof field!=="string"||field.trim().length>max||(!field.trim()&&key!=="notice")||/[\x00-\x1f<>]/.test(field))return res.sendStatus(400);
  values.push(field.trim());
 }
 try{
  await init();
  const [rows]=await db.query("SELECT MAX(revision) AS current_version FROM nexora_dashboard_versions");
  if((rows[0].current_version??0)!==v)return res.sendStatus(409);
  await db.execute("INSERT INTO nexora_dashboard_versions (revision,editor,heading,description,button,notice) VALUES(?,?,?,?,?,?)",[v+1,-req.owner.id,...values]);
  res.json({revision:v+1});
 }catch(e){res.sendStatus(e.code==="ER_DUP_ENTRY"?409:503)}
}
module.exports={publish,live:(req,res)=>read(req,res,false),history:(req,res)=>read(req,res,true)};
