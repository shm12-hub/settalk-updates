document.documentElement.dataset.theme=localStorage.getItem('officeTheme')||'system'
const themeMedia=matchMedia('(prefers-color-scheme: dark)')
function syncTheme(){
 const root=document.documentElement,mode=root.dataset.theme
 root.classList.toggle('night',mode==='dark'||mode!=='light'&&themeMedia.matches)
 root.dataset.mode=root.classList.contains('night')?'dark':'light'
}
themeMedia.addEventListener('change',syncTheme)
new MutationObserver(syncTheme).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']})
syncTheme()
