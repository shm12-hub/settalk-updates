import fs from 'node:fs'
import path from 'node:path'
import {verifyStage} from './stable.mjs'

export function stageRestart(home,tag,development,digest,id){
 const base=process.env.SETTALK_BASE
 if(!base||!path.isAbsolute(base)||!fs.existsSync(path.join(base,'boot.mjs')))throw Error('셋톡 자동 업데이트 바로가기로 실행해 주세요.')
 if(!fs.existsSync(path.join(home,'next.json'))||fs.existsSync(path.join(home,'auto-off')))throw Error('다운로드된 업데이트를 확인하세요.')
 const next=JSON.parse(fs.readFileSync(path.join(home,'next.json')))
 if(next.source!=='official'||next.tag!==tag||!/^pkg-[a-zA-Z0-9]+$/.test(next.folder)||!verifyStage(path.join(home,'updates',next.folder,'app'),tag))throw Error('업데이트 파일을 다시 확인하세요.')
 // Older installations pick up the new supervisor on their next shortcut launch.
 if(!id)return 0
 if(!/^[0-9a-f-]{36}$/.test(id))throw Error('시작 프로그램을 확인하세요.')
 const office=development?'development':'main'
 fs.writeFileSync(path.join(home,'restart-'+id+'.json'),JSON.stringify({office,digest}),{flag:'wx',mode:0o600,flush:true})
 return 75
}
