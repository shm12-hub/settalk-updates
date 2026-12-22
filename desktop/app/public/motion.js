// Apply the saved choice before the first paint. By default follow the OS.
const officeMotion=(()=>{
 const system=matchMedia('(prefers-reduced-motion: reduce)')
 const key='settalk.motion.v1'
 const valid=value=>['on','off'].includes(value)?value:'system'
 let mode='system'
 try{mode=valid(localStorage.getItem(key))}catch{}
 const enabled=()=>mode==='on'||mode==='system'&&!system.matches
 // Run only on user navigation or fresh content, never on polling redraws.
 const running=new Set()
 function enter(el,x=0,y=12,delay=0,scale=.986){
  if(!el?.animate||!enabled()||document.hidden)return
  const active=el.getAnimations().find(a=>a.id==='settalkEnter')
  let from={opacity:.36,translate:x+'px '+y+'px',scale}
  if(active){
   // Reversing or reselecting a panel continues from its visible position.
   const style=getComputedStyle(el)
   from={opacity:style.opacity,translate:style.translate,scale:style.scale}
   active.cancel()
   delay=0
  }
  const a=el.animate([from,{opacity:1,translate:'0 0',scale:1}],
   {id:'settalkEnter',duration:active?260:410,delay,fill:'backwards',easing:'cubic-bezier(.19,.89,.27,1)'})
  running.add(a)
  a.onfinish=a.oncancel=()=>running.delete(a)
 }
 function cascade(parent,selector){
  if(!enabled()||!parent)return
  const rows=[...parent.querySelectorAll(selector)].filter(el=>!el.hidden).slice(0,8)
  rows.forEach((el,i)=>enter(el,0,10,i*22,.975))
 }
 function sync(){
  if(!enabled())for(const a of running)a.cancel()
  const root=document.documentElement
  root.dataset.motion=enabled()?'on':'off'
  root.dispatchEvent(new Event('settalkmotion'))
 }
 function set(value){
  mode=valid(value)
  try{localStorage.setItem(key,mode)}catch{}
  sync()
 }
 system.addEventListener('change',sync)
 window.addEventListener('storage',e=>{if(e.key===key||e.key===null){mode=valid(e.newValue);sync()}})
 sync()
 return {enabled,set,enter,cascade,get mode(){return mode}}
})()
