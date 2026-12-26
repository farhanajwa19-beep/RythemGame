import {play} from '../game.js'
import assert from 'node:assert/strict'
globalThis.window=new EventTarget()
globalThis.matchMedia=()=>({matches:true})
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
