import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
const root=mkdtempSync('/tmp/uas-'),password=randomUUID().slice(0,8),origin='http://127.0.0.1:19081'
import {createHash} from 'node:crypto'
const backup=randomUUID().replaceAll('-',''),link=backup+backup
let cookie='',child
async function request(path,b,status=200){
 const r=await fetch(origin+path,{headers:{cookie,origin,'x-uas':'1'},method:b?'POST':'GET',body:b?JSON.stringify(b):undefined})
 assert.equal(r.status,status,path)
 if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
 return r.json()
}
async function start(){
 child=spawn(process.execPath,['server.cjs'],{env:{CATALOG_JSON:JSON.stringify({apps:[{id:'com.example.qa'}],clients:[{id:'uas'}],licenses:[],payments:[],devices:[],releases:[],logs:[]}),PATH:process.env.PATH,DATA:root,ORIGIN:origin,PORT:'19081',ACTIVATION_HASHES:createHash('sha256').update(link).digest('hex'),ACTIVATION_UNTIL:String(Date.now()+60000),RECOVERY_HASHES:createHash('sha256').update(backup).digest('hex')},stdio:'inherit'})
 for(let i=0;i<50;i++){try{await request('/health');return}catch{await new Promise(r=>setTimeout(r,80))}}
 throw Error('Startup timeout')
}
try{
 await start()
 await request('/state',null,401)
 await request('/login',{password},401)
 await request('/activate',{code:'bad'},403)
 await request('/state',null,401)
 const [asset]=await request('/.well-known/assetlinks.json')
 assert.equal(asset.target.package_name,'com.uarchsolution.uascp')
 await request('/activate',{code:link})
 await request('/activate',{code:link},403)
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
 const saved=cookie
 child.kill();await new Promise(r=>child.once('exit',r));await start()
 assert.equal((await request('/state')).devices[0].revoked,true)
 await request('/logout',{})
 cookie=saved
 await request('/state',null,401)
 await request('/activate',{code:link},403)
 await request('/activate',{code:backup})
 await request('/state')
 await request('/logout',{all:true})
 await request('/activate',{code:backup},403)
 console.log('PASS activation, restart, logout, recovery, replay, license, device')
}finally{child.kill();rmSync(root,{recursive:true,force:true})}
