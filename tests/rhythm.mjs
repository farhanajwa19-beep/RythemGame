import {analyze} from '../analysis.js'
import assert from 'node:assert/strict'
const rate=12000, samples=new Float32Array(rate*6)
for(let i=0;i<samples.length;i++){
 const t=i/rate, p=t%.4, q=t%.2
 samples[i]=.9*Math.sin(2*Math.PI*90*t)*Math.exp(-p*24)
 if(q<.14)samples[i]+=.052*Math.sin(2*Math.PI*700*t)*Math.sin(Math.PI*q/.14)
}
const {charts}=analyze(samples,rate)
const matches=Array.from({length:21},(_,i)=>1.4+.2*i).filter(t=>charts.Normal.some(n=>Math.abs(n.t-t)<.04))
console.log('Detected high-note attacks within 40ms:',matches.length,'of 21')
assert.ok(matches.length>=19)
for(const chart of Object.values(charts)){
 const end=[-1,-1,-1]
 for(const n of chart){
  assert.ok(n.t-end[n.l]>=.369)
  end[n.l]=n.t+n.d
 }
}
