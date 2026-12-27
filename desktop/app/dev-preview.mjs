import {renderSnapshot} from './research.mjs'
import {limitedStream} from './providers/index.mjs'
export async function preview({port,width,consent},request=fetch,render=renderSnapshot){
 if(!consent||!Number.isInteger(port)||port<1024||port>65535||[39178,39179,18443].includes(port)||![390,768,960,1920].includes(width))throw Error('개발용 포트와 너비를 확인하세요.')
 const url='http://127.0.0.1:'+port+'/'
 const response=await request(url,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(6000)})
 if(!response.ok||response.redirected||!/^text\/html\b/i.test(response.headers.get('content-type')||''))throw Error('리다이렉트 없는 로컬 HTML만 확인할 수 있습니다.')
 return render(await limitedStream(response.body,512000),width)
}
