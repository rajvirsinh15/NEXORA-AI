const test=require("node:test"),assert=require("node:assert/strict");
const summary=require("./reportSummary");
const fs=require("node:fs"),path=require("node:path");
test("sales review before and after median fill",()=>{
 const [header,...lines]=fs.readFileSync(path.join(__dirname,"../../docs/sales-review.csv"),"utf8").trim().split(/\r?\n/);
 const parse=line=>Object.fromEntries(line.split(",").map((v,i)=>[header.split(",")[i],v]));
 const raw=summary(lines.map(parse));
 assert.deepEqual([raw.rows,raw.missing,raw.duplicates],[122,3,2]);
 const rows=[...new Set(lines)].map(parse);
 for(const r of rows){r.units||="19";r.unit_price||="500";r.discount_pct||="5"}
 const s=summary(rows);
 assert.deepEqual([s.rows,s.missing,s.duplicates],[120,0,0]);
 assert.equal(s.numbers.find(x=>x.name==="revenue").total,1095086);
 assert.deepEqual(s.ranking,[["Ahmedabad",401726],["Surat",359328],["Vadodara",334032]]);
});
test("count categories without a revenue field and exclude missing measures",()=>{
 const s=summary([{item:"A",price:""},{item:"A",price:"3"}]);
 assert.deepEqual(s.ranking,[["A",2]]);
 assert.equal(s.numbers[0].mean,3);
});
