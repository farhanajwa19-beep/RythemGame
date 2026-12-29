import {execFileSync} from 'node:child_process'
import vm from 'node:vm'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const script=fs.readFileSync('BeatFlow.html','utf8').split('<script>')[1].split('</script>')[0]
const pcm=new Float32Array(execFileSync('ffmpeg',['-loglevel','error','-i','demo.mp3','-ac','1','-ar','44100','-f','f32le','-'],{maxBuffer:8000000}).buffer)
const noop=()=>{}, params={setValueAtTime:noop,linearRampToValueAtTime:noop,setTargetAtTime:noop}
const node=()=>({connect(d){return d},stop:noop,start:noop,gain:params,frequency:params,playbackRate:params,Q:{}})
const buffer={length:pcm.length,sampleRate:44100,numberOfChannels:1,getChannelData:()=>pcm,duration:32}
class AudioContext{currentTime=0;sampleRate=44100;decodeAudioData=async()=>buffer;resume=noop;createGain=node;createBufferSource=node;createBiquadFilter=node;createBuffer=()=>({getChannelData:()=>new Float32Array(100)})}
const draw=new Proxy({},{get:(o,k)=>()=>({addColorStop:noop})})
let listeners={},elems={},frame
function elem(s){return elems[s]??={style:{},dataset:{},hidden:false,classList:{toggle:noop},addEventListener(k,f){listeners[k]=f},getContext:()=>draw,clientHeight:840,clientWidth:390,close(){this.open=false},showModal(){this.open=true},getBoundingClientRect(){return {left:0}}}}
const saved={}
const context=vm.createContext({File,document:{querySelector:elem,querySelectorAll:()=>[],addEventListener:noop},Blob,URL,fetch,AudioContext,AbortController,TextEncoder,crypto,Worker:class{constructor(u){this.url=u}async postMessage(data){const source=await (await fetch(this.url)).text();vm.runInNewContext(source+"\nonmessage({data})",{data,postMessage:data=>this.onmessage({data})});}terminate(){}},localStorage:{getItem:k=>saved[k],setItem:(k,v)=>saved[k]=v},window:elem('window'),clearTimeout,setTimeout,devicePixelRatio:2,matchMedia:()=>({matches:true}),cancelAnimationFrame:noop,requestAnimationFrame:f=>frame=f,console})
const run=s=>vm.runInContext(s,context)
run(script)
await new Promise(r=>setTimeout(r,20))
assert.match(elem('main').innerHTML,/Neon Drift/)
await run('start()')
assert.ok(run('game'),elem('dialog').innerHTML)
const notes=run('cache.chart.charts.Normal')
for(let i=0;i<notes.length;i++){
 const n=notes[i]
 run('ctx.currentTime='+n.t);frame()
 listeners.pointerdown({button:0,preventDefault:noop,pointerId:i,clientX:65+130*n.l,clientY:400})
 run('ctx.currentTime='+(n.t+n.d));listeners.pointerup({pointerId:i,clientY:400})
}
run('ctx.currentTime=31.8');frame();run('ctx.currentTime=32.01');frame()
assert.equal(run('rec().score'),1000000);assert.equal(run('rec().stars'),3)
run('pause();game.resume();paused=false')
listeners.pointerdown({button:0,preventDefault:noop,pointerId:200,clientX:10,clientY:400})
await new Promise(r=>setTimeout(r,550))
assert.match(elem('dialog').innerHTML,/Wrong tap/)
assert.equal(JSON.parse(saved['bf-prefs']).records['demo-Normal'].hits,notes.length)
run("render('library');render('stats');settings()")
await run("ingest(new File(['x'],'some music.mp3'))")
await run("ingest(new File(['z'],'renamed.mp3'))")
assert.equal(run('skipped'),1)
assert.equal(run('songs.length'),2)
console.log('PASS: standalone boot, worker, full combo, 1M, Encore, pause/resume, failure, save, library, duplicate audio')
pcm[pcm.length-1]=.4321
await run("ingest(new File(['x'],'some music.mp3'))")
assert.equal(run('songs.length'),3)
console.log('PASS: changed last sample retained under identical filename')
const markup=fs.readFileSync('index.html','utf8')
assert.doesNotMatch(markup.match(/<input id="files"[^>]+>/)[0],/accept=/)
context.navigator={}
for(const id of ['#files','#single']){
 pcm[1]+=0.001
 const input=elem(id)
 input.files=[new File(['xyz'],'test.mp3',{type:'application/octet-stream'})]
 input.onchange({target:input})
 while(run('processing'))await new Promise(r=>setTimeout(r,10))
 assert.equal(input.value,'')
}
assert.equal(run('songs.length'),5)
console.log('PASS: both file picker handlers accept untyped audio with a mocked decoder')
// A tap 220 ms early should be graded rather than ending a Normal run.
// A halfway release earns Great. A later full hold must still earn full credit.
await run("prepare(cur)")
run(`close();records={};ctx.currentTime=0;cache.chart.charts.Normal=[
 {t:2,l:0,d:0,s:''},{t:3,l:1,d:1,s:''},{t:5,l:2,d:1,s:''}
]`)
await run('start()')
const tapAt=(time,l)=>{
 run('ctx.currentTime='+time);frame()
 listeners.pointerdown({button:0,preventDefault:noop,pointerId:8,clientX:65+130*l,clientY:400})
}
tapAt(1.78,0)
tapAt(3,1)
run('ctx.currentTime=3.5')
listeners.pointerup({pointerId:8,clientY:400})
tapAt(5,2)
run('ctx.currentTime=6');frame()
run('pause()')
assert.equal(run('rec().hits'),3)
assert.equal(run('rec().tries'),1)
console.log('PASS: early tap, halfway release, full hold continued')
assert.equal(run('rec().score'),750000)
// Separate modes and practice must never contaminate a ranked record.
run('leave();intro=false')
const original=run('JSON.stringify(records)')
await run('start({speed:.75,from:2})')
run('ctx.currentTime+=45');frame()
assert.equal(run('JSON.stringify(records)'),original)
assert.equal(run('game'),null)
assert.match(elem('dialog').innerHTML,/Practice complete/)
run("close()")
assert.equal(run('rec().score'),750000)
const merged=run("unified({'demo-Normal':{score:33,tries:1,accuracy:60},'demo-Normal-Vocals':{score:110,tries:2,accuracy:92}})")
assert.equal(merged['demo-Normal'].score,110)
assert.equal(merged['demo-Normal'].accuracy,92)
assert.equal(merged['demo-Normal'].tries,3)
assert.doesNotMatch(elem('main').innerHTML,/Beat focus|Adaptive|Word sync/)
console.log('PASS: practice isolated, legacy scores merged, automatic home')
// Closing immediately during the scratch must not discard earned hits.
run("close();records={};ctx.currentTime=0")
await run('start()')
const firstNote=run('cache.chart.charts.Normal[0]')
tapAt(firstNote.t,firstNote.l)
tapAt(firstNote.t+.001,(firstNote.l+1)%3)
run('pause();leave()')
assert.equal(run('rec().hits'),1)
assert.equal(run('rec().accuracy'),50)
assert.ok(run('rec().score')>0)
const lower={version:1,records:{'demo-Normal':{score:1,accuracy:100}}}
await elem('#restore').onchange({target:{files:[new File([JSON.stringify(lower)],'backup.json')]}})
assert.equal(run('rec().accuracy'),50)
const prefs=n=>({savedAt:n,records:{'demo-Normal':{score:n}}})
saved['bf-prefs']=JSON.stringify(prefs(111))
context.newer=prefs(999)
await run('openStore=async()=>({});io=async k=>k==="songs"?[]:newer;boot()')
assert.equal(run('rec().score'),999)
console.log('PASS: scratch exit, accuracy merge and stale localStorage fallback')
saved['bf-prefs']=JSON.stringify({...prefs(111),savedAt:999})
await run('boot()')
assert.equal(run('rec().score'),999)
run('saveClock=Date.now()+50000;save()')
const stamp=JSON.parse(saved['bf-prefs']).savedAt
run('save()')
assert.ok(JSON.parse(saved['bf-prefs']).savedAt>stamp)
run("cache={id:cur.id,buffer:{duration:32},chart:{charts:{Normal:[]}}}")
await run('start()')
assert.match(elem('dialog').innerHTML,/No playable notes/)
console.log('PASS: save clock, tied timestamps, empty chart recovery')
run("io=async k=>k==='charts'?{times:[0,.24,.87,2.33]}:undefined;cache=null")
await run('prepare(cur)')
assert.ok(run('cache.chart.charts.Normal.length')>=4)
assert.equal(run('cache.chart.charts.Expert[2].t'),.87)
console.log('PASS: saved word starts take priority automatically')
run("close();introSettings()")
assert.match(elem('dialog').innerHTML,/Intro timing/)
elem('#introSkip').onchange({target:{value:'5'}})
assert.equal(run('cur.introSkip'),5)
run("close();cache={id:cur.id,mode:'Adaptive',buffer:{duration:32},chart:{charts:{Normal:[{t:2,l:0,d:0,s:''},{t:6,l:2,d:0,s:''}]}}};ctx.currentTime=0")
await run('start()')
run('ctx.currentTime=3');frame()
await new Promise(r=>setTimeout(r,520))
assert.ok(run('game'))
run('leave()')
console.log('PASS: selected intro skips early taps')
