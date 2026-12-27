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
