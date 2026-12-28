export const extraSeats=Object.freeze({claude:'claude','gemini-cli':'gemini',opencode:'opencode',ollama:'ollama',studio:'studio'})
export const extraSeat=k=>typeof k==='string'&&Object.hasOwn(extraSeats,k)
export const pcSeat=k=>k==='codex'||k==='agy'||extraSeat(k)
export function extraCatalog(choice){
 const model=choice?.model
 if(typeof model!=='string'||!/^\w[\w.:/-]{0,90}$/.test(model)||model.includes('..')||choice.effort!=='auto')throw Error('사용할 모델 ID를 확인하세요.')
 return [{model,efforts:['auto']}]
}
