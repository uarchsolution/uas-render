const http=require('node:http'), fs=require('node:fs'),crypto=require('node:crypto'),{DatabaseSync}=require('node:sqlite'),{execFile}=require('node:child_process'),run=require('node:util').promisify(execFile)
const env=process.env, root=env.DATA||'./data', origin=env.ORIGIN||env.RENDER_EXTERNAL_URL||'http://127.0.0.1:8080', local=origin.startsWith('http://127.0.0.1:')
if((!local&&!origin.startsWith('https://'))||new URL(origin).origin!==origin)throw Error('Set ORIGIN (HTTPS, no trailing slash)')
process.umask(0o077);fs.mkdirSync(root,{recursive:true})
if(env.RENDER&&!env.DATABASE_URL)throw Error('Persistent database required')
const pool=env.DATABASE_URL?new(require('pg').Pool)({connectionString:env.DATABASE_URL,max:4}):null
pool?.on('error',()=>console.error('Database disconnected'))
const db=pool?null:new DatabaseSync(root+'/panel.sqlite')
db?.exec('CREATE TABLE IF NOT EXISTS state(id INTEGER PRIMARY KEY, body TEXT)')
let revision=0,state=JSON.parse(db?.prepare('SELECT body FROM state WHERE id=1').get()?.body||'null')||(env.CATALOG_JSON?JSON.parse(env.CATALOG_JSON):require('./public/catalog.js')())
const token=()=>crypto.randomBytes(24).toString('hex'),hash=x=>crypto.createHash('sha256').update(x).digest('hex'),tickets=new Map()
const registry=Object.assign(Object.create(null),{"com.uas.billingstudi2": {"name": "UAS Invoice", "cert": "8059383e66e2c523cd35101b5caa517ac6dfeeb9e2b4ed4e3af2152a38b28bd9", "code": 46, "version": "4.6"}, "com.uas.dochainstudio": {"name": "UAS D.O Portal", "cert": "ca4f2186e27989f673877443723c9e6d0ab8ec07d17284d6fbfcfb9fafa044fc", "code": 40, "version": "1.6"}, "com.uas.asiinvoice": {"name": "ASI Group", "cert": "58a7dda8b893fd6befbd3dd1c43e164d7cf81c251d9992eeb3825fcda97d2ef7", "code": 17, "version": "1.16"}, "com.uarchsolution.desk": {"name": "UAS Office", "cert": "ac6b09628883df9b113663e7281830803f7218cd94803de43d082397ec628352", "code": 26, "version": "7.8"}, "com.uas.billingstudi2.managed": {"name": "UAS Invoice Managed", "cert": "ebebae5beb5893303a5d3dc0f6c5e4912ffabb87c16a6da1cae8a4533be97bbe", "code": 46, "version": "4.6"}, "com.uas.dochainstudio.managed": {"name": "UAS D.O Portal Managed", "cert": "7bdfba1b24aee3b733f418c68db5012256f1c9cf558208d6040e04182ae39bf8", "code": 40, "version": "1.6"}})
let uploading=false
const check=(ok,msg='Invalid input',status=400)=>{if(!ok)throw Object.assign(Error(msg),{status})}
const str=(v,n=100)=>{check(typeof v==='string'&&v.trim().length&&v.length<=n);return v.trim()}
const num=v=>{check(Number.isSafeInteger(+v)&&+v>0&&+v<=1e9);return +v}
const date=v=>{check(/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v);return v}
async function refresh(){
 if(pool){
 const {rows:[row]}=await pool.query('SELECT rev,body FROM uas_panel WHERE id=1')
 if(row.rev>=revision){state=row.body;revision=row.rev}
 }
}
async function save(s,msg,data){
 if(pool){
 const rev=revision
 const c=await pool.connect()
 try{
 await c.query('BEGIN')
 if(msg)s.logs.unshift({time:new Date().toISOString(),msg})
 const result=await c.query('UPDATE uas_panel SET rev=rev+1,body=$1 WHERE id=1 AND rev=$2',[JSON.stringify(s),rev])
 check(result.rowCount===1,'Concurrent change. Refresh and retry.',409)
 if(data)await c.query('INSERT INTO uas_files VALUES($1,$2)',[s.releases[0].id,data])
 await c.query('COMMIT')
 if(revision<=rev){revision=rev+1;state=s}
 return
 }catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
 }

 if(msg)s.logs.unshift({time:new Date().toISOString(),msg})
 db.prepare('INSERT OR REPLACE INTO state VALUES(1,?)').run(JSON.stringify(s));state=s
}
function active(s,app,group){return s.releases.filter(r=>r.app===app&&r.live&&(!r.target||r.target===group)).sort((a,b)=>b.code-a.code)[0]}
async function parse(req,limit){
 let a=[],len=0;for await(const c of req){len+=c.length;check(len<=limit,'File too large',413);a.push(c)}
 return Buffer.concat(a)
}
function find(list,id){let row=list.find(x=>x.id===id);check(row,'Record not found',404);return row}
function enabled(l){return !l.paused&&(!l.expiry||Date.now()<Date.parse(l.expiry+'T18:00:00Z'))}
const auth=require('./auth.cjs')({origin,pool,db,check,hash,token})
const google=require('./google.cjs')({env,token,hash,check,auth})
const streams=new Set()
function waiting(){return (state.requests||[]).filter(x=>!x.denied&&x.time>Date.now()-604800000)}
function signal(){for(const r of streams)if(!r.destroyed)r.write('data: queue\n\n')}
function watch(r,sid){
 check(streams.size<80,'Too many sessions',429)
 r.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','X-Accel-Buffering':'no'})
 r.write('retry: 8000\n\n')
 streams.add(r)
 const heartbeat=setInterval(async()=>{try{if(!await auth.active(sid))return r.end();r.write(': online\n\n')}catch{r.end()}},22000)
 r.on('close',()=>{clearInterval(heartbeat);streams.delete(r)})
}

async function handle(q,r){
 const u=new URL(q.url,origin),p=u.pathname,post=q.method==='POST',id=token()
 r.setHeader('Cache-Control','no-store');r.setHeader('X-Content-Type-Options','nosniff');r.setHeader('Referrer-Policy','no-referrer')
 r.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
 const send=x=>{r.setHeader('Content-Type','application/json');r.end(JSON.stringify(x))}
 if(!post&&p==='/.well-known/assetlinks.json')return send([{
  relation:['delegate_permission/common.handle_all_urls'],
  target:{namespace:'android_app',package_name:'com.uarchsolution.uascp',
   sha256_cert_fingerprints:['EC:0B:52:57:60:14:9E:E1:9B:E8:9A:C5:CE:5D:91:71:41:C0:4C:91:C3:04:43:F1:46:18:7B:DB:B5:13:39:56']}
 }])
 if(!post&&p==='/auth-mode')return send({google:google.enabled})
 if(!post&&['/owner','/signin','/owner.js','/brand.png'].includes(p)){
  r.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client; frame-src https://accounts.google.com/gsi/; connect-src 'self' https://accounts.google.com/gsi/; style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; frame-ancestors 'none'; base-uri 'none'")
  r.setHeader('Cross-Origin-Opener-Policy','same-origin-allow-popups')
  r.setHeader('Referrer-Policy','strict-origin-when-cross-origin')
  const js=p==='/owner.js',image=p==='/brand.png'
  r.setHeader('Content-Type',js?'text/javascript':image?'image/png':'text/html; charset=utf-8')
  return r.end(fs.readFileSync('public'+(js||image?p:'/owner.html')))
 }
 if(!post&&p==='/activate'){r.setHeader('Content-Type','text/html; charset=utf-8');return r.end(fs.readFileSync('public/index.html'))}
 if(!post&&['/','/app.js','/catalog.js','/style.css'].includes(p)){
 r.setHeader('Content-Type',(p==='/'?'text/html':p.endsWith('.js')?'text/javascript':'text/css')+'; charset=utf-8');return r.end(fs.readFileSync('public'+(p==='/'?'/index.html':p)))}
 if(p==='/health'){if(pool)await pool.query('SELECT 1');return send({ok:true})}
 if(p.startsWith('/download/')){
 const t=tickets.get(p.split('/')[2]);check(t&&t.until>Date.now(),'Link expired. Check again in the app.',403)
 await refresh();const d=find(state.devices,t.device),l=find(state.licenses,d.license),rel=find(state.releases,t.release)
 check(!d.revoked&&enabled(l)&&rel.live,'Unavailable',403)
 if(pool){
 const {rows:[file]}=await pool.query('SELECT apk FROM uas_files WHERE id=$1',[rel.id])
 check(file&&hash(file.apk)===rel.sha,'File unavailable',503)
 r.writeHead(200,{'Content-Type':'application/vnd.android.package-archive','Content-Length':file.apk.length,'Content-Disposition':'attachment; filename="'+rel.app+'-'+rel.code+'.apk"'})
 return r.end(file.apk)}
 const path=root+'/'+rel.id+'.apk'
 r.writeHead(200,{'Content-Type':'application/vnd.android.package-archive','Content-Length':fs.statSync(path).size,'Content-Disposition':'attachment; filename="'+rel.app+'-'+rel.code+'.apk"'})
 return fs.createReadStream(path).pipe(r)}
 const mobile=p==='/device'
 if(post&&!mobile)check(q.headers.origin===origin&&q.headers['x-uas']==='1','Origin rejected',403)
 const sid=q.headers.cookie?.match(/(?:^|; )uas=([a-f0-9]+)/)?.[1]
 if(post&&p==='/owner-pin'&&!google.enabled){
  let body;try{body=JSON.parse((await parse(q,1024)).toString())}catch{check(false,'Invalid request')}
  await auth.claim(body?.pin,body?.setup,id)
  r.setHeader('Set-Cookie','uas='+id+'; Max-Age='+auth.ttl+'; HttpOnly; SameSite=Strict; Path=/'+(local?'':'; Secure'))
  return send({ok:true})
 }
 if(post&&['/google/start','/google/verify','/google/finish'].includes(p)){
  let body;try{body=JSON.parse((await parse(q,16000)).toString())}catch{check(false,'Invalid request')}
  const result=await google.submit(p,body,id)
  if(result.ok)r.setHeader('Set-Cookie','uas='+id+'; Max-Age='+auth.ttl+'; HttpOnly; SameSite=Strict; Path=/'+(local?'':'; Secure'))
  return send(result)
 }
 if(!(p==='/activate'&&post&&!google.enabled)&&!mobile)check(await auth.active(sid),'Sign in required',401)
 if(p==='/events'&&!post)return watch(r,sid)
 if(p==='/pending'&&!post){await refresh();const w=waiting();return send({count:w.length,latest:w[0]?.id||''})}
 if(p==='/state'||p==='/upload')await refresh();if(p==='/state'&&!post)return send({...state,requests:(state.requests||[]).filter(x=>!x.denied&&x.time>Date.now()-604800000).map(({secret,...x})=>({...x,name:registry[x.app]?.name||x.app})),devices:state.devices.map(({secret,invite,...rest})=>rest)})
 check(post)
 if(p==='/upload'){
 check(!uploading,'Another upload is in progress');uploading=true
 const file=root+'/'+id+'.apk'
 try{
 const a=find(state.apps,u.searchParams.get('app')),notes=str(u.searchParams.get('notes'),600),target=u.searchParams.get('target')||''
 if(target)find(state.clients,target)
 const data=await parse(q,100*1024*1024);fs.writeFileSync(file,data)
 const inspect=async(bin,args)=>(await run(bin,args,{timeout:45000,maxBuffer:5000000})).stdout
 const proof=await inspect(env.APKSIGNER||'apksigner',['verify','--print-certs',file])
 const meta=await inspect(env.AAPT||'aapt',['dump','badging',file])
 const m=meta.match(/^package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'/m)
 check(m&&m[1]===a.id,'APK package mismatch')
 check(proof.match(/Signer #1 certificate SHA-256 digest: (\w+)/)?.[1]===a.cert&&!proof.includes('Signer #2'),'Signing certificate mismatch')
 check(+m[2]>a.code&&!state.releases.some(x=>x.app===a.id&&x.code===+m[2]),'Use a new, higher version code')
 const s=structuredClone(state);s.releases.unshift({id,app:a.id,version:m[3],code:+m[2],notes,target,live:false,sha:hash(data),size:data.length})
 await save(s,'Verified draft · '+a.name+' '+m[3],data);if(pool)fs.rmSync(file,{force:true});return send({ok:true})
 }catch(e){if(!state.releases.some(x=>x.id===id))fs.rmSync(file,{force:true});if(e.status>=400&&e.status<=599)throw e;check(false,'Cannot verify APK. Check signature, format and server tools.')}finally{uploading=false}
 }
 let b;try{b=JSON.parse((await parse(q,16000)).toString())}catch{check(false,'Invalid request')}
 const cookie='; HttpOnly; SameSite=Strict; Path=/'+(local?'':'; Secure')
 if(p==='/activate'){
  check(!google.enabled,'Use Google sign-in',403)
  await auth.activate(b?.code,id)
  r.setHeader('Set-Cookie','uas='+id+'; Max-Age='+auth.ttl+cookie)
  return send({ok:true})
 }
 if(p==='/logout'){
  await auth.logout(sid,b?.all===true)
  r.setHeader('Set-Cookie','uas=; Max-Age=0'+cookie)
  return send({ok:true})
 }
 await refresh();const s=structuredClone(state)
 if(mobile&&b?.enroll===true){
  check(typeof b.key==='string'&&/^[0-9a-f]{64}$/.test(b.key))
  const pkg=str(b.app),code=num(b.code),secret=hash(b.key)
  const known=registry[pkg]||s.apps.find(a=>a.id===pkg)
  check(known&&Object.hasOwn(known,'name')&&/^[a-zA-Z][\w.]+$/.test(pkg),'Unknown application',400)
  const existing=s.devices.find(x=>x.secret===secret)
  if(!existing){
   const now=Date.now()
   const queue=(s.requests||[]).filter(x=>x.time>now-7*86400000)
   let row=queue.find(x=>x.secret===secret)
   if(!row){
    check(queue.length<500&&queue.filter(x=>x.time>now-60000).length<30,'Retry later',429)
    row={id,app:pkg,secret,code,time:now,ref:token().slice(0,10).toUpperCase()}
    queue.unshift(row);s.requests=queue;await save(s);signal()
   }
   check(row.app===pkg)
   return send({app:pkg,name:known.name,service:row.denied?'Denied':'Pending',ref:row.ref})
  }
 }
 if(mobile){
 const secret=hash(str(b.key)),d=s.devices.find(x=>x.invite===secret||x.secret===secret)
 check(d&&!d.revoked&&(!d.invite||d.until>Date.now()),'Invalid or expired connection',403)
 const l=find(s.licenses,d.license),a=find(s.apps,l.app);check(a.id===b.app,'Wrong app')
 let key,log
 if(d.invite){key=token();d.secret=hash(key);delete d.invite;log='Connected · '+d.name}
 d.seen=new Date().toISOString();d.code=num(b.code);await save(s,log)
 const rel=active(s,a.id,l.client),out={ref:d.ref,key,app:a.id,name:a.name,service:enabled(l)?'Active':l.paused?'Paused':'Expired',expiry:l.expiry}
 if(enabled(l)&&rel&&rel.code>d.code){
 tickets.set(id,{device:d.id,release:rel.id,until:Date.now()+900000})
 Object.assign(out,{version:rel.version,code:rel.code,notes:rel.notes,url:origin+'/download/'+id})}
 return send(out)}
 check(p==='/manage')
 let msg='',extra={}
 switch(b.action){
 case 'acceptInstall':case 'denyInstall':{
  const row=find(s.requests||[],b.id)
  check(!row.denied&&row.time>Date.now()-7*86400000,'Registration expired')
  if(b.action==='denyInstall'){row.denied=true;msg='Denied · '+row.ref;break}
  const info=registry[row.app]
  let a=s.apps.find(x=>x.id===row.app)
  if(!a){check(info);a={...info,id:row.app,owner:'Client'};s.apps.push(a)}
  check(!info||a.cert===info.cert,'Verify certificate in Applications')
  const label=str(b.name),org=str(b.company)
  const found=s.clients.filter(c=>c.name.trim().toLowerCase()===org.toLowerCase())
  check(found.length<2,'Choose a unique client name')
  const c=found[0]||{id:token(),name:org,contact:''}
  if(!found.length)s.clients.push(c)
  const expiry=b.expiry?date(b.expiry):''
  const l={id:token(),app:a.id,client:c.id,plan:b.plan?str(b.plan):'Device license',limit:1,expiry,paused:false}
  check(enabled(l),'Select a later date')
  s.licenses.push(l)
  s.devices.push({id,name:label,license:l.id,secret:row.secret,code:row.code,auto:true,ref:row.ref})
  s.requests=s.requests.filter(x=>x.id!==row.id)
  msg='Approved · '+row.ref+' · '+a.name;break}
 case 'app':{
 const pkg=str(b.pkg);check(/^[A-Za-z]\w*(\.\w+)+$/.test(pkg)&&!s.apps.some(a=>a.id===pkg),'Invalid or duplicate package')
 const cert=str(b.cert).toLowerCase();check(/^[0-9a-f]{64}$/.test(cert),'Enter certificate SHA-256')
 s.apps.push({id:pkg,cert,name:str(b.name),version:str(b.version),code:num(b.code),owner:b.owner==='Internal'?'Internal':'Client'});msg='Registered · '+pkg;break}
 case 'client':{
 const c={id:b.id?find(s.clients,b.id).id:id,name:str(b.name),contact:String(b.contact||'').slice(0,130)}
 if(b.id)Object.assign(find(s.clients,b.id),c);else s.clients.push(c);msg='Saved client · '+c.name;break}
 case 'license':{
 const l=b.id?find(s.licenses,b.id):{id,app:find(s.apps,b.app).id,client:find(s.clients,b.client).id}
 l.plan=str(b.plan);l.expiry=b.expiry?date(b.expiry):'';l.limit=num(b.limit)
 check(l.limit>=s.devices.filter(x=>x.license===l.id&&!x.revoked&&(x.secret||x.until>Date.now())).length,'Revoke extra devices first')
 if(!b.id)s.licenses.push(l);msg='Saved service · '+l.plan+' · '+find(s.clients,l.client).name;break}
 case 'pause':{let l=find(s.licenses,b.id);l.paused=!l.paused;msg=(l.paused?'Paused':'Resumed')+' · '+l.id.slice(0,8);break}
 case 'invite':{
 const l=find(s.licenses,b.license);check(enabled(l),'Service not active')
 check(s.devices.filter(d=>d.license===l.id&&!d.revoked&&(d.secret||d.until>Date.now())).length<l.limit,'Device limit reached')
 const code=token();s.devices.push({id,name:str(b.name),license:l.id,invite:hash(code),until:Date.now()+86400000})
 extra.invite=origin+'|'+l.app+'|'+code;msg='Issued invitation · '+b.name;break}
 case 'revoke':{const d=find(s.devices,b.id);d.revoked=true;msg='Disconnected · '+d.name;break}
 case 'charge':{
 const c=find(s.clients,b.client),ref=str(b.ref)
 s.charges??=[]
 check(!s.charges.some(x=>x.ref===ref),'Duplicate bill reference')
 s.charges.unshift({id,client:c.id,amount:num(b.amount),date:date(b.date),ref})
 msg='Billed BDT '+b.amount+' · '+c.name;break}
 case 'cancelCharge':{let x=find(s.charges||[],b.id);check(!x.void);x.void=true;msg='Cancelled bill · '+x.ref;break}
 case 'payment':{let c=find(s.clients,b.client);let ref=str(b.ref);check(!s.payments.some(x=>!x.void&&x.ref===ref),'Duplicate reference')
 s.payments.unshift({id,client:c.id,date:date(b.date),amount:num(b.amount),method:str(b.method),ref});msg='Recorded BDT '+b.amount+' · '+c.name;break}
 case 'void':{let pay=find(s.payments,b.id);pay.void=true;msg='Voided · '+pay.ref;break}
 case 'publish':case 'withdraw':{
 const rel=find(s.releases,b.id);rel.live=b.action==='publish';msg=(rel.live?'Published':'Withdrew')+' · '+rel.app+' '+rel.version;break}
 default:check(false)
 }
 await save(s,msg);if(['acceptInstall','denyInstall'].includes(b.action))signal();send({ok:true,...extra})
}
setInterval(()=>{for(let [k,v] of tickets)if(v.until<Date.now())tickets.delete(k);},60000).unref()
async function start(){
 await auth.init()
 if(pool){
 await pool.query('CREATE TABLE IF NOT EXISTS uas_panel(id int PRIMARY KEY, rev int,body jsonb); CREATE TABLE IF NOT EXISTS uas_files(id text PRIMARY KEY, apk bytea)')
 await pool.query('INSERT INTO uas_panel VALUES(1,0,$1) ON CONFLICT DO NOTHING',[JSON.stringify(state)])
 await refresh()
 }
 http.createServer((q,r)=>handle(q,r).catch(e=>{if(r.headersSent)return r.destroy();r.writeHead(e.status||500,{'Content-Type':'application/json'});r.end(JSON.stringify({error:e.status?e.message:'Server error'}))})).listen(+env.PORT||8080,local?'127.0.0.1':'0.0.0.0')
}
start().catch(e=>{console.error('Startup failed',e.code);process.exit(1)})


