"use strict";
const norm=x=>String(x??"").trim().toLowerCase().replace(/[_\s]+/g," ");
const fmt=x=>x.toLocaleString("en-US",{maximumFractionDigits:4});
const blank=v=>v==null||String(v).trim()==="";
const number=v=>!blank(v)&&Number.isFinite(Number(v));
const reply=(answer,evidence="Nexora guide",extra={})=>({answer,evidence,...extra});
const blocked=()=>reply("I can only help with this dataset and Nexora. Try a suggested question or ask how to use a feature.","Scope limit");
const aggregate=(a,op)=>{
 if(op==="count")return a.length;
 if(op==="median"){a.sort((a,b)=>a-b);return (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2}
 if(op==="max"||op==="min")return a.reduce((x,y)=>Math[op](x,y));
 const sum=a.reduce((x,y)=>x+y,0);
 return op==="average"?sum/a.length:sum;
};
function answer({rows,question,context={},model,report}){
 let q=norm(question).replace(/[?.!]+$/,"").trim().replace(/^please /,"");
 q=q.replace(/^(can you |could you |please )/,"").replace(/^(?:mera|meri|mere|is) dataset (?:ka )?(?:summary batao|samjhao)$/,"summarize my dataset")
    .replace(/^(?:is |mere )?(?:dataset |data )?mein kitne rows (hai|hain)$/,"how many rows")
    .replace(/^(.+) kitna (hai|hain)$/,"$1").replace(/^(?:show|give) me (?:an? )?overview( of my dataset)?$/,"overview")
    .replace(/^(?:what is |explain |show me )?(?:my |the )?(r2|r²|mae|rmse)( score)?( of my model| for my model| mean)?$/,"explain my model")
    .replace(/^(what is |show me |give me )?(?:my |the )?(?:training|model) (?:summary|results|score|accuracy|performance)$/,"explain my model");
 const keys=Object.keys(rows[0]||{});
 const col=x=>keys.find(k=>norm(k)===norm(x));
 const n=rows.length, sample=fmt(n)+" rows";
 const out=text=>reply(text,sample);
 if(/^(hi|hello|hey|help|what can you do|what is nexora( ai)?|how does nexora work)$/.test(q))
  return reply("I can summarize your active file, check missing values, compare groups and explain a saved model. Nexora also lets you clean data, create charts and export reports. Try “Show my columns”.");
 if(/^(how (do i|can i|to)|where (do i|can i)) (upload|add|import) (a |my |another )?(dataset|csv|file)$/.test(q))
  return reply("Open Data Library → Upload Dataset. Choose a CSV, upload it and open its data profile.");
 if(/^(how (do i|can i|to) )?(clean|preprocess|prepare) (my |the |this )?(data|dataset|file)$/.test(q))
  return reply("Choose Data Preparation. Review missing values, select a replacement strategy and check whether repeated rows are truly duplicates. Run preprocessing to save a new version, then reopen this chat.");
 if(/^(how (do i|can i|to) )?(make|create|plot|build|generate) (a |my )?(bar |line )?(chart|graph|visualization)$/.test(q))
  return reply("Open Visualizations → Custom Chart Builder. Choose a category for X, a number for Y and Sum for a total or Average for a typical value. Select Add chart.");
 if(/^(how (do i|can i|to) )?(download|export|generate) (a |my |the )?(pdf|report|pdf report)$/.test(q))
  return reply("Open Reports, select the file and choose Download PDF. Check its source label. CSV reports use the latest version. Other formats use saved analysis.");
 if(/^(how (do i|can i|to) )?(train (a |my |the )?(ml )?model|make (a )?prediction)$/.test(q))
  return reply("Open Machine Learning. Choose a target, select features available at prediction time, and train. Review the test metrics before using Make Prediction.");
 if(/^(what changed( during preprocessing)?|what (was|did you) clean(ed)?|cleaning report|show (my )?cleaning report|how many duplicates were removed)$/.test(q)){
  if(!report?.before||!report.after||!report.changes)return out("No cleaning report is available for this version.");
  return reply("Rows went from "+report.before.rows+" to "+report.after.rows+". Removed "+report.changes.duplicates_removed+" duplicates and handled "+report.changes.missing_values_handled+" missing values. "+report.after.missing_values+" missing values remain.","Saved cleaning report");
 }
 if(/^(explain|show|summarize|what is|which is|how good is|which model was selected|which features matter|what was|what are)? *(the |my |this )?(best |trained |saved |ml )?(model|model results|model performance|model metrics|feature importance|r2|r²|r2 score|r² score|mae|rmse|accuracy|metrics|training results|model accuracy|which model was selected|which features matter)$/.test(q)){
  if(!model)return out("No trained model was found for this version. Train one in Machine Learning first.");
  const metrics=Object.entries(model.metrics||{}).filter(([,v])=>Number.isFinite(v)).map(([k,v])=>k.toUpperCase()+" "+fmt(v)).join(" · ");
  const important=(model.feature_importance||[]).slice(0,4).map(x=>x.feature+" "+fmt(x.importance)).join(", ");
  return reply([model.best_model.replaceAll("_"," ")+" predicts "+model.target+" ("+model.task_type+").",model.training_rows+" training rows · "+model.test_rows+" test rows",metrics,important?"Feature importance: "+important:"",
  model.task_type==="regression"?"R² measures explained variation. MAE is the average absolute error in target units. RMSE weights large errors more heavily. R² is not classification accuracy.":"Accuracy measures the fraction of test predictions that matched their labels.",
  model.target==="revenue"&&["unit_price","units","discount_pct"].every(col)?"Check whether revenue is a formula using those features before treating this as a forecast.":""].filter(Boolean).join("\n"),"Saved model metrics");
 }
 if(q==="compare my models"){
  const scores=(model?.model_comparison||[]).filter(x=>Number.isFinite(x.score)).sort((a,b)=>b.score-a.score);
  if(!scores.length)return out("No saved comparison is available for this version. Train a model first.");
  const metric=model.task_type==="regression"?"R²":"F1";
  return reply(model.best_model.replaceAll("_"," ")+(scores.length===1?" was the only successful candidate.":" had the highest "+metric+" on the evaluation split.")+"\n"+scores.map(x=>x.model.replaceAll("_"," ")+" · "+metric+" "+fmt(x.score)).join("\n")+"\nThe split was used for model selection. Validate on fresh records before relying on this score.","Saved comparison");
 }
 if(!n)return out("This file contains no records.");
 if(/^(summary|overview|dataset overview|understand my dataset|describe (my |this |the )?(dataset|data)|summari[sz]e (my |this |the )?(data|dataset)|what is in (my |this )?(dataset|data)|what does (my |this )?dataset contain|show my columns|columns|list (the |my )?columns|how many (rows|records|columns)( are there)?( in (my |this |the )?(dataset|data))?|give me insights)$/.test(q))
  return out(fmt(n)+" rows and "+keys.length+" columns.\n"+keys.slice(0,40).join(", ")+(keys.length>40?" …":""));
 if(/^(check |find |show |are there (any )?|how many |what are (the )?)?(data quality( issues)?|missing values( and duplicates)?|duplicates|duplicate rows|null values)( are there)?( in (my |the |this )?(data|dataset))?$/.test(q)){
  const counts=keys.map(k=>[k,rows.filter(r=>blank(r[k])).length]).filter(([,v])=>v);
  const dup=n-new Set(rows.map(r=>JSON.stringify(keys.map(k=>r[k])))).size;
  return out(counts.reduce((s,x)=>s+x[1],0)+" blank cells and "+dup+" repeated rows."+(counts.length?"\n"+counts.slice(0,20).map(x=>x.join(": ")).join(", "):"")+"\nThese checks do not verify that every value is correct.");
 }
 if(/^(what (can|should) i do next|what next|next steps|recommend next steps)$/.test(q)){
   const dirty=rows.some(r=>keys.some(k=>blank(r[k])))||new Set(rows.map(r=>JSON.stringify(r))).size<n;
   if(dirty)return out("Review blank cells and repeated rows in Data Preparation. Confirm which repeated rows represent duplicate events before removing any.");
   return out("No blank cells or repeated rows found. "+(col("city")&&col("revenue")?"Open Visualizations and compare total revenue by city. ":"Review distributions in Analytics. ")+(model?"Review your model’s test errors and feature importance.":"Choose a prediction target only if you have a clear prediction task."));
 }
 if(/^(what are the |show |find |how many )?(outliers|outliers detected)( were detected)?$/.test(q)){
   const counts=report?.changes?.outliers_detected;
   return counts?reply("Recorded IQR flags across columns: "+Object.values(counts).reduce((a,b)=>a+Number(b),0)+". "+Object.entries(counts).map(([k,v])=>k+" "+v).join(", ")+". Flags can overlap on one row. Check the cleaning settings to confirm detection was enabled.","Saved cleaning report"):out("No saved outlier check was found for this version.");
 }
 const corr=q.match(/^(?:what is the |find |show |calculate )?(?:correlation|relationship) between (.+) and (.+)$/);
 if(corr){
   const x=col(corr[1]),y=col(corr[2]);
   if(!x||!y||x===y)return out("Choose two different numeric columns from this dataset.");
   const pairs=rows.filter(r=>number(r[x])&&number(r[y]));
   if(pairs.length<3)return out("At least three numeric pairs are needed.");
   const mean=k=>pairs.reduce((s,r)=>s+Number(r[k]),0)/pairs.length;
   const mx=mean(x),my=mean(y);let xy=0,xx=0,yy=0;
   for(const r of pairs){const a=Number(r[x])-mx,b=Number(r[y])-my;xy+=a*b;xx+=a*a;yy+=b*b;}
   const value=xy/Math.sqrt(xx*yy);
   return reply(Number.isFinite(value)?"Pearson correlation between "+x+" and "+y+" is "+fmt(value)+". This measures linear association and cannot establish causation.":"Correlation is undefined for constant or out-of-range values.",pairs.length+" numeric pairs");
 }
 const stats=q.match(/^(?:describe|summarize|statistics for|tell me about) (?:the )?(.+?)(?: column)?$/);
 if(stats&&col(stats[1])){
   const k=col(stats[1]),a=rows.map(r=>r[k]).filter(v=>!blank(v));
   const base=k+" has "+a.length+" nonblank values and "+new Set(a).size+" distinct values.";
   return out(base+(a.length&&a.every(number)?"\n"+["min","median","average","max"].map(op=>op+" "+fmt(aggregate(a.map(Number),op))).join(" · "):""));
 }
 let net=q.replace(/^(what is |what's |show me |show |calculate |give me |tell me |compare |find |and |how about |what about )/,"").replace(/^the /,"").replace(/^(average|sum|total|mean|median|maximum|minimum) of /,"$1 ");
 net=net.replace(/^(?:how much is |how much |what is )?(?:the )?(?:total )?(.+) (?:did we (?:earn|generate)|was generated) in (.+)$/,"total $1 in $2");
 if(context?.metric && col(context.metric) && /^(and |what about |how about )/.test(q) && !/^(by |in |for )/.test(net) && keys.some(k=>rows.some(r=>norm(r[k])===net)))net="in "+net;
 if(context?.metric && col(context.metric) && /^(average|median|total|sum|minimum|maximum)$/.test(net))net+=" "+norm(context.metric);
 const ranked=net.match(/^which (.+?) (?:has|had|generated|earned) (?:the )?(highest|lowest|most|least) (?:total )?(.+)$/);
 if(ranked)net="total "+ranked[3]+" by "+ranked[1];
 const follow=net.match(/^(by|in|for) (.+)$/);
 if(follow&&col(context?.metric)&&["sum","average","median","max","min"].includes(context.op))net=context.op+" "+norm(context.metric)+" "+net;
 const m=net.match(/^(total|sum|mean|average|avg|median|max|min|highest|lowest|maximum|minimum|count) (.+)$/);
 if(!m)return blocked();
 const op=({total:"sum",mean:"average",avg:"average",highest:"max",lowest:"min",maximum:"max",minimum:"min"})[m[1]]||m[1];
 const parts=m[2].split(/ (by|per|in|for) /);
 if(parts.length>3)return blocked();
 const metric=col(parts[0]),grouped=["by","per"].includes(parts[1]);
 if(!metric&&!(op==="count"&&/^(rows|records)$/.test(parts[0])))return reply("I couldn't match that measure to this dataset. Use an exact column name or ask “Show my columns”.","No matching field");
 const group=grouped?col(parts[2]):null;
 if(grouped&&!group)return out("Choose an existing column to group by.");
 let subset=rows,filter="";
 if(parts[1]&&!grouped){
  const matches=keys.filter(k=>rows.some(r=>norm(r[k])===parts[2]));
  if(matches.length!==1)return out("That filter is missing or ambiguous. Use one exact category value.");
  subset=rows.filter(r=>norm(r[matches[0]])===parts[2]);filter=" for "+parts[2];
 }
 const batches=new Map();let used=0;
 for(const row of subset){
  const x=row[metric];
  if(metric&&blank(x))continue;
  if(op!=="count"&&!number(x))return out("Choose a numeric column for "+op+".");
  const k=group?String(row[group]??"").trim()||"(blank)":"All";
  if(!batches.has(k))batches.set(k,[]);
  batches.get(k).push(op==="count"?1:Number(x));used++;
 }
 if(!used)return out("No usable values for this calculation.");
 const values=[...batches].map(([key,a])=>({key,value:aggregate(a,op)})).sort((a,b)=>b.value-a.value);
 if(values.some(x=>!Number.isFinite(x.value)))return out("The calculation exceeds the supported numeric range.");
 if(ranked&&["lowest","least"].includes(ranked[2]))values.reverse();
 const title=({sum:"Total",average:"Average",max:"Maximum",min:"Minimum",count:"Count",median:"Median"})[op]+" "+(metric||"rows")+(group?" by "+group:"")+filter;
 const shown=values.slice(0,12);
 if(group&&op==="sum"&&norm(metric)==="revenue"&&norm(group)==="city"&&!ranked){
  const total=values.reduce((acc,v)=>acc+v.value,0);
  const shares=total>0&&Number.isFinite(total)&&values.every(v=>v.value>=0);
  const lines=shown.map(v=>v.key+" — "+fmt(v.value)+(shares?" ("+(100*v.value/total).toFixed(2)+"%)":""));
  return reply("Total revenue: "+fmt(total)+"\n"+lines.join("\n")+(values.length>12?"\nTop 12 cities shown.":"")+(shares?"\nPercentages use all cities and are rounded.":""),fmt(used)+" of "+sample+" · sum",{context:{metric,op},chart:shown});
 }
 return reply(group?(ranked?values[0].key+" has "+(ranked&&["lowest","least"].includes(ranked[2])?"the lowest":"the highest")+" total "+metric+".\n":"")+title+"\n"+shown.map(v=>v.key+" — "+fmt(v.value)).join("\n")+(values.length>12?"\nShowing 12 of "+values.length+" groups.":""):title+" = "+fmt(values[0].value),fmt(used)+" of "+sample+" · "+op,{context:{metric,op},chart:group?shown:undefined});
}
module.exports=answer;
