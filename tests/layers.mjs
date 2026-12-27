import {analyze} from '../analysis.js'
import {blendWords} from '../words.js'
import assert from 'node:assert/strict'
const sr=12000
for(const amp of [.01,.04,.08]){
 const x=Float32Array.from({length:sr*12},(_,i)=>{
  const t=i/sr
  const faint=amp*Math.sin(2*Math.PI*110*t)*Math.exp(-40*(t%.25))
  const main=t>=5?.85*Math.sin(2*Math.PI*80*t)*Math.exp(-30*(t%.5)):0
  return faint+main
 })
 for(const mode of ['Main','Adaptive']){
  const r=analyze(x,sr,mode)
  const a=r.charts.Normal.map(n=>n.t)
  console.log(mode,amp,a.length,'first',a[0])
  assert.equal(a.length,14)
  assert.ok(a.every((t,i)=>Math.abs(t-5-i*.5)<.03))
 }
}
const t=[2,2.32,2.74,4.1]
const notes=blendWords(t,[2.1,2.5,3.5,4,5,5.05],6,'Normal')
assert.deepEqual(notes.map(n=>n.t),[2,2.32,2.74,3.5,4.1,5])
console.log('PASS: preserved word times and kept only spaced main hits')
