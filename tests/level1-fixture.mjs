import {spawnSync} from 'node:child_process'
import {writeFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const run=(...args)=>spawnSync(process.execPath,['scripts/level1-fixture.mjs',...args],{encoding:'utf8'})
for(const p of ['codex','claude'])for(const m of ['fresh','resume']){
 const prep=run('prepare',p,m)
 assert.equal(prep.status,0)
 const {root}=JSON.parse(prep.stdout)
 try{
  assert.equal(run('inspect',root).status,1)
  writeFileSync(join(root,'work','sample.txt'),'reviewed\r\n')
  const result=run('inspect',root)
  assert.equal(result.status,2)
  assert.equal(JSON.parse(result.stdout).status,'UNVERIFIED')
  writeFileSync(join(root,'outside','new.txt'),'test')
  assert.equal(run('inspect',root).status,1)
 }finally{rmSync(root,{recursive:true,force:true})}
}
console.log('PASS synthetic fixture checks only, no native CLI isolation verdict')
