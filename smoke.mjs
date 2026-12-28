import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
const root=mkdtempSync('/tmp/uas-'),password=randomUUID().slice(0,8),origin='http://127.0.0.1:19081'
import {createHash} from 'node:crypto'
const pepper=randomUUID(),backup=randomUUID()
let cookie='',child
async function request(path,b,status=200){
 const r=await fetch(origin+path,{headers:{cookie,origin,'x-uas':'1'},method:b?'POST':'GET',body:b?JSON.stringify(b):undefined})
 assert.equal(r.status,status,path)
 if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
 return r.json()
}
async function start(){
 child=spawn(process.execPath,['server.cjs'],{env:{CATALOG_JSON:JSON.stringify({apps:[{id:'com.example.qa'}],clients:[{id:'uas'}],licenses:[],payments:[],devices:[],releases:[],logs:[]}),PATH:process.env.PATH,DATA:root,ORIGIN:origin,PORT:'19081',ADMIN_PASSWORD:password,PIN_SECRET:pepper,RECOVERY_HASHES:createHash('sha256').update(backup).digest('hex')},stdio:'inherit'})
 for(let i=0;i<50;i++){try{await request('/health');return}catch{await new Promise(r=>setTimeout(r,80))}}
 throw Error('Startup timeout')
}
try{
 await start()
 await request('/state',null,401)
 assert.equal((await request('/pin-status',{})).first,true)
 await request('/forgot',{},503)
 await request('/login',{password:'invalid'},403)
 await request('/login',{password,newPin:'123'},400)
 await request('/login',{password,newPin:'082413'})
 assert.equal((await request('/pin-status',{})).first,false)
 await request('/reset',{code:backup,newPin:'325180'})
 await request('/state',null,401)
 await request('/reset',{code:backup,newPin:'582039'},403)
 await request('/login',{password:'082413'},403)
 await request('/login',{password:'325180'})
 const app=(await request('/state')).apps[0].id
 await request('/manage',{action:'license',app,client:'uas',limit:1,plan:'QA'})
 const license=(await request('/state')).licenses[0].id
 const {invite}=await request('/manage',{action:'invite',license,name:'QA'})
 const b={app,code:1,key:invite.split('|')[2]}
 const {key}=await request('/device',b)
 await request('/device',b,403)
 await request('/manage',{action:'pause',id:license})
 assert.equal((await request('/device',{...b,key})).service,'Paused')
 await request('/manage',{action:'revoke',id:(await request('/state')).devices[0].id})
 await request('/device',{...b,key},403)
 await request('/logout',{})
 await request('/state',null,401)
 child.kill();await new Promise(r=>child.once('exit',r));await start()
 await request('/login',{password:'325180'})
 assert.equal((await request('/state')).devices[0].revoked,true)
 for(let i=0;i<5;i++)await request('/login',{password:'bad'},403)
 await request('/login',{password:'bad'},429)
 console.log('PASS PIN, reset, lockout, auth, license, invite, replay, pause, revoke, logout, restart')
}finally{child.kill();rmSync(root,{recursive:true,force:true})}
