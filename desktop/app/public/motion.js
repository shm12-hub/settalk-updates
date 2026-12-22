// Apply the saved choice before the first paint. By default follow the OS.
// Provides Apple-style spring physics, fluid curves, and shared UI animation helpers.
const officeMotion=(()=>{
 const system=matchMedia('(prefers-reduced-motion: reduce)')
 const key='settalk.motion.v1'
 const valid=value=>['on','off'].includes(value)?value:'system'
 let mode='system'
 try{mode=valid(localStorage.getItem(key))}catch{}
 const enabled=()=>mode==='on'||mode==='system'&&!system.matches
 const curves={
  fluid:'cubic-bezier(0.22, 1, 0.36, 1)',
  sheet:'cubic-bezier(0.32, 0.72, 0, 1)',
  snappy:'cubic-bezier(0.2, 0, 0, 1)',
  spring:'cubic-bezier(0.18, 0.96, 0.28, 1.08)',
  pop:'cubic-bezier(0.22, 1.18, 0.36, 1)',
  exit:'cubic-bezier(0.4, 0, 1, 1)'
 }
 const durations={
  press:95,
  fast:180,
  base:290,
  sheet:400,
  slow:480
 }
 function sync(){
  const root=document.documentElement
  root.dataset.motion=enabled()?'on':'off'
  root.dispatchEvent(new Event('settalkmotion'))
 }
 function set(value){
  mode=valid(value)
  try{localStorage.setItem(key,mode)}catch{}
  sync()
 }
 function animate(el,keyframes,opts={}){
  if(!enabled()||!el?.animate)return null
  const id=opts.id
  if(id&&el.getAnimations){
   for(const a of el.getAnimations())if(a.id===id)a.cancel()
  }
  const anim=el.animate(keyframes,{
   duration:durations.base,
   easing:curves.fluid,
   ...opts
  })
  return anim
 }
 // Critically/slightly underdamped spring integrator for silky 60-120fps camera motion.
 function createSpring(initial=0,{stiffness=220,damping=26,mass=1,precision=0.0005}={}){
  let value=initial,target=initial,velocity=0
  return {
   get value(){return value},
   get target(){return target},
   get velocity(){return velocity},
   set(next){target=next;return this},
   impulse(v){velocity+=v;return this},
   snap(next=target){value=next;target=next;velocity=0;return value},
   settled(){return Math.abs(target-value)<=precision&&Math.abs(velocity)<=precision*4},
   step(dt){
    const h=Math.min(0.05,Math.max(0.001,dt))
    // Sub-step large deltas for unconditional stability across refresh rates.
    const steps=h>0.016?Math.ceil(h/0.012):1
    const sub=h/steps
    for(let i=0;i<steps;i++){
     const force=-stiffness*(value-target)-damping*velocity
     velocity+=(force/mass)*sub
     value+=velocity*sub
    }
    if(this.settled()){value=target;velocity=0}
    return value
   }
  }
 }
 // Shared sliding pill tracker (iOS segmented control / macOS tab bar indicator).
 function pill(container,activeSelector,{prefix='seg',readyAttr='data-seg-ready'}={}){
  if(!container)return()=>{}
  const update=()=>{
   const active=container.querySelector(activeSelector)
   if(!active||!active.offsetWidth)return
   container.style.setProperty(`--${prefix}-x`,active.offsetLeft+'px')
   container.style.setProperty(`--${prefix}-y`,active.offsetTop+'px')
   container.style.setProperty(`--${prefix}-w`,active.offsetWidth+'px')
   container.style.setProperty(`--${prefix}-h`,active.offsetHeight+'px')
   if(!container.hasAttribute(readyAttr)){
    requestAnimationFrame(()=>container.setAttribute(readyAttr,'1'))
   }
  }
  update()
  return update
 }
 system.addEventListener('change',sync)
 window.addEventListener('storage',e=>{if(e.key===key||e.key===null){mode=valid(e.newValue);sync()}})
 sync()
 return {enabled,set,get mode(){return mode},curves,durations,animate,createSpring,pill}
})()
window.settalkMotion=officeMotion
