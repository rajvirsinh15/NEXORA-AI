function summarize(rows){
 const keys=Object.keys(rows[0]||{}),numbers=[],groups=[];
 let missing=0;
 for(const name of keys){
  const cells=rows.map(r=>String(r[name]??"").trim()).filter(Boolean);
  missing+=rows.length-cells.length;
  if(!cells.length)continue;
  const values=cells.map(Number);
  if(values.every(Number.isFinite)){
   const total=values.reduce((a,b)=>a+b,0);
   numbers.push({name,min:Math.min(...values),max:Math.max(...values),mean:total/values.length,total});
  }else if(new Set(cells).size<=50)groups.push(name);
 }
 const group=groups.find(x=>/^city$/i.test(x))||groups[0];
 const measure=numbers.find(x=>/^revenue$/i.test(x.name))?.name;
 const totals=new Map();
 if(group)for(const r of rows){
  const k=String(r[group]??"").trim()||"(blank)";
  if(measure&&!String(r[measure]??"").trim())continue;
  totals.set(k,(totals.get(k)||0)+(measure?Number(r[measure]):1));
 }
 return {rows:rows.length,columns:keys.length,missing,duplicates:rows.length-new Set(rows.map(r=>JSON.stringify(r))).size,numbers,group,measure,ranking:[...totals].sort((a,b)=>b[1]-a[1])};
}
module.exports=summarize;
