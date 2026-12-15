const nodemailer=require("nodemailer");
module.exports=async (email,code,purpose)=>{
 const {EMAIL_USER:user,EMAIL_PASS:pass}=process.env;
 if(!user||!pass)throw Error("Email unavailable");
 const mail=nodemailer.createTransport({service:"gmail",auth:{user,pass},connectionTimeout:12000,greetingTimeout:10000,socketTimeout:20000});
 const action=purpose==="join"?"Confirm your email":"Reset your password";
 const info=await mail.sendMail({from:'"Nexora AI" <'+user+'>',to:email,subject:action+" · Nexora AI",
 text:action+" with "+code+". Valid for 10 minutes. Never share this code. Ignore this email if you did not request it.",
 html:'<div style="font:16px Arial;color:#172445;max-width:460px;margin:auto;padding:32px;background:#f6f7ff;border-radius:20px"><b style="color:#5344db">NEXORA AI</b><h2>'+action+'</h2>Enter this code in your original Nexora tab.<p style="font-size:32px;letter-spacing:8px;font-weight:bold">'+code+'</p>Expires in 10 minutes. Never share your code.<p>If you did not request this email, you can ignore it.</p></div>'});
 if(!info.accepted?.length)throw Error("Delivery failed");
};
