// Publisher only. Never distribute the private signing key.
import {generateKeyPairSync,sign} from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const dir=path.join(os.homedir(),'.settalk'),key=path.join(dir,'release-private.pem')
const pub=path.join(dir,'personal-v3','release-public.pem')
fs.mkdirSync(path.dirname(pub),{recursive:true,mode:0o700})
if(process.argv[2]==='init'){
 if(fs.existsSync(pub)||fs.existsSync(key))throw Error('기존 키를 보호하기 위해 중단했습니다.')
 const pair=generateKeyPairSync('ed25519')
 fs.writeFileSync(key,pair.privateKey.export({format:'pem',type:'pkcs8'}),{flag:'wx',mode:0o600})
 fs.writeFileSync(pub,pair.publicKey.export({format:'pem',type:'spki'}),{flag:'wx'})
 console.log('공개키만 다른 PC의 같은 위치로 복사하세요.',pub)
}else if(process.argv[2]==='sign'){
 const name='SetTalk-Portable.zip'
 fs.writeFileSync(name+'.sig',sign(null,fs.readFileSync(name),fs.readFileSync(key)),{flag:'wx'})
 console.log(name+'.sig')
}else console.log('node sign-release.mjs init | sign')
