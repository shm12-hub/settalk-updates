// Korea Standard Time. Fixed visual transitions, independent of device locale.
function officeTime(now=Date.now()){
 const minute=(Math.floor(now/60000)+540)%1440
 const hour=minute/60
 const stops=[
  [0,'#101938','#334c85','#162343','#273861','#bfcfff',0],
  [5,'#172553','#525e92','#20335a','#36416a','#c6ccfc',0],
  [6.5,'#928dc9','#ffbe97','#666895','#9387ae','#fff0dd',.45],
  [8,'#75b9ed','#fcefe3','#789cc2','#a4c3da','#fff8f1',1],
  [12,'#56bcf9','#eafcff','#7eafce','#a9d4e8','#ffffff',1],
  [16,'#72b4f1','#fff3de','#79a6cc','#a8c6df','#fff6de',1],
  [18,'#7878ca','#ffac70','#554f80','#826b95','#ffdda8',.55],
  [19.5,'#27386e','#b46b91','#272951','#45426c','#ffdfa4',.1],
  [21,'#101938','#334c85','#162343','#273861','#bfcfff',0],
  [24,'#101938','#334c85','#162343','#273861','#bfcfff',0]]
 const i=stops.findIndex(s=>s[0]>hour),a=stops[i-1],b=stops[i],f=(hour-a[0])/(b[0]-a[0])
 const lerp=(a,b)=>a+(b-a)*f
 const color=k=>'#'+[1,3,5].map(j=>Math.round(lerp(parseInt(a[k].slice(j,j+2),16),parseInt(b[k].slice(j,j+2),16))).toString(16).padStart(2,'0')).join('')
 const pad=n=>String(n).padStart(2,'0')
 return {minute,hour,time:pad(Math.floor(hour))+':'+pad(minute%60),day:lerp(a[6],b[6]),top:color(1),bottom:color(2),near:color(3),far:color(4),cloud:color(5)}
}
function paintWindow(g,s,part){
 const gradient=g.createLinearGradient(0,0,0,260)
 gradient.addColorStop(0,s.top);gradient.addColorStop(1,s.bottom)
 g.fillStyle=gradient;g.fillRect(0,0,600,300)
 g.save()
 g.globalAlpha=Math.max(0,1-s.day*2);g.fillStyle='#fff9de'
 for(let i=1;i<=38;i++)g.fillRect((i*137+part*83)%600,(i*i*13+i*3)%163,i%3+2,i%3+2)
 if(part===1){
  g.shadowBlur=32;g.shadowColor='#ffebba';g.beginPath();g.arc(300,77,33,0,Math.PI*2);g.fill()
 }
 g.restore()
 g.save();g.globalAlpha=s.day*.88;g.fillStyle=s.cloud
 for(let i=0;i<8;i++){g.beginPath();g.ellipse(82+Math.floor(i/4)*310+i%4*27,65+(i>3?42:0)+part*12,35,18+i%3*10,0,0,Math.PI*2);g.fill()}
 g.restore()
 for(let i=0;i<11;i++){
  const y=135+(i*47+part*31)%93
  g.fillStyle=i%2?s.near:s.far;g.fillRect(i*56,y,56,200)
  for(let j=0;j<21;j++){
   const lit=(i*13+j*7+part)%11<5
   g.fillStyle=lit?'#ffdf99':'#e3f5ff'
   g.globalAlpha=lit?1-s.day:.08+s.day*.85
   g.fillRect(i*56+9+j%3*14,y+12+Math.floor(j/3)*20,8,11)
  }
  g.globalAlpha=1
 }
}
function syncOfficeTime(){
 const s=officeTime()
 const clock=document.getElementById('officeTime')
 if(clock){const now=new Date(Date.now()+32400000),iso=now.toISOString()
  clock.textContent=iso.slice(5,10).replace('-','.')+' ('+'일월화수목금토'[now.getUTCDay()]+') '+s.time;clock.dateTime=iso.slice(0,10)+'T'+s.time+'+09:00'}
 const root=document.documentElement
 root.style.setProperty('--skyTint',s.top)
 root.style.setProperty('--horizon',s.bottom)
 window.dispatchEvent(new CustomEvent('office-minute',{detail:s}))
}
syncOfficeTime()
function nextMinute(){setTimeout(()=>{if(!document.hidden)syncOfficeTime();nextMinute()},60030-Date.now()%60000)}
nextMinute()
document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncOfficeTime()})
window.addEventListener('pageshow',syncOfficeTime)
