import {build} from '../web/node_modules/vite/dist/node/index.js'
import {fileURLToPath} from 'node:url'
import fs from 'node:fs'
const entry=fileURLToPath(new URL('../packages/ui/studio/project.js',import.meta.url))
const out=new URL('../desktop/app/public/studio.js',import.meta.url)
const result=await build({configFile:false,publicDir:false,build:{write:false,minify:false,target:'es2022',
 lib:{entry,name:'Studio',formats:['iife']}}})
const code=[result].flat()[0].output[0].code
if(process.argv.includes('--check')){
 if(fs.readFileSync(out,'utf8')!==code)throw Error('개발 화면 빌드가 소스와 다릅니다.')
}else fs.writeFileSync(out,code)
