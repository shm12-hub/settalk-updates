// Run from the repository root. Never publish or use an installed SetTalk profile.
import {spawnSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const version=JSON.parse(readFileSync('package.json')).version
const checks=[
 'scripts/materialize-assets','scripts/shared-source','scripts/verify-release',
 'tests/conpty','tests/access605','tests/project610','tests/sessions620',
 'tests/store630','tests/stable641','tests/staff642','tests/hq650','tests/tablet'
]
const home=mkdtempSync(join(tmpdir(),'settalk-gate-'))
const failures=[]
try{
 const env={...process.env,HOME:home,USERPROFILE:home,SETTALK_REQUIRE_CONPTY:'1'}
 for(const k of ['SETTALK_LOCAL_KEY','SETTALK_HOME','SETTALK_BASE','SETTALK_PROFILE'])delete env[k]
 for(const name of checks){
  const result=spawnSync(process.execPath,[name+'.mjs'],{env,stdio:'inherit',timeout:300000})
  if(result.status!==0)failures.push({name,code:result.status,error:result.error?.code||result.signal})
  console.log('CHECK',name,result.status===0?'OK':'FAILED')
 }
 const ready=!failures.length&&process.platform==='win32'
 console.log(JSON.stringify({version,platform:process.platform,node:process.version,passed:checks.length-failures.length,total:checks.length,failures,ready}))
 if(!ready)process.exitCode=1
}finally{rmSync(home,{recursive:true,force:true,maxRetries:5})}
