const web=require('@simplewebauthn/server')
const crypto=require('node:crypto')
module.exports=function({origin,admin,pool,db,check,hash,token}){
 const rpID=new URL(origin).hostname
 const setup=process.env.PASSKEY_SETUP_CODE||''
 const epoch=hash(setup)
 const pending=new Map()
 const eq=(a,b)=>typeof a==='string'&&crypto.timingSafeEqual(Buffer.from(hash(a)),Buffer.from(hash(b)))
 const create='CREATE TABLE IF NOT EXISTS uas_passkeys(epoch TEXT PRIMARY KEY, credential TEXT NOT NULL); CREATE TABLE IF NOT EXISTS uas_enrollment_attempts(epoch TEXT PRIMARY KEY, attempts INTEGER NOT NULL)'
 async function init(){if(pool)await pool.query(create);else db.exec(create)}
 async function read(){
  const row=pool?(await pool.query('SELECT credential FROM uas_passkeys WHERE epoch=$1',[epoch])).rows[0]:db.prepare('SELECT credential FROM uas_passkeys WHERE epoch=?').get(epoch)
  return row?JSON.parse(row.credential):null
 }
 async function save(key,old){
  const json=JSON.stringify(key)
  let n
  if(old){
   const args=[json,epoch,JSON.stringify(old)]
   n=pool?(await pool.query('UPDATE uas_passkeys SET credential=$1 WHERE epoch=$2 AND credential=$3',args)).rowCount:db.prepare('UPDATE uas_passkeys SET credential=? WHERE epoch=? AND credential=?').run(...args).changes
  }else{
   n=pool?(await pool.query('INSERT INTO uas_passkeys VALUES($1,$2) ON CONFLICT DO NOTHING',[epoch,json])).rowCount:db.prepare('INSERT OR IGNORE INTO uas_passkeys VALUES(?,?)').run(epoch,json).changes
  }
  check(n===1,'Sign in again',409)
 }
 async function login(b){
  check([...admin.trim()].length>=8,'Render এ ADMIN_PASSWORD অন্তত ৮ অক্ষরের করুন।',503)
  check(eq(b?.password,admin),'Incorrect password',401)
  const pin=/^[0-9]{6}$/.test(setup)
  check(setup.length>=32||pin,'Render এ PASSKEY_SETUP_CODE হিসেবে ৬টি ইংরেজি সংখ্যা বা ৩২+ অক্ষরের কোড রাখুন।',503)
  const key=await read()
  if(!key&&!b.setup)return {setupRequired:true}
  if(!key&&pin){
   const sql='INSERT INTO uas_enrollment_attempts VALUES($1,1) ON CONFLICT(epoch) DO UPDATE SET attempts=uas_enrollment_attempts.attempts+1 RETURNING attempts'
   const count=pool?(await pool.query(sql,[epoch])).rows[0].attempts:db.prepare(sql.replace('$1','?')).get(epoch).attempts
   check(count<=5,'৫ বার চেষ্টা শেষ। Render থেকে নতুন সেটআপ কোড দিন।',429)
  }
  if(!key)check(eq(b.setup,setup),'Invalid setup code',401)
  for(const [id,row] of pending)if(row.until<Date.now())pending.delete(id)
  const options=key?await web.generateAuthenticationOptions({rpID,userVerification:'required',allowCredentials:[{id:key.id}],timeout:120000}):
   await web.generateRegistrationOptions({rpID,rpName:'UAS Admin',userName:'UAS Administrator',timeout:120000,authenticatorSelection:{residentKey:'required',userVerification:'required'}})
  const flow=token()
  pending.set(flow,{challenge:options.challenge,key,until:Date.now()+120000})
  return {flow,register:!key,options}
 }
 async function finish(b){
  const row=pending.get(b?.flow)
  pending.delete(b?.flow)
  check(row&&row.until>Date.now(),'Request expired. Try again.',403)
  const {key,challenge}=row
  const args={response:b.response,expectedChallenge:challenge,expectedOrigin:[origin,'android:apk-key-hash:7AtSV2AUnuGb6JrFzl2RcUHATJHDBEPxRhh727UTOVY'],expectedRPID:rpID,requireUserVerification:true}
  let next
  try{
   if(key){
    if(b.response.id!==key.id)throw Error()
    const result=await web.verifyAuthenticationResponse({...args,credential:{...key,publicKey:Buffer.from(key.publicKey,'base64url')}})
    if(!result.verified)throw Error()
    next={...key,counter:result.authenticationInfo.newCounter}
   }else{
    const result=await web.verifyRegistrationResponse(args)
    if(!result.verified)throw Error()
    const {id,publicKey,counter}=result.registrationInfo.credential
    next={id,publicKey:Buffer.from(publicKey).toString('base64url'),counter}
   }
  }catch{check(false,'Passkey verification failed. Try again.',403)}
  await save(next,key)
 }
 return {init,login,finish}
}
