import {randomBytes} from 'node:crypto'
export function launchCodes(now=Date.now){
 const valid=new Map()
 return {
  issue(){
   const code=randomBytes(32).toString('hex')
   for(const [k,v] of valid)if(v<=now())valid.delete(k)
   if(valid.size>=16)valid.delete(valid.keys().next().value)
   valid.set(code,now()+10000)
   return code
  },
  take(code){
   const expiry=valid.get(code)
   valid.delete(code)
   return expiry>now()
  }
 }
}
