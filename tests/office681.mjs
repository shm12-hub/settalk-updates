import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {officeSearch} from '../desktop/app/office-store.mjs'
import {skillReferences} from '../desktop/app/skills.mjs'
import {authenticated,setAuth} from '../desktop/app/mcp.mjs'
import {withImages} from '../desktop/app/input-context.mjs'
import {visionCLI} from '../desktop/app/providers/index.mjs'
const db=new DatabaseSync(':memory:')
const home=fs.mkdtempSync(path.join(os.tmpdir(),'settalk-681-'))
try{
 let builds=0
 const rows=()=>{builds++;return [{id:1,kind:'업무',title:'검수',body:'사옥 사무실'}]}
 assert.equal(officeSearch(db,'a',rows,'사무실',1).length,1)
 assert.equal(officeSearch(db,'a',rows,'검수',1).length,1)
 assert.equal(builds,1)
 assert.equal(officeSearch(db,'b',[],'검수',1).length,0)
 assert.equal(officeSearch(db,'a',[],'검수',2).length,0)
 const skill={id:'12345678-xxxx',name:'문서 요약',criteria:'검수',method:'a'.repeat(16384)}
 const lib={revision:4,items:[skill]}
 assert.deepEqual(skillReferences(lib,'요청 /[문서 요약#12345678:4]'),[skill])
 assert.throws(()=>skillReferences(lib,'/[문서 요약#12345678:3]'))
 const server={name:'github',address:'https://api.githubcopilot.com/mcp/'}
 const protect=b=>Buffer.from(b).reverse()
 const token='test-only-token'
 const send=(_,opts)=>opts.headers.Authorization
 setAuth(home,'a',server,'bearer',token,protect)
 const post=authenticated(home,'a',server,send,protect)
 const init={headers:{},redirect:'error'}
 assert.equal(post(server.address,init),'Bearer '+token)
 assert.throws(()=>post('https://example.org',init))
 assert.equal(authenticated(home,'b',server,send,protect)(server.address,init),undefined)
 setAuth(home,'a',server,'remove','',protect)
 assert.equal(authenticated(home,'a',server,send,protect)(server.address,init),undefined)
 const png='data:image/png;base64,'+fs.readFileSync('desktop/app/public/staff.png').toString('base64')
 let temp
 await withImages([png],async(images,paths,dir)=>{
  temp=dir
  assert(fs.existsSync(paths[0]))
  for(const provider of ['claude','gemini']){
   const result=await visionCLI({provider,model:'test'},'test',images,paths,dir,async(name,args,stdin)=>{
    if(name==='claude'){
     assert.equal(JSON.parse(stdin).message.content[0].source.media_type,'image/png')
     return JSON.stringify({type:'result',result:'ok'})
    }
    assert(args.at(-1).includes('@0.png'))
    return 'ok'
   })
   assert.equal(result,'ok')
  }
 })
 assert(!fs.existsSync(temp))
 console.log('PASS office revision cache, skill tokens, scoped mock credentials and isolated photo input')
}finally{db.close();fs.rmSync(home,{recursive:true,force:true,maxRetries:5})}
