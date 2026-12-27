import {readStarts,wordNotes} from '../words.js'
import {analyze} from '../analysis.js'
import assert from 'node:assert/strict'
const times=[0,.23,.55,.91,1.22,2.49,2.75,3.11,4.92,5.18]
for(const text of [JSON.stringify(times),JSON.stringify({words:times.map(start=>({start}))}),times.map(t=>'<00:'+t+'>word ').join('')]){
 const notes=wordNotes(readStarts(text),6)
 assert.deepEqual(notes.map(n=>n.t),times)
 assert.ok(notes.every(n=>!n.s&&!n.d))
}
assert.equal(readStarts('[00:02.13]entire line').length,0)
console.log('PASS: ten word starts produce ten single taps, including the first word at zero')
const rate=12000
const samples=Float32Array.from({length:rate*10},(_,i)=>{
 const t=i/rate, q=t%1
 return .8*Math.sin(Math.PI*180*t)*Math.exp(-(t%.25)*32)+(q<.19?.2*Math.sin(Math.PI*1400*t)*Math.sin(Math.PI*q/.19):0)
})
for(const mode of ['Adaptive','Vocals','Full']){
 const notes=analyze(samples,rate,mode).charts.Normal
 console.log(mode,notes.map(n=>n.t))
 if(mode==='Vocals'){
 assert.equal(notes.length,8)
 assert.ok(notes.every((n,i)=>Math.abs(n.t-i-2)<.04))
 }
}
