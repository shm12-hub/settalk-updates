// Coordinates are native pixels in a 640 × 360 cutaway. Cache all stationary layers.
const hqY=f=>337-(f-1)*39
// Keep the entire 32px desk and 16px actor between fixed furniture.
function deskRow(floor,count,shared=false){
 const left=252,right=418
 const span=right-left,desks=Math.min(count,Math.floor(span/34))
 if(shared)count=desks
 const step=(span-34)/Math.max(1,count-1)
 const start=left+26+(count===1?(span-34)/2:0)
 return {start,step:count===1?span:step,desks}
}
function headquarters(canvas,invalidate){
 const base=document.createElement('canvas')
 base.width=1280;base.height=720
 const g=base.getContext('2d'),out=canvas.getContext('2d')
 g.scale(2,2);g.imageSmoothingEnabled=false
 let cache=''
 function sprite(name){
  const image=new Image()
  image.onload=()=>{cache='';invalidate()}
  image.src='/'+name+'.png'
  return image
 }
 const atlas=sprite('furniture'),staff=sprite('staff'),river=sprite('river'),tower=sprite('tower'),garden=sprite('garden')
 const rect=(x,y,w,h,c,ctx=g)=>{ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),w,h)}
 const tile=(n,x,y)=>{if(atlas.naturalWidth)g.drawImage(atlas,n*64,0,64,48,x,y-24,32,24)}
 function build(s,season,dev,off,seats){
  const sky=g.createLinearGradient(0,0,0,270)
  sky.addColorStop(0,s.top);sky.addColorStop(1,s.bottom)
  rect(0,0,640,360,sky)
  const phase=s.day>.83?0:s.day<.15?2:1
  if(river.naturalWidth)g.drawImage(river,0,phase*360,640,360,0,0,640,360)
  const tree=(x,y)=>{if(garden.naturalWidth)g.drawImage(garden,season*88,0,88,102,x-22,y-51,44,51)}
  for(const x of [9,43,76,562,599,632])tree(x,348)
  if(tower.naturalWidth)g.drawImage(tower,0,0,640,360)
  for(let f=1;f<=7;f++){
   const y=hqY(f)
   // Narrow light coves, wall finishes and equipment vary by floor.
   const trim=['','#e8b477','#58bbdd','#d591ac','#f6bf61','#60d5be','#abc5e8','#ebce91'][f]
   const wall=['','#75462a','#143659','#764368','#67472d','#164754','#37456a','#443133'][f]
   rect(170,y-34,363,31,wall+'39')
   rect(170,y-34,363,2,wall)
   rect(170,y-32,363,1,trim)
   rect(170,y-3,363,2,wall+'bb')
   for(const x of [199,284,364,462]){
    rect(x,y-31,23,1,trim);rect(x+2,y-30,19,1,'#fffbdb')
    rect(x-3,y-29,29,5,trim+'26')
   }
   if(f===7||f===6){
    for(const left of [178,470])for(let i=0;i<15;i++)rect(left+4*i,y-31,3,27,i%2?wall:wall+'cc')
    rect(260,y-4,155,3,trim)
   }
   if(f===5||f===2){
    rect(423,y-29,43,15,'#13263e')
    for(let i=0;i<10;i++){
     const h=2+(i*7+f)%10
     rect(425+i*4,y-16-h,3,h,i%4?trim:'#f6cc74')
    }
   }
   if(f===3){
    for(let i=0;i<5;i++){
     const x=423+i*15
     rect(x,y-27,14,19,'#fff6e1')
     rect(x+1,y-26,12,14,['#bf5d77','#e89563','#e6bc58','#64b8a6','#55669d'][i])
    }
   }
   if(f===4){
    rect(427,y-15,69,6,'#543d3b');rect(426,y-16,71,3,'#d19a5c')
    for(const x of [434,450,466,482]){rect(x,y-11,10,9,'#285065');rect(x,y-11,10,1,'#71afb6')}
   }
   if(f===1)for(const x of [407,451,487]){
    rect(x,y-31,1,6,'#594937');rect(x-4,y-25,9,3,trim);rect(x-2,y-22,5,2,'#fffee1')
   }
   tile(3,505,y)
   if(f===1){
    tile(10,300,y);tile(10,332,y);tile(11,208,y);tile(11,244,y)
    tile(2,404,y);tile(8,440,y);tile(2,472,y)
   }else{
    const set=dev?[0,0,4,6,5,0,1,2]:[0,0,7,6,5,7,1,2]
    tile(set[f],183,y-3);tile(set[f],215,y-3)
    if(![3,4].includes(f))tile(f===6||f===7||f===2?7:4,474,y-3)
    if(f===7)tile(2,267,y-2)
    if(f===6)tile(5,431,y-2)
    if(f===2)tile(8,436,y)
    if(f===7)tile(9,437,y)
    if(f!==7){
     const count=Array.from(seats.values()).filter(h=>h.floor===f).length
     // Large teams share desks without stacking identical tiles.
     const row=deskRow(f,count,true)
     for(let i=0;i<row.desks;i++)tile(dev&&f===2?0:1,Math.round(row.start+i*row.step)-26,y)
    }
   }
   if(off&&f!==7)rect(149,y-34,388,34,'#11192dc9')
  }
  for(const x of [179,224,448,499])tree(x,53)
  tile(2,281,53);tile(2,359,53)
  if(season===3){
   rect(251,19,170,2,'white')
   for(let x=253;x<419;x+=7)rect(x,27,2,2,x%2?'#ffac63':'#fff2aa')
  }
 }
 return function paint(s,season,dev,off,seats,sim,time,busy,count){
  const key=[s.minute,season,dev,off,...Array.from(seats.values(),h=>h.x+'/'+h.floor)].join()
  if(cache!==key){build(s,season,dev,off,seats);cache=key}
  out.setTransform(canvas.width/640,0,0,canvas.height/360,0,0)
  out.imageSmoothingEnabled=canvas.width<base.width
  out.drawImage(base,0,0,640,360)
  out.imageSmoothingEnabled=false
  const box=(...args)=>rect(...args,out),lift=sim.lift,y=Math.round(hqY(lift.floor))
  box(106,y-33,34,33,'#223448');box(108,y-31,30,30,'#89ccd4')
  for(const a of sim.actors.values()){
   if(!staff.naturalWidth)continue
   const ride=a.phase==='ride',walking=a.phase==='walk',work=busy.has(a.id)
   let index=0
   for(const c of a.id)index=(index*31+c.charCodeAt(0))%8
   const t=time+index*.31
   const frame=a.alert?11:a.kind==='doc'?10:walking?4+Math.floor(t*6)%4:a.phase==='stay'?a.floor===1?9:8:work?2+Math.floor(t*3)%2:t%5<.22?1:0
   const x=Math.round(a.x),bottom=hqY(a.floor)
   const seated=a.phase==='desk'&&!a.alert&&a.floor>1&&a.floor<7
   const typing=work&&seated
   const tap=Math.floor(t*5)%2
   if(seated){
    box(x-7,bottom-16,14,14,'#263d58')
    box(x-6,bottom-15,12,10,'#59758a')
   }
   const boarding=lift.phase==='board'&&lift.rider===a
   const p=boarding?Math.min(1,lift.time/lift.duration):1
   const center=boarding?(ride?x+(123-x)*p:123+(x-123)*p):ride?123:x
   out.drawImage(staff,frame*32,index*48,32,seated?39:48,Math.round(center-8),(ride?y:bottom)-24+(typing?1+tap:seated?1:0),16,seated?19:24)
   if(seated&&!typing){
    box(x-8,bottom-6,17,4,'#694533');box(x-8,bottom-7,17,2,'#ce9862')
    box(x-5,bottom-7,9,1,'#ccd8df')
   }
   if(typing){
    // Hands alternate above the keys, with a scrolling work screen.
    box(x-23,bottom-6,32,4,'#694533');box(x-23,bottom-7,32,2,'#e9b875')
    box(x-22,bottom-19,14,12,'#172842');box(x-21,bottom-18,12,9,'#294567')
    const beat=Math.floor(t*3)
    if(a.floor===3){
     box(x-21,bottom-18,12,9,'#ebe5df')
     box(x-20,bottom-17,5,7,'#9b759d');box(x-14,bottom-17,4,4,'#f19a65')
     box(x-19+beat%8,bottom-13+tap,2,2,'#122d49')
    }else if(a.floor===5){
     for(let i=0;i<3;i++){
      box(x-20,bottom-17+i*3,2,2,i<=beat%4?'#60ffbc':'#677e99')
      box(x-17,bottom-17+i*3,7,1,'#b7cdda')
     }
    }else for(let i=0;i<3;i++)box(x-20,bottom-17+i*3,3+(i+beat)%7,1,i===1?'#fcd27d':'#78f1e6')
    box(x+4,bottom-24,7,4,'#183047')
    for(let i=0;i<3;i++)box(x+5+i*2,bottom-22-(beat%3===i?1:0),1,1,'#76ffb6')
    box(x-7,bottom-7,12,2,'#c6d4dc')
    for(let i=0;i<2;i++)box(x-6+6*i,bottom-9+(tap===i?1:0),4,2,'#ffd1a4')
   }
  }
  const door=Math.round(15*(1-lift.door))
  for(const x of [108,138-door])if(door){box(x,y-31,door,30,'#33597788');box(x,y-31,1,30,'#cbe9f8')}
  box(108,y-32,30,1,'#fff0b8')
  for(let i=0;i<58;i++){
   if(season===1&&time%70<60)break
   const x=(i*71+Math.sin(time+i)*5+640)%640
   if(x>95&&x<546&&(i*43+time*10)%348>48)continue
   box(x,(i*43+time*(season===1?95:10))%348,season===1?1:2,season===1?5:2,['#ffc7df','#c3e5ff88','#ffae46','#fff'][season])
  }
  for(let i=0;i<Math.min(count,12);i++)box(467+i%6*4,311+Math.floor(i/6)*5,2,2,'#6bffbb')
 }
}
