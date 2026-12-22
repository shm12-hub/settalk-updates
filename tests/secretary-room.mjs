import assert from 'node:assert/strict'
import {boardAction} from '../desktop/app/worker/board.js'
import {channelFloor} from '../desktop/app/worker/channels.js'
const team=['head','assistant','other'].map(id=>({id,kind:'guest',level:4,worker:true,last:Date.now()}))
const s={team,org:{head:{rank:'팀장'},assistant:{rank:'직원',parent:'head'}},messages:[{text:'기존 대화'}]}
const before=structuredClone(s)
boardAction(s,null,{action:'place',id:'head',level:8})
assert.deepEqual(team.map(a=>a.level),[8,8,4])
assert.deepEqual(s.org,before.org)
assert.deepEqual(s.messages,before.messages)
assert.equal(channelFloor({...team[0],provider:'browser',name:'Muse'}),8)
boardAction(s,null,{action:'new',level:8,project:'일정',text:'회의 준비',assignee:'auto'})
assert.equal(s.cards[0].assignee,'head')
assert.throws(()=>boardAction(s,null,{action:'place',id:'other',level:5}))
console.log('PASS secretary placement, reports, records and assignment')
