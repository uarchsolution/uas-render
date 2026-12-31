;(async()=>{
 const query=s=>document.querySelector(s)
 const app=/UASCP\//.test(navigator.userAgent)
 const android=location.pathname==='/signin'
 const fragment=location.hash.slice(1)
 history.replaceState(null,'',location.pathname)
 const send=async(path,body)=>{
  const res=await fetch('/google/'+path,{method:'POST',headers:{'X-UAS':'1','Content-Type':'application/json'},body:JSON.stringify(body)})
  const out=await res.json();if(!res.ok)throw Error(out.error||'Please try again');return out
 }
 const note=query('#note'),slot=query('#signin')
 function fail(error){note.textContent=error.message;slot.replaceChildren();query('#again').hidden=false}
 query('#again').onclick=()=>location.replace(android?'/signin#'+fragment:'/owner')
 try{
  if(app){
   if(/^return=[0-9a-f]{48}\.[0-9a-f]{64}$/.test(fragment)){
    const [ticket,verifier]=fragment.slice(7).split('.')
    await send('finish',{ticket,verifier})
    location.replace('/');return
   }
   const link=document.createElement('a')
   link.href='/open-google';link.textContent='Sign in with Google';slot.append(link)
   note.textContent='Use your owner account.'
   return
  }
  if(android&&!/^[0-9a-f]{64}$/.test(fragment))throw Error('Open UAS C.P to sign in.')
  const {client,nonce}=await send('start',{challenge:android?fragment:''})
  const script=document.createElement('script')
  script.src='https://accounts.google.com/gsi/client'
  script.onerror=()=>fail(Error('Google is unavailable. Check your connection.'))
  script.onload=()=>{
   google.accounts.id.initialize({client_id:client,nonce,auto_select:false,callback:async({credential})=>{
    try{
     note.textContent='Signing in…'
     const result=await send('verify',{credential,nonce})
     if(!android){location.replace('/');return}
     const back=document.createElement('a')
     back.href='intent://'+location.host+'/activate?handoff='+result.ticket+'#Intent;scheme=https;package=com.uarchsolution.uascp;end'
     back.textContent='Open UAS C.P';slot.replaceChildren(back);note.textContent='Google account verified.'
    }catch(e){fail(e)}
   }})
   google.accounts.id.renderButton(slot,{theme:'filled_black',shape:'pill',size:'large',text:'signin_with',width:245})
   note.textContent='Owner access only'
  }
  document.head.append(script)
 }catch(e){fail(e)}
})()
