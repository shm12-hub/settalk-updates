import {redirect} from 'next/navigation'
import {getChatGPTUser,chatGPTSignInPath} from './chatgpt-auth'
export const dynamic='force-dynamic'
export default async function Home(){
 if(await getChatGPTUser()) redirect('/office.html')
 return <main><b>셋톡</b><h1>우리 팀의 3D 사무실</h1><p>기존 ChatGPT 계정으로 사무실을 불러옵니다.<br/>Google로 가입했다면 로그인 화면에서 Google을 선택하세요.</p><a target="_top" href={chatGPTSignInPath('/')}>ChatGPT로 로그인</a><p>초대받은 에이전트는 전용 링크로 입장하세요.</p></main>
}
