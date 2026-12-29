import {createHash} from 'node:crypto'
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
for(const [roll,moves] of [[.349,true],[.35,false],[.99,false]]){
 const sample=new Life(()=>roll)
 sample.sync(new Map([['a',{floor:2,x:312}]]))
 const actor=sample.actors.get('a');actor.wait=0;sample.tick(.1,new Set())
 assert.equal(actor.kind==='rest',moves)
 if(!moves)assert(actor.wait>=30)
}
const run=new Life(()=>0)
run.sync(team)
for(const worker of run.actors.values())worker.wait=180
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
for(const sheet of ['tokens','shell','panels','hq'])assert(!/Malgun Gothic|#583fd2|#7054ea|#f6f6fc|#ddeafa88|border-radius:\s*(?:1[7-9]|2[0-4])px/i.test(read(sheet+'.css')),sheet)
assert(['staff.png','furniture.png','river.png','tower.png','garden.png','hq-sim.js','hq-canvas.js'].reduce((n,k)=>n+fs.statSync('desktop/app/public/'+k).size,0)<400*1024)
console.log('PASS HQ desktop Canvas assets under 400 KiB, four stylesheets and in-app mobile decisions')
for(const floor of [1,2,6,8]){
 const scene=new Life(()=>0)
 scene.sync(new Map(Array.from({length:16},(_,i)=>['r'+i,{x:225+i*10,floor:floor===8?2:floor}])))
 const pair=[...scene.actors.values()].slice(0,2)
 for(const person of pair)person.wait=0
 if(floor===8){let n=0;scene.random=()=>[0,.8,0,0][n++%4]}
 scene.tick(.05,new Set())
 assert(pair.every(a=>a.to===floor))
 assert(Math.abs(pair[0].xGoal-pair[1].xGoal)>=18)
 if(floor===8){
  let top=false
  for(let i=0;i<900;i++){scene.tick(.05,new Set());if(scene.lift.floor===8)top=true;for(const a of pair)if(a.phase==='wait')assert(a.x>=156)}
  assert(top)
 }
}
console.log('PASS separate rest reservations on floors 2, 6 and rooftop, lift reaches roof')
const {deskRow,headquarters}=vm.runInNewContext(read('hq-canvas.js')+'\n({deskRow,headquarters})',{
 Image:class{naturalWidth=1},document:{createElement:()=>({getContext:()=>background})}
})
for(const [floor,right] of [[2,436],[3,478],[4,437],[5,478],[6,418]]){
 for(let count=1;count<=48;count++){
  const row=deskRow(floor,count),shared=deskRow(floor,count,true)
  assert(row.start-26>=247 && row.start+row.step*(count-1)+8<=right)
  assert(shared.step>=32 && shared.start+shared.step*(row.desks-1)+6<=right)
 }
}
const four=deskRow(2,4)
for(let i=0;i<4;i++){
 const x=Math.round(four.start+four.step*i)
 assert(x>=252&&x<=418&&x-26>247&&x-26+32<436)
}
const background={scale(){},createLinearGradient:()=>({addColorStop(){}}),drawImage(){},fillRect(){}}
const layers=[]
const output={setTransform(){},fillRect(){},drawImage(){layers.push(this.imageSmoothingEnabled)}}
const paint=headquarters({width:720,height:405,getContext:()=>output},()=>{})
paint({minute:1,day:1},1,true,false,new Map(),{lift:{floor:1,door:0},actors:new Map([['a',{id:'a',x:300,floor:2}]])},1,new Set(),1)
// Reviewed atlas with all seven floor plates baked in.
assert.equal(createHash('sha256').update(fs.readFileSync('desktop/app/public/tower.png')).digest('hex'),
 '27abdb28449d179191e6e244a285872ebce2a13e53a74c3976a783a5044adfb1')
assert.deepEqual(layers,[true,false])
console.log('PASS desk bounds, seven floor markers and sharp staff rendering')
// Desk frames and live screen indicators must depend on work, never idle time.
const actor={id:'design',x:319,phase:'desk',floor:3}
const simDesk={lift:{floor:1,door:0},actors:new Map([[actor.id,actor]])}
function snapshotDesk(time,active){
 const parts=[]
 output.fillRect=(x,y,w,h)=>{if(x>289&&x<340&&y>150&&y<305)parts.push([x,y,w,h,output.fillStyle])}
 paint({minute:1,day:1},1,true,false,new Map(),simDesk,time,new Set(active?[actor.id]:[]),1)
 return parts
}
for(actor.floor of [2,3,5]){
 const active=snapshotDesk(0,true)
 assert(active.some(row=>row.includes('#76ffb6')))
 assert(!snapshotDesk(.2,false).some(row=>row.includes('#76ffb6')))
 assert.notDeepEqual(active,snapshotDesk(.2,true))
}
console.log('PASS idle vs typing, design and QA frames')
