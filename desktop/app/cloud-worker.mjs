import {base,key} from './mobile/net.mjs'
export default {
 async fetch(req,env){
  const u=new URL(req.url)
  if(!u.pathname.startsWith('/cards/'))return env.ASSETS.fetch(req)
  if(!env.CARDS)return new Response(null,{status:404})
  const id=u.pathname.slice(7)
  if(!/^[a-f0-9-]{36}_[0-4]$/.test(id)||!['GET','PUT'].includes(req.method))return new Response(null,{status:400})
  const token=req.headers.get('authorization')||''
  if(!token.startsWith('Bearer '))return new Response(null,{status:401})
  const r=await fetch(base+'/auth/v1/user',{headers:{apikey:key,authorization:token},redirect:'error'})
  if(!r.ok)return new Response(null,{status:403})
  const user=await r.json()
  if(!user.email_confirmed_at||user.is_anonymous||!env.SETTALK_OWNER_EMAIL||user.email?.toLowerCase()!==env.SETTALK_OWNER_EMAIL.trim().toLowerCase())return new Response(null,{status:403})
  const name=user.id+'/'+id
  if(req.method==='PUT'){
   const n=Number(req.headers.get('content-length'))
   if(!n||n>5000000)return new Response(null,{status:413})
   const data=new Uint8Array(await req.arrayBuffer())
   const type=[137,80,78,71,13,10,26,10].every((b,i)=>data[i]===b)?'image/png':data[0]===255&&data[1]===216&&data[2]===255?'image/jpeg':null
   if(!type||data.length!==n)return new Response(null,{status:400})
   await env.CARDS.put(name,data,{httpMetadata:{contentType:type}})
   return new Response(null,{status:204})
  }
  const item=await env.CARDS.get(name)
  if(!item)return new Response(null,{status:404})
  return new Response(item.body,{headers:{'Content-Type':item.httpMetadata.contentType,'Cache-Control':'private,no-store','X-Content-Type-Options':'nosniff'}})
 }
}
