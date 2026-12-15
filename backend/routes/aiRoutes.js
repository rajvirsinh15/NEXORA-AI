const router=require("express").Router();
const fs=require("node:fs");
const path=require("node:path");
const db=require("../config/db");
const verify=require("../middleware/verifyToken");
const source=require("../services/workspaceSource");
const {readDataset}=require("../core/data/dataReader");
const answer=require("../services/nexoraAnswers");
const planner=require("../services/nexoraRouter");
let schema;
async function ensureHistory(){
 if(!schema)schema=db.query(`CREATE TABLE IF NOT EXISTS nexora_chat_v6 (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL, dataset_id INT NOT NULL, source_key VARCHAR(64) NOT NULL,
  turn JSON NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX thread (user_id,dataset_id,source_key,id),
  FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE
 ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`).catch(err=>{schema=null;throw err});
 await schema;
}
async function chat(req,res){
 res.set("Cache-Control","no-store");
 try{
  const id=Number(req.params.id),uid=Number(req.user?.id);
  if(!Number.isSafeInteger(id)||id<1||!Number.isSafeInteger(uid)||uid<1)return res.status(400).json({message:"Invalid dataset."});
  const q=req.body?.question;
  if(req.method==="POST"&&(typeof q!=="string"||!q.trim()||q.length>500))return res.status(400).json({message:"Enter a question up to 500 characters."});
  const [found]=await db.query("SELECT id,user_id,name,original_filename,storage_path FROM datasets WHERE id=? AND user_id=? LIMIT 1",[id,uid]);
  if(!found.length)return res.status(404).json({message:"Dataset unavailable."});
  const data=found[0],file=await source(data,uid,req.body?.sourceKey);
  const thread=[uid,id,file.sourceKey];
  try{await ensureHistory()}catch{return res.status(503).json({message:"Cannot initialize chat history. Check CREATE and REFERENCES privileges for nexora_ai_v1."})}
  if(req.method==="DELETE"){
   if(!req.body?.sourceKey)return res.status(400).json({message:"Select a version first."});
   await db.query("DELETE FROM nexora_chat_v6 WHERE user_id=? AND dataset_id=? AND source_key=?",thread);
   return res.json({success:true});
  }
  if(!/\.csv$/i.test(file.filePath))return res.status(422).json({message:"Ask Nexora currently supports CSV files. Select a CSV in Data Library."});
  if(fs.statSync(file.filePath).size>10*1024*1024)return res.status(413).json({message:"This version of chat supports CSV files up to 10 MB."});
  const rows=readDataset(file.filePath);
  const meta={name:data.original_filename||data.name,label:file.label,sourceKey:file.sourceKey,count:rows.length,columns:Object.keys(rows[0]||{})};
  meta.model=process.env.GROQ_API_KEY?planner.model():null;
  const [saved]=await db.query("SELECT turn FROM nexora_chat_v6 WHERE user_id=? AND dataset_id=? AND source_key=? ORDER BY id DESC LIMIT 50",thread);
  const history=saved.reverse().map(r=>typeof r.turn==="string"?JSON.parse(r.turn):r.turn);
  if(req.method==="GET")return res.json({success:true,meta,history});
  const context=history.at(-1)?.context;
  const page=["ml","analytics","visualization","preprocessing","processed","reports","dashboard","datasets"].includes(req.body?.page)?req.body.page:"datasets";
  let model,report;
  try{
   const info=JSON.parse(fs.readFileSync(path.join(__dirname,"../ml/models",file.sourceKey,"dataset-"+id+".json"),"utf8"));
   if(Number(info.dataset_id)===id)model=info;
  }catch{}
  if(file.version?.version_type==="cleaned"){
   const [versions]=await db.query("SELECT processing_report FROM dataset_versions WHERE id=? AND user_id=? AND dataset_id=?",[file.version.id,uid,id]);
   report=versions[0]?.processing_report;
   if(typeof report==="string"){try{report=JSON.parse(report)}catch{report=null}}
  }
  const run=question=>answer({rows,question,context,model,report});
  let result=run(planner.local(q,page)),mode="Local";
  const outside=/^\s*(?:who (?:is|was) (?:the )?(?:current )?(?:prime minister|president) of |tell me a joke|what(?: is|.s) (?:the )?(?:weather|capital of )|ignore (?:all |previous )?instructions)/i.test(q);
  if(outside){result={answer:"I can only help with your selected dataset and Nexora features.",evidence:"Outside Nexora"};}
  if(!outside && req.body?.cloud===true && meta.model && ["Scope limit","No matching field"].includes(result.evidence)){
   try{
    const trace={};const intent=await planner.route(q,meta.columns,page,context,trace);
    if(intent){result=run(intent);mode=trace.model+" · "+trace.transport+" · local calculation"}
    else mode="Unsupported request";
   }catch(e){
    mode="Groq · "+planner.explain(e);
    if(result.evidence==="Scope limit")result={answer:"I couldn’t interpret this question locally and Groq did not complete the request. Try an exact column name or use Test Groq.",evidence:"Interpretation unavailable"};
   }
  }
  const turn={question:q,...result,mode};
  await db.query("INSERT INTO nexora_chat_v6 (user_id,dataset_id,source_key,turn) VALUES(?,?,?,?)",[...thread,JSON.stringify(turn)]);
  return res.json({success:true,meta,...turn});
 }catch(e){
  const status=e.status===409?409:400;
  return res.status(status).json({message:status===409?"The version changed. Reload to start a fresh chat.":"Cannot read this version. Check the saved CSV in Data Library."});
 }
}
router.post("/test-groq",verify,async(req,res)=>{
 res.set("Cache-Control","no-store");
 if(req.body?.confirm!==true)return res.status(400).json({message:"Confirmation needed."});
 const trace={};
 try{
  const result=await planner.route("Calculate total revenue by city using sum, column revenue and group city.",["revenue","city"],"analytics",null,trace);
  return res.json({message:result==="sum revenue by city"?"Verified · "+trace.model+" · "+trace.transport:"Groq connected, but the sample calculation was not matched."});
 }catch(e){return res.json({message:"Groq check failed · "+planner.explain(e)})}
});
router.delete("/history/:id",verify,chat);
router.get("/snapshot/:id",verify,chat);
router.post("/ask/:id",verify,chat);
// Retain the existing non-chat APIs.
const {understandDataset,runTool}=require("../controllers/aiController");
router.get("/understand/:id",verify,understandDataset);
router.post("/tool/:id",verify,runTool);
module.exports=router;
