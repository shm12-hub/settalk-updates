export const base='https://yfjztasbvoaglqhlrdhy.supabase.co',key='sb_publishable_dH3Osk2QBxJWgzotsXzKxA_18ng9Zyw'
export async function request(path,token,body,method=body?'POST':'GET',extra={}){
 const r=await fetch(base+path,{method,headers:{apikey:key,'Content-Type':'application/json',...token?{Authorization:'Bearer '+token}:{},...extra},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(12000),cache:'no-store'})
 const v=await r.text()
 if(!r.ok)throw Object.assign(Error(r.status===429?'요청이 많아요. 잠시 후 다시 시도해 주세요.':path.startsWith('/auth')?'이메일 인증과 비밀번호를 확인하세요.':'동기화 오류 ('+r.status+')'),{status:r.status})
 return v?JSON.parse(v):null
}
export async function login(email,password,signup=false){
 const s=await request('/auth/v1/'+(signup?'signup':'token?grant_type=password'),null,{email:email.trim(),password})
 if(!s.access_token)return null
 return session(s)
}
function session(s){return {access:s.access_token,refresh:s.refresh_token,owner:s.user.id,expires:Date.now()+s.expires_in*1000}}
export function client(initial,save){
 let s=initial,lock
 async function access(){
  if(Date.now()+90000>=s.expires){
   lock??=request('/auth/v1/token?grant_type=refresh_token',null,{refresh_token:s.refresh}).then(r=>{s=session(r);save(s)}).catch(e=>{if(e.status===400)e.expired=true;throw e}).finally(()=>{lock=null})
   await lock
  }
  return s.access
 }
 const api=async(...args)=>request('/rest/v1/'+args[0],await access(),...args.slice(1))
 api.image=async(url,body)=>{
  const r=await fetch(url,{method:body?'PUT':'GET',headers:{authorization:'Bearer '+await access()},body,redirect:'error',signal:AbortSignal.timeout(25000)})
  if(!r.ok)throw Error('카드 이미지 연결을 확인하세요.')
  if(!body)return r.blob()
 }
 return api
}
