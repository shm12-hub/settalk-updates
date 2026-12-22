// Count bytes before parsing. This also handles chunked bodies.
export async function boundedBody(req,max){
 const declared=req.headers.get('content-length')
 const invalid=()=>Error('요청 크기를 확인하세요.')
 if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>max))throw invalid()
 if(!req.body)throw invalid()
 const reader=req.body.getReader()
 let size=0
 const parts=[]
 try{
  while(true){
   const {value,done}=await reader.read()
   if(done)break
   size+=value.byteLength
   if(size>max){
    reader.cancel().catch(()=>{})
    throw invalid()
   }
   parts.push(value)
  }
 }finally{reader.releaseLock()}
 if(declared!==null&&Number(declared)!==size)throw invalid()
 return new Blob(parts,{type:req.headers.get('content-type')||''})
}
