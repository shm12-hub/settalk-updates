export type Poll = { busy?:boolean; id?:string; kind?:string; body?:unknown }
export class SyncConflict extends Error {}
export function checkPoll(q:Poll,elapsed:number):void{
 if(!q||typeof q!=='object'||Array.isArray(q))throw Error('동기화 상태를 읽지 못했어요.')
 if(q.busy)throw new SyncConflict('다른 PC가 연결되어 동기화를 멈췄어요.')
 if(q.id!=null&&!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(q.id))throw Error('모바일 요청 번호 오류')
 if(elapsed<0||elapsed>=45000)throw Error('연결 시간이 지나 다음 확인까지 기다려요.')
}
export function syncDelay(failures:number):number{
 return Math.min(120000,15000*(2**Math.min(3,Math.max(0,failures))))
}
