import fs from 'node:fs'
import {createHash} from 'node:crypto'
// A separate loopback listener for a user-configured private HTTPS reverse proxy.
// Only authenticated office operations can cross this boundary. No PC controls.
import http from 'node:http'
import {randomBytes} from 'node:crypto'
const secret=()=>randomBytes(32).toString('hex')
export function gateway(origin,session,file){
 const u=new URL(origin)
 if(u.origin!==origin||u.protocol!=='https:'||u.username||u.password)throw Error('개인 HTTPS 주소를 확인하세요.')
 let code='',until=0
 const hash=t=>createHash('sha256').update(origin+'|'+t).digest('hex')
 const devices=new Map()
 if(file&&fs.existsSync(file))for(const [key,until] of JSON.parse(fs.readFileSync(file,'utf8')))if(until>Date.now())devices.set(key,until)
 function save(){
  for(const [key,until] of devices)if(until<=Date.now())devices.delete(key)
  if(file)fs.writeFileSync(file,JSON.stringify([...devices]),{mode:0o600})
 }
 const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  const reject=()=>{res.writeHead(403,{'content-type':'application/json'});res.end('{"error":"기기 연결을 다시 해 주세요."}')}
  if(req.url.startsWith('//')||req.headers.host!==u.host||req.headers.origin&&req.headers.origin!==origin||!/^\/[a-zA-Z0-9_.\/?=&-]*$/.test(req.url)||req.url.includes('..'))return reject()
  const name=req.url.split('?')[0]
  if(name==='/local/'+'pair'&&req.method==='POST'&&code&&Date.now()<until&&req.headers['x-pair']===code){
   code='';const token=secret();devices.set(hash(token),Date.now()+30*86400000);save()
   res.setHeader('Set-Cookie','__Host-settalk='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=2592000')
   res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({ok:true}));return
  }
  if(name.startsWith('/local/')||name==='/open'||name.startsWith('/api/model-'))return reject()
  if(!name.startsWith('/api/')&&req.method!=='GET')return reject()
  const headers={'x-remote-device':'1',host:'127.0.0.1:39178'}
  for(const k of ['content-type','content-length','x-settalk-action'])if(req.headers[k])headers[k]=req.headers[k]
  const cookie=req.headers.cookie?.match(/(?:^|; *)__Host-settalk=([a-f0-9]{64})(?:;|$)/)?.[1]
  if(cookie&&devices.get(hash(cookie))>Date.now()&&(req.method==='GET'||req.headers.origin===origin)&&!req.headers['x-guest'])headers['x-office']=session
  const proxy=http.request({hostname:'127.0.0.1',port:39178,path:req.url,method:req.method,headers},r=>{res.writeHead(r.statusCode,r.headers);r.pipe(res)})
  proxy.on('error',()=>res.destroy());req.pipe(proxy)
 })
 return {server,pair(){code=secret();until=Date.now()+300000;return {link:origin+'/office.html#pair='+code}},revoke(){devices.clear();save();code='';return {ok:true}}}
}
