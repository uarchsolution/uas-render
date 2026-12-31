module.exports=function({pool,db,check,hash}){
 const env=process.env
 const backups=new Set((env.RECOVERY_HASHES||'').split(',').filter(h=>/^[a-f0-9]{64}$/.test(h)))
 const links=new Set((env.ACTIVATION_HASHES||'').split(',').filter(h=>/^[a-f0-9]{64}$/.test(h)))
 const ttl=180*86400
 async function init(){
  const sql='CREATE TABLE IF NOT EXISTS uas_access(grant_hash TEXT PRIMARY KEY,session_hash TEXT UNIQUE,expires BIGINT NOT NULL)'
  if(pool)await pool.query(sql);else db.exec(sql)
  const limits='CREATE TABLE IF NOT EXISTS uas_pin_limits(id TEXT PRIMARY KEY,tries INTEGER NOT NULL)'
  if(pool)await pool.query(limits);else db.exec(limits)
 }
 async function activate(code,sid){
  check(typeof code==='string'&&/^(?:[a-f0-9]{32}|[a-f0-9]{64})$/.test(code),'লিংকটি সঠিক নয়।',403)
  const h=hash(code)
  check(backups.has(h)||(links.has(h)&&Date.now()<Number(env.ACTIVATION_UNTIL)),'লিংকের মেয়াদ শেষ বা সঠিক নয়।',403)
  const args=[h,hash(sid),Date.now()+ttl*1000]
  const count=pool?(await pool.query('INSERT INTO uas_access VALUES($1,$2,$3) ON CONFLICT DO NOTHING',args)).rowCount:
   db.prepare('INSERT OR IGNORE INTO uas_access VALUES(?,?,?)').run(...args).changes
  check(count===1,'এই লিংক আগেই ব্যবহার হয়েছে।',403)
 }
 async function active(sid){
  if(!sid)return false
  const h=hash(sid)
  const row=pool?(await pool.query('SELECT expires FROM uas_access WHERE session_hash=$1',[h])).rows[0]:db.prepare('SELECT expires FROM uas_access WHERE session_hash=?').get(h)
  return Number(row?.expires)>Date.now()
 }
 async function logout(sid,all){
  const sql='UPDATE uas_access SET session_hash=NULL,expires=0'
  if(pool)await pool.query(sql+(all?'':' WHERE session_hash=$1'),all?[]:[hash(sid)])
  else db.prepare(sql+(all?'':' WHERE session_hash=?')).run(...(all?[]:[hash(sid)]))
 }
 async function signIn(sid){
  const args=[hash('google:'+sid),hash(sid),Date.now()+ttl*1000]
  if(pool)await pool.query('INSERT INTO uas_access VALUES($1,$2,$3)',args)
  else db.prepare('INSERT INTO uas_access VALUES(?,?,?)').run(...args)
 }
 // First installation only. The existing device lock still protects returning owners.
 async function claim(pin,setup,sid){
  const crypto=require('crypto')
  const [tag,proof,until]=String(env.UAS_SETUP||'').split('.')
  check(/^[a-f0-9]{64}$/.test(tag)&&typeof setup==='string'&&hash(setup)===tag&&Number(until)>Date.now(),'Setup unavailable. Contact owner.',403)
  check(typeof pin==='string'&&/^\d{6}$/.test(pin),'Enter six digits',400)
  const lock=hash('owner:'+tag)
  const query='INSERT INTO uas_pin_limits (id,tries) VALUES ('+(pool?'$1':'?')+',1) ON CONFLICT(id) DO UPDATE SET tries=uas_pin_limits.tries+1 WHERE uas_pin_limits.tries<10 RETURNING tries'
  const row=pool?(await pool.query(query,[tag])).rows[0]:db.prepare(query).get(tag)
  check(row,'Setup PIN locked',429)
  const out=await require('util').promisify(crypto.scrypt)(pin,setup,32)
  check(/^[a-f0-9]{64}$/.test(proof)&&crypto.timingSafeEqual(out,Buffer.from(proof,'hex')),'Incorrect setup PIN',403)
  const args=[lock,hash(sid),Date.now()+ttl*1000]
  const count=pool?(await pool.query('INSERT INTO uas_access VALUES($1,$2,$3) ON CONFLICT DO NOTHING',args)).rowCount:
   db.prepare('INSERT OR IGNORE INTO uas_access VALUES(?,?,?)').run(...args).changes
  check(count===1,'Already activated. Use the original phone.',403)
 }
 return {init,ttl,activate,active,logout,signIn,claim}
}

