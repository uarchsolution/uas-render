const {createRemoteJWKSet,jwtVerify}=require('jose')
const keys=createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'),{timeoutDuration:8000})
module.exports=({env,token,hash,check,auth,publicKeys=keys})=>{
 const client=env.GOOGLE_CLIENT_ID?.trim(), owner=env.UAS_GOOGLE_OWNER?.trim().toLowerCase()
 const enabled=!!(client&&/^\d+-[a-z0-9-]+\.apps\.googleusercontent\.com$/i.test(client)&&owner&&/^[a-z0-9.]+@gmail\.com$/.test(owner))
 const items=new Map()
 function issue(purpose,binding,ttl){
  for(const [k,v] of items)if(v.until<Date.now())items.delete(k)
  check(items.size<3000,'Please try again later',429)
  const value=token();items.set(hash(value),{purpose,binding,until:Date.now()+ttl});return value
 }
 function take(value,purpose){
  check(typeof value==='string'&&/^[0-9a-f]{48}$/.test(value),'Invalid sign-in',403)
  const k=hash(value),item=items.get(k)
  check(item?.purpose===purpose&&item.until>Date.now(),'Sign-in expired. Please retry.',403)
  items.delete(k);return item.binding
 }
 async function submit(p,b,id){
  check(enabled,'Google sign-in is not configured',503)
  if(p==='/google/start'){
   const challenge=b?.challenge||''
   check(typeof challenge==='string'&&(!challenge||/^[a-f0-9]{64}$/.test(challenge)),'Invalid challenge',400)
   return {client,nonce:issue('nonce',challenge,300000)}
  }
  if(p==='/google/verify'){
   const challenge=take(b?.nonce,'nonce')
   let claims
   try{
    const result=await jwtVerify(b.credential,publicKeys,{algorithms:['RS256'],issuer:['https://accounts.google.com','accounts.google.com'],audience:client,maxTokenAge:'6m',requiredClaims:['exp','iat','sub','email','nonce']})
    claims=result.payload
   }catch{check(false,'Could not verify Google account',403)}
   check(claims.nonce===b.nonce&&claims.email_verified===true&&claims.email.toLowerCase()===owner&&(!claims.azp||claims.azp===client),'Owner account required',403)
   if(challenge)return {ticket:issue('ticket',challenge,90000)}
  }else{
   check(p==='/google/finish'&&typeof b?.verifier==='string'&&/^[a-f0-9]{64}$/.test(b.verifier),'Invalid request',400)
   check(take(b.ticket,'ticket')===hash(b.verifier),'Please sign in again',403)
  }
  await auth.signIn(id);return {ok:true}
 }
 return {enabled,submit}
}
