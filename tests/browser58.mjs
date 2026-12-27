import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {research,researchPlan} from '../desktop/app/research.mjs'
import {publicIP,webURL} from '../desktop/app/public-web.mjs'
import {staffBrowsers,publicTarget} from '../desktop/app/staff-browser.mjs'
for(const ip of ['10.1.2.3','192.168.1.1','169.254.169.254','127.0.0.1','172.16.1.1','0.0.0.0','::1'])assert.equal(publicIP(ip),false)
for(const url of ['https://127.1/','file:///etc','https://example.com:9999/','https://user@abc.com','https://abc.local','https://abc.com/?access_token=xx'])assert.throws(()=>webURL(url))
assert.throws(()=>researchPlan('web',' '))
for(const addresses of [[],['127.0.0.1'],['169.254.169.254'],['93.184.216.34','::1'],['fe80::1'],['fc00::1'],['::ffff:127.0.0.1']]){
 await assert.rejects(publicTarget('https://shop.example/',async()=>addresses))
}
assert.equal(await publicTarget('https://shop.example/',async()=>['93.184.216.34']),'93.184.216.34')
const exe=process.env.SETTALK_TEST_CHROME,args=JSON.parse(process.env.SETTALK_TEST_ARGS||'[]')
if(!exe&&process.env.SETTALK_REQUIRE_BROWSER)throw Error("Chromium required")
if(!exe){console.log('PASS browser plan and address checks · Chromium skipped');process.exit(0)}
const seen=[]
const get=async url=>{
 seen.push(url)
 const html=url.includes('duckduckgo')?'<a class="result__a" href="https://duckduckgo.com/l/?uddg=https%3A%2F%2Fshop.example%2F">phone</a>':url.endsWith('/two')?'<p>phone model second product specification</p>':'<p>phone model first product specification</p><a href="/two">phone battery</a><a href="https://else.example/">phone</a><a href="/two#x">phone</a>'
 return new Response(html,{headers:{'content-type':'text/html'}})
}
for(const start of ['https://shop.example/','']){
 seen.length=0
 const out=JSON.parse(await research({kind:'web',start,query:'phone',pages:2},get,exe,args))
 assert.equal(out.rows.length,2);assert.equal(seen.length,start?2:3)
 assert.ok(!seen.some(url=>url.includes('else.example')))
}
console.log('PASS search, source links, duplicate removal, site boundary')
const ranked=JSON.parse(await research({kind:'web',query:'phone',pages:1,deep:true,start:'https://shop.example/'},async url=>url.endsWith('/two')?new Response('<p>phone detail '+ 'spec '.repeat(40)+'</p>',{headers:{'content-type':'text/html'}}):get(url),exe,args))
assert.equal(ranked.rows[0].url,'https://shop.example/two')
assert.equal(ranked.rows.length,1)
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'staff-test-'))
const env={dir,officeKey:'main',readOffice:()=>({team:['a','b'].map(id=>({kind:'guest',id}))})}
let expiredFixture=false,redirected=false,privateReached=false
const lookup=async host=>{
 if(host==='private.example'){redirected=true;return ['192.168.1.2']}
 return ['93.184.216.34']
}
const fixture=async(call,{requestId,request})=>{
  if(request.url.includes('/asset?signature=')){
   await call('Fetch.fulfillRequest',{requestId,responseCode:204})
   expiredFixture=true
   return call('Fetch.continueRequest',{requestId})
  }
  if(request.url.startsWith('https://private.example/'))privateReached=true
  if(request.url.endsWith('/redirect'))return call('Fetch.fulfillRequest',{requestId,responseCode:302,responseHeaders:[{name:'Location',value:'https://private.example/'}]})
  const html=`<title>test</title><img src="/asset?signature=test"><form action="/find" method="get"><input type="search" name="q"></form><button onclick="document.title='next';localStorage.mark='ok'">다음</button><button>게시</button><textarea oninput="document.title='draft'"></textarea><input type="password"><a href="/two">상세</a><script>document.title=localStorage.mark||new URL(location).searchParams.get('q')||'empty'</script>`
  return call('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'text/html; charset=utf-8'}],body:Buffer.from(html).toString('base64')}).catch(()=>{})
}
const browsers=staffBrowsers({exe,args,fixture,lookup})
const open={op:'open',url:'https://shop.example/'}
const run=(d,owner='a',space=env)=>browsers.command(space,{owner,...d})
const act=(v,kind,text='')=>({op:'act',rev:v.rev,confirm:true,index:v.items.find(i=>i.kind===kind).index,text})
try{
 await assert.rejects(run(open,'other'))
 await assert.rejects(run({...open,url:'https://private.example/'}))
 redirected=false
 await assert.rejects(run({...open,url:'https://shop.example/redirect'}))
 assert.ok(redirected&&!privateReached)
 console.log('PASS browser blocked private DNS and redirected destination')
 let v=await run(open)
 assert.equal(v.title,'empty')
 assert.ok(expiredFixture);assert.equal((await run({op:'read'})).title,'empty');v=await run({op:'read'})
 assert.equal(v.items.length,4)
 const search=act(v,'search','phone')
 await assert.rejects(run({...search,confirm:false}))
 v=await run(search)
 assert.equal(v.title,'phone')
 await assert.rejects(run(search))
 v=await run(act(v,'draft','hello'))
 assert.equal(v.title,'draft')
 assert.equal(v.log.at(-1).observed,true)
 await assert.rejects(run(act(v,'draft','overwrite')))
 v=await run({op:'read'})
 v=await run(act(v,'button'))
 assert.equal(v.title,'next')
 assert.equal(v.log.at(-1).observed,true)
 v=await run(act(v,'button'))
 assert.equal(v.log.at(-1).observed,false)
 const record={op:'record',rev:v.rev,confirm:true,event:v.log.at(-1).id}
 await assert.rejects(run({...record,confirm:false}))
 const entry=await run(record)
 assert.equal(entry.observed,false)
 assert.equal(entry.origin,'https://shop.example')
 assert(!JSON.stringify(entry).includes('hello'))
 assert(!JSON.stringify(entry).includes('phone'))
 v=await run(act(v,'link'))
 assert.equal(v.title,'ok')
 await assert.rejects(run(record))
 await assert.rejects(run({op:'clear',confirm:true}))
 assert.equal((await run(open,'b')).title,'empty')
 await run({op:'stop'},'b')
 assert.equal((await run(open,'a',{...env,officeKey:'dev'})).title,'empty')
 await run({op:'stop'},'a',{...env,officeKey:'dev'})
 await run({op:'stop'})
 assert.equal((await run(open)).title,'ok')
 await run({op:'stop'})
 await run({op:'clear',confirm:true})
 assert.equal((await run(open)).title,'empty')
 const removed={...env,readOffice:()=>({team:[{id:'b'}]})}
 const stale=await run({op:'orphans'},'a',removed)
 assert.equal(stale.count,1)
 await assert.rejects(run({op:'cleanOrphans',token:stale.token,confirm:true}))
 await run({op:'cleanOrphans',token:stale.token,confirm:true},'a',removed)
 assert.equal((await run({op:'orphans'},'a',removed)).count,0)
 assert.equal(browsers.busy(),false)
 console.log('PASS deep ranking, unchanged click, draft readback and scoped retired sessions')
 console.log('PASS input, search, click, drafts, no submit, stale action, session persistence, staff and office separation, stop and reset')
}finally{await browsers.close();fs.rmSync(dir,{recursive:true,force:true,maxRetries:4})}
