import {setTimeout as pause} from "node:timers/promises"
import assert from 'node:assert/strict'
const nodes={},tabs=[]
class Element{
 constructor(tag){this.tag=tag;this.children=[];this.value='';this.classList={add(){},toggle(){}}}
 showModal(){active=this}
 remove(){active=null}
 append(x){this.children.push(x)}
 add(x){this.append(x)}
 querySelector(k){return this[k]??=new Element(k)}
 replaceChildren(...ch){this.children=ch}
 all(){return [this,...this.children.flatMap(x=>x.all())]}
}
globalThis.document={createElement:t=>new Element(t),getElementById:id=>nodes[id]??=new Element(id),addEventListener(){},querySelectorAll(){return tabs}}
globalThis.Option=Element
let active
document.body=new Element('body')
globalThis.setTimeout=()=>0
globalThis.localStorage={settalkAuth:'{bad',removeItem(k){delete this[k]},setItem(k,v){this[k]=v}}
globalThis.sessionStorage={...localStorage,getItem(k){return this[k]}}
let post=0,rows=[],revision=1,slots=['staff','work'],visible
document.addEventListener=(event,fn)=>{if(event==='visibilitychange')visible=fn}
const staff={team:[{name:'A',id:'a',role:'test'}]}
const work={ready:true}
globalThis.fetch=async(url,opts)=>{
 let result
 if(url.includes('/auth/v1/token?grant_type=password'))result={user:{id:'o'},access_token:'a',refresh_token:'b',expires_in:3600}
 else if(url.includes('/logout?scope=local'))result={}
 else if(url.includes('st_sections'))result=slots.map(slot=>({slot,stamp:revision,payload:slot==='staff'?staff:work}))
 else if(url.includes('st_commands')){
 if(opts.method==='POST'){post++;rows.push({...JSON.parse(opts.body),created:Date.now(),result:null})}
 result=rows
 }else throw Error('unexpected')
 return new Response(JSON.stringify(result))
}
await import('./mobile/ui.mjs?bad')
assert(!localStorage.settalkAuth)
localStorage.settalkAuth=JSON.stringify({owner:'o',access:'a',refresh:'b',expires:Date.now()+300000})
await import('./mobile/ui.mjs?ok')
async function signIn(){
 const password={value:'demo'}
 await nodes.login.onsubmit({preventDefault(){},target:{elements:[{value:'test@example.invalid'},password]}})
 assert.equal(password.value,'')
 assert(!localStorage.settalkAuth)
}
assert(!localStorage.settalkAuth)
assert(!nodes.view?.children.length)
await signIn()
const wait=async()=>{await pause(45)}
await wait()
const find=t=>nodes.view.all().find(e=>e.textContent===t)
const start=find('IT 소재 자동 조사 시작')
const cancel=start.onclick()
active.oncancel()
await cancel
assert.equal(post,0)
start.onclick();start.onclick()
assert.equal(post,0)
active.children.at(-1).onclick()
await wait()
assert.equal(post,1);assert(find('소재 조사 요청 전달 대기'))
work.pilot={id:'1',title:'test',steps:[{name:'인스타',status:'완료',slides:[{number:1,title:'첫장',copy:'본문'}]}],waiting:[],version:'v'}
revision++
rows[0].result='프로젝트 시작'
await import('./mobile/ui.mjs?approve')
await signIn()
await wait()
assert(find('인스타 카드 문구'))
const b=find('검수한 원고 승인')
b.onclick();b.onclick();assert.equal(post,1);active.children.at(-1).onclick();await wait()
assert.equal(post,2);assert(!find('검수한 원고 승인'));assert(find('승인 요청 전달 대기'))
assert.match(nodes.status.textContent,/처리 대기/)
slots=[]
visible()
await wait()
assert(!find('인스타 카드 문구'))
console.log('PASS mobile pending indication and clearing withdrawn data')
let reloaded=false
globalThis.location={reload(){reloaded=true}}
await nodes.exit.onclick()
assert(reloaded&&nodes.main.hidden&&!localStorage.settalkAuth)
console.log('PASS simulated mobile DOM — invalid login, double start, slide copy, double approval')
