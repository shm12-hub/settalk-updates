import assert from 'node:assert/strict'
import pc from './pc.cjs'
const neon='gemini-4-neon-high',h='gemini-4-hydrogen-medium'
const catalog=pc.googleModels(['Models', '  '+neon+'    Gemini Neon (High)',h+'   Gemini Hydrogen',neon,'invalid','gemini-bad;command','gemini-4-neon-medium'].join('\r\n'))
assert.equal(catalog.length,3)
assert(catalog.some(x=>x.model===neon))
assert.equal(pc.geminiArgs(catalog,{model:neon,effort:'auto'}).at(-1),neon)
assert.throws(()=>pc.geminiArgs(pc.googleModels(h),{model:neon,effort:'auto'}))
assert.throws(()=>pc.googleModels('No models found'))
console.log('PASS Gemini CLI catalog, duplicates, Neon selector and unavailable model rejection')
