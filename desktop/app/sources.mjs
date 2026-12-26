// Only visit fixed publisher sites. No user names, prompts or cookies leave the laptop.
export const publishers=[
 ['삼성전자','https://news.samsung.com/kr/',/^\/kr\/[^/]{9,}\/?$/],
 ['Windows','https://blogs.windows.com/',/^\/[a-z0-9-]+\/20\d\d\/\d\d\/\d\d\/[^/]+\/?$/i],
 ['Apple','https://www.apple.com/kr/newsroom/',/^\/kr\/newsroom\/20\d\d\/\d\d\/[^/]+\/?$/]
]
function clean(x){
 return x.replace(/<(script|style|svg)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&(?:amp|nbsp|quot|apos|#39|#8217|#8216|#8230);/g,' ').replace(/\s+/g,' ').trim()
}
export function parse(html,[name,base,valid]){
 const links=new Map()
 for(const match of html.matchAll(/<a\s[^>]*?\bhref\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a\s*>/gi)){
  try{
   const u=new URL(match[1],base)
   if(u.origin!==new URL(base).origin||u.username||u.password||!valid.test(u.pathname)||u.pathname.length>800)continue
   const title=clean(match[2]).slice(0,135)
   if(title.length<10)continue
   u.search='';u.hash=''
   links.set(u.href,{name,url:u.href,title})
   if(links.size>=3)break
  }catch{}
 }
 return [...links.values()]
}
export async function read(url,get){
 const r=await get(url,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(8500),headers:{accept:'text/html'}})
 if(!r.ok||!r.headers.get('content-type')?.includes('text/html'))throw Error('source')
 const chunks=[];let size=0
 for await(const c of r.body){size+=c.length;if(size>2500000)throw Error('large');chunks.push(c)}
 return Buffer.concat(chunks).toString('utf8')
}
export async function article(url,get=fetch){
 const site=publishers.find(([,base,rule])=>url.origin===new URL(base).origin&&rule.test(url.pathname))
 if(!site||url.username||url.password||url.pathname.length>800)throw Error('삼성전자 뉴스룸, Windows 블로그, Apple 한국 뉴스룸 기사 주소를 확인하세요.')
 const link=url.origin+url.pathname
 const html=(await read(link,get)).replace(/<(script|style|svg)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
 const rows=[...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map(x=>clean(x[1])).filter(x=>x.length>=20)
 if(!rows.length)throw Error('기사 본문을 확인할 수 없어요.')
 return [site[0],link,new Date().toISOString(),clean(html.match(/<title[^>]*>(.*?)<\/title>/is)?.[1]||''),...new Set(rows)].join('\n')
}
export async function collect(get=fetch){
 const groups=await Promise.all(publishers.map(async site=>{
  try{
   const rows=parse(await read(site[1],get),site)
   if(rows.length){
    try{
     const html=await read(rows[0].url,get)
     const summary=[...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map(m=>clean(m[1])).find(t=>t.length>=45)
     if(summary)rows[0].excerpt=summary.slice(0,200)
    }catch{}
   }
   return rows
  }catch{return []}
 }))
 return {at:Date.now(),rows:groups.flat(),missing:publishers.filter((_,i)=>!groups[i].length).map(x=>x[0])}
}
export function scanner(env,office,uid,deliver,get=fetch){
 let running=false
 return async function scan(){
  if(running)return
  running=true
  try{
   const s=await office(env.DB,uid,'state',{}),p=s.pilot
   if(!p?.assist?.sources||p.evidence||p.archived||p.approved||s.off||p.steps[0].status==='완료')return
   const [evidence,signals]=await Promise.all([collect(get),channelSignals(get,process.env)])
   evidence.signals=signals
   await deliver(env.DB,uid,p.id,evidence)
  }finally{running=false}
 }
}
export async function channelSignals(get,env){
 const out=[]
 const opts=headers=>({headers,redirect:'error',signal:AbortSignal.timeout(7000)})
 if(env.SETTALK_NAVER_ID&&env.SETTALK_NAVER_SECRET&&env.SETTALK_NAVER_TOPIC){
  try{
   const url=new URL('https://openapi.naver.com/v1/search/blog.json')
   url.search=new URLSearchParams({query:env.SETTALK_NAVER_TOPIC.slice(0,60),display:'5',sort:'date'})
   const r=await get(url,opts({'X-Naver-Client-Id':env.SETTALK_NAVER_ID,'X-Naver-Client-Secret':env.SETTALK_NAVER_SECRET}))
   if(!r.ok)throw Error()
   const titles=(await r.json()).items.map(x=>clean(x.title).slice(0,85)).slice(0,5)
   out.push('네이버 공개 검색 결과 제목 · 검색량 아님 · '+titles.join(' / '))
  }catch{out.push('네이버 블로그 검색 실패')}
 }
 if(env.SETTALK_GSC_TOKEN&&env.SETTALK_GSC_SITE){
  try{
   const day=n=>new Date(Date.now()-n*86400000).toISOString().slice(0,10)
   const range={startDate:day(30),endDate:day(3)}
   const url='https://www.googleapis.com/webmasters/v3/sites/'+encodeURIComponent(env.SETTALK_GSC_SITE)+'/searchAnalytics/query'
   const r=await get(url,{...opts({Authorization:'Bearer '+env.SETTALK_GSC_TOKEN,'Content-Type':'application/json'}),method:'POST',body:JSON.stringify(range)})
   if(!r.ok)throw Error()
   const stat=(await r.json()).rows?.[0]
   if(!Number.isFinite(stat?.clicks)||!Number.isFinite(stat.impressions))throw Error()
   out.push('구글 검색 실적 · '+range.startDate+' ~ '+range.endDate+' · 노출 '+stat.impressions+' · 클릭 '+stat.clicks)
  }catch{out.push('구글 검색 실적 미확인')}
 }
 return out
}
