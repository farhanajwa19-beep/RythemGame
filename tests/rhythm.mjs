import {analyze} from '../analysis.js'
import assert from 'node:assert/strict'

function validate({charts,version},duration){
  assert.equal(version,4)
  for(const [difficulty,notes] of Object.entries(charts)){
    const end=[-1,-1,-1]
    let prior=-1, chord=0
    for(const n of notes){
      assert.ok(n.t>=1.35 && n.t+n.d<duration)
      assert.ok(n.t-end[n.l]>=.369)
      assert.ok(n.t===prior || n.t-prior>=.1249)
      chord=n.t===prior?chord+1:1
      assert.ok(chord<=2)
      if(difficulty==='Easy'||difficulty==='Normal')assert.equal(n.s,'')
      prior=n.t; end[n.l]=n.t+n.d
    }
  }
}

// Quieter, gated high tone against a loud kick train. Vary the relative phase
// as well as the interval so tests cannot pass by finding only the kicks.
function mix(rate,period,offset){
  return Float32Array.from({length:rate*6},(_,i)=>{
    const t=i/rate,p=t%.4,q=(t+period-offset)%period
    return .9*Math.sin(2*Math.PI*90*t)*Math.exp(-p*24)+
      (q<.14?.052*Math.sin(2*Math.PI*700*t)*Math.sin(Math.PI*q/.14):0)
  })
}
let total=0, matches=0
for(const rate of [12000,44100])for(const period of [.2,.25,.3,.35,.4]){
  for(const offset of [0,.05,.1,.15]){
    const r=analyze(mix(rate,period,offset),rate)
    validate(r,6)
    for(let i=0;i<40;i++){
      const t=i*period+offset
      if(t<1.4||t>5.4)continue
      total++
      if(r.charts.Normal.some(n=>Math.abs(n.t-t)<.04))matches++
    }
  }
}
console.log('Synthetic high attacks within 40ms, 40 mixtures:',matches,'of',total)
assert.equal(matches,total)

for(const amount of [0,7,15,22,30]){
  const rate=12000
  const sustained=Float32Array.from({length:rate*10},(_,i)=>
    .5*Math.sin(2*Math.PI*700*i/rate+amount/5*Math.sin(2*Math.PI*5*i/rate)))
  const run=analyze(sustained,rate)
  for(const notes of Object.values(run.charts))assert.equal(notes.length,0)
  sustained.fill(0,0,rate*2);sustained.fill(0,rate*4)
  for(const notes of Object.values(analyze(sustained,rate).charts)){
    assert.equal(notes.length,1)
    assert.ok(notes[0].d>=1)
  }
}
console.log('PASS sustained notes with vibrato: one hold, no repeated taps')

const sample=mix(12000,.25,.1)
for(const mode of ['Adaptive','Bass','Vocals','Full']){
  const r=analyze(sample,12000,mode)
  validate(r,6)
  assert.deepEqual(r,analyze(sample,12000,mode))
  assert.equal(r.mode,mode)
  assert.ok(r.charts.Normal.length>0)
  if(mode==='Bass')assert.ok(r.charts.Normal.every(n=>Math.abs(n.t/.4-Math.round(n.t/.4))<.08))
}
console.log('PASS mode selection, determinism, lane spacing and difficulty limits')
