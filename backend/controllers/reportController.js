const fs=require("node:fs/promises");
const path=require("node:path");
const PDF=require("pdfkit");
const db=require("../config/db");
const source=require("../services/workspaceSource");
const {readDataset}=require("../core/data/dataReader");
const summarize=require("../services/reportSummary");
const legacy=require("./legacyReport");
const fmt=x=>Number.isFinite(x)?x.toLocaleString("en-US",{maximumFractionDigits:4}):"—";
function draw(d,name,label,s,clean,m){
 const ink="#162241",purple="#5344db",muted="#50617d",light="#eef2fb";
 const rect=(x,y,w,h,c)=>d.roundedRect(x,y,w,h,4).fill(c);
 const text=(v,x,y,w,size=10,c=ink,b=false,align="left")=>d.font(b?"Helvetica-Bold":"Helvetica").fontSize(size).fillColor(c).text(String(v).replace(/[\r\n\t]/g," "),x,y,{width:w,height:size*1.45,ellipsis:true,align});
 const page=(n,title)=>{
  d.addPage({size:"A4",margin:0});
  rect(34,32,527,101,ink);
  text("NEXORA AI     /     "+title,51,49,480,10,"#85eddb",true);
  text(name,51,70,490,21,"white",true);
  text(label,51,104,485,11,"white");
  rect(34,783,527,1,light);
  text(new Date().toISOString().slice(0,10)+" UTC    /    "+label,34,797,429,9,muted);
  text(n,480,797,80,9,purple,true,"right");
 };
 function bars(data,y){
  const max=Math.max(1e-10,...data.map(x=>x[1]));
  data.forEach(([k,v],i)=>{
   const top=y+i*28;
   text(k,36,top,148);
   if(v>=0){rect(190,top,248,10,light);if(v>0)d.rect(190,top,248*v/max,10).fill(purple)}
   text(fmt(v),440,top,119,10,ink,true,"right");
  });
 }
 page(m?"01 / 02":"01 / 01","DATA REPORT");
 [["Rows",s.rows],["Fields",s.columns],["Blank cells",s.missing],["Repeated rows",s.duplicates]].forEach(([k,v],i)=>{
  const x=34+134*i;rect(x,151,125,66,light);text(k,x+10,162,106,10,muted);text(fmt(v),x+10,181,109,17,ink,true)
 });
 text(clean?.changes&&clean.before&&clean.after?
  "Cleaning   /   "+clean.before.rows+" to "+clean.after.rows+" rows     •     "+clean.changes.duplicates_removed+" duplicates removed     •     "+clean.changes.missing_values_handled+" blanks handled":
  "Counts refer to the selected file. Repeated rows match across all fields.",35,235,525,10,muted);
 text("Numeric fields   /   first "+Math.min(8,s.numbers.length)+" of "+s.numbers.length,35,270,520,14,ink,true);
 const table=(arr,y,b=false)=>arr.forEach((v,i)=>text(v,[36,185,275,365,455][i],y,[145,85,85,85,104][i],10,b?purple:ink,b,i?"right":"left"));
 table(["Column","Min","Average","Max","Sum"],302,true);
 s.numbers.slice(0,8).forEach((a,i)=>table([a.name,...[a.min,a.mean,a.max,a.total].map(fmt)],327+24*i));
 text("Statistics exclude blank values. Totals are arithmetic sums, including for rates and identifiers.",36,524,525,9,muted);
 text(s.group?(s.measure?"Total "+s.measure:"Row count")+" by "+s.group+"   /   top 5":"No text groups with 50 or fewer distinct values",35,559,525,14,ink,true);
 bars(s.ranking.slice(0,5),597);
 text(m?"Saved model results follow on page 2.":"No readable model summary for this version.",35,750,525,10,muted);
 if(!m)return;
 page("02 / 02","MODEL EVALUATION");
 text(String(m.best_model).replaceAll("_"," "),35,158,524,19,purple,true);
 text("Target   "+m.target+"     /     "+m.task_type+"     /     "+m.training_rows+" training rows     /     "+m.test_rows+" evaluation rows",35,193,525,11);
 text(Object.entries(m.metrics||{}).filter(([,v])=>typeof v==="number").map(([k,v])=>k.toUpperCase()+"  "+fmt(v)).join("    |    "),35,222,525,10,muted);
 text("Candidate scores   /   "+(m.task_type==="regression"?"R²":"F1")+"   /   up to 6",35,267,525,14,ink,true);
 (m.model_comparison||[]).filter(a=>Number.isFinite(a.score)).slice(0,6).forEach((a,i)=>{
  text(String(a.model).replaceAll("_"," "),35,299+i*24,380);
  text(fmt(a.score),430,299+i*24,129,11,purple,true,"right");
 });
 text("Feature importance   /   up to 6",35,461,520,14,ink,true);
 const imp=(m.feature_importance||[]).filter(a=>Number.isFinite(a.importance)).slice(0,6);
 if(imp.length)bars(imp.map(a=>[a.feature,a.importance]),495);
 else text("Unavailable for this model.",35,495,520);
 rect(34,681,527,82,light);
 text("How to interpret this result",46,695,495,11,ink,true);
 text("The evaluation split was used for model selection. Validate again on fresh records.",46,718,495,10);
 text("Check for inputs that directly calculate the target. Importance does not establish causation.",46,737,495,10);
}
async function generateDatasetPDF(req,res){
 try{
  const id=Number(req.params.datasetId),uid=Number(req.user?.id||req.user?.userId);
  if(!Number.isSafeInteger(uid)||uid<1)return res.sendStatus(401);
  if(!Number.isSafeInteger(id)||id<1)return res.sendStatus(400);
  const [found]=await db.query("SELECT id,user_id,original_filename,storage_path FROM datasets WHERE id=? AND user_id=? LIMIT 1",[id,uid]);
  if(!found.length)return res.sendStatus(404);
  const data=found[0];
  if(!/\.csv$/i.test(data.original_filename))return legacy.generateDatasetPDF(req,res);
  const file=await source(data,uid);
  const root=await fs.realpath(path.join(__dirname,"../uploads"));
  const actual=await fs.realpath(file.filePath);
  if(!actual.startsWith(root+path.sep)||!/[.]csv$/i.test(actual))return res.sendStatus(404);
  if((await fs.stat(actual)).size>5242880)return res.sendStatus(413);
  const rows=readDataset(actual);
  if(!rows.length)return res.sendStatus(422);
  if(rows.length>20000||Object.keys(rows[0]).length>60)return res.sendStatus(413);
  let model,clean;
  try{
   const info=JSON.parse(await fs.readFile(path.join(__dirname,"../ml/models",file.sourceKey,"dataset-"+id+".json"),"utf8"));
   if(Number(info.dataset_id)===id&&info.best_model)model=info;
  }catch{}
  if(file.version){
   const [versions]=await db.query("SELECT processing_report FROM dataset_versions WHERE id=? AND user_id=? AND dataset_id=?",[file.version.id,uid,id]);
   clean=versions[0]?.processing_report;
   if(typeof clean==="string")try{clean=JSON.parse(clean)}catch{clean=null}
  }
  const doc=new PDF({autoFirstPage:false,info:{Title:"Nexora dataset "+id}});
  draw(doc,data.original_filename,file.label,summarize(rows),clean,model);
  res.set({"Content-Type":"application/pdf","Content-Disposition":'attachment; filename="nexora-'+id+'.pdf"',"Cache-Control":"no-store"});
  doc.pipe(res);doc.end();
 }catch(err){
  if(res.headersSent)return res.end();
  return res.sendStatus([403,404,409].includes(err.status)?err.status:500);
 }
}
module.exports={generateDatasetPDF};
