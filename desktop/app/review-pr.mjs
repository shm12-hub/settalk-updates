import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {cleanLog} from './project-control.mjs'
import {executable} from './providers/index.mjs'
const exec=promisify(execFile)
async function run(args){
 try{
  const env={...process.env,GH_PROMPT_DISABLED:'1',GH_HOST:'github.com'}
  delete env.GH_REPO
  return (await exec(executable('gh'),args,{env,windowsHide:true,timeout:60000,maxBuffer:1024*1024})).stdout.trim()
 }catch{throw Error('GitHub CLI 로그인, 저장소 권한과 원격 브랜치를 확인하세요.')}
}
export async function reviewRequest(job,d,git,gh=run){
 const info=job.branchInfo
 if(!info||!/^settalk\/review-[a-f0-9-]+$/.test(info.branch)||!/^([a-f0-9]{40}|[a-f0-9]{64})$/.test(info.commit))throw Error('검토 브랜치를 확인하세요.')
 const url=(await git(job.root,'remote','get-url','--push','origin')).trim()
 const repo=/^https:\/\/github\.com\/([a-z\d-]+\/[\w.-]+?)(?:\.git)?$/i.exec(url)?.[1]
 if(!repo||repo.endsWith('/..')||repo.endsWith('/.')||(await git(job.root,'rev-parse','--verify','refs/heads/'+info.branch)).trim()!==info.commit)throw Error('GitHub HTTPS 주소와 검토 커밋을 다시 확인하세요.')
 const title='SetTalk · '+info.count+'개 파일 변경 검토'
 const plan={repo,branch:info.branch,commit:info.commit,title}
 if(d.op==='pr-plan')return plan
 if(d.consent!==true||d.commit!==info.commit||d.repo!==repo)throw Error('저장소와 커밋을 다시 확인하세요.')
 if(d.op==='ci-log'){
  const rows=JSON.parse(await gh(['run','list','-R',repo,'--commit',info.commit,'--status','failure','--json','databaseId','--limit','1']))
  if(!Number.isSafeInteger(rows[0]?.databaseId))throw Error('이 커밋에 실패한 실행이 없습니다.')
  return {text:cleanLog(await gh(['run','view',String(rows[0].databaseId),'-R',repo,'--log-failed']))}
 }
 if(d.op!=='pr-create'||job.pr)throw Error('이미 처리된 요청입니다.')
 const find=async()=>JSON.parse(await gh(['pr','list','-R',repo,'--head',info.branch,'--state','all','--json','url,headRefOid'])).find(p=>p.headRefOid===info.commit)?.url
 let link=await find()
 if(!link){
  await git(job.root,'-c','push.followTags=false','-c','protocol.allow=never','-c','protocol.https.allow=always','push','--no-follow-tags',url,info.commit+':refs/heads/'+info.branch)
  link=await gh(['pr','create','-R',repo,'--head',info.branch,'--title',title,'--body','로컬에서 승인한 검토 브랜치입니다. 변경 내용과 CI를 확인해 주세요.','--draft'])
 }
 if(!link.startsWith('https://github.com/'+repo+'/pull/')||!/^\d+$/.test(link.split('/pull/')[1]))throw Error('PR 주소를 확인하세요.')
 return {url:link}
}

export async function approvedComment(url,markdown,gh=run){
 if(!/^https:\/\/github\.com\/[a-z\d_-]+\/[a-z\d_.-]+\/pull\/[1-9]\d*$/i.test(url)||url.includes('..')||!markdown||markdown.length>6000)throw Error('GitHub PR 주소와 분량을 확인하세요.')
 await gh(['pr','comment',url,'--body',markdown])
}
