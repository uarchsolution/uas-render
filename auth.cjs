module.exports=function({pool,db,check,hash}){
 const env=process.env
 const backups=new Set((env.RECOVERY_HASHES||'').split(',').filter(h=>/^[a-f0-9]{64}$/.test(h)))
 const links=new Set((env.ACTIVATION_HASHES||'').split(',').filter(h=>/^[a-f0-9]{64}$/.test(h)))
 const ttl=180*86400
 async function init(){
  const sql='CREATE TABLE IF NOT EXISTS uas_access(grant_hash TEXT PRIMARY KEY,session_hash TEXT UNIQUE,expires BIGINT NOT NULL)'
  if(pool)await pool.query(sql);else db.exec(sql)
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
 return {init,ttl,activate,active,logout,signIn}
}

