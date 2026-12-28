import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
const root=mkdtempSync('/tmp/uas-'),password=randomUUID().slice(0,8),origin='http://127.0.0.1:19081'
import {DatabaseSync} from 'node:sqlite'
import {generateKeyPairSync,createHash,sign} from 'node:crypto'
const setup=randomUUID(),id=Buffer.from(randomUUID()).toString('base64url')
const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'})
const {x,y}=publicKey.export({format:'jwk'})
const cose=Buffer.concat([Buffer.from('a5010203262001215820','hex'),Buffer.from(x,'base64url'),Buffer.from('225820','hex'),Buffer.from(y,'base64url')])
const sha=v=>createHash('sha256').update(v).digest()
async function signin(android=false){
 const {flow,options}=await request('/login',{password})
 await request('/state',null,401)
 const client=Buffer.from(JSON.stringify({type:'webauthn.get',challenge:options.challenge,origin:android?'android:apk-key-hash:7AtSV2AUnuGb6JrFzl2RcUHATJHDBEPxRhh727UTOVY':origin}))
 const auth=Buffer.concat([sha('127.0.0.1'),Buffer.from([5,0,0,0,0])])
 const signature=sign('sha256',Buffer.concat([auth,sha(client)]),privateKey)
 const response={type:'public-key',id,rawId:id,response:{clientDataJSON:client.toString('base64url'),authenticatorData:auth.toString('base64url'),signature:signature.toString('base64url')},clientExtensionResults:{}}
 await request('/verify',{flow,response})
 await request('/verify',{flow,response},403)
}
let cookie='',child
async function request(path,b,status=200){
 const r=await fetch(origin+path,{headers:{cookie,origin,'x-uas':'1'},method:b?'POST':'GET',body:b?JSON.stringify(b):undefined})
 assert.equal(r.status,status,path)
 if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
 return r.json()
}
async function start(){
 child=spawn(process.execPath,['server.cjs'],{env:{CATALOG_JSON:JSON.stringify({apps:[{id:'com.example.qa'}],clients:[{id:'uas'}],licenses:[],payments:[],devices:[],releases:[],logs:[]}),PATH:process.env.PATH,DATA:root,ORIGIN:origin,PORT:'19081',ADMIN_PASSWORD:password,PASSKEY_SETUP_CODE:setup},stdio:'inherit'})
 for(let i=0;i<50;i++){try{await request('/health');return}catch{await new Promise(r=>setTimeout(r,80))}}
 throw Error('Startup timeout')
}
try{
 await start()
 await request('/state',null,401)
 await request('/login',{password:'invalid'},401)
 assert.equal((await request('/login',{password})).setupRequired,true)
 await request('/login',{password,setup:'wrong'},401)
 await request('/state',null,401)
 const db=new DatabaseSync(root+'/panel.sqlite')
 db.prepare('INSERT INTO uas_passkeys VALUES(?,?)').run(sha(setup).toString('hex'),JSON.stringify({id,publicKey:cose.toString('base64url'),counter:0}))
 db.close()
 const [link]=await request('/.well-known/assetlinks.json')
 assert.equal(link.target.package_name,'com.uarchsolution.uascp')
 assert.equal(Buffer.from(link.target.sha256_cert_fingerprints[0].replaceAll(':',''),'hex').toString('base64url'),'7AtSV2AUnuGb6JrFzl2RcUHATJHDBEPxRhh727UTOVY')
 await signin(true)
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
 await signin()
 assert.equal((await request('/state')).devices[0].revoked,true)
 console.log('PASS auth, license, invite, replay, pause, revoke, logout, restart')
}finally{child.kill();rmSync(root,{recursive:true,force:true})}
