import {guard} from '../sensitive.mjs'
export async function readStream(body,kind,{onStage,onDelta,onUsage}={}){
 const decoder=new TextDecoder()
 let bytes=0,line='',text='',pending='',result='',complete=false
 function add(s){
  if(typeof s!=='string'||!s)return
  text+=s;pending+=s
  // Never emit a partial credential across transport chunks.
  const cut=Math.max(pending.lastIndexOf('\n'),pending.lastIndexOf(' '))+1
  if(cut){guard(text);onDelta?.(pending.slice(0,cut));pending=pending.slice(cut)}
 }
 function parse(raw){
  if(kind==='gemini'){add(raw+'\n');return}
  const data=raw.replace(/^data:\s*/,'').trim()
  if(!data||data.startsWith(':'))return
  if(data==='[DONE]'){complete=true;return}
  let v
  try{v=JSON.parse(data)}catch{if(kind==='local')throw Error('invalid stream');return}
  if(!v||v.error||v.is_error)throw Error('provider stream error')
  if(kind==='local'){
   if(v.usage)onUsage?.(v.usage)
   const c=v.choices?.[0]
   add(c?.delta?.content??c?.message?.content??v.message?.content??v.response)
   if(c?.finish_reason||v.done||c?.message)complete=true
  }else if(kind==='opencode'){
   if(v.type==='text')add(v.part?.text)
   if(v.type==='step_start')onStage?.('처리 중')
  }else{
   if(v.event?.delta?.type==='text_delta')add(v.event.delta.text)
   if(v.type==='assistant'&&!text)for(const c of v.message?.content||[])if(c.type==='text')add(c.text)
   if(v.type==='result'){result=v.result;if(v.usage)onUsage?.(v.usage)}
   if(v.type==='system')onStage?.('모델 준비')
  }
 }
 for await(const b of body){
  if((bytes+=b.byteLength)>192000)throw Error('192KB 응답 제한')
  line+=decoder.decode(b,{stream:true})
  const lines=line.split('\n');line=lines.pop()
  for(const l of lines)parse(l)
 }
 line+=decoder.decode()
 if(line)parse(line)
 if(kind==='local'&&!complete)throw Error('incomplete stream')
 if(!text&&result)add(result)
 guard(text)
 if(pending)onDelta?.(pending)
 return guard(result||text)
}
const channels=new Map()
export function streamCall(room,id,name){
 const key=String(room).slice(0,10).toUpperCase()
 const active=channels.get(key)||new Map()
 channels.set(key,active)
 const row={id,name,steps:[],text:''}
 active.set(id,row)
 if(active.size>32)active.delete(active.keys().next().value)
 return {onStage:s=>{if(row.steps.at(-1)!==s)row.steps=[...row.steps.slice(-11),guard(s)]},
 onDelta:s=>{row.text=guard(row.text+s).slice(-5000)},
 close(){if(active.get(id)===row)active.delete(id);if(!active.size)channels.delete(key)}}
}
export const snapshot=room=>Array.from(channels.get(room.slice(0,10).toUpperCase())?.values()||[])
