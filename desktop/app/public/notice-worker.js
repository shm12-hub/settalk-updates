self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()))
self.addEventListener('push',event=>{
 event.waitUntil((async()=>{
  if(!await (await caches.open('settalk-push')).match('/enabled'))return
  if(!await self.registration.pushManager.getSubscription())return
  await self.registration.showNotification('셋톡',{body:'앱을 열어 확인해 주세요.',tag:'settalk',renotify:false})
 })())
})
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 event.waitUntil((async()=>{
  const target=new URL('/office.html?manage=1',self.location.origin)
  const pages=await self.clients.matchAll({type:'window'})
  const open=pages.find(p=>{
   const u=new URL(p.url)
   return u.origin===target.origin&&u.pathname===target.pathname&&u.searchParams.get('manage')==='1'
  })
  return open?open.focus():self.clients.openWindow(target.href)
 })())
})
