const crypto=require('node:crypto')
const scrypt=require('node:util').promisify(crypto.scrypt)
module.exports=function({admin,pool,db,check,hash,token}){
 const env=process.env,pepper=env.PIN_SECRET,mail=env.RECOVERY_EMAIL
 const backups=(env.RECOVERY_HASHES||'').split(',').filter(v=>/^[0-9a-f]{64}$/.test(v))
 const emailReady=!!(env.RESEND_API_KEY&&mail)
 const mac=v=>crypto.createHmac('sha256',pepper).update(v).digest('hex')
 const eq=(a,b)=>typeof a==='string'&&typeof b==='string'&&crypto.timingSafeEqual(Buffer.from(hash(a)),Buffer.from(hash(b)))
 const derive=async(pin,salt)=>(await scrypt(mac('pin:'+pin),salt,32,{N:32768,maxmem:64*1024*1024})).toString('hex')
 const valid=p=>typeof p==='string'&&/^[0-9]{6}$/.test(p)
 async function init(){
  if(!pepper||pepper.length<32)throw Error('Missing PIN_SECRET')
  const sql="CREATE TABLE IF NOT EXISTS uas_pin(id INTEGER PRIMARY KEY,body TEXT NOT NULL); INSERT INTO uas_pin VALUES(1,'{}') ON CONFLICT DO NOTHING"
  if(pool)await pool.query(sql);else db.exec(sql)
 }
 async function read(client,lock=false){
  const sql='SELECT body FROM uas_pin WHERE id=1'
  return JSON.parse(pool?(await client.query(sql+(lock?' FOR UPDATE':''))).rows[0].body:db.prepare(sql).get().body)
 }
 let queue=Promise.resolve()
 async function update(fn){
  const job=queue.then(async()=>{
   const c=pool?await pool.connect():null
   try{
    if(c)await c.query('BEGIN')
    const s=await read(c,true),result=await fn(s)
    if(c){await c.query('UPDATE uas_pin SET body=$1 WHERE id=1',[JSON.stringify(s)]);await c.query('COMMIT')}
    else db.prepare('UPDATE uas_pin SET body=? WHERE id=1').run(JSON.stringify(s))
    return result
   }catch(e){if(c)await c.query('ROLLBACK');throw e}finally{c?.release()}
  })
  queue=job.catch(()=>{})
  const out=await job
  if(out.error)check(false,out.error,out.status||403)
  return out
 }
 async function status(){return {first:!(await read(pool)).digest,emailReady}}
 async function set(s,pin){
  s.salt=token();s.digest=await derive(pin,s.salt);s.version=token()
  s.loginFails=[];s.resetFails=[];delete s.otp
  return {version:s.version}
 }
 async function login(b){
  return update(async s=>{
   s.loginFails=(s.loginFails||[]).filter(t=>t>Date.now()-900000)
   if(s.loginFails.length>=5)return {error:'১৫ মিনিট পরে চেষ্টা করুন।',status:429}
   const correct=s.digest?valid(b.password)&&eq(await derive(b.password,s.salt),s.digest):admin.length>=6&&eq(b.password,admin)
   if(!correct){s.loginFails.push(Date.now());return {error:'পিন বা পাসওয়ার্ড মেলেনি।'}}
   if(!s.digest){
    check(valid(b.newPin),'৬ সংখ্যার নতুন পিন দিন।')
    return set(s,b.newPin)
   }
   s.loginFails=[]
   return {version:s.version}
  })
 }
 async function send(){
  check(emailReady,'ইমেইল সংযোগ নেই। সংরক্ষিত রিকভারি কোড দিন।',503)
  const code=crypto.randomInt(100000,1000000).toString()
  await update(async s=>{
   s.sent=(s.sent||[]).filter(t=>t>Date.now()-3600000)
   check(s.sent.length<3&&!(s.sent.at(-1)>Date.now()-90000),'আবার কোড পাঠানোর আগে অপেক্ষা করুন।',429)
   s.sent.push(Date.now());s.otp={digest:mac('otp:'+code),until:Date.now()+600000};return {}
  })
  const res=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json'},signal:AbortSignal.timeout(10000),body:JSON.stringify({from:env.RESET_FROM||'UAS <onboarding@resend.dev>',to:[mail],subject:'UAS Admin PIN reset',text:'Your one-time code is '+code+'. Valid for 10 minutes. Do not share it. Ignore if not requested.'})}).catch(()=>null)
  check(res?.ok,'ইমেইল পাঠানো যায়নি। রিকভারি কোড ব্যবহার করুন।',503)
  return {ok:true}
 }
 async function reset(b){
  check(valid(b.newPin)&&typeof b.code==='string','সঠিক কোড ও ৬ সংখ্যার পিন দিন।')
  return update(async s=>{
   s.resetFails=(s.resetFails||[]).filter(t=>t>Date.now()-900000)
   if(s.resetFails.length>=5)return {error:'১৫ মিনিট পরে চেষ্টা করুন।',status:429}
   const code=b.code.trim(),h=hash(code)
   const backup=backups.includes(h)&&!(s.used||[]).includes(h)
   const otp=s.otp?.until>Date.now()&&eq(s.otp.digest,mac('otp:'+code))
   if(!backup&&!otp){s.resetFails.push(Date.now());if(s.resetFails.length>=5)delete s.otp;return {error:'কোড ভুল অথবা মেয়াদ শেষ।'}}
   if(backup)(s.used??=[]).push(h)
   await set(s,b.newPin);return {ok:true}
  })
 }
 return {init,status,login,send,reset,active:async v=>!!v&&v===(await read(pool)).version}
}
