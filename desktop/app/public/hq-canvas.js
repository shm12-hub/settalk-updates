// Coordinates are native pixels in a 640 × 360 cutaway. Cache all stationary layers.
const hqY=f=>337-(f-1)*39
function headquarters(canvas,invalidate){
 const base=document.createElement('canvas')
 base.width=canvas.width=640;base.height=canvas.height=360
 const g=base.getContext('2d'),out=canvas.getContext('2d')
 out.imageSmoothingEnabled=g.imageSmoothingEnabled=false
 const atlas=new Image(),staff=new Image()
 atlas.onload=staff.onload=()=>{cache='';invalidate()}
 atlas.src='/furniture.png';staff.src='/staff.png'
 let cache=''
 const rect=(x,y,w,h,c,ctx=g)=>{ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),w,h)}
 const tile=(n,x,y)=>{if(atlas.naturalWidth)g.drawImage(atlas,32*n,0,32,24,x,y-24,32,24)}
 function build(s,season,dev,off,seats){
  let seed=312
  const rand=n=>{seed=(seed*16807)%2147483647;return Math.floor(seed/2147483647*n)}
  const sky=g.createLinearGradient(0,0,0,280)
  sky.addColorStop(0,s.top);sky.addColorStop(1,s.bottom)
  rect(0,0,640,360,sky)
  if(s.day<.5)for(let i=0;i<180;i++)rect(rand(640),rand(136),1,1,'#fff9')
  for(let i=-10;i<=10;i++){
   const r=Math.round(Math.sqrt(100-i*i))
   rect(567-r,56+i,2*r+1,1,'#fff6c8')
  }
  for(let i=0;i<16;i++){
   const x=rand(640),y=rand(111)
   for(let j=0;j<5;j++)rect(x+rand(40),y+rand(6),10+rand(40),2,s.cloud+'4a')
  }
  for(const color of [s.far,s.near]){
   for(let x=-5;x<640;){
    const w=10+rand(22),y=111+rand(112)
    rect(x,y,w,278-y,color);rect(x+4,y-5,w-8,6,color)
    rect(x,y,4,278-y,'#16203732')
    for(let i=x+6;i<x+w-2;i+=5)for(let j=y+4;j<271;j+=6)if(rand(3))rect(i,j,2,3,rand(4)||s.day>.7?'#cfedff55':'#ffe4a6')
    x+=w+rand(5)
   }
  }
  rect(0,270,640,90,s.near);rect(0,270,640,90,'#93bbc948')
  for(let i=0;i<950;i++)rect(rand(640),270+rand(86),2+rand(23),1,rand(3)?'#edfafa3a':'#ffdb934a')
  rect(0,258,640,5,'#343d57');rect(0,257,640,1,'#ffc583')
  for(let x=7;x<640;x+=44){rect(x,263,5,18,'#38415b');rect(x,251,1,7,'#434661');rect(x,250,3,1,'#fff2ad')}
  rect(0,344,640,16,'#303946');rect(0,344,640,2,'#b29277')
  const tree=(x,y)=>{
   rect(x-2,y-29,4,29,'#513f45')
   for(let i=0;i<46;i++){
    const dx=rand(26)-13,dy=rand(24)-12
    if(dx*dx+dy*dy>166)continue
    rect(x+dx-6,y-29+dy,12,9,[['#bc6c87','#f69bae','#ffced2'],['#254c47','#3f8163','#91b965'],['#963c38','#d96033','#ffb540'],['#345066','#719695','#eaf7ff']][season][dy>4?0:dy>-6?1:2])
   }
  }
  for(const x of [9,43,76,562,599,632])tree(x,348)
  const frame='#253245',trim='#e2b07b'
  rect(94,62,452,286,frame);rect(99,66,442,276,'#101d30')
  rect(105,68,36,272,'#517489');rect(106,68,7,272,'#9bd4de70')
  for(let f=1;f<=7;f++){
   const y=hqY(f)
   rect(105,y,36,2,frame)
   rect(149,y-34,388,34,['','#6d727e','#52677b','#957080','#86786b','#345674','#936e5b','#745248'][f])
   for(let x=154;x<532;x+=32){
    rect(x,y-32,27,22,s.far);rect(x,y-32,27,7,s.near)
    rect(x+4,y-32,3,22,'#ffffff25')
    if(s.day<.65)for(let i=0;i<7;i++)rect(x+rand(25),y-24+rand(12),2,1,'#ffe1a064')
   }
   rect(149,y-9,388,9,'#a77c60')
   for(let x=149;x<535;x+=16)rect(x,y-8,1,8,'#49384466')
   rect(149,y,388,2,trim)
   for(let x=174;x<485;x+=84){
    rect(x,y-34,49,2,'#fff6cb')
    for(let k=0;k<6;k++)rect(x-k*2,y-32+k*4,49+k*4,4,'#ffce7e'+(50-k*8).toString(16).padStart(2,'0'))
   }
   tile(3,149,y);tile(3,507,y)
   g.fillStyle='#fce6bb';g.font='bold 9px monospace';g.fillText(f+'F',119,y-12)
   if(f===1){
    for(let x=304;x<364;x+=30){rect(x,y-32,29,32,frame);rect(x+2,y-30,25,30,'#90b5bf');rect(x+5,y-30,4,29,'#bfedee')}
    for(let x=208;x<272;x+=18){rect(x,y-13,9,13,frame);rect(x+2,y-12,5,2,'#6de8b1')}
    tile(4,463,y-7)
   }else{
    const set=dev?[0,0,4,6,5,0,1,2]:[0,0,7,6,5,7,1,2]
    tile(set[f],184,y-4);tile(set[f],217,y-4)
    tile(f===6?2:f===2?7:f===7?7:dev?0:1,476,y-3)
    if(f===6||f===7)tile(2,421-(f===7?156:0),y-2)
    if(f===2||f===7){rect(435,y-11,49,11,'#653f35');rect(433,y-12,53,2,trim)}
    for(const h of seats.values())if(h.floor===f)tile(dev&&f===2?0:1,h.x-26,y)
   }
   if(off&&f!==7)rect(149,y-34,388,34,'#11192dc9')
   rect(95,y+2,450,2,frame)
  }
  rect(95,62,450,2,trim)
  for(const x of [98,144,540])rect(x,64,1,280,'#ffdb9eaa')
  for(let x=157;x<540;x+=22)rect(x,52,1,11,'#def5ff')
  rect(153,52,386,1,'#def5ff')
  for(const x of [179,224,448,499])tree(x,63)
  for(const x of [263,403])rect(x,29,4,34,frame)
  rect(252,25,166,6,frame);rect(251,24,168,2,trim);tile(2,281,62);tile(2,359,62)
  rect(292,13,86,17,frame);g.fillStyle='white';g.font='bold 13px monospace';g.fillText('SETTALK',308,26)
  if(season===3){rect(251,22,168,2,'white');for(let x=253;x<419;x+=7)rect(x,31,2,2,x%2?'#ffac63':'#fff2aa')}
 }
 return function paint(s,season,dev,off,seats,sim,time,busy,count){
  const key=[s.minute,season,dev,off,...Array.from(seats.values(),h=>h.x+'/'+h.floor)].join()
  if(cache!==key){build(s,season,dev,off,seats);cache=key}
  out.drawImage(base,0,0)
  const box=(...args)=>rect(...args,out),lift=sim.lift,y=Math.round(hqY(lift.floor))
  box(106,y-33,34,33,'#223448');box(108,y-31,30,30,'#89ccd4')
  for(const a of sim.actors.values()){
   if(!staff.naturalWidth)continue
   const ride=a.phase==='ride',walking=a.phase==='walk',work=busy.has(a.id)
   let index=0
   for(const c of a.id)index=(index*31+c.charCodeAt(0))%8
   const t=time+index*.31
   const frame=a.alert?11:a.kind==='doc'?10:walking?4+Math.floor(t*6)%4:a.phase==='stay'?a.floor===6?9:8:work?2+Math.floor(t*3)%2:t%5<.22?1:0
   out.drawImage(staff,frame*16,index*24,16,24,Math.round(ride?115:a.x-8),(ride?y:hqY(a.floor))-24,16,24)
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
