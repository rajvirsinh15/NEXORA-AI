const test=require("node:test"),assert=require("node:assert/strict");
const {issue,get,consume}=require("./challenges");
let n=0;
async function fixture(){
 const d={purpose:"join",email:++n+"@example.org"};
 let code;
 const t=await issue(d,async(_,c)=>{code=c});
 return [{...d,id:t.id},code];
}
test("six digits, purpose isolation and one use",async()=>{
 const [d,c]=await fixture();
 assert.match(c,/^\d{6}$/);assert.throws(()=>consume({...d,purpose:"reset"},c));consume(d,c);assert.throws(()=>consume(d,c));
});
test("fifth wrong attempt invalidates the challenge",async()=>{
 const [d,c]=await fixture();for(let i=0;i<5;i++)assert.throws(()=>consume(d,"000000"));assert.throws(()=>consume(d,c));
});
test("resend delay, rotation and expiry",async()=>{
 const [d,c]=await fixture(),now=Date.now;
 try{
  await assert.rejects(issue(get(d),async()=>{}));
  Date.now=()=>now()+61000;
  const t=await issue(get(d),async()=>{});
  assert.throws(()=>consume(d,c));
  Date.now=()=>now()+670000;
  assert.throws(()=>get({...d,id:t.id}));
 }finally{Date.now=now}
});
test("mail failure permits retry",async()=>{
 const d={purpose:"reset",email:"retry@example.org"};
 await assert.rejects(issue(d,async()=>{throw Error()}));
 await issue(d,async()=>{});
});
