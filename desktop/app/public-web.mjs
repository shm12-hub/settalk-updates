import manifest from './package.json' with {type:'json'}
import https from 'node:https'
import {resolve4} from 'node:dns/promises'
import {isIP} from 'node:net'
import {guard} from './sensitive.mjs'

// Only public HTTPS pages. Resolve once and pin the actual connection to that address.
export function webURL(raw){
 if(typeof raw!=='string'||raw.length>1800)throw Error('주소를 확인하세요.')
 const u=new URL(guard(raw))
 if(u.protocol!=='https:'||u.port||u.username||u.password||!u.hostname.includes('.')||isIP(u.hostname)||!/[a-z]$/i.test(u.hostname)||/(^|\.)(localhost|internal|local|lan|home|onion)$/i.test(u.hostname)||[...u.searchParams.keys()].some(k=>/token|password|secret|session|signature|auth|^key$/i.test(k)))throw Error('로그인 정보가 없는 공개 HTTPS 주소를 사용하세요.')
 u.hash=''
 return u.href
}
export function publicIP(ip){
 const [a,b,c]=ip.split('.').map(Number)
 return isIP(ip)===4&&![0,10,127].includes(a)&&a<224&&!(a===100&&b>=64&&b<=127||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&(b===168||b===0||b===88&&c===99)||a===198&&(b===18||b===19||b===51&&c===100)||a===203&&b===0&&c===113)
}
export async function publicRead(raw,{signal,headers}){
 const url=new URL(webURL(raw))
 signal.throwIfAborted()
 const ips=await Promise.race([resolve4(url.hostname),new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(Error('주소 확인 지연')),{once:true}))])
 if(!ips.length||!ips.every(publicIP))throw Error('공개 사이트만 조사할 수 있어요.')
 return new Promise((resolve,reject)=>{
  const req=https.get(url,{signal,agent:false,family:4,lookup:(_,opts,cb)=>cb(null,ips[0],4),headers:{...headers,'user-agent':'SetTalk/'+manifest.version+' public research'}},res=>{
   if(res.statusCode!==200||!/^text\/html\b/i.test(res.headers['content-type']||'')){res.destroy();reject(Error('페이지를 읽지 못했어요.'));return}
   resolve(new Response(res,{headers:{'content-type':'text/html'}}))
  })
  req.on('error',reject)
 })
}
export async function explore(plan,visit,evaluate){
 const {query,pages,deep,start}=plan
 const first=start||'https://html.duckduckgo.com/html/?q='+encodeURIComponent(query)
 const origin=new URL(first).origin
 const until=Date.now()+50000
 const terms=[...new Set(query.toLowerCase().split(/[\s,]+/).filter(Boolean))]
 const rank=s=>terms.reduce((n,w)=>n+Number(s.toLowerCase().includes(w)),0)
 const queue=new Map([[first,100]]),seen=new Set(),rows=[],missing=[],texts=new Set()
 while(Date.now()<until&&queue.size&&seen.size<(deep?9:5)&&(deep||rows.length<pages)){
  const [url]=[...queue].sort((a,b)=>b[1]-a[1])[0]
  queue.delete(url);seen.add(url)
  try{
   await visit(url)
   const data=await evaluate(`(()=>{
    const main=document.querySelector('article,main,[role=main]')||document.body
    return {title:(document.querySelector('h1')?.innerText||document.title).slice(0,160),
     text:[...main.querySelectorAll('p,li,td,dd')].slice(0,200).map(x=>x.innerText.trim()).filter(Boolean).join(' ').slice(0,18000)||main.innerText.slice(0,18000),
     links:[...document.links].slice(0,320).map(a=>[a.href.slice(0,1800),a.innerText.slice(0,180),a.matches('.result__a')])}
   })()`)
   const search=!start&&url===first
   if(!search){
    const txt=data.text.replace(/\s+/g,' ').trim()
    const score=rank(data.title+' '+txt)*10+rank(txt)*2+Number(txt.length>=150)+Number(txt.length>=500)
    if(txt.length>=20&&score&&!texts.has(txt)){
     const at=Math.min(...terms.map(w=>txt.toLowerCase().indexOf(w)).filter(i=>i>=0))
     const pos=Number.isFinite(at)?Math.max(0,at-250):0
     rows.push({url,title:data.title||new URL(url).hostname,text:txt.slice(pos,pos+1900),score});texts.add(txt)
    }
   }
   for(const [href,title,result] of data.links){
    try{
     let u=new URL(href)
     if(search&&['duckduckgo.com','html.duckduckgo.com'].includes(u.hostname)&&u.searchParams.has('uddg'))u=new URL(u.searchParams.get('uddg'))
     if(search){
      if(!result||u.hostname==='duckduckgo.com'||u.hostname.endsWith('.duckduckgo.com'))continue
     }else if(u.origin!==new URL(url).origin)continue
     if(start&&u.origin!==origin)continue
     if(/logout|signout|delete|unsubscribe|checkout|payment|cart|login|\.pdf$|\.zip$/i.test(u.href))continue
     const next=webURL(u.href),score=rank(title)+(search&&result?2:0)
     if((score||deep&&/^(next|다음|다음 페이지)$/i.test(title.trim()))&&!seen.has(next))queue.set(next,Math.max(score,queue.get(next)||0))
    }catch{}
   }
  }catch{missing.push(new URL(url).hostname)}
 }
 if(!rows.length)throw Error('검색 결과를 읽지 못했어요. 검색어를 바꾸거나 공개 페이지 주소를 직접 지정하세요.')
 return {rows:rows.sort((a,b)=>b.score-a.score).slice(0,pages),visits:seen.size,missing:[...new Set(missing)]}
}
