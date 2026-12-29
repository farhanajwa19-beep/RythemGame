import assert from 'node:assert/strict'
import {analyze} from '../analysis.js'
const sr=12000, x=new Float32Array(sr*9)
for(let i=0;i<x.length;i++){
 const t=i/sr,f=t<2?85:t<4?650:3600
 if(t<6)x[i]=.6*Math.sin(2*Math.PI*t*f)
}
const {light}=analyze(x,sr)
assert.equal(light.length,9*400)
for(const [i,t] of [1,3,5].entries()){
 const bands=light.slice(t*400,t*400+3)
 console.log('Band levels',t,Array.from(bands))
 assert.ok(bands[i]>210)
 assert.equal(bands[i],Math.max(...bands))
}
assert.ok(Math.max(...light.slice(8*400))<5)
console.log('PASS: separate bands and silence decay')
// A quiet harmonic tone between dominant kicks should win over the kicks.
const vocal=Float32Array.from({length:sr*8},(_,i)=>{
 const t=i/sr,a=2*Math.PI*212*t,q=(t+.25)%.5
 return .8*Math.sin(2*Math.PI*90*t)*Math.exp(-(t%.5)*40)+.08*(q<.19?Math.sin(Math.PI*q/.19):0)*(Math.sin(a)+.26*Math.sin(2*a)+.18*Math.sin(3*a))
})
const notes=analyze(vocal,sr).charts.Normal
assert.equal(notes.length,12)
assert.ok(notes.every((n,i)=>Math.abs(n.t-(1.75+.5*i))<.04))
console.log('PASS: lower harmonic notes between stronger kicks')
