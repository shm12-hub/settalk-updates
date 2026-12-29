import fs from 'node:fs'
import path from 'node:path'
import {createHash,randomUUID} from 'node:crypto'
import {execFileSync} from 'node:child_process'
const git=(cwd,args,input,extra={})=>{
 const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^GIT_/i.test(k)))
 Object.assign(env,{GIT_CONFIG_NOSYSTEM:'1',GIT_TERMINAL_PROMPT:'0',GIT_NO_LAZY_FETCH:'1',GIT_AUTHOR_NAME:'SetTalk',GIT_AUTHOR_EMAIL:'local@settalk.invalid',GIT_COMMITTER_NAME:'SetTalk',GIT_COMMITTER_EMAIL:'local@settalk.invalid'},extra)
 return execFileSync('git',['-c','core.hooksPath='+ (process.platform==='win32'?'NUL':'/dev/null'),'-c','core.fsmonitor=false','-c','commit.gpgsign=false',...args],{cwd,env,input,timeout:20000,encoding:'utf8',maxBuffer:4000000,windowsHide:true,stdio:['pipe','pipe','pipe']}).trimEnd()
}
const hash=root=>createHash('sha256').update(root).digest('hex').slice(0,16)
function location(home,j){
 if(!/^settalk\/slot-[a-f0-9]{16}$/.test(j.slotTree.branch))throw Error('슬롯 경로 오류')
 let dir=fs.realpathSync(home)
 for(const part of ['worktrees',hash(j.root),j.slotTree.branch.slice(8)]){
  dir=path.join(dir,part)
  if(fs.lstatSync(dir,{throwIfNoEntry:false})?.isSymbolicLink())throw Error('링크 경로 차단')
 }
 return dir
}
export function beginTree(home,j){
 if(git(j.root,['rev-parse','--show-prefix']))throw Error('Git 최상위 폴더가 필요합니다.')
 const base=git(j.root,['rev-parse','HEAD'])
 const branch='settalk/slot-'+randomUUID().replaceAll('-','').slice(0,16)
 j.slotTree={base,branch,commit:base}
 fs.mkdirSync(home,{recursive:true,mode:0o700})
 const dir=location(home,j)
 fs.mkdirSync(path.dirname(dir),{recursive:true,mode:0o700})
 git(j.root,['worktree','add','--no-checkout','-b',branch,dir,base])
 try{git(dir,['read-tree',base]);writeTurn(home,j,j.before,false)}
 catch(e){endTree(home,j);throw e}
}
export function treePath(home,j){
 const dir=location(home,j)
 if(git(dir,['symbolic-ref','--short','HEAD'])!==j.slotTree.branch||git(dir,['rev-parse','HEAD'])!==j.slotTree.commit)throw Error('작업 트리가 변경되었습니다.')
 return dir
}
export function writeTurn(home,j,map,commit=true){
 const dir=treePath(home,j)
 for(const [n,value] of Object.entries(map)){
  if(!Object.hasOwn(j.before,n)||path.isAbsolute(n)||n.split(/[\\/]/).some(c=>!c||c.startsWith('.')))throw Error('승인 범위 밖의 파일')
  const file=path.join(dir,n)
  let at=dir
  for(const part of n.split('/')){
   at=path.join(at,part)
   const st=fs.lstatSync(at,{throwIfNoEntry:false})
   if(st?.isSymbolicLink()||st?.isFile()&&st.nlink!==1)throw Error('작업 링크 차단')
  }
  if(value===null){fs.rmSync(file,{force:true});continue}
  fs.mkdirSync(path.dirname(file),{recursive:true})
  fs.writeFileSync(file,value,{mode:0o600})
  if(commit&&j.edit.includes(n)){
   const sha=git(dir,['hash-object','-w','--stdin'],value)
   const mode=git(dir,['ls-tree','HEAD','--',n]).startsWith('100755')?'100755':'100644'
   git(dir,['update-index','--add','--cacheinfo',mode,sha,n])
  }
 }
 if(commit){
  const sha=git(dir,['commit-tree',git(dir,['write-tree']),'-p',j.slotTree.commit,'-m','SetTalk review checkpoint'])
  git(dir,['update-ref','HEAD',sha,j.slotTree.commit])
  j.slotTree.commit=sha
 }
 return j.slotTree.commit
}
export function endTree(home,j){
 if(!j.slotTree||j.slotTree.closed)return
 const dir=treePath(home,j)
 git(j.root,['worktree','remove','--force',dir])
 j.slotTree.closed=true
}
export function checkApply(home,j){
 const dir=treePath(home,j)
 if(git(j.root,['rev-parse','HEAD'])!==j.slotTree.base)throw Error('Git 기준이 변경됐습니다. '+j.edit.join(', '))
 const env={GIT_INDEX_FILE:path.join(path.dirname(dir),randomUUID()+'.idx')}
 try{
  git(j.root,['read-tree','HEAD'],undefined,env)
  git(j.root,['apply','--cached','--check','--3way','--whitespace=nowarn','-'],git(dir,['diff','--no-ext-diff','--no-textconv','--full-index',j.slotTree.base,j.slotTree.commit,'--',...j.edit])+'\n',env)
 }catch{throw Error('원본 변경 충돌 · '+j.edit.join(', '))}
 finally{fs.rmSync(env.GIT_INDEX_FILE,{force:true})}
}
