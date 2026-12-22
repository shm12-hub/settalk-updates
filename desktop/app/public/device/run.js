import {pipeline,env,TextStreamer} from './transformers.js'
env.allowLocalModels=false
env.backends.onnx.wasm.wasmPaths=new URL('./',import.meta.url).href
env.backends.onnx.wasm.numThreads=1
let engine
self.onmessage=async({data})=>{
 try{
  if(data.load){
   engine=await pipeline('text-generation','onnx-community/Qwen2.5-0.5B-Instruct',{revision:'22942cb7d7ba4cc81bb4673549ca4d4614469b5e',device:'wasm',dtype:'q8',progress_callback:p=>{
    if(p.status==='progress'&&p.file.endsWith('.onnx'))postMessage({progress:Math.floor(p.progress)})
   }})
   postMessage({ready:true});return
  }
  const streamer=new TextStreamer(engine.tokenizer,{skip_prompt:true,skip_special_tokens:true,callback_function:chunk=>postMessage({chunk})})
  const result=await engine([{role:'system',content:'당신은 한국어로 짧고 구체적으로 답하는 '+data.role+' 담당자입니다. 실행하지 않은 일은 했다고 하지 마세요.'},{role:'user',content:data.text.replace(/^@\S+\s*/,'').slice(0,2400)}],{streamer,max_new_tokens:120,do_sample:false,return_full_text:false})
  const out=result[0].generated_text
  const answer=typeof out==='string'?out:out.at(-1).content
  if(!answer.trim())throw Error('empty')
  postMessage({answer})
 }catch(e){postMessage({error:true,reason:data.load?String(e.message).slice(0,170):'generation'})}
}
