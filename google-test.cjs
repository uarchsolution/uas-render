const assert=require('node:assert/strict'),crypto=require('node:crypto'),{DatabaseSync}=require('node:sqlite'),{generateKeyPair,SignJWT}=require('jose')
;(async()=>{
 const db=new DatabaseSync(':memory:'),token=()=>crypto.randomBytes(24).toString('hex'),hash=s=>crypto.createHash('sha256').update(s).digest('hex'),check=(ok,msg)=>{if(!ok)throw Error(msg)}
 const auth=require('./auth.cjs')({db,check,hash});await auth.init()
 const client='123456-example.apps.googleusercontent.com',owner='owner@gmail.com'
 const {privateKey,publicKey}=await generateKeyPair('RS256')
 const opts={token,hash,check,auth,publicKeys:publicKey}
 const api=require('./google.cjs')({...opts,env:{GOOGLE_CLIENT_ID:client,UAS_GOOGLE_OWNER:owner}})
 const start=async(challenge='')=>(await api.submit('/google/start',{challenge})).nonce
 const verify=async(nonce,id,override={})=>api.submit('/google/verify',{nonce,credential:await new SignJWT({nonce,email:owner,email_verified:true,...override}).setIssuer('https://accounts.google.com').setAudience(client).setSubject('10001').setProtectedHeader({alg:'RS256'}).setIssuedAt().setExpirationTime('5m').sign(privateKey)},id)
 const sid=token(),n=await start()
 await verify(n,sid);assert(await auth.active(sid));await assert.rejects(verify(n,token()))
 await auth.logout(sid);assert(!await auth.active(sid))
 for(const arg of [{email:'other@gmail.com'},{email_verified:false},{nonce:'invalid'}])await assert.rejects(verify(await start(),token(),arg))
 const verifier=crypto.randomBytes(32).toString('hex'),android=token()
 const {ticket}=await verify(await start(hash(verifier)),android);assert(!await auth.active(android))
 await api.submit('/google/finish',{ticket,verifier},android);assert(await auth.active(android))
 await assert.rejects(api.submit('/google/finish',{ticket,verifier},token()))
 const bad=await verify(await start(hash(verifier)),token())
 await assert.rejects(api.submit('/google/finish',{ticket:bad.ticket,verifier:'f'.repeat(64)},token()))
 const old=Date.now;Date.now=()=>old()+181*86400000;assert(!await auth.active(android));Date.now=old
 console.log('PASS simulated Google owner, logout, wrong account, email verification, nonce, app binding, replay, session expiry')
})()
