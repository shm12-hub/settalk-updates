import {spawnSync} from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const home=path.join(os.homedir(),'.settalk','personal-v3')
fs.mkdirSync(home,{recursive:true})
function run(...args){
 const cmd='npx.cmd --yes wrangler@4.92.0 '+args.join(' ')
 const r=spawnSync(process.env.ComSpec||'cmd.exe',['/d','/c',cmd],{stdio:['inherit','pipe','inherit'],encoding:'utf8',windowsHide:false,env:{...process.env,WRANGLER_SEND_METRICS:'false',NO_COLOR:'1'}})
 console.log(r.stdout||'')
 if(r.status!==0)throw Error('Cloudflare 연결과 배포 권한을 확인하세요.')
 return r.stdout
}
const previous=path.join(home,'mobile-deploy.json')
const media=process.argv[2]==='images'||(fs.existsSync(previous)&&JSON.parse(fs.readFileSync(previous)).media===true)
const file='publish-config.json'
const config=JSON.parse(fs.readFileSync('wrangler.json'))
if(media)config.r2_buckets=[{binding:'CARDS',bucket_name:'settalk-cards-reviewdemo'}]
fs.writeFileSync(file,JSON.stringify(config))
try{
 const login=spawnSync(process.env.ComSpec||'cmd.exe',['/d','/c','npx.cmd --yes wrangler@4.92.0 login'],{stdio:'inherit',env:{...process.env,WRANGLER_SEND_METRICS:'false'}})
 if(login.status!==0)throw Error('Cloudflare 로그인이 필요합니다.')
 if(media&&process.argv[2]==='images'){
  const list=run('r2','bucket','list')
  if(!list.includes('settalk-cards-reviewdemo'))run('r2','bucket','create','settalk-cards-reviewdemo')
 }
 const out=run('deploy','--config',file)
 const url=out.match(/https:\/\/settalk-mobile-reviewdemo\.[a-z0-9-]+\.workers\.dev/i)?.[0]
 if(!url)throw Error('배포 주소를 확인하세요.')
 fs.writeFileSync(path.join(home,'mobile-deploy.json'),JSON.stringify({url,media}))
 console.log('모바일에서 열 주소  '+url)
}finally{fs.rmSync(file,{force:true})}
