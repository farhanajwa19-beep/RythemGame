import {play,materialHit} from './game.js'
import {readStarts,wordNotes,blendWords} from './words.js'
const $=s=>document.querySelector(s), main=$('main'), modal=$('dialog')
const paths={
 wave:'M2 10v4m5-9v14M12 2v20M17 6v12m5-9v6',
 settings:'M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z',
 home:'M3 10l9-8 9 8v10q0 1-1 1h-5v-7H9v7H4q-1 0-1-1z',
 music:'M9 17V5l12-3v13M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0M21 15a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0',
 stats:'M5 20v-7m7 7V4m7 16V9',left:'M15 6l-6 6 6 6',right:'M9 6l6 6-6 6',
 play:'M6 4Q6 2 8 3L21 11Q22 12 21 13L8 21Q6 22 6 20Z',close:'M6 6l12 12M18 6L6 18',
 heart:'M12 21L3 12C-2 5 7 0 12 7C17 0 26 5 21 12Z',plus:'M12 4v16M4 12h16'}
const icon=(i,fill=false)=>`<svg viewBox="0 0 24 24" fill="${fill?'currentColor':'none'}" stroke="currentColor" stroke-width="${i==='wave'?2.7:1.9}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[i]}"/></svg>`
document.querySelectorAll('i').forEach(e=>e.innerHTML=icon(e.dataset.i))
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const num=n=>(n||0).toLocaleString('en-US'),clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
const levels=['Easy','Normal','Hard','Expert']
const demo={id:'demo',name:'Neon Drift',artist:'BeatFlow Originals',duration:32,bpm:120}
let songs=[demo],cur=demo,level='Normal',offset=0,records={},page='home',ctx,db,game,busy=false,paused=false,cache,toastTimer,filter='',fav=false,waiting=[],queue=[],processing=false,added=0,skipped=0,errors=[]
let intro=true,resumeTimer,training=null,lastSection=0,importTask
const keyFor=(s,l)=>s.id+'-'+l
const recordKey=()=>keyFor(cur,level)
const rec=()=>records[recordKey()]||{}
// Fold legacy categories once, retaining the winning accuracy with its score.
function unified(input){
 const result={}
 for(const [key,r] of Object.entries(input)){
   const k=key.replace(/-(Vocals|Main|Bass|Full)$/,'')
   const v=result[k]??={}
   if((r.score||0)>(v.score||0))v.accuracy=r.accuracy||0
   v.shards=(v.shards||0)+(Number.isSafeInteger(r.shards)&&r.shards>0?r.shards:0)
   for(const n of ['tries','hits','clears'])v[n]=(v[n]||0)+(r[n]||0)
   for(const n of ['stars','crowns','combo','score'])v[n]=Math.max(v[n]||0,r[n]||0)
 }
 return result
}
const btn=(a,s,c='alt')=>`<button data-a="${a}" class="${c}">${s}</button>`
const circle=(a,i,title)=>`<button class="round" data-a="${a}" aria-label="${title}">${icon(i)}</button>`
function toast(msg){clearTimeout(toastTimer);$('#toast').textContent=msg;toastTimer=setTimeout(()=>$('#toast').textContent='',3600)}
function show(html){modal.innerHTML=html;if(!modal.open)modal.showModal()}
const close=()=>modal.close()
function openStore(){
 return new Promise((ok,no)=>{
 const req=indexedDB.open('BeatFlow',1)
 req.onupgradeneeded=()=>['audio','songs','charts','prefs'].forEach(k=>req.result.createObjectStore(k))
 req.onsuccess=()=>ok(req.result);req.onerror=()=>no(req.error)
 })
}
function io(names,fn,write=false){
 if(!db)return Promise.resolve()
 return new Promise((ok,no)=>{
 const tx=db.transaction(names,write?'readwrite':'readonly')
 const r=fn(k=>tx.objectStore(k))
 tx.oncomplete=()=>ok(r?.result);tx.onabort=()=>no(tx.error)
 })
}
const get=(k,id)=>io(k,o=>o(k).get(id))
const put=(k,id,v)=>io(k,o=>o(k).put(v,id),true)
let saveClock=0
function save(){
 saveClock=Math.max(saveClock+1,Date.now())
 const state={savedAt:saveClock,id:cur.id,level,offset,equipped,records,waiting,intro}
 try{localStorage.setItem('bf-prefs',JSON.stringify(state))}catch{if(!db)toast('Storage unavailable. Export your records before closing.')}
 put('prefs','state',state).catch(()=>toast('Storage full. Export your scores.'))
}
function apply(p){
 if(!p)return

 if(p.intro===false)intro=false
 if(levels.includes(p.level))level=p.level
 offset=Math.max(-250,Math.min(250,Number(p.offset)||0))
 cur=songs.find(s=>s.id===p.id)||demo
 records=unified(p.records||{});waiting=p.waiting||[]
 equipped=Number.isInteger(p.equipped)&&skins[p.equipped]?.cost<=balance()?p.equipped:0
}
async function boot(){
 let latest
 try{
 db=await openStore()
 songs.push(...await io('songs',o=>o('songs').getAll()))
 latest=await get('prefs','state')
 if(db.transaction){
   const skips=await get('prefs','introSkips')||{}
   for(const s of songs)s.introSkip=skips[s.id]||0
 }
 }catch{toast('Temporary mode. Use a browser with local storage to keep songs.')}
 try{
 const local=JSON.parse(localStorage.getItem('bf-prefs'))
 if(local&&(!latest||(local.savedAt||0)>(latest.savedAt||0)))latest=local
 }catch{}
 saveClock=Math.max(saveClock,latest?.savedAt||0)
 apply(latest)
 render()
}
const skins=[
 ['Neon',0,['#4aeaff','#ae95ff','#ff82c9'],['#0066d4','#7331d6','#d61c75']],
 ['Lagoon',24,['#77ffd1','#54e7ff','#67acff'],['#00846b','#047790','#2447be']],
 ['Solar Flare',120,['#fff18e','#ffab52','#ff7480'],['#c57903','#cd4613','#b01858']],
 ['Orchid',420,['#fea2f8','#cd83ff','#97aaff'],['#c00b85','#701cbc','#3f28aa']],
 ['Supernova',1200,['#ffdc79','#ff6fb2','#5bffdb'],['#a35b00','#8719c1','#095da2']]
].map(([name,cost,tint,dark],id)=>({name,cost,tint,dark,id}))
let equipped=0
const balance=()=>Object.values(records).reduce((sum,r)=>sum+(r.shards||0),0)
function preview(s){
 if(s.id)return '<span class="artKey art'+s.id+'"></span>' 
 return '<span class="caps">'+s.tint.map((c,i)=>'<i style="background:linear-gradient('+c+','+s.dark[i]+')"></i>').join('')+'</span>'
}
let returnResults=''
function collection(){
 returnResults=modal.open&&modal.innerHTML.includes('center results')?modal.innerHTML:''
 const total=balance()
 show('<div class="split"><h2>Key skins</h2>'+circle('exitSkins','close','Close')+'</div><p>◆ '+num(total)+' shards · Tap a picture to cycle through all 5 designs and preview the hit effect.</p>'+
 skins.map((s,i)=>'<div class="skin pick">'+(i?'<button class="sample" data-a="sample" data-n="'+i+'" aria-label="Preview '+s.name+'">'+preview(s)+'<span class="faceCount">1/5</span><canvas width="240" height="152"></canvas></button>':preview(s))+
 '<span>'+s.name+'<small>'+['Glass glow','Wave splash','Flame burst','Petal swirl','Starburst'][i]+'</small></span>'+
 '<button class="wear" data-a="equip" data-n="'+i+'" '+(total<s.cost?'disabled':'')+'>'+(total<s.cost?num(s.cost-total)+' to go':equipped===i?'Equipped':'Equip')+'</button></div>').join('')+
 '<p>Each ranked hit earns a shard. Land 8 Perfect or Perfect+ hits to start Gold Rush. The next 12 hits earn double shards.</p>')
}
function reward(gain=0){
 const total=balance(),next=skins.find(s=>s.cost>total)
 const won=skins.filter(s=>s.cost>total-gain&&s.cost<=total).at(-1)
 const target=won||next||skins[equipped]
 return '<button class="skin reward" data-a="skins">'+preview(target)+'<span>'+
 (won?'Unlocked '+won.name:next?next.name+' · '+num(next.cost-total)+' to go':'All skins unlocked')+
 '<i style="--pct:'+Math.min(100,total/Math.max(1,target.cost)*100)+'%"></i></span><small>◆ '+(gain?'+'+num(gain):num(total))+' ›</small></button>'
}
function render(target=page){
 page=target
 $('#app').className=page
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.a===page))
 if(page==='library')return library()
 if(page==='stats')return stats()
 const r=rec()
 main.innerHTML=`<div class="split track">${songs.length>1?circle('prev','left','Previous song'):''}
 <div class="center"><div class="tag">${icon('wave')} Selected track</div>
 <h1 class="ell">${esc(cur.name)}</h1><p class="ell">${esc(cur.artist)}</p></div>
 ${songs.length>1?circle('next','right','Next song'):''}</div>
 <div class="meta">${clock(Math.min(300,cur.duration))}<b></b>${cur.bpm?Math.round(cur.bpm)+' BPM':'Analyze on play'}<b></b>3 lanes</div>
 <div class="seg">${levels.map(l=>btn(l,l,l===level?'on':'')).join('')}</div>
 <div class="summary"><div><label>Best score</label><strong>${num(r.score)}</strong></div><div><label>${r.crowns?'Crowns':'Stars'}</label><strong class="stars">${r.crowns?'♛'.repeat(r.crowns):'★'.repeat(r.stars||0)+'☆'.repeat(3-(r.stars||0))}</strong></div></div>
 ${reward()}
 ${btn('start',icon('play',true)+' PLAY','cta big')}
 <div class="extras">${btn('practice','Practice','')}${btn('skins','Key skins','')}</div>`
}
function library(){
 main.innerHTML=`<div class="split libTitle"><h1>Library</h1>${btn('files',icon('plus')+' Import audio','importAudio')}</div>
 <details class="fileHelp"><summary>Can’t select your files?</summary>
 <small>Import audio lets you pick multiple files from Downloads. If a track is greyed out, try the single-song picker.</small>${btn('single','Choose one audio file','alt')}</details>
 <input type="search" id="search" placeholder="Search songs or artists" aria-label="Search songs or artists">
 <div class="libTools">
 <button data-a="fav" aria-pressed="${fav}">${icon('heart',fav)} Favorites</button>
 <select aria-label="Sort tracks" id="libSort"><option value="title">Title A–Z</option><option value="artist">Artist A–Z</option><option value="score">Top score</option><option value="duration">Shortest</option></select></div>
 <small id="libCount" role="status"></small>
 <div id="list"></div><details class="card fileHelp"><summary>Spotify checklist</summary><p>Import YourLibrary.json from your account export to find missing songs by title. The list contains no audio. To play a match, import your own local audio file.</p>${btn('spotify','Import song list')}<div id="missing"></div></details>`
 $('#search').value=filter
 $('#search').oninput=e=>{filter=e.target.value;list()}
 $('#libSort').value=library.order||'title'
 $('#libSort').onchange=e=>{library.order=e.target.value;list()}
 list()
 const simplify=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
 const names=new Set(songs.map(s=>simplify(s.name)))
 const missing=waiting.filter(s=>!names.has(simplify(s.name)))
 if(waiting.length){
   $('#missing').innerHTML=`<p>${missing.length} of ${waiting.length} titles unmatched</p>`+missing.map(s=>`<small>${esc(s.artist)} — ${esc(s.name)}</small>`).join('')
   $('#missing').closest?.('details')?.setAttribute('open','')
 }
}
function list(){
 const query=filter.trim().toLowerCase()
 const rows=songs.map((s,i)=>({s,i,record:records[keyFor(s,level)]}))
   .filter(({s})=>(!fav||s.fav)&&(s.name+' '+s.artist).toLowerCase().includes(query))
 rows.sort((a,b)=>{
   let d=0
   if(library.order==='score')d=(b.record?.score||0)-(a.record?.score||0)
   if(library.order==='artist')d=a.s.artist.localeCompare(b.s.artist)
   if(library.order==='duration')d=Math.min(300,a.s.duration)-Math.min(300,b.s.duration)
   return d||a.s.name.localeCompare(b.s.name)
 })
 $('#libCount').textContent=(fav||query?rows.length+' of ':'')+songs.length+(songs.length===1?' track':' tracks')+' · '+level
 $('#list').innerHTML=rows.map(({s,i,record:r})=>{
   const score=r?.score>0?num(r.score)+' pts':r?.tries?'Attempted':'Unplayed'
   return `<div class="row"><button class="libSong" data-a="track" data-n="${i}">
    <span class="cover hue${i%4}">${icon(s.id===cur.id?'wave':'music')}</span>
    <span class="song"><span class="ell">${esc(s.name)}</span><small class="ell">${esc(s.artist)}</small><small>${clock(Math.min(300,s.duration))} · ${score}</small></span></button>
    <button aria-label="Favorite ${esc(s.name).replaceAll('"','&quot;')}" aria-pressed="${!!s.fav}" data-a="like" data-n="${i}" class="${s.fav?'accent':''}">${icon('heart',s.fav)}</button></div>`
 }).join('')||(fav&&!query?'<p>No favorites yet. Turn off Favorites and tap a heart to save a track here.</p>':'<p>No matching tracks. Try another search or turn off Favorites.</p>')
}
function grid(data){return '<div class="grid">'+Object.entries(data).map(([k,v])=>`<div class="card"><small>${k}</small><h2>${esc(v)}</h2></div>`).join('')+'</div>'}
function stats(){
 const a=Object.values(records),sum=k=>num(a.reduce((n,r)=>n+(r[k]||0),0))
 const best=songs.flatMap((s,i)=>levels.map(l=>({s,i,l,r:records[keyFor(s,l)]})))
   .filter(({r})=>r?.score>0).sort((a,b)=>b.r.score-a.r.score)
 main.innerHTML='<h1>Stats</h1><p>All tracks and difficulties</p>'+grid({'Attempts':sum('tries'),'Tiles hit':sum('hits'),'Stars':sum('stars'),'Crowns':sum('crowns'),'Best combo':num(Math.max(0,...a.map(r=>r.combo||0))),'Clears':sum('clears')})+
 '<div class="split"><h2>Personal bests</h2></div>'+(best.length?
 '<small>Tap a record to select that song and difficulty.</small>'+best.map(({s,i,l,r})=>
 `<button class="row bestRow" data-a="track" data-n="${i}" data-level="${l}"><span class="song"><span class="ell">${esc(s.name)}</span><small>${l} · ${Number(r.accuracy||0).toFixed(1)}% best</small></span><b>${num(r.score)}</b>${icon('right')}</button>`).join(''):
 '<p>Hit your first tile to set a personal best.</p>'+btn('home','Select a song','alt'))
}

function settings(){
 show(`<div class="split"><h2>Settings <small>BeatFlow v0.13</small></h2>${circle('close','close','Close')}</div>
 <label>Timing · <span id="ms">${offset}</span> ms</label><input aria-label="Timing offset" id="offset" type="range" min="-250" max="250" step="5" value="${offset}"><p>Device delay is compensated when available. Move right if taps still register late. Use 0 ms to reset.</p>
 <h2>How to play</h2><p>Tap anywhere in the lane as a tile reaches the line. Hold to the end for full credit. Releasing early earns Great or Good and keeps your run going. Swipe up on arrows in Hard and Expert. A miss or wrong tap ends your run. Each clear starts a faster Encore.</p>
 <h2>Current song</h2><p class="ell">${esc(cur.name)}</p>
 ${btn('introSettings','Intro timing')}${btn('timestamps','Import word timings')}
 <p>Optional Enhanced LRC or JSON word starts. Audio analysis runs automatically.</p>
 <h2>Local progress</h2><p>Your music stays on this device. Export scores before clearing browser data or switching devices. Keep original audio files separately.</p>
 ${btn('backup','Export scores')}${btn('restore','Restore scores')}`)
 $('#offset').oninput=e=>{$('#ms').textContent=offset=+e.target.value;save()}
}
function audio(){return ctx??=new AudioContext({latencyHint:'interactive',sampleRate:44100})}
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('')
async function identity(buffer){
 if(!crypto.subtle)throw Error('Open BeatFlow in Chrome over HTTPS or as a local file for audio matching')
 const parts=[buffer.sampleRate,buffer.length,buffer.numberOfChannels]
 for(let i=0;i<buffer.numberOfChannels;i++)parts.push(hex(await crypto.subtle.digest('SHA-256',buffer.getChannelData(i))))
 return hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(parts.join(':'))))
}
async function ingest(file){
 cache=null
 if(!file.size)throw Error('Empty file')
 const bytes=await file.arrayBuffer()
 let buffer
 try{buffer=await audio().decodeAudioData(bytes)}
 catch{throw Error('Cannot decode this file. Choose playable local audio.')}
 if(buffer.duration<2)throw Error('too short')
 const id=await identity(buffer)
 if(songs.some(s=>s.id===id)){skipped++;return}
 const parts=file.name.replace(/\.[^.]+$/,'').split(' - ')
 const artist=parts.length>1?parts.shift():'Local audio'
 const song={name:parts.join(' - '),id,artist,duration:buffer.duration}
 if(db)await io(['songs','audio'],o=>{o('songs').put(song,id);o('audio').put(file.slice(0,file.size,file.type),id)},true)
 else song.file=file
 songs.push(song);added++
}
async function drain(){
 if(processing||!queue.length)return
 processing=true
 while(queue.length&&!game&&!busy){
 const f=queue.shift();toast('Importing '+f.name+' · '+queue.length+' left')
 try{importTask=ingest(f);await importTask}catch(e){errors.push(f.name+' — '+e.message)}
 if(page==='library'&&(!queue.length||added%10===1))library();else if(page==='home'&&!busy&&!game)render()
 }
 importTask=null;processing=false
 if(!queue.length){
 const msg=added+' added · '+skipped+' identical · '+errors.length+' failed'
 toast(msg)
 if(errors.length&&!modal.open)show('<h2>'+msg+'</h2><p>Check free space and audio format. Try smaller files if memory is low.</p><p>'+errors.map(esc).join('<br>')+'</p>'+btn('close','Close'))
 added=skipped=0;errors=[]
 }
}
function pickAudio(e){
 const files=Array.from(e.target.files)
 if(!files.length)return
 e.target.value=''
 filter='';fav=false
 queue.push(...files)
 navigator.storage?.persist?.().catch(()=>{})
 drain()
}
$('#files').onchange=pickAudio
$('#single').onchange=pickAudio
async function analyzeBuffer(b){
 // Mix and decimate once. Transfer ownership to the worker, capped at ~13 MB.
 const stride=Math.max(1,Math.round(b.sampleRate/12000))
 const rate=b.sampleRate/stride
 const samples=new Float32Array(Math.floor(Math.min(b.length,300*b.sampleRate)/stride))
 const channels=Array.from({length:b.numberOfChannels},(_,i)=>b.getChannelData(i))
 const divisor=stride*channels.length
 for(let i=0;i<samples.length;i++){
   let sum=0
   for(let c=0;c<channels.length;c++)for(let k=0;k<stride;k++)sum+=channels[c][i*stride+k]
   samples[i]=sum/divisor
   if(i%200000===199999)await new Promise(r=>setTimeout(r,0))
 }
 return new Promise((ok,no)=>{
   const worker=new Worker('./worker.js',{type:'module'})
   const timeout=setTimeout(()=>{worker.terminate();no(Error('Audio analysis timed out.'))},90000)
   worker.onmessage=e=>{clearTimeout(timeout);worker.terminate();ok(e.data)}
   worker.onerror=()=>{clearTimeout(timeout);worker.terminate();no(Error('Chart analysis failed'))}
   worker.postMessage({samples,rate},[samples.buffer])
 })
}
async function prepare(s){
 if(cache?.id===s.id)return cache
 cache=null
 if(importTask)await importTask.catch(()=>{})
 const blob=s===demo?await (await fetch('./demo.mp3')).blob():s.file||await get('audio',s.id)
 const buffer=await audio().decodeAudioData(await blob.arrayBuffer())
 const timing=await get('charts',wordId())
 const chartId=keyFor(s,'chart')
 let chart=await get('charts',chartId)
 if(chart?.version!==7){
 chart=await analyzeBuffer(buffer)
 await put('charts',chartId,chart).catch(()=>toast('Could not cache chart'))
 }
 if(timing?.times?.length){
   chart={...chart,charts:Object.fromEntries(levels.map(l=>[l,blendWords(timing.times,chart.mainTimes,Math.min(300,buffer.duration),l)]))}
 }
 if(s.bpm!==chart.bpm){s.bpm=chart.bpm;if(s!==demo)put('songs',s.id,s).catch(()=>{})}
 return cache={id:s.id,buffer,chart}
}
const wordId=()=>cur.id+'-words'
async function keepWords(times,source){
 const notes=wordNotes(times,cur.duration)
 if(!notes.length)throw Error('No usable word starts found. Try word-level timestamps or vocal estimates.')
 if(!db)throw Error('Local storage unavailable. Reopen BeatFlow in Chrome.')
 await put('charts',wordId(),{times:notes.map(n=>n.t),source})
 cache=null;save();render('home')
 show('<h2>'+notes.length+' word taps</h2><p>'+esc(cur.name)+' · '+source+'. Prominent beats fill the gaps automatically.</p>'+btn('practice','Practice','cta')+btn('close','Done'))
}
function wordError(e){
 show('<h2>Word sync unavailable</h2><p>'+esc(e.message)+'</p>'+btn('close','Keep current timing','cta'))
}
$('#timings').onchange=async e=>{
 const f=e.target.files[0];if(!f)return
 e.target.value='';busy=true
 try{if(f.size>3000000)throw Error('Choose a small timing file.');await keepWords(readStarts(await f.text()),'Imported')}
 catch(e){wordError(e)}finally{busy=false;drain()}
}
function introSettings(){
 show('<div class="split"><h2>Intro timing</h2>'+circle('close','close','Close')+'</div>'+
 '<p>Keep this song’s intro clear until <b id="introClock">'+clock(cur.introSkip||0)+'</b>. Audio still plays from the start.</p><input aria-label="No tiles before" id="introSkip" type="range" min="0" max="'+Math.max(0,Math.floor(Math.min(cur.duration,300)-1))+'" step="1" value="'+(cur.introSkip||0)+'">'+btn('close','Done'))
 $('#introSkip').oninput=e=>{$('#introClock').textContent=clock(+e.target.value)}
 $('#introSkip').onchange=e=>{
   cur.introSkip=+e.target.value
   put('prefs','introSkips',Object.fromEntries(songs.filter(s=>s.introSkip).map(s=>[s.id,s.introSkip]))).catch(()=>toast('Could not save intro setting'))
 }
}
function practiceMenu(seconds=0){
 const limit=Math.max(0,Math.floor(Math.min(300,cur.duration)-2))
 const at=Math.min(limit,Math.max(0,Math.floor(seconds)))
 show(`<div class="split"><h2>Practice</h2>${circle('close','close','Close')}</div>
 <p class="ell">${esc(cur.name)} · ${level}</p>
 <label>Start near <span id="when">${clock(at)}</span></label>
 <input type="range" aria-label="Start near" id="from" min="0" max="${limit}" value="${at}">
 <label for="speed">Speed</label><select id="speed"><option value=".5">50%</option><option value=".75" selected>75%</option><option value=".9">90%</option><option value="1">100%</option></select>
 <p>Start up to two seconds earlier to find the rhythm. Misses won’t stop the song. Practice doesn’t affect records.</p>
 ${btn('train','Start practice','cta')}`)
 $('#from').oninput=e=>$('#when').textContent=clock(+e.target.value)
}
function launch(){
 if(!intro)return start()
 show(`<div class="tag">First play</div><h2>Follow the line</h2>
 <p>When a tile reaches the glowing line, tap anywhere in its lane. Use D, F and J on a keyboard.</p>
 <p>Earn a shard per hit. Get 8 Perfect or Perfect+ hits for 12 double-shard hits.</p>
 <p>Tap paired tiles together. Hold long tiles to the end and swipe up on arrows. One miss ends the run.</p>
 ${btn('ready','Play now','cta')}${btn('practice','Try no-fail practice')}${btn('close','Back','')}`)
}
function resume(){
 if(!paused||!game)return
 audio().resume()
 let remaining=3
 const count=()=>{
 if(document.hidden){paused=false;pause();return}
 if(!remaining){close();paused=false;game.resume();return}
 show('<div class="center"><div class="tag">Get ready</div><h1>'+remaining--+'</h1></div>')
 resumeTimer=setTimeout(count,650)
 }
 count()
}
function leave(){
 clearTimeout(resumeTimer)
 game?.stop();game=null;paused=false;$('#stage').hidden=true;$('#app').hidden=false;close();render('home');drain()
}
function pause(){
 if(!game||paused)return
 paused=true;game.pause()
 show('<h2>Paused</h2><p>'+esc(cur.name)+' · '+level+'</p>'+btn('resume','Resume','cta')+btn('quit','End run'))
}
async function start(session=null){
 if(busy||game)return
 busy=true;training=session
 const s=cur,k=recordKey()
 show('<h2>Getting ready</h2><p>Loading audio and finding the beat…</p>')
 try{
 await audio().resume()
 const {buffer,chart}=await prepare(s),notes=chart.charts[level].filter(n=>n.t>=(s.introSkip||0))
 if(!notes?.length){
   if(s.introSkip){leave();show('<h2>No tiles after intro</h2><p>Move the first tile limit earlier.</p>'+btn('introSettings','Intro timing','cta')+btn('close','Back'));return}
   leave()
   show('<h2>No playable notes</h2><p>No clear musical attacks found. Try another difficulty or import word timings in Settings.</p>'+btn('close','Back'))
   return
 }
 const old=rec()
 const checkpoint=r=>{
 if(session)return
 records[k]={shards:(old.shards||0)+r.shards,tries:(old.tries||0)+1,hits:(old.hits||0)+r.hits,clears:(old.clears||0)+(r.stars===3?1:0)}
 for(const f of ['score','combo','stars','crowns'])records[k][f]=Math.max(old[f]||0,r[f])
 records[k].accuracy=old.accuracy||0
 if(r.score>(old.score||0))records[k].accuracy=r.accuracy
 else if(r.score===old.score)records[k].accuracy=Math.max(records[k].accuracy,r.accuracy)
 save()
 }
 close();$('#stage').hidden=false;$('#app').hidden=true
 let last=-1,previousCrowns=-1
 game=play({skin:skins[equipped],best:old.score,canvas:$('canvas'),ctx,buffer,notes,light:chart.light,difficulty:level,offset,practice:!!session,from:session?Math.min(session.from,Math.max(0,notes.at(-1).t-1.35)):0,speed:session?.speed||1,onPause:pause,
 onProgress:r=>{if(r.reason||r.stars!==last||r.crowns!==previousCrowns||paused){last=r.stars;previousCrowns=r.crowns;checkpoint(r)}},
 onEnd:r=>{
 checkpoint(r);leave()
 const best=!session&&r.score>(old.score||0)
 lastSection=r.at??0
 const labels=['Perfect+','Perfect','Great','Good','Miss']
 show(`<div class="center results"><div class="tag">${session?'Practice complete':best?'New personal best':'Run ended'}</div>
 <h1>${num(r.score)}</h1><small class="ell">${esc(s.name)} · ${level}</small>
 <p>${esc(r.reason||'Finished')} at ${clock(session?Math.round(lastSection):lastSection)}${best?' · +'+num(r.score-(old.score||0)):''}</p>
 ${session?'':reward(r.shards)}
 ${grid({'Accuracy':r.accuracy+'%','Combo':r.combo,'Progress':(r.stars===3?100:Math.floor(r.progress*100))+'%','Best score':num(rec().score)})}
 <div class="grades">${labels.map((l,i)=>'<div><b>'+num(r.counts?.[i])+'</b><small>'+l+'</small></div>').join('')}</div>
 <p>${num(r.early)} early · ${num(r.late)} late${session?' · Unranked':r.rushes?' · Gold Rush ×'+r.rushes:''}</p>
 ${btn(session?'repeat':'start',session?'Practice again':'Retry','cta')}
 ${session?btn('ready','Play ranked'):btn('section','Practice from here')}
 <div class="extras">${btn('library','Library','')}${btn('close','Home','')}</div></div>`)
 modal.querySelector?.('[data-a="start"],[data-a="repeat"]')?.focus({preventScroll:true})
 }})
 }catch(e){leave();show('<h2>Couldn’t play track</h2><p>'+esc(e.message)+'</p>'+btn('close','Back'))}
 finally{busy=false;if(!game)drain()}
}
function backup(){
 const a=document.createElement('a')
 a.download='BeatFlow-scores.json'
 a.href=URL.createObjectURL(new Blob([JSON.stringify({version:1,records,level,offset,equipped})],{type:'application/json'}))
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
let mode
$('#restore').onchange=async e=>{
 const file=e.target.files[0];if(!file)return
 e.target.value=''
 try{
 const data=JSON.parse(await file.text())
 if(mode==='spotify'){
 const a=data.tracks||data
 if(!Array.isArray(a))throw Error()
 const titles=a.map(t=>({name:t.track||t.trackName||t.name,artist:t.artist||t.artistName||''})).filter(t=>typeof t.name==='string'&&typeof t.artist==='string')
 if(!titles.length)throw Error()
 waiting=titles;save();render('library');return
 }
 if(data.version!==1||!data.records)throw Error()
 for(const [k,r] of Object.entries(unified(data.records))){
 if(!/^(demo|[a-f0-9]{64})-(Easy|Normal|Hard|Expert)(-(Vocals|Main|Bass|Full))?$/.test(k))continue
 const next=records[k]||{}
 if(Number.isFinite(r.score)&&Number.isFinite(r.accuracy)&&r.score>=(next.score||0)){
   const retained=r.score===next.score?next.accuracy||0:0
   next.accuracy=Math.max(retained,0,Math.min(100,r.accuracy))
 }
 for(const f of ['score','stars','crowns','tries','hits','clears','shards','combo']){
 if(Number.isFinite(r[f]))next[f]=Math.max(next[f]||0,Math.min(({stars:3,crowns:3,accuracy:100})[f]||1e12,r[f]))
 }
 records[k]=next
 }
 apply({...data,records,id:cur.id,waiting});save();close();render();toast('Records merged. Reimport audio if needed.')
 }catch{toast('Choose a valid '+(mode==='spotify'?'YourLibrary':'BeatFlow scores')+' JSON file.');close()}
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return
 if(busy)return
 const a=b.dataset.a,s=songs[+b.dataset.n]
 if(levels.includes(a)){level=a;save();render();return}
 switch(a){
 case 'sample':{
   const face=(Number(b.dataset.face||0)+1)%5
   b.dataset.face=face
   b.querySelector('.artKey').style.backgroundPositionX=face*25+'%'
   b.querySelector('.faceCount').textContent=(face+1)+'/5'
   const el=b.querySelector('canvas'),g=el.getContext('2d'),start=performance.now()
   const still=matchMedia('(prefers-reduced-motion: reduce)').matches
   cancelAnimationFrame(el.animation)
   function paint(now){
     const p=still?.28:Math.max(0,(now-start)/720)
     g.clearRect(0,0,240,152)
     if(!modal.open||!el.isConnected||p>=1)return
     materialHit(g,+b.dataset.n,120,104,120,p)
     if(!still)el.animation=requestAnimationFrame(paint)
   }
   paint(start);break
 }
 case 'skins':collection();break
 case 'exitSkins':if(returnResults)show(returnResults);else close();break
 case 'equip':if(skins[b.dataset.n]?.cost<=balance()){equipped=+b.dataset.n;save();render();if(returnResults)show(returnResults);else{close();toast(skins[equipped].name+' equipped')}}break
 case 'timestamps':$('#timings').click();break
 case 'introSettings':introSettings();break
 case 'practice':practiceMenu();break
 case 'section':practiceMenu(lastSection);break
 case 'train':start({from:Math.max(0,+$('#from').value-2),speed:+$('#speed').value});break
 case 'repeat':start(training);break
 case 'ready':intro=false;save();start();break
 case 'home':case 'stats':case 'library':close();render(a);break
 case 'next':case 'prev':cur=songs[(songs.indexOf(cur)+(a==='next'?1:-1)+songs.length)%songs.length];save();render();break
 case 'track':cur=s;if(levels.includes(b.dataset.level))level=b.dataset.level;save();render('home');break
 case 'like':s.fav=!s.fav;if(s!==demo)put('songs',s.id,s).catch(()=>toast('Couldn’t save favorite'));else try{localStorage.setItem('bf-demo',String(s.fav))}catch{};list();break
 case 'fav':fav=!fav;library();break
 case 'settings':settings();break
 case 'files':case 'single':$('#'+a).click();break
 case 'spotify':case 'restore':mode=a;$('#restore').click();break
 case 'backup':backup();break
 case 'close':close();break
 case 'start':launch();break
 case 'pause':pause();break
 case 'resume':resume();break
 case 'quit':leave();break
 }
})
modal.oncancel=e=>{if(paused||busy)e.preventDefault()}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&game){clearTimeout(resumeTimer);paused=false;pause()}})
try{demo.fav=localStorage.getItem('bf-demo')==='true'}catch{}
boot()
if('serviceWorker' in navigator&&location.protocol.startsWith('http')){
 const sw=navigator.serviceWorker
 if(sw.controller)sw.addEventListener('controllerchange',()=>{
   if(!game&&!busy&&!processing&&!modal.open&&page==='home')location.reload()
   else toast('Update ready. Reopen BeatFlow after this session.')
 },{once:true})
 sw.register('./sw.js',{updateViaCache:'none'}).catch(()=>toast('Offline cache unavailable'))
}
