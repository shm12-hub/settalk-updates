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
   tile(3,149,y);tile(3,507,y)
   if(f===1){
    tile(10,300,y);tile(10,332,y);tile(11,208,y);tile(11,244,y)
    tile(4,463,y-7)
   }else{
    const set=dev?[0,0,4,6,5,0,1,2]:[0,0,7,6,5,7,1,2]
    tile(set[f],183,y-3);tile(set[f],215,y-3)
    tile(f===6?2:f===2||f===7?7:dev?0:1,478,y-3)
    if(f===6||f===7)tile(2,f===6?418:267,y-2)
    if(f===2)tile(8,436,y)
    if(f===4||f===7)tile(9,437,y)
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
   const frame=a.alert?11:a.kind==='doc'?10:walking?4+Math.floor(t*6)%4:a.phase==='stay'?a.floor===6?9:8:work?2+Math.floor(t*3)%2:t%5<.22?1:0
   out.drawImage(staff,frame*32,index*48,32,48,Math.round(ride?115:a.x-8),(ride?y:hqY(a.floor))-24,16,24)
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
