import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
const read=file=>fs.readFileSync('desktop/app/public/'+file,'utf8')
const Life=vm.runInNewContext(read('hq-sim.js')+'\nOfficeLife')
const sim=new Life(()=>0)
const team=new Map(Array.from({length:16},(_,i)=>['w'+i,{x:220+10*i,floor:2}]))
sim.sync(team)
const busy=new Set()
let peak=0
for(let i=0;i<3000;i++){
 sim.tick(.1,busy)
 const count=[...sim.actors.values()].filter(a=>a.kind==='rest').length
 peak=Math.max(peak,count)
 assert.equal(sim.lift.phase,'idle')
 assert(count<=2)
}
assert.equal(peak,2)
console.log('PASS HQ simulated five minutes, break cap and same-floor rest without lift')
const run=new Life(()=>.9)
run.sync(team)
const a=run.actors.get('w0')
a.wait=0;run.tick(.1,busy)
assert.equal(a.kind,'rest')
busy.add(a.id);run.tick(.1,busy)
assert(a.alert>0)
run.deliver(a.id,7,450)
const phases=new Set()
let arrived=false,trip=0
for(let i=0;i<1300;i++){
 run.tick(.05,busy)
 const lift=run.lift
 phases.add(lift.phase)
 assert(lift.door>=0&&lift.door<=1)
 if(lift.phase==='move'){
  assert.equal(lift.door,0)
  if(lift.from===2&&lift.target===7)trip+=.05
 }
 if(a.floor===7&&a.phase==='stay')arrived=true
 assert.equal(run.actors.get('w1').phase,'desk')
}
assert(arrived&&trip>4.9&&trip<5.2)
assert.equal(a.phase,'desk');assert.equal(a.floor,2)
assert.deepEqual([...phases].sort(),['board','close','idle','move','open','stop'])
console.log('PASS HQ assigned worker only, interruption, 5-floor delivery and return, doors and timings')
const html=read('office.html')
assert(!/art\.js|software\.js/.test(html))
assert.equal(html.match(/rel="stylesheet"/g).length,4)
assert(!/\b(?:alert|prompt|confirm)\(/.test(read('../mobile/ui.mjs')))
for(const [asset,w,h] of [['staff',384,384],['furniture',768,48],['river',640,1080],['tower',1280,720],['garden',352,102]]){
 const data=fs.readFileSync('desktop/app/public/'+asset+'.png')
 assert.deepEqual([data.readUInt32BE(16),data.readUInt32BE(20)],[w,h])
}
for(const sheet of ['tokens','shell','panels','hq'])assert(!/Malgun Gothic|#7054ea|#f6f6fc|#ddeafa88|border-radius:\s*(?:1[7-9]|2[0-4])px/i.test(read(sheet+'.css')),sheet)
assert(['staff.png','furniture.png','river.png','tower.png','garden.png','hq-sim.js','hq-canvas.js'].reduce((n,k)=>n+fs.statSync('desktop/app/public/'+k).size,0)<400*1024)
console.log('PASS HQ desktop Canvas assets under 400 KiB, four stylesheets and in-app mobile decisions')
for(const floor of [2,6,8]){
 const scene=new Life(()=>0)
 scene.sync(new Map(Array.from({length:16},(_,i)=>['r'+i,{x:225+i*10,floor:floor===8?2:floor}])))
 const pair=[...scene.actors.values()].slice(0,2)
 for(const person of pair)person.wait=0
 if(floor===8){let n=0;scene.random=()=>++n%2?.8:0}
 scene.tick(.05,new Set())
 assert(pair.every(a=>a.to===floor))
 assert(Math.abs(pair[0].xGoal-pair[1].xGoal)>=18)
 if(floor===8){
  let top=false
  for(let i=0;i<900;i++){scene.tick(.05,new Set());if(scene.lift.floor===8)top=true}
  assert(top)
 }
}
console.log('PASS separate rest reservations on floors 2, 6 and rooftop, lift reaches roof')
