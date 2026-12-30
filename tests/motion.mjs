import {play} from '../game.js'
import assert from 'node:assert/strict'
globalThis.window=new EventTarget()
globalThis.matchMedia=q=>({matches:q.includes("pointer")})
globalThis.devicePixelRatio=3
let frame,rect
globalThis.requestAnimationFrame=f=>frame=f
globalThis.cancelAnimationFrame=()=>{}
const noop=()=>{}
let points=[]
const g=new Proxy({beginPath(){points=[]},quadraticCurveTo(x,y){points.push([x,y])},
  stroke(){
    if(points.length!==4||this.strokeStyle!=='#ffffffce')return
    const [a,b,c,d]=points
    rect={y:(a[1]+d[1])/2,w:(b[0]-a[0]+c[0]-d[0])/2,h:d[1]-a[1]}
    assert.ok(c[0]-d[0]>b[0]-a[0])
  }},{get:(o,k)=>o[k]||(()=>({addColorStop:noop}))})
const canvas=Object.assign(new EventTarget(),{style:{},clientWidth:390,clientHeight:840,getContext:()=>g})
const ctx={currentTime:0,createBufferSource:()=>({connect:a=>a,playbackRate:{},start:noop,stop:noop}),createGain:()=>({connect:noop,gain:{setValueAtTime:noop,linearRampToValueAtTime:noop}})}
for(const fps of [60,90,120]){
 ctx.currentTime=0
 const game=play({canvas,ctx,buffer:{duration:32},notes:[{t:1.5,l:1,d:0,s:''}],difficulty:'Normal',onEnd:noop})
 let prev,steps=[]
 for(let i=0;i<=fps*1.5;i++){
   ctx.currentTime=Math.floor(i/fps*25)/25
   frame(i*1000/fps)
   if(i>fps*.4)steps.push(rect.y-prev)
   prev=rect?.y
 }
 assert.ok(Math.min(...steps)>0)
 assert.ok(Math.max(...steps)/Math.min(...steps)<1.35)
 assert.ok(rect.h>110&&rect.w>120)
 console.log(fps,'Hz',Math.min(...steps).toFixed(2),Math.max(...steps).toFixed(2),'px/frame',rect.w.toFixed(0),rect.h.toFixed(0))
 game.stop()
}

// Practice uses audio time, preserves no-fail behavior and reports misses.
let result,pauseRequested=false
ctx.currentTime=0
ctx.outputLatency=.1
const notes=[1,3,4,5,6].map(t=>({t,l:0,d:0,s:''}))
notes[3].d=.5
notes[4].s='up'
const practice=play({canvas,ctx,buffer:{duration:7},notes,difficulty:'Hard',
  practice:true,from:2,speed:.5,onEnd:r=>result=r,onPause:()=>pauseRequested=true})
function elapsed(t){
  ctx.currentTime=.1+(t-2)*2
  frame(ctx.currentTime*1000)
}
function key(type,code='KeyD'){
  window.dispatchEvent(Object.assign(new Event(type),{code}))
}
key('keydown','Escape')
assert.ok(pauseRequested)
elapsed(3);key('keydown');key('keyup')
elapsed(4.5)
assert.equal(result,undefined)
elapsed(5);key('keydown')
elapsed(5.25);key('keyup')
elapsed(6.05);key('keydown');key('keyup')
elapsed(7)
assert.deepEqual(result.counts,[1,0,2,0,1])
assert.equal(result.late,1)
assert.equal(result.accuracy,62.5)
assert.equal(result.combo,2)
assert.equal(result.at,7)
assert.equal(result.reason,'Practice complete')
practice.stop()
console.log('PASS: practice speed, output delay, Escape, misses, partial hold, swipe, accuracy')
// Ensure chord effects coexist, fade out and leave no persistent paint.
ctx.currentTime=0
ctx.outputLatency=0
const lights=[]
g.ellipse=(x,y)=>lights.push(x)
const fx=play({canvas,ctx,buffer:{duration:8},difficulty:'Normal',onEnd:noop,
  notes:[{t:2,l:0},{t:2,l:2},{t:4,l:1,d:1}]})
ctx.currentTime=2
key('keydown','KeyD');key('keydown','KeyJ')
ctx.currentTime=2.06;frame(2060)
assert.ok(lights.includes(65)&&lights.includes(325))
lights.length=0
ctx.currentTime=3;frame(3000)
assert.equal(lights.length,0)
ctx.currentTime=4;key('keydown','KeyF')
ctx.currentTime=4.5;frame(4500)
assert.ok(lights.includes(195))
lights.length=0
ctx.currentTime=5;frame(5000)
assert.ok(lights.includes(195))
fx.stop()
console.log('PASS: overlapping chord bursts, fade, active hold and release')

// A run with slow frames sheds render work while retaining the CSS hit area.
ctx.currentTime=0
let sprites=0,draws=0
globalThis.document={createElement:()=>{sprites++;return {getContext:()=>g}}}
g.drawImage=()=>draws++
const adaptive=play({canvas,ctx,buffer:{duration:8},difficulty:'Normal',onEnd:noop,
  light:new Uint8Array(3200).fill(100),notes:[{t:5,l:0}]})
assert.ok(canvas.width>390)
for(let k=1;k<=18;k++){ctx.currentTime=k*.033;frame(k*33)}
assert.equal(canvas.width,390)
assert.equal(canvas.clientHeight,840)
assert.ok(sprites>0&&draws>sprites*5)
adaptive.stop()
console.log('PASS: slow frame fallback and glow reuse')

// Exercise real atlas selection and the different hit paths without a browser.
globalThis.Image=class {complete=true;naturalWidth=960}
const art=await import('../game.js?art')
const signatures=new Set()
for(let id=1;id<=4;id++){
 const log=[]
 const tracer=new Proxy({},{get:(_,method)=>(...args)=>{
   assert.ok(args.every(Number.isFinite))
   log.push(method)
 }})
 art.materialHit(tracer,id,60,80,120,.3)
 assert.equal(log.filter(x=>x==='save').length,log.filter(x=>x==='restore').length)
 signatures.add(log.join(','))
 const regions=[]
 g.drawImage=(img,...params)=>{if(img instanceof Image)regions.push(params.slice(0,4))}
 ctx.currentTime=0
 const run=art.play({canvas,ctx,skin:{id},buffer:{duration:8},difficulty:'Normal',onEnd:noop,
  notes:[{t:1,l:1,d:1},{t:3,l:0}]})
 ctx.currentTime=.8;frame(800)
 assert.ok([2,194,386,578,770].includes(regions[0][0]))
 assert.deepEqual(regions[0].slice(1),[2+192*(id-1),188,188])
 assert.deepEqual(regions.at(-1),regions[0])
 ctx.currentTime=1;key('keydown','KeyF');frame(1000)
 ctx.currentTime=2;key('keyup','KeyF');frame(2000)
 ctx.currentTime=2.15;frame(2150);run.stop()
}
assert.equal(signatures.size,4)
console.log('PASS: four distinct effects, balanced canvas state, atlas regions and hold releases')

for(let seed=1;seed<=50;seed++){
 let state=seed
 const random=()=>((state=state*16807%2147483647)/2147483647)
 const notes=Array.from({length:500},(_,i)=>({l:i<3?i:Math.floor(random()*3)}))
 const faces=art.dealFaces(notes,random),last=[-1,-1,-1]
 assert.equal(new Set(faces.slice(0,5)).size,5)
 for(let i=0;i<notes.length;i++){
   assert.ok(faces[i]<5&&!last.includes(faces[i]))
   assert.notEqual(faces[i],faces[i-2])
   last[notes[i].l]=faces[i]
 }
}
console.log('PASS: 25,000 shuffled faces, distinct lanes, no adjacent lane repeats')
