// Local visual clock in seconds. Never creates work or changes assignments.
class OfficeLift {
 floor=1;door=0;queue=[];phase='idle';rider=null
 request(person){
  if(person.floor===person.to||this.rider===person||this.queue.includes(person))return
  this.queue.push(person)
 }
 move(to){
  this.from=this.floor;this.target=to
  this.phase='move';this.time=0;this.duration=Math.abs(to-this.floor)
 }
 tick(dt){
  if(this.phase==='idle'){
   if(!this.queue.length)return
   this.rider=this.queue.shift()
   this.move(this.rider.floor)
  }
  this.time+=dt
  const p=Math.min(1,this.duration?this.time/this.duration:1)
  if(this.phase==='move')this.floor=this.from+(this.target-this.from)*(p<.5?4*p**3:1-(-2*p+2)**3/2)
  if(this.phase==='open')this.door=p
  if(this.phase==='close')this.door=1-p
  if(p<1)return
  this.time=0
  const a=this.rider
  switch(this.phase){
   case 'move':this.phase='stop';this.duration=.4;break
   case 'stop':this.phase='open';this.duration=.35;break
   case 'open':this.phase='board';this.duration=.45
    if(a.phase==='ride'){a.floor=this.floor;a.x=156;a.phase='exit'}
    else a.phase='ride'
    break
   case 'board':this.phase='close';this.duration=.35;break
   case 'close':
    if(a.phase==='ride')this.move(a.to)
    else{a.phase='walk';this.rider=null;this.phase='idle'}
  }
 }
}
// Claim a spot for the whole trip, including walking and waiting for the lift.
const restPlaces={1:[419,458,486],2:[445,472,191,498],3:[184,215,483,506],4:[188,210,480,502],5:[190,216,484,506],6:[467,492,198],7:[270,300,194,502],8:[295,345,395]}
class OfficeLife {
 lift=new OfficeLift()
 actors=new Map()
 constructor(random=Math.random){this.random=random}
 cooldown(){return 180+240*this.random()}
 sync(seats){
  for(const [id,a] of this.actors)if(!seats.has(id))this.actors.delete(id)
  this.lift.queue=this.lift.queue.filter(a=>seats.has(a.id))
  if(this.lift.rider&&!seats.has(this.lift.rider.id)){
   const queue=this.lift.queue
   this.lift=new OfficeLift();this.lift.queue=queue
  }
  for(const [id,home] of seats){
   let a=this.actors.get(id)
   if(!a){
    a={id,x:home.x,floor:home.floor,phase:'desk',wait:12+48*this.random(),alert:0}
    this.actors.set(id,a)
   }
   a.home=home
   if(a.phase==='desk')Object.assign(a,home)
  }
 }
 send(a,to,x,kind){
  Object.assign(a,{to,xGoal:x,kind,phase:'walk'})
 }
 deliver(id,to,x){
  const a=this.actors.get(id)
  if(!a)return
  a.pending={to,x}
 }
 tick(dt,busy,unavailable=new Set()){
  this.lift.tick(dt)
  let resting=0
  for(const a of this.actors.values())if(a.kind==='rest')resting++
  for(const a of this.actors.values()){
   const working=busy.has(a.id)||unavailable.has(a.id)
   a.alert=Math.max(0,a.alert-dt)
   if(a.kind==='rest'&&(working||a.pending)){
    a.alert=.9;a.kind='back'
    if(['walk','stay'].includes(a.phase))this.send(a,a.home.floor,a.home.x,'back')
   }
   if(a.phase==='desk'){
    if(a.pending){
     this.send(a,a.pending.to,a.pending.x,'doc');a.pending=null
    }else if(a.id!=='me'&&!working&&(a.wait-=dt)<=0&&resting<Math.min(2,Math.ceil(this.actors.size/8))){
     // One draw per opportunity, never one draw per frame.
     if(this.random()>=.35){a.wait=30+30*this.random();continue}
     const options=[8,1,2].filter(n=>n!==a.floor)
     const to=this.random()<.7?a.floor:options[Math.floor(this.random()*options.length)]
     const taken=[...this.actors.values()].filter(b=>b!==a)
     const places=restPlaces[to]||[]
     const offset=Math.floor(this.random()*places.length)
     const spot=[...places.slice(offset),...places.slice(0,offset)].find(x=>!taken.some(b=>
      (b.to===to&&b.kind&&Math.abs(b.xGoal-x)<18)||
      (b.home.floor===to&&Math.abs(b.home.x-x)<18)||
      (b.floor===to&&Math.abs(b.x-x)<18)))
     if(spot===undefined){a.wait=5;continue}
     this.send(a,to,spot,'rest');resting++
    }
   }else if(a.phase==='stay'){
    if((a.wait-=dt)<=0)this.send(a,a.home.floor,a.home.x,'back')
   }else if(a.phase==='walk'){
    if(a.kind==='back'){a.to=a.home.floor;a.xGoal=a.home.x}
    let x=a.xGoal
    if(a.floor!==a.to){
     x=156
     const line=[this.lift.rider,...this.lift.queue].filter(b=>b&&b.floor===a.floor&&['wait','exit'].includes(b.phase))
     while(line.some(b=>Math.abs(b.x-x)<16))x+=17
    }
    a.x+=Math.sign(x-a.x)*Math.min(Math.abs(x-a.x),dt*44)
    if(a.x!==x)continue
    if(a.floor!==a.to){a.phase='wait';this.lift.request(a)}
    else if(a.kind==='back'){a.phase='desk';a.kind='';a.wait=this.cooldown()}
    else{a.phase='stay';a.wait=a.kind==='doc'?1:25+20*this.random()}
   }
  }
 }
}
