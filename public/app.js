const $=q=>document.querySelector(q),esc=x=>String(x??'').replace(/[<>"'&]/g,c=>'&#'+c.charCodeAt(0)+';'),demo=location.protocol==='file:'||window.PREVIEW
const pages=['Overview','Applications','Clients','Licenses','Devices','Releases','Payments','Activity']
const paths=['M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z','M12 2 2 7l10 5 10-5z M2 12l10 5 10-5 M2 17l10 5 10-5','M3 21v-2a6 6 0 0 1 12 0v2 M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17 4q6 4 0 8 M18 15q4 1 4 6','M12 2 3 6v6q0 6 9 10 9-4 9-10V6z M8 12l3 3 5-6','M6 2h12v20H6z M11 18h2','M12 16V3 M6 9l6-6 6 6 M3 15v6h18v-6','M3 6h18v14H3z M3 6V4h15v2 M21 11h-7v5h7','M3 12a9 9 0 1 0 2-6 M3 3v5h5 M12 7v5l4 2']
const icon=i=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[i]}"/></svg>`
const cash=n=>'৳'+Number(n).toLocaleString('en-IN'),day=()=>new Date(Date.now()+21600000).toISOString().slice(0,10)
let data=initial(),page=0
const get=(type,id)=>data[type].find(x=>x.id===id)||{},name=(t,id)=>esc(get(t,id).name||'—'),app=id=>name('apps',id),client=id=>name('clients',id)
const btn=(a,t,id='',cls='')=>`<button type="button" class="${cls}" data-a="${a}" data-id="${esc(id)}">${t}</button>`
const pill=(v,c='')=>`<span class="pill ${c}">${esc(v)}</span>`
const identity=a=>`<div class="app"><div class="badge c${data.apps.indexOf(a)%4}">${icon([6,1,1,2][data.apps.indexOf(a)]??1)}</div><div><b>${esc(a.name)}</b><small>${esc(a.owner)} · Android</small></div></div>`
const latest=a=>data.releases.filter(r=>r.app===a.id&&r.live).sort((a,b)=>b.code-a.code)[0]||a
const status=l=>l.paused?'Paused':l.expiry&&l.expiry<day()?'Expired':'Active'
const notice=s=>{$('#toast').textContent=s;clearTimeout(notice.t);notice.t=setTimeout(()=>$('#toast').textContent='',3800)}
async function api(url,obj){
 const res=await fetch(url,obj?{method:'POST',headers:{'X-UAS':'1'},body:obj instanceof File?obj:JSON.stringify(obj)}:{})
 const r=await res.json();if(!res.ok){if(res.status===401&&url!='/login')login();throw Error(r.error)}return r
}
const grant=location.pathname==='/activate'&&/^#[a-f0-9]{64}$/.test(location.hash)?location.hash.slice(1):''
if(location.pathname==='/activate')history.replaceState(null,'','/')
const inApp=/UASCP\/(1\.4|2\.[01])/.test(navigator.userAgent)
let started=false
async function login(){
 if(!demo){
  try{if((await (await fetch('/auth-mode')).json()).google){location.replace('/owner');return}}
  catch{notice('Please reconnect and refresh');return}
 }
 $('dialog').close()
 stream?.close();stream=null;document.body.className='login'
 const offer=grant&&!started
 $('article').innerHTML=`<form id="login" lang="bn" style="padding-top:5vh"><div class="card" style="padding:22px;border-top:4px solid #5546cd">
 <div style="display:flex;align-items:center;gap:12px"><div class="logo">U</div><div><b style="font-size:20px">UAS C.P</b><div style="color:#575e76;font-size:12px">Administrator</div></div></div>
 <h1 style="font-size:22px;margin:22px 0 6px">ডিভাইস অনুমোদন</h1>
 <p style="font-size:14px;line-height:1.55">নিজের ফোনে অনুমোদন দিন। এই ব্রাউজারে সেশন সর্বোচ্চ ১৮০ দিন থাকবে।</p>
 <p id="err" role="alert" style="line-height:1.5;margin:12px 0"></p>
 ${offer?'<button type="button" class="primary" id="approve" style="width:100%;min-height:50px">এই ডিভাইস অনুমোদন করুন</button>':''}
 <div id="options" style="margin-top:16px">
 <button type="button" class="${offer?'':'primary'}" style="width:100%;min-height:48px" id="choose">অনুমোদন ফাইল বাছুন</button>
 <input type="file" id="recoveryfile" accept=".txt,text/plain" hidden>
 <p style="font-size:13px;margin:8px 0 20px;line-height:1.55">Downloads থেকে UAS-Login.txt অথবা Drive থেকে UAS-CP-Recovery.txt বেছে নিন।</p>
 <label for="key">অথবা লিংক বা কোড পেস্ট করুন</label>
 <input id="key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" style="width:100%;font-size:16px;margin:7px 0" placeholder="অনুমোদনের লিংক বা কোড">
 <button type="submit" style="width:100%;min-height:45px">প্রবেশ করুন</button></div></div></form>`
 let pending=false
 const approve=async value=>{
  if(pending)return
  const err=$('#err'),buttons=[...document.querySelectorAll('#login button')]
  pending=true;buttons.forEach(b=>b.disabled=true);err.textContent='যাচাই হচ্ছে…'
  try{
   const raw=value.trim()
   if(/drive\.google\.com|docs\.google\.com/i.test(raw))throw Error('এটি Drive-এর শেয়ার লিংক। উপরের বাটন দিয়ে ফাইলটি বাছুন।')
   const codes=[]
   for(const line of raw.split(/\r?\n/)){
    const v=line.trim(),prefix=location.origin+'/activate#'
    const c=(v.startsWith(prefix)?v.slice(prefix.length):v).toLowerCase()
    if(/^(?:[a-f0-9]{32}|[a-f0-9]{64})$/.test(c))codes.push(c)
   }
   if(!codes.length)throw Error('কোড পাওয়া যায়নি। UAS-Login.txt ফাইলটি বাছুন অথবা এর পুরো লিংকটি পেস্ট করুন।')
   for(const code of [...new Set(codes)].slice(0,8)){
    try{await api('/activate',{code})}catch(x){if(x.message.includes('আগেই'))continue;throw x}
    started=true
    $('#key').value=''
    err.textContent='অনুমোদিত। প্যানেল খুলছে…'
    await load()
    if($('#login')&&err.isConnected)err.textContent='অনুমোদন হয়েছে। প্যানেল লোড করতে পেজটি রিফ্রেশ করুন।'
    return
   }
   throw Error('এই কোড ব্যবহার হয়েছে। আগের ব্রাউজারে প্যানেল খুলুন অথবা অন্য অব্যবহৃত কোড দিন।')
  }catch(e){err.textContent=e instanceof TypeError?'সংযোগ হয়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।':e.message}
  finally{pending=false;buttons.forEach(b=>b.disabled=false)}
 }
 $('#choose').onclick=()=>$('#recoveryfile').click()
 $('#recoveryfile').onchange=async e=>{
  const f=e.target.files[0];e.target.value=''
  if(!f)return
  try{
   if(f.size>4096)throw Error()
   await approve(await f.text())
  }catch{$('#err').textContent='ফাইলটি পড়া যায়নি। Downloads থেকে সঠিক .txt ফাইলটি বাছুন।'}
 }
 $('#login').onsubmit=e=>{e.preventDefault();approve($('#key').value)}
 if(offer){
  $('#approve').onclick=()=>approve(grant)
  if(inApp){$('#approve').disabled=true;await approve(grant);return}
  if(/Android/i.test(navigator.userAgent)){
   const app=document.createElement('a')
   app.textContent='UAS C.P অ্যাপে খুলুন'
   app.href='intent://'+location.host+'/activate#'+grant+'#Intent;scheme=https;package=com.uarchsolution.uascp;end'
   app.style.cssText='display:block;margin:16px 0;font-size:18px;font-weight:bold'
   $('#approve').before(app)
   $('#approve').textContent='এই ব্রাউজারে খুলুন'
  }
 }
}
const dateLabel=()=>new Date().toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Dhaka'})
let stream=null,timerID
function follow(){
 if(!timerID&&!demo)timerID=setInterval(async()=>{
   if(document.hidden||$('#login')||page!==0||$('dialog').open)return
   try{const c=await api('/pending');if(c.count!==(data.requests||[]).length||c.latest!==(data.requests?.[0]?.id||''))await load()}catch{}
 },30000)
 if(demo||stream||!window.EventSource)return
 stream=new EventSource('/events')
 stream.onmessage=()=>{
  if(!document.querySelector('dialog[open]')&&page===0&&!document.hidden&&!instantBusy.size)load()
  else notice('Approval list updated · Refresh')
 }
}
function ledger(){
 const sums=new Map(data.clients.map(c=>[c.id,{...c,bill:0,paid:0}]))
 for(const [list,key] of [[data.charges||[],'bill'],[data.payments,'paid']])
 for(const x of list)if(!x.void&&sums.has(x.client))sums.get(x.client)[key]+=Number(x.amount)
 const rows=[...sums.values()].map(x=>({...x,due:Math.max(0,x.bill-x.paid)}))
 return {rows,paid:rows.reduce((a,x)=>a+x.paid,0),due:rows.reduce((a,x)=>a+x.due,0)}
}
function hero(){
 const {paid,due}=ledger(),l=data.licenses
 const stats=[['Active',l.filter(x=>status(x)==='Active').length,3,1],['Pending',(data.requests||[]).length,'queue',3],['Expired',l.filter(x=>status(x)==='Expired').length,3,2],['Suspended',l.filter(x=>x.paused).length,3,0]]
 return `<div class="hero"><small>UAS C.P &nbsp; / &nbsp; ${dateLabel()}</small><h1>Control panel</h1><div class="row">${[['Received',cash(paid)],['Outstanding',cash(due)]].map(([k,n])=>btn('go','<span>'+k+'</span><b>'+n+'</b>',6)).join('')}</div></div>
 <div class="metrics">${stats.map(([k,n,to,c])=>btn(to==='queue'?'queue':'filterLicense','<div class="badge c'+c+'">'+icon([3,4,7,0][c])+'</div><div><b>'+n+'</b><small>'+k+'</small></div>',k)).join('')}</div>`
}
function portfolio(){
 return '<div class="appgrid">'+data.apps.map(a=>`<section class="card">${identity(a)}<p>${esc(a.id)}<br>v${esc(latest(a).version)} · ${data.licenses.filter(l=>l.app===a.id&&status(l)==='Active').length} active</p><div class="actions">${btn('details','Details',a.id)}${btn('forApp','Licenses',a.id)}${btn('upload','Update',a.id,'primary')}</div></section>`).join('')+'</div>'
}
function finance(){
 const {rows,paid,due}=ledger()
 return '<section class="card"><div class="cardhead"><h2>Client balances</h2>'+btn('charge','＋ New bill','','primary')+'</div><div class="rowcard"><b>Received '+cash(paid)+'</b>'+pill('Due '+cash(due),'amber')+'</div>'+
 rows.map(x=>`<div class="rowcard"><div><b>${esc(x.name)}</b><small>Billed ${cash(x.bill)} · Paid ${cash(x.paid)}</small></div>${x.paid>x.bill?pill('Credit '+cash(x.paid-x.bill)):pill('Due '+cash(x.due),x.due?'amber':'green')}</div>`).join('')+
 '<div class="hint" style="margin:12px">প্রতি ক্লায়েন্টের মোট বিল থেকে প্রাপ্ত টাকা বাদ দেওয়া হয়। বিলের বেশি পাওয়া টাকা Credit দেখাবে।</div></section><br>'+
 ((data.charges||[]).length?'<section class="card"><div class="cardhead"><h2>Bills</h2></div>'+data.charges.map(x=>`<div class="rowcard"><div><b>${client(x.client)} · ${cash(x.amount)}</b><small>${esc(x.date)} · ${esc(x.ref)}</small></div>${x.void?pill('Void'):btn('cancelCharge','Void',x.id,'danger')}</div>`).join('')+'</section><br>':'')
}
function period(v='Custom'){
 return sel('period','License period',['Custom','Trial · 7 days','Monthly','Yearly','Lifetime'].map(x=>({id:x,name:x})),v)
}
function setupPlan(form){
 const p=form.elements.period,e=form.elements.expiry
 if(!p||!e)return
 p.onchange=()=>{
  const date=new Date(day()+'T00:00:00Z'),n=date.getUTCDate()
  e.readOnly=p.value!=='Custom'
  if(p.value==='Lifetime'){e.value='';if(form.elements.plan)form.elements.plan.value=p.value;return}
  if(p.value==='Custom')return
  if(p.value.startsWith('Trial'))date.setUTCDate(n+6)
  else{
   date.setUTCDate(1);date.setUTCMonth(date.getUTCMonth()+(p.value==='Monthly'?1:12))
   const cap=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate()
   date.setUTCDate(Math.min(n,cap)-1)
  }
  e.value=date.toISOString().slice(0,10)
  if(form.elements.plan)form.elements.plan.value=p.value
 }
}
function layout(){
 if(!$('.dock'))document.body.insertAdjacentHTML('beforeend','<div class="dock"></div>')
 $('.dock').innerHTML=[[0,'Home'],[1,'Apps'],[4,'Devices'],[6,'Finance'],['menu','More']].map(([n,t])=>btn(n==='menu'?'more':'go',icon(n==='menu'?2:n)+t,n,n===page?'active':'')).join('')
 for(const tr of document.querySelectorAll('tbody tr')){
  const headers=tr.closest('table').querySelectorAll('th')
  Array.from(tr.cells).forEach((c,i)=>c.dataset.label=headers[i]?.textContent||'')
 }
}
function toggleTheme(force){
 const night=typeof force==='boolean'?force:!document.documentElement.classList.contains('night')
 document.documentElement.classList.toggle('night',night)
 $('#theme').textContent=night?'☀':'☾'
 try{localStorage.cpTheme=night?'dark':'light'}catch{}
}
$('.avatar').outerHTML='<button id="theme" aria-label="Switch theme"></button>'
$('#theme').onclick=()=>toggleTheme()
try{toggleTheme(localStorage.cpTheme?localStorage.cpTheme==='dark':matchMedia('(prefers-color-scheme:dark)').matches)}catch{toggleTheme(false)}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&page===0&&!demo&&!$('#login')&&!$('dialog').open)load()})

async function load(){try{if(!demo)data=await api('/state');document.body.className='';render();follow()}catch(x){if(!$('#login'))notice(x.message)}}
function table(title,heads,rows,empty){
 return `<section class="card"><div class="cardhead"><h2>${title} · ${rows.length}</h2><input placeholder="Search records…" class="search"></div><div class="box"><table><thead><tr>${heads.split('|').map(v=>'<th>'+v+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')}</tbody></table><div class="empty" ${rows.length?'hidden':''}>${rows.length?'No matching records':empty||'No records yet'}</div></div></section>`
}
const labels=['','Add app','Add client','New license','Connect device','Upload APK','Record payment',''],actions=['','app','client','license','invite','upload','payment','']
const ASI='com.uas.asiinvoice',ASI_CERT='58a7dda8b893fd6befbd3dd1c43e164d7cf81c251d9992eeb3825fcda97d2ef7'
const asiClients=s=>s.clients.filter(c=>c.name.toLowerCase().replace(/[^a-z0-9]/g,'')==='asigroup')
const asiSeats=l=>data.devices.filter(d=>d.license===l.id&&!d.revoked&&(d.auto||d.seen||d.until>Date.now()))
function queueCard(){
 const rows=data.requests||[]
 return `<section class="card requests" style="padding:15px;margin-bottom:12px;overflow-wrap:anywhere" lang="bn"><div class="between"><h2>Approval inbox · ${rows.length}</h2>${btn('reloadQueue','↻ দেখুন')}</div>
 <p style="font-size:13px;margin:8px 0">রেফারেন্স মিলিয়ে Accept চাপুন। নির্দিষ্ট মেয়াদ বা নাম দিতে Options বাছুন।</p>
 ${rows.map(x=>`<div style="border-top:1px solid #ddd;padding:12px 0"><b>${esc(x.name)} · #${esc(x.ref)}</b><small>Build ${x.code} · ${new Date(x.time).toLocaleString('bn-BD',{timeZone:'Asia/Dhaka'})}</small><div class="actions">${btn('instant','Accept',x.id,'primary')+btn('acceptInstall','Options',x.id)}${btn('denyInstall','Reject',x.id)}</div></div>`).join('')}
 ${data.devices.filter(d=>d.auto&&!d.revoked).length?'<h2 style="margin-top:14px">অনুমোদিত ফোন</h2>':''}
 ${data.devices.filter(d=>d.auto&&!d.revoked).slice().reverse().map(d=>{const l=get('licenses',d.license);return `<div style="border-top:1px solid #ddd;padding:10px 0"><b>${app(l.app)} · ${esc(d.name)}</b><small>${client(l.client)} · #${esc(d.ref)} · ${status(l)} · ${esc(l.expiry||'No expiry')}</small><div class="actions">${btn('asiPause',l.paused?'Resume':'Suspend',l.id)}${btn('asiEdit','মেয়াদ',l.id)+btn('client','নাম',l.client)}${btn('asiRevoke','Revoke',d.id)}</div></div>`}).join('')}</section>`
}
const instantBusy=new Set()
function registration(a,id){
 const row=data.requests.find(x=>x.id===id),allow=a==='acceptInstall'
 const fields=allow?field('company','ক্লায়েন্ট',row.app===ASI?'ASI Group':'')+field('name','ফোনের নাম',row.ref)+period()+field('expiry','মেয়াদ · ফাঁকা রাখলে অনির্দিষ্ট','','date',false):'<p>এই অনুরোধ বাতিল হবে।</p>'
 modal(row.name+' · #'+row.ref,fields,allow?'Approve':'Reject',async v=>{
  await asiPost(a,{...v,id});$('dialog').close();await load();notice('সংরক্ষিত হয়েছে')
 })
}

function asiCard(){
 const records=data.licenses.filter(l=>l.app===ASI&&!data.devices.some(d=>d.auto&&d.license===l.id)),a=data.apps.find(x=>x.id===ASI)
 let body=''
 if(a&&a.cert!==ASI_CERT)body='<p>সাইনিং সার্টিফিকেট মিলছে না। Applications থেকে নিবন্ধন যাচাই করুন।</p>'
 else if(!records.length&&data.licenses.some(l=>l.app===ASI))body='<p>স্বয়ংক্রিয় সংযোগের নিয়ন্ত্রণ উপরে দেখুন।</p>'
 else if(!records.length)body='<p style="margin:10px 0">১.১৮ থেকে উপরের Pending Approval ব্যবহার করুন। শুধু ১.১৭ এর জন্য নিচে কোড তৈরি করুন।</p>'+btn('asiSetup','১.১৭ · ম্যানুয়াল সংযোগ','','primary')
 else for(const l of records){
  const seats=asiSeats(l),s=status(l)
  body+=`<div style="border-top:1px solid #e4e9f1;margin-top:14px;padding-top:12px">
  <div class="between"><b>${client(l.client)}</b>${pill(({Active:'চালু',Paused:'স্থগিত',Expired:'মেয়াদ শেষ'})[s],s==='Active'?'green':'amber')}</div>
  <p style="margin:6px 0 12px">মেয়াদ ${esc(l.expiry||'অনির্দিষ্ট')} · সংযুক্ত ${seats.filter(d=>d.seen).length} · অপেক্ষায় ${seats.filter(d=>!d.seen).length} · সীমা ${l.limit}</p>
  <div class="actions">${s==='Expired'?'':btn('asiPause',l.paused?'আবার চালু করুন':'স্থগিত করুন',l.id,l.paused?'primary':'')}${btn('asiEdit','মেয়াদ ও সীমা',l.id)}${s==='Active'&&seats.length<l.limit?btn('asiInvite','ফোন যোগ করুন',l.id,'primary'):''}</div>
  ${seats.map(d=>`<div class="between" style="border-top:1px solid #eee;margin-top:10px;padding-top:10px;flex-wrap:wrap;gap:6px"><div style="overflow-wrap:anywhere">${esc(d.name)}<small>${!d.seen?'কোড পাঠানো বাকি থাকলে কপি করে দিন':(d.code>=18?'শেষ যাচাই · ':'পুরোনো বিল্ড · ')+new Date(d.seen).toLocaleString('bn-BD',{timeZone:'Asia/Dhaka'})}</small></div>${btn('asiRevoke',d.seen?'সংযোগ সরান':'কোড বাতিল',d.id)}</div>`).join('')}</div>`
 }
 return `<section class="card" lang="bn" style="border-top:4px solid #4b42ca;margin-bottom:16px;padding:16px;overflow-wrap:anywhere"><div class="between"><h2>ASI Group</h2>${pill('v1.17+','green')}</div>${body}<p style="margin:14px 0 0;font-size:13px;line-height:1.55">স্থগিত করলে পরবর্তী যাচাইয়ে নতুন বিল ও সম্পাদনা বন্ধ হবে। অফলাইনে সর্বোচ্চ ৭২ ঘণ্টা চলতে পারে। পুরোনো বিল দেখা ও ব্যাকআপ চালু থাকবে।</p></section>`
}
const asiPost=(action,args)=>api('/manage',{action,...args})
function asiAction(a,id){
 if(demo)return notice('লাইভ প্যানেলে সাইন ইন করুন')
 const l=get('licenses',id)
 const inputs=x=>period()+field('expiry','শেষ তারিখ · ফাঁকা রাখলে অনির্দিষ্ট',x.expiry,'date',false)+field('limit','ফোনের সর্বোচ্চ সংখ্যা',x.limit||1,'number')
 const phone=field('name','ফোনের নাম','ASI Phone')
 const setup=a==='asiSetup',invite=a==='asiInvite',revoke=a==='asiRevoke',pause=a==='asiPause'
 const d=get('devices',id)
 const title=setup?'ASI Group · প্রথম সংযোগ':invite?'নতুন ফোন':revoke?'সংযোগ বাতিল করবেন?':pause?(l.paused?'লাইসেন্স চালু করবেন?':'লাইসেন্স স্থগিত করবেন?'):'মেয়াদ ও ফোনের সীমা'
 const body=setup?'<p>ASI Group নিবন্ধন ও লাইসেন্স তৈরি হবে।</p>'+inputs({})+phone:invite?phone:revoke?'<p>'+esc(d.name)+' পুনরায় যোগ করতে নতুন কোড লাগবে।</p>':pause?'<p>'+client(l.client)+' · '+(l.paused?'মেয়াদ থাকলে পরবর্তী যাচাইয়ে লাইসেন্স চালু হবে।':'পরবর্তী যাচাইয়ে লাইসেন্সযুক্ত কাজ বন্ধ হবে। আগের তথ্য মুছবে না।')+'</p>':inputs(l)
 modal(title,body,setup||invite?'কোড তৈরি করুন':'নিশ্চিত করুন',async v=>{
  if((setup||invite)&&!v.name.trim())throw Error('ফোনের নাম লিখুন')
  if(setup&&v.expiry&&v.expiry<day())throw Error('আজ বা পরের তারিখ বাছুন')
  let state=await api('/state'),lid=id
  if(setup){
   if(state.licenses.some(x=>x.app===ASI))throw Error('লাইসেন্স আছে। প্যানেল রিফ্রেশ করুন।')
   const app=state.apps.find(x=>x.id===ASI)
   if(app&&app.cert!==ASI_CERT)throw Error('সার্টিফিকেট মিলছে না')
   if(asiClients(state).length>1)throw Error('একাধিক ASI Group আছে। Licenses থেকে সঠিক ক্লায়েন্ট বাছুন।')
   if(!app)await asiPost('app',{name:'ASI Group',pkg:ASI,owner:'Client',version:'1.17',code:18,cert:ASI_CERT})
   if(!asiClients(state).length)await asiPost('client',{name:'ASI Group'})
   state=await api('/state')
   const matches=asiClients(state)
   if(matches.length!==1||state.licenses.some(x=>x.app===ASI))throw Error('তথ্য বদলেছে। রিফ্রেশ করুন।')
   await asiPost('license',{app:ASI,client:matches[0].id,plan:'Invoice',limit:v.limit,expiry:v.expiry})
   const found=(await api('/state')).licenses.filter(x=>x.app===ASI&&x.client===matches[0].id)
   if(found.length!==1)throw Error('লাইসেন্স যাচাই করে রিফ্রেশ করুন।')
   lid=found[0].id
  }
  if(setup||invite){
   const r=await asiPost('invite',{license:lid,name:v.name})
   modal('ASI Group · ২৪ ঘণ্টার কোড','<p>ASI Group অ্যাপে Settings → License &amp; updates → Connect app খুলে পুরো কোডটি পেস্ট করুন। শুধু নির্ধারিত ফোনে দিন।</p><textarea id="code" readonly>'+esc(r.invite)+'</textarea>'+btn('copy','কোড কপি করুন'))
   await load();return
  }
  if(revoke)await asiPost('revoke',{id})
  else{
   const fresh=state.licenses.find(x=>x.id===id&&x.app===l.app)
   if(!fresh||!!fresh.paused!==!!l.paused||fresh.limit!==l.limit||fresh.expiry!==l.expiry)throw Error('তথ্য বদলেছে। রিফ্রেশ করুন।')
   if(pause)await asiPost('pause',{id})
   else await asiPost('license',{id,plan:v.plan||l.plan,limit:v.limit,expiry:v.expiry})
  }
  $('dialog').close();await load();notice('সংরক্ষিত হয়েছে')
 })
}

function render(){
 document.body.classList.remove('show')
 const {apps,clients,licenses,devices,releases,payments,logs}=data
 $('nav').innerHTML=pages.map((t,i)=>btn('go',icon(i)+t,i,i===page?'active':'')).join('')
 $('#crumb').textContent=pages[page];$('#mode').textContent=demo?'Preview only':'Admin connected';$('#exit').textContent=demo?'Reset preview':'Sign out'
 let title=['App overview','Applications','Clients','Service licenses','Connected devices','Release center','Payments','Activity log'][page]
 let sub=['Manage your Android apps, clients and updates.','Package identities and signing certificates.','Manage internal teams and customer accounts.','Set service dates and device limits.','Issue single-use invitations and review check-ins.','Upload, verify and publish signed Android updates.','Manual receipts in Bangladeshi taka.','Changes made through this panel.'][page]
 let head=`<div class="title"><div><h1>${title}</h1><p>${sub}</p></div><div class="actions">${page===7||page===6?btn('export','Export JSON'):''}${page===0?btn('go','View devices',4)+btn('upload',icon(5)+' Upload APK','','primary'):labels[page]?btn(actions[page],'+ '+labels[page],'','primary'):''}</div></div>`
 const connected=devices.filter(x=>x.seen&&!x.revoked)
 let html=''
 if(!page){
 head='<div class="title" style="display:none"></div>'+hero()
 html='<div class="quick">'+btn('go',icon(1)+' Apps · '+apps.length,1)+btn('go',icon(2)+' Clients · '+clients.length,2)+btn('go',icon(5)+' Releases',5)+btn('go',icon(7)+' Activity',7)+'</div>'
  const due=licenses.filter(l=>l.expiry&&!l.paused&&Date.parse(l.expiry)-Date.parse(day())<=30*86400000).sort((a,b)=>a.expiry.localeCompare(b.expiry))
 html+='<section class="card"><div class="cardhead"><h2>Renewals due within 30 days</h2>'+btn('go','All licenses →',3,'link')+'</div>'+(due.map(l=>`<div class="entry between">${client(l.client)} · ${app(l.app)} ${pill(l.expiry,'amber')}${btn('license','Renew',l.id)}</div>`).join('')||'<div class="empty">No outstanding renewals</div>')+'</section>'
 }
 if(page===1)html=portfolio()
 if(page===2)html=table('Accounts','Name|Contact|Licenses|Actions',clients.map(c=>[esc(c.name),esc(c.contact),licenses.filter(l=>l.client===c.id).length,btn('client','Edit',c.id)+' '+btn('licenseFor','License',c.id)]))
 if(page===3)html='<div class="hint">Pause restricts licensed features on the next sync. Previously saved data remains accessible.</div>'+table('Licenses','Client / app|Plan|Valid until|Devices|Status|Actions',licenses.map(l=>[client(l.client)+'<small>'+app(l.app)+' · '+l.id.slice(0,8)+'</small>',esc(l.plan),esc(l.expiry||'No expiry'),connected.filter(d=>d.license===l.id).length+' / '+l.limit,pill(status(l),status(l)==='Active'?'green':'amber'),btn('license','Edit / renew',l.id)+' '+btn('pause',l.paused?'Resume':'Pause',l.id)+' '+btn('invite','Pair',l.id)]),'Create a license for one client and one app.')
 if(page===4)html=table('Devices','Device|Client / app|Build|Last check|Status|Actions',devices.map(d=>{let l=get('licenses',d.license);return [esc(d.name),client(l.client)+'<small>'+app(l.app)+'</small>',d.code||'—',d.seen?new Date(d.seen).toLocaleString():'—',pill(d.revoked?'Revoked':d.seen?'Linked':d.auto?'Approved':d.until<Date.now()?'Expired':'Invited',d.seen&&!d.revoked?'green':''),d.revoked?'—':btn('revoke','Revoke',d.id,'danger')]}),'Connect an app using a one-time invitation.')
 if(page===5)html='<div class="hint">Publish the highest version code for the intended audience. Devices check periodically. Installation requires user approval.</div>'+table('Releases','Build|Audience|Release notes|State|Actions',releases.map(r=>[app(r.app)+'<small>v'+esc(r.version)+' · '+r.code+'</small>',r.target?client(r.target):'All linked clients', '<small>'+esc(r.notes)+'</small>',pill(r.live?'Published':'Draft',r.live?'green':''),btn(r.live?'withdraw':'publish',r.live?'Withdraw':'Publish',r.id)]),'No APK published yet. Upload a signed build to start.')
 if(page===6)html=finance()+table('Receipts','Client|Date|Amount|Method|Reference|Actions',payments.map(p=>[client(p.client),p.date,cash(p.amount),esc(p.method),esc(p.ref),p.void?pill('Voided'):btn('void','Void',p.id,'danger')]))
 if(page===7)html=table('Events','Action|Local time',logs.map(l=>[esc(l.msg),new Date(l.time).toLocaleString()]))
 $('article').innerHTML=head+(page===0?'<div id="queue">'+queueCard()+'</div><details><summary style="cursor:pointer;padding:9px 0">ASI Group · Legacy licensing</summary>'+asiCard()+'</details>':'')+(demo?'<div class="hint">Interactive preview · Changes are temporary. Use sample data only. No live uploads or notifications.</div>':'')+html
 layout();if($('.search'))$('.search').oninput=e=>{let n=0;document.querySelectorAll('tbody tr').forEach(t=>{t.hidden=!t.textContent.toLowerCase().includes(e.target.value.toLowerCase());if(!t.hidden)n++});$('.empty').hidden=!!n}
}

const field=(k,l,v='',type='text',req=true)=>`<label>${l}<input name="${k}" type="${type}" value="${esc(v)}" ${req?'required':''} ${type==='number'?'min=1 step=1':''}></label>`
const sel=(k,l,rows,v='',optional=false)=>`<label>${l}<select name="${k}" ${optional?'':'required'}>${rows.map(x=>`<option value="${esc(x.id)}" ${x.id===v?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label>`
function modal(t,body,save,cb){
 const d=$('dialog');d.innerHTML=`<form><h2>${esc(t)}</h2>${body}<p id="err"></p><div class="actions">${btn('close',save?'Cancel':'Close')}${save?'<button class="primary">'+save+'</button>':''}</div></form>`
 setupPlan(d.querySelector('form'));if(!d.open)d.showModal()
 d.querySelector('form').onsubmit=async e=>{e.preventDefault();const button=d.querySelector('.primary');if(!button||button.disabled)return;button.disabled=true;try{const val=Object.fromEntries(new FormData(e.target));if(val.period&&val.period!=='Custom')val.plan=val.period;await cb(val)}catch(x){$('#err').textContent=x.message}finally{button.disabled=false}}
}
function preview(b){
 const {action:a,id}=b,item={...b,id:id||Math.random().toString(36).slice(2)}
 if(a==='client'||a==='license'){let list=data[a+'s'];if(id)Object.assign(get(a+'s',id),b);else list.push(item)}
 if(a==='app')data.apps.push({...item,id:b.pkg})
 if(a==='charge')(data.charges??=[]).push({...item,amount:+b.amount});if(a==='cancelCharge')get('charges',id).void=true; if(a==='payment')data.payments.push({...item,amount:+b.amount})
 if(a==='pause'){let l=get('licenses',id);l.paused=!l.paused}
 if(a==='invite')data.devices.push({...item,until:Date.now()+86400000})
 if(a==='revoke')get('devices',id).revoked=true
 if(a==='void')get('payments',id).void=true
 data.logs.unshift({time:new Date().toISOString(),msg:'Preview · '+a});return {}
}
function act(a,id=''){
 if(a==='filterLicense'){page=3;render();const q=$('.search');if(q){q.value=id==='Suspended'?'Paused':id;q.oninput()}window.scrollTo(0,0);return}
 if(a==='queue')return $('#queue').scrollIntoView({block:'center',behavior:'smooth'})
 if(a==='more'){document.body.classList.add('show');return}
 if(a==='forApp'){page=3;render();const q=$('.search');if(q){q.value=get('apps',id).name;q.oninput()}window.scrollTo(0,0);return}
 if(a==='reloadQueue')return load()
 if(a==='instant'){
  const row=data.requests.find(x=>x.id===id)
  if(!row||instantBusy.has(id))return
  instantBusy.add(id)
  const b=document.querySelector('[data-a="instant"][data-id="'+id+'"]')
  if(b){b.disabled=true;b.textContent='Connecting…'}
  const title='Device '+row.ref
  asiPost('acceptInstall',{id,company:title,name:title,plan:'Device license',expiry:''}).then(async()=>{await load();notice('Connected · #'+row.ref)}).catch(e=>{notice(e.message);if(b){b.disabled=false;b.textContent='Accept'}}).finally(()=>instantBusy.delete(id))
  return
 }
 if(['acceptInstall','denyInstall'].includes(a))return registration(a,id)
 if(a.startsWith('asi'))return asiAction(a,id)
 const {apps,clients,licenses}=data
 if(a==='go'){page=+id;render();window.scrollTo(0,0);return}
 if(a==='close')return $('dialog').close()
 if(a==='export'){let el=document.createElement('a');el.href=URL.createObjectURL(new Blob([JSON.stringify(page===6?data.payments:data.logs,null,2)],{type:'application/json'}));el.download=pages[page]+'.json';el.click();setTimeout(()=>URL.revokeObjectURL(el.href),5000);return}
 if(a==='details'){let x=get('apps',id);return modal(x.name,`<p>${esc(x.id)} · baseline v${esc(x.version)} (${x.code})</p><label>Signing certificate · SHA-256<textarea readonly>${esc(x.cert)}</textarea></label>${btn('upload','Upload new version',id)}`)}
 const forClient=a==='licenseFor'?id:''
 if(forClient){a='license';id=''}
 let fields='',title='',save='Save'
 if(a==='app'){title='Register application';fields=field('name','App name')+field('pkg','Android package ID')+sel('owner','Type',['Internal','Client'].map(name=>({name,id:name})))+field('version','Current version')+field('code','Current version code',1,'number')+field('cert','Signing certificate SHA-256 (64 hex digits)')}
 if(a==='client'){const x=get('clients',id);title=id?'Edit client':'New client';fields=field('name','Organization',x.name)+field('contact','Contact',x.contact,'text',false)}
 if(a==='license'){let x=get('licenses',id);title=id?'Edit or renew':'New license';fields=(id?'<p>'+client(x.client)+' · '+app(x.app)+'</p>':sel('client','Client',clients,forClient)+sel('app','Application',apps))+field('plan','Plan name',x.plan||'Device license')+period()+field('expiry','Valid through · Dhaka time (blank for lifetime)',x.expiry,'date',false)+field('limit','Device limit',x.limit||1,'number')}
 if(a==='charge'){if(!clients.length)return modal('Create a client first',btn('client','Add client'));title='New bill';fields=sel('client','Client',clients)+field('date','Bill date',day(),'date')+field('amount','Amount · whole BDT','','number')+field('ref','Unique bill number')}
 if(a==='cancelCharge'){title='Void this bill?';fields='<p>The balance will be recalculated.</p>'}
 if(a==='payment'){if(!clients.length)return modal('Create a client first',btn('client','Add client'));title='Record payment';fields=sel('client','Client',clients)+field('date','Received on',day(),'date')+field('amount','Amount · whole BDT','','number')+sel('method','Method',['Cash','Bank','bKash','Nagad','Rocket','Other'].map(name=>({name,id:name})))+field('ref','Unique receipt / transaction ID')}
 if(a==='invite'){if(!licenses.length)return modal('Create a license first',btn('license','New license'));title='Connect a device';save='Create invitation';fields=sel('license','Service license',licenses.map(l=>({id:l.id,name:get('clients',l.client).name+' / '+get('apps',l.app).name+' · '+l.id.slice(0,8)})),id)+field('name','Device label')+'<p>Share the one-time pairing text privately. Valid for 24 hours.</p>'}
 if(a==='upload'){title='Upload signed APK';save='Verify & save draft';fields=sel('app','Application',apps,id)+sel('target','Audience',[{id:'',name:'All linked clients'},...clients],'',true)+'<label>Release notes<textarea name="notes" required maxlength="600"></textarea></label><label>Android build · up to 100 MB<input name="apk" type="file" accept=".apk" required></label><p>Package, build number and signing certificate will be checked before publishing.</p>';if(demo)fields='<p>Uploads require the running server.</p>'+fields.replace('type="file"','type="file" disabled')}
 if(!title){title={publish:'Publish this release?',withdraw:'Withdraw this release?',pause:'Change license status?',revoke:'Disconnect device?',void:'Void this payment?'}[a];save='Confirm';fields='<p>Activity is recorded. No installed data is removed.</p>'}
 modal(title,fields,save,async values=>{
 if(demo&&a==='upload')throw Error('Live server required')
 let b={...values,action:a,id}
 const r=demo?preview(b):a==='upload'?await api('/upload?'+new URLSearchParams({app:b.app,target:b.target,notes:b.notes}),b.apk):await api('/manage',b)
 $('dialog').close();if(a==='upload')page=5;else if(a==='invite')page=4;else if(actions.includes(a))page=actions.indexOf(a)
 await load()
 if(r.invite)modal('One-time invitation','<p>Copy now. Only the recipient should receive this code.</p><textarea id="code" readonly>'+esc(r.invite)+'</textarea>'+btn('copy','Copy'))
 else notice(demo?'Preview updated':'Saved')
 })
}
document.onclick=e=>{let b=e.target.closest('[data-a]');if(b){if(b.dataset.a==='copy')return navigator.clipboard?.writeText? navigator.clipboard.writeText($('#code').value).then(()=>b.textContent='Copied').catch(()=>$('#code').select()):$('#code').select();act(b.dataset.a,b.dataset.id)}else if(!e.target.closest('aside,#menu'))document.body.classList.remove('show')}
$('#menu').onclick=()=>document.body.classList.toggle('show')
$('#exit').onclick=async()=>{if(demo){data=initial();page=0;return load()}if(!confirm('Sign out করলে আবার অনুমোদন লাগবে। চালিয়ে যাবেন?'))return;await api('/logout',{});data=initial();page=0;login()}
$('#refresh').onclick=load
load()


