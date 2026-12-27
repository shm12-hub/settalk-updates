import assert from 'node:assert/strict'
import {company} from '../desktop/app/worker/company.js'

const pilot={id:'fixture',title:'콘텐츠 프로젝트',steps:[
 {name:'조사 카드',status:'완료',output:'보존할 조사 결과',request:'research'},
 {name:'네이버 블로그',status:'확인 필요',issue:'모의 연결 실패',request:'writing'}
]}
const s={pilot,log:[],huddle:[
 {id:'research',project:pilot.id,status:'완료',reply:'진짜 데이터가 아닌 테스트'},
 {id:'writing',project:pilot.id,status:'대기'}
]}
assert.throws(()=>company(s,{op:'archive',id:pilot.id,cancel:false}))
company(s,{op:'archive',id:pilot.id,cancel:true})
assert.equal(s.reports[0],pilot)
assert.equal(pilot.archived,true)
assert.equal(pilot.steps[0].output,'보존할 조사 결과')
assert.deepEqual(pilot.stop,{stage:'네이버 블로그',reason:'대표가 프로젝트를 취소함',issue:'모의 연결 실패'})
assert.equal(s.huddle[0].status,'완료')
assert.equal(s.huddle[1].status,'취소')
assert.throws(()=>company(s,{op:'retry',id:pilot.id,index:1}))
console.log('PASS cancelled archive retains partial output, stage and issue without restarting')

const project={id:'demo',approved:1,steps:[]},office={pilot:project}
const record=(index,url,previous=0)=>company(office,{id:'demo',op:'channel-record',confirm:true,index,url,previous})
const posted=()=>company(office,{id:'demo',op:'posted',records:Object.fromEntries(Object.entries(project.channelRecords).map(([n,r])=>[n,r.at]))})
assert.throws(()=>record(1,'https://other.example/entry'))
record(1,'https://blog.naver.com/demo/1')
assert.throws(()=>posted())
assert.throws(()=>record(1,'https://blog.naver.com/demo/2'))
assert.throws(()=>record(2,'https://example.org/blog?token=demo'))
record(2,'https://demo.blogspot.com/post')
record(3,'https://www.instagram.com/p/demo/')
assert.throws(()=>company(office,{id:'demo',op:'posted'}))
posted()
assert.throws(posted)
console.log('PASS three manual channel records, stale edits, partial completion and duplicate refusal')
