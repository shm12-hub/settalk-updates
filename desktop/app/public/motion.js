// Apply the saved choice before the first paint. By default follow the OS.
const officeMotion=(()=>{
 const system=matchMedia('(prefers-reduced-motion: reduce)')
 const key='settalk.motion.v1'
 const valid=value=>['on','off'].includes(value)?value:'system'
 let mode='system'
 try{mode=valid(localStorage.getItem(key))}catch{}
 const enabled=()=>mode==='on'||mode==='system'&&!system.matches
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
 system.addEventListener('change',sync)
 window.addEventListener('storage',e=>{if(e.key===key||e.key===null){mode=valid(e.newValue);sync()}})
 sync()
 return {enabled,set,get mode(){return mode}}
})()
