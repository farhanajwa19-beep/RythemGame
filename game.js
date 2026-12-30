// One shared atlas. Only the active key face is sampled per draw.
const atlas=typeof Image==='function'?new Image():null
if(atlas)atlas.src='./skins.webp'
// Assign art once per run. Exclude all three current lane faces and the
// last two notes (at most four distinct designs, even with long holds).
export function dealFaces(notes,random=Math.random){
  const faces=new Uint8Array(notes.length),lanes=[-1,-1,-1],uses=[0,0,0,0,0]
  for(let j=0;j<notes.length;j++){
    let pick=-1,min=Infinity,ties=0
    for(let k=0;k<5;k++){
      if(lanes.includes(k)||faces[j-2]===k||uses[k]>min)continue
      if(uses[k]<min){min=uses[k];ties=0}
      if(random()*++ties<1)pick=k
    }
    faces[j]=lanes[notes[j].l]=pick
    uses[pick]++
  }
  return faces
}
export function materialHit(g,id,x,y,u,p,gain=1,compact=false){
  const tau=2*Math.PI,fade=(1-p)*gain,e=1-(1-p)**3
  g.save();g.translate(x,y);g.scale(u,u);g.lineCap='round'
  g.globalCompositeOperation='source-over'
  g.globalAlpha=fade
  if(id===1){
    // A hollow crown opens up, with ballistic droplets and trailing ripples.
    for(let i=0;i<2;i++){
      const r=.12+e*(.62-i*.18)
      g.strokeStyle=i?'#adfffb':'#44daff';g.lineWidth=.023-i*.012
      g.beginPath();g.ellipse(0,.025*i,r,r*.22,0,0,tau);g.stroke()
    }
    const h=.48*Math.sin(Math.PI*Math.sqrt(p)),r=.15+.39*e
    g.beginPath();g.moveTo(-r,0)
    g.bezierCurveTo(-r*.43,-h*.14,-r*1.25,-h,-r*1.15,-h)
    g.quadraticCurveTo(-r*.65,-h*.2,-r*.4,-h*.67)
    g.quadraticCurveTo(0,h*.28,r*.36,-h*.88)
    g.quadraticCurveTo(r*.49,-h*.23,r*1.1,-h*.94)
    g.quadraticCurveTo(r*.69,-h*.19,r,0)
    g.fillStyle='#13bfffbc';g.fill();g.lineWidth=.018;g.strokeStyle='#ceffff';g.stroke()
    for(let i=0;i<(compact?5:10);i++){
      const a=i*2.4,dx=Math.cos(a)*(.19+.57*p),dy=-p*(1-p)*(1.65+Math.sin(a))-.04
      g.fillStyle=i%2?'#e6ffff':'#5ce7ff'
      g.beginPath();g.ellipse(dx,dy,.018,.04,dx*(1-2*p),0,tau);g.fill()
    }
  }else if(id===2){
    // Nested flames bend as the plume lifts.
    g.globalCompositeOperation='lighter'
    for(let i=-2;i<=2;i++){
      const a=i*.18,h=(.26+.45*Math.sin(Math.PI*(p**.6)))*(1-.21*Math.abs(i))
      const bend=.11*Math.sin(7*p+i)
      for(let k=0;k<2;k++){
        const w=(k?.075:.148)*(1-p),top=-h*(1-.42*k)
        g.fillStyle=k?'#ffce53':'#ff3913b0'
        g.beginPath();g.moveTo(a-w,0)
        g.bezierCurveTo(a-w*1.6,top*.55,a+bend,top*.45,a+bend*1.6,top)
        g.quadraticCurveTo(a+w*1.5,top*.42,a+w,0);g.fill()
      }
      g.fillStyle='#ffe789';g.fillRect(a*1.35+bend,-h-.22*p,.016,.046)
    }
  }else if(id===3){
    // Petals unfurl and drift back down on independent arcs.
    for(let i=0;i<(compact?6:10);i++){
      const a=i*2.4,b=.16+.55*e
      g.save();g.translate(Math.cos(a)*b+.12*Math.sin(p*5+i)*p,-(.42+.33*Math.sin(a))*e+.38*p*p)
      g.rotate(a+p*4);g.scale(.4+.6*Math.abs(Math.cos(a+p*4)),1)
      g.fillStyle=i%2?'#ff89d7':'#bc80ff';g.strokeStyle='#ffe4f6';g.lineWidth=.009
      g.beginPath();g.moveTo(0,.09);g.bezierCurveTo(-.15,-.07,-.016,-.14,0,-.08)
      g.bezierCurveTo(.08,-.16,.11,.01,0,.09);g.fill();g.stroke();g.restore()
    }
  }else if(id===4){
    g.globalCompositeOperation='lighter'
    for(let i=0;i<2;i++){
      g.strokeStyle=i?'#ffce68':'#8a77ff';g.lineWidth=.02
      g.beginPath();g.ellipse(0,0,.09+.68*e,.04+.18*e,(i?1:-1)*.42,0,tau);g.stroke()
    }
    for(let i=0;i<(compact?6:12);i++){
      g.rotate(compact?tau/6:tau/12)
      const r=(.14+e*.62)*(i%2?.55:1)
      g.fillStyle=i%2?'#65faff':'#ffe6ac';g.beginPath()
      g.moveTo(r*.38,0);g.lineTo(r,-.017);g.lineTo(r+.065,0);g.lineTo(r,.017);g.fill()
    }
  }
  g.restore()
}
// Read the cached 100 Hz envelopes once per run. Index by audio position so
// practice seeks, slower playback and skipped frames land on the same cue.
export function stageTrack(light){
  const n=(light?.length||0)>>2
  const track=()=>new Float32Array(n)
  const energy=track(),travel=track(),pulse=track(),lift=track(),drop=track()
  const sum=new Float64Array(n+1),bass=new Float64Array(n+1)
  const avg=(s,a,b)=>(s[Math.min(n,b)]-s[Math.max(0,a)])/Math.max(1,Math.min(n,b)-Math.max(0,a))
  let last=-100
  for(let i=0;i<n;i++){
    const j=i*4,low=light[j]/255,attack=light[j+3]/255
    sum[i+1]=sum[i]+.39*low+(.32*light[j+1]+.16*light[j+2])/255+.13*attack
    bass[i+1]=bass[i]+low
    const kick=low-avg(bass,i-14,Math.max(0,i-3))
    const onset=attack-(light[j-13]||0)/255
    pulse[i]=(pulse[i-1]||0)*.935
    if(i-last>=16&&(kick>.24||onset>.32)){
      pulse[i]=Math.min(1,Math.max(pulse[i],kick*1.5+Math.max(0,onset)*.68))
      last=i
    }
  }
  for(let i=0;i<n;i++)energy[i]=avg(sum,i-48,i+5)
  const sorted=energy.slice().sort(),floor=Math.max(.09,Math.min(.48,sorted[Math.floor(n*.15)]))
  const range=Math.max(.22,sorted[Math.floor(n*.92)]-floor)
  const clamp=x=>Math.max(0,Math.min(1,x))
  // A drop needs a sustained change after a break. Isolated kicks and
  // continuously loud sections can pulse but cannot retrigger the scene.
  for(let i=200;i<n-100;i++){
    const rise=avg(sum,i,i+105)-avg(sum,i-145,i)
    const weight=avg(bass,i,i+95)-avg(bass,i-145,i)
    if(rise<.09||weight<.1||rise+.45*weight<.21||avg(sum,i,i+105)<floor+.55*range)continue
    let peak=i,score=0
    for(let k=i;k<i+95;k++){
      const edge=avg(bass,k,k+12)-avg(bass,k-25,k)
      const s=edge+.6*pulse[k]+.5*(avg(sum,k,k+15)-avg(sum,k-30,k))
      if(s>score){peak=k;score=s}
    }
    if(score<.38||avg(sum,peak,peak+90)-avg(sum,peak-145,peak)<.085)continue
    for(let k=peak-160;k<peak;k++)lift[k]=((k-peak+160)/160)**2
    for(let k=peak;k<Math.min(n,peak+420);k++)drop[k]=1-(k-peak)/420
    i=peak+600
  }
  for(let i=0;i<n;i++){
    energy[i]=clamp((energy[i]-floor)/range)
    travel[i]=(travel[i-1]||0)+(.09+.87*energy[i]+.7*pulse[i]+1.35*drop[i]**3)*(1-.78*lift[i])*.01
  }
  return {energy,travel,pulse,lift,drop}
}

// All transport positions use seconds in the original (1x) recording.
export function play({canvas,ctx,buffer,notes,light,difficulty,skin,best=0,offset=0,onEnd,onProgress=()=>{},onPause,practice=false,from=0,speed=1}){
  const g=canvas.getContext('2d'), length=Math.min(buffer.duration,300)
  const speedScale=practice?Math.max(.5,Math.min(1,+speed||1)):1
  const begin=practice?Math.max(0,Math.min(+from||0,length-.1)):0
  if(begin){
    const remaining=notes.filter(n=>n.t>=begin)
    if(!remaining.length)throw Error("No tiles left. Start practice earlier.")
    notes=remaining
  }
  if(!notes.length) throw Error('No beats detected')
  const shift=offset/1000, windowSec=difficulty==='Easy' ? .195:difficulty==='Normal' ? .18:.15
  // A near-early tap in the right lane can score Good. Late misses stay strict.
  const earlySec=windowSec+.067
  const gaps=new Float32Array(notes.length).fill(Infinity)
  const last=[-1,-1,-1]
  notes.forEach(({t,l},i)=>{
    const j=last[l]
    if(j>=0){
      const gap=t-notes[j].t-notes[j].d
      gaps[j]=Math.min(gaps[j],gap);gaps[i]=Math.min(gaps[i],gap)
    }
    last[l]=i
  })
  const touch=matchMedia('(pointer: coarse)').matches
  const tint=skin?.tint||['#4aeaff','#ae95ff','#ff82c9'], dark=skin?.dark||['#0066d4','#7331d6','#d61c75']
  const material=skin?.id||0
  const faces=material?dealFaces(notes):null
  let charge=0,rush=0,shards=0,rushes=0,recordAt=-10,rushAt=-10
  const gold='#ffdb70'
  const abort=new AbortController(), bind=(el,n,f)=>el.addEventListener(n,f,{signal:abort.signal})
  const pressed=new Map(), done=new Uint8Array(notes.length)
  let visualClock,prevStamp,roadRound=-1
  let w,h,ratio,frame,timer,source,queued,start,position=0,round=0,first=0
  let score=0,hits=0,sum=0,earned=0,lastSave=-Infinity,paused=false,ended=false
  let recent=-2,lane=-1,label='',feedback='',flash=0,stars=0
  const counts=[0,0,0,0,0]
  let early=0,late=0,combo=0,bestCombo=0,detail='',cue=''
  const rate=(r=round)=>speedScale*(1+Math.min(r,5)*.1)
  // Keep source scheduling on the rendering clock. Grade and draw against
  // the heard signal. Smooth noisy hardware timestamp estimates, ignoring
  // unsupported and stale timestamps (including those after a suspension).
  let delay=Math.min(.4,(ctx.outputLatency||0)+(ctx.baseLatency||0)), checkAt=0
  function refreshLatency(){
    if(!ctx.getOutputTimestamp||ctx.currentTime<checkAt)return
    checkAt=ctx.currentTime+.35
    const point=ctx.getOutputTimestamp()
    if(!point?.contextTime||!point.performanceTime)return
    const age=(performance.now()-point.performanceTime)/1000
    const estimate=ctx.currentTime-point.contextTime-age
    if(age<-.01||age>.25||estimate<0||estimate>.4)return
    delay+=Math.max(-.008,Math.min(.008,(estimate-delay)*.3))
  }
  let floor=begin
  const time=()=>paused?position:Math.max(floor,(ctx.currentTime-start-delay)*rate())
  const judge=()=>paused?position-shift*rate():(ctx.currentTime-start-delay-shift)*rate()
  const finishAt=()=>start+length/rate()
  const snapshot=(reason='')=>({
    score,shards,rushes,combo:bestCombo,hits,accuracy:hits+counts[4]?Math.round(sum/(hits+counts[4])*10000)/100:0,stars,
    counts:counts.slice(),early,late,at:Math.max(0,Math.min(length,time())),
    crowns:Math.max(0,Math.min(round-1,3)),progress:Math.min(1,Math.max(0,time()/length)),reason
  })
  function resize(){
    ratio=Math.min(compact?1:1.25,devicePixelRatio||1)
    w=canvas.clientWidth;h=canvas.clientHeight
    canvas.width=w*ratio;canvas.height=h*ratio;g.setTransform(ratio,0,0,ratio,0,0)
  }
  function schedule(r,at,from=0){
    const src=ctx.createBufferSource(), gain=ctx.createGain(), speed=rate(r)
    src.buffer=buffer;src.playbackRate.value=speed
    const stop=at+(length-from)/speed
    src.connect(gain).connect(ctx.destination)
    gain.gain.setValueAtTime(1,Math.max(at,stop-(buffer.duration>300?1.4:.018)))
    gain.gain.linearRampToValueAtTime(0,stop)
    src.start(at,from);src.stop(stop)
    return src
  }
  function silence(){
    source?.stop();queued?.stop();source=queued=null
  }
  function stop(){
    ended=true;silence();cancelAnimationFrame(frame);clearTimeout(timer);abort.abort();pressed.clear()
  }
  function pause(){
    if(ended||paused)return
    position=Math.max(0,Math.min(length-.001,time()))
    paused=true;silence();cancelAnimationFrame(frame)
    // A system interruption cancels touch pointers. Grade interrupted holds by duration.
    for(const i of pressed.values()){
      if(notes[i.index].s)hit(i,3)
      else release(i)
    }
    pressed.clear()
    onProgress(snapshot())
  }
  function resume(){
    if(!paused||ended)return
    ctx.resume();paused=false;floor=position;start=ctx.currentTime-position/rate()
    source=schedule(round,ctx.currentTime,position);tick()
  }
  // A short pitch dive plus two filtered bursts of friction.
  function scratch(){
    const now=ctx.currentTime
    source?.playbackRate.setTargetAtTime(.01,now,.034);source?.stop(now+.15)
    const noise=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.31),ctx.sampleRate)
    const a=noise.getChannelData(0)
    for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1
    const needle=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), env=ctx.createGain()
    env.gain.setValueAtTime(0,now);filter.frequency.setValueAtTime(620,now)
    filter.type='bandpass';filter.Q.value=3;needle.buffer=noise
    for(const [t,f,v] of [[0,620,.03],[.04,3600,.56],[.14,500,.05],[.19,2700,.38],[.3,240,0]]){
      filter.frequency.linearRampToValueAtTime(f,now+t)
      env.gain.linearRampToValueAtTime(v,now+t)
    }
    needle.connect(filter).connect(env).connect(ctx.destination);needle.start()
  }
  function fail(reason,l,index=-1){
    if(ended||paused)return
    counts[4]++;combo=0
    lane=l;label='MISS';detail=reason;recent=ctx.currentTime;feedback='#ff4664'
    if(practice){
      if(index>=0)done[index]=1
      while(done[first])first++
      return
    }
    const result=snapshot(reason)
    onProgress(result)
    ended=true;cancelAnimationFrame(frame);queued?.stop();abort.abort()
    draw(judge(),true);scratch()
    timer=setTimeout(()=>{stop();onEnd(result)},475)
  }
  function release(ev){
    const n=notes[ev.index]
    const fraction=(judge()-n.t)/n.d
    const full=judge()>=n.t+n.d-Math.min(.095*rate(),n.d*.15)
    hit(ev,full?0:fraction>=.35?2:3)
  }
  function hit({index,delta},minimumGrade=0){
    done[index]=1
    const a=Math.abs(delta), grade=Math.max(minimumGrade,a<=.04?0:a<=.078?1:a<=.125?2:3)
    const points=[1,.95,.75,.5][grade]
    sum+=points;earned+=points;hits++;counts[grade]++
    combo++;bestCombo=Math.max(bestCombo,combo)
    if(delta<-.04)early++
    if(delta>.04)late++
    detail=minimumGrade?(notes[index].s?'INTERRUPTED':'SHORT HOLD'):a>.04?(delta<0?'EARLY ':'LATE ')+Math.round(1000*a)+' ms':combo%25===0?combo+' STREAK':''
    if(!practice){
      shards+=rush?2:1
      if(rush)rush--
      else if(grade<=1&&++charge===8){
        charge=0;rush=12;rushes++;rushAt=ctx.currentTime
      }
    }
    const previous=score
    score=roundBase+Math.round(earned*1e6/notes.length)
    if(!practice&&best&&previous<=best&&score>best)recordAt=ctx.currentTime
    recent=ctx.currentTime;lane=notes[index].l
    label=['PERFECT+','PERFECT','GREAT','GOOD'][grade]
    feedback=['#ffe59a','#fcfcff','#63ebff','#ceaaff'][grade]
    ignite(lane,grade,notes[index].s?'swipe':notes[index].d?'release':'tap')
    while(done[first])first++
  }
  let roundBase=0
  function down(id,l,y){
    if(ended||paused||pressed.has(id))return
    const now=judge()
    for(let j=first;j<notes.length;j++){
      const n=notes[j], delta=(now-n.t)/rate()
      if(delta < -earlySec)break
      if(done[j]||n.l!==l||delta>windowSec)continue
      for(const ev of pressed.values())if(ev.index===j)return fail('Wrong tap',l)
      const ev={index:j,delta,y}
      if(n.s||n.d){pressed.set(id,ev);ignite(l,1,'press')}
      else hit(ev)
      return
    }
    fail('Wrong tap',l)
  }
  function move(id,y){
    const ev=pressed.get(id)
    if(ev&&notes[ev.index].s&&ev.y-y>Math.min(32,h*.033)){
      pressed.delete(id);hit(ev)
    }
  }
  function up(id){
    const ev=pressed.get(id)
    if(!ev)return
    pressed.delete(id)
    const n=notes[ev.index]
    if(n.s)return fail('Swipe up',n.l,ev.index)
    release(ev)
  }
  canvas.style.touchAction='none'
  bind(canvas,'contextmenu',e=>e.preventDefault())
  bind(canvas,'pointerdown',e=>{
    if(e.button!==0)return
    e.preventDefault();canvas.setPointerCapture?.(e.pointerId)
    const x=e.clientX-canvas.getBoundingClientRect().left
    down(e.pointerId,x<w/3?0:x<2*w/3?1:2,e.clientY)
  })
  bind(canvas,'pointermove',e=>move(e.pointerId,e.clientY))
  bind(canvas,'pointerup',e=>{move(e.pointerId,e.clientY);up(e.pointerId)})
  bind(canvas,'pointercancel',e=>up(e.pointerId))
  bind(window,'keydown',e=>{
    if(e.code==='Escape'&&!e.repeat&&!paused&&!ended){
      e.preventDefault()
      if(onPause)onPause()
      else pause()
      return
    }
    const l=['KeyD','KeyF','KeyJ'].indexOf(e.code)
    if(l>=0&&!e.repeat){down(e.code,l,100);move(e.code,0)}
  })
  bind(window,'keyup',e=>up(e.code))
  // Audio clocks can update in blocks. Interpolate video between readings,
  // correcting drift slowly, but resync immediately across pauses and loops.
  function displayTime(stamp){
    const target=judge(), elapsed=(stamp-prevStamp)/1000
    prevStamp=stamp
    const estimate=visualClock+elapsed*rate()
    const drift=target-estimate
    visualClock=Number.isFinite(estimate)&&elapsed>0&&elapsed<.1&&Math.abs(drift)<.06
      ? estimate+drift*Math.min(.12,elapsed*5) : target
    return visualClock
  }
  let previousFrame=0,slowFrames=0,compact=false
  function tick(stamp){
    if(stamp&&previousFrame){
      const interval=stamp-previousFrame
      if(interval<100)slowFrames=Math.max(0,slowFrames+(interval>22?2:-1))
      if(slowFrames>18&&!compact){compact=true;resize()}
    }
    previousFrame=stamp||0
    if(ended||paused)return
    refreshLatency()
    const now=judge(), speed=rate()
    if(!practice&&!queued&&finishAt()-ctx.currentTime<.8)queued=schedule(round+1,Math.max(ctx.currentTime,finishAt()))
    for(const [id,ev] of pressed){
      const n=notes[ev.index]
      if(n.s){
        if(now>n.t+.24*speed){
          pressed.delete(id);fail('Swipe up',n.l,ev.index)
          if(ended)return
        }
      }else if(now>=n.t+n.d){pressed.delete(id);hit(ev)}
    }
    for(let j=first;j<notes.length&&notes[j].t<now-windowSec*speed;j++){
      if(done[j])continue
      let active=false
      for(const ev of pressed.values())if(ev.index===j)active=true
      if(!active){
        fail('Missed tile',notes[j].l,j)
        if(ended)return
      }
    }
    if(practice&&time()>=length&&first===notes.length){
      const result=snapshot('Practice complete')
      stop();onEnd(result);return
    }
    if(!round&&!practice)stars=Math.max(stars,Math.min(2,Math.floor(time()/length*3)))
    if(time()>=length&&first===notes.length){
      stars=3;floor=0;start=finishAt();round++;source=queued;queued=null
      done.fill(0);first=0;roundBase=score;earned=0;flash=ctx.currentTime;lastSave=-Infinity
    }
    if(ctx.currentTime-lastSave>=.5){
      lastSave=ctx.currentTime;onProgress(snapshot())
    }
    draw(displayTime(stamp),false)
    frame=requestAnimationFrame(tick)
  }
  const X=(i,z)=>w/2+(i-1.5)*w/3*(.235+.765*z)
  const Y=z=>h*(.273+.539*z)
  function quad(a,b,c,d,color){
    g.fillStyle=color;g.beginPath();g.moveTo(X(a,c),Y(c));g.lineTo(X(b,c),Y(c))
    g.lineTo(X(b,d),Y(d));g.lineTo(X(a,d),Y(d));g.closePath();g.fill()
  }
  // The note edges follow the same vanishing point as the lane rails.
  function tile(l,z,depth,inset,drop,fill,stroke){
    const back=z-depth,front=z+depth
    const a=l+inset,b=l+1-inset
    const x0=X(a,back),x1=X(b,back),x2=X(b,front),x3=X(a,front)
    const y0=Y(back)+drop,y1=Y(front)+drop,r=.105,dy=(y1-y0)*r
    g.beginPath();g.moveTo(x0+(x3-x0)*r,y0+dy)
    g.quadraticCurveTo(x0,y0,x0+(x1-x0)*r,y0)
    g.lineTo(x1+(x0-x1)*r,y0)
    g.quadraticCurveTo(x1,y0,x1+(x2-x1)*r,y0+dy)
    g.lineTo(x2+(x1-x2)*r,y1-dy)
    g.quadraticCurveTo(x2,y1,x2+(x3-x2)*r,y1)
    g.lineTo(x3+(x2-x3)*r,y1)
    g.quadraticCurveTo(x3,y1,x3+(x0-x3)*r,y1-dy)
    g.closePath();g.fillStyle=fill;g.fill()
    if(stroke){g.strokeStyle=stroke;g.lineWidth=1.4;g.stroke()}
  }
  function text(str,x,y,size,color,align='center'){
    g.textAlign=align;g.font='800 '+size+'px system-ui,sans-serif';g.fillStyle=color;g.fillText(str,x,y)
  }
  // Fixed-size pool. Simultaneous chords and fast repeats keep separate tails.
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  const blooms=Array.from({length:8},()=>({at:-10}))
  let nextBloom=0, streakAt=-10, streakCount=0
  function ignite(l,grade,kind){
    const b=blooms[nextBloom++%blooms.length]
    b.at=ctx.currentTime;b.l=l;b.grade=grade;b.kind=kind
    b.gain=kind==='press'?.52:[1,.87,.68,.5][grade]
    if(kind!=='press'&&combo&&(combo%10===0||combo===25)){
      streakAt=b.at;streakCount=combo
    }
  }
  // Reuse small, soft sprites instead of rasterizing gradients on every hit.
  const glows=new Map()
  function glowFill(c,color,r){
    const glow=c.createRadialGradient(r,r,0,r,r,r)
    glow.addColorStop(0,'#ffffff');glow.addColorStop(.13,color)
    glow.addColorStop(.4,color+'85');glow.addColorStop(1,color+'00')
    c.fillStyle=glow;c.fillRect(0,0,r*2,r*2)
  }
  function flare(x,y,rx,ry,color,alpha){
    if(alpha<.01)return
    let img=glows.get(color)
    if(!img&&globalThis.document?.createElement){
      img=document.createElement('canvas');img.width=img.height=96
      glowFill(img.getContext('2d'),color,48);glows.set(color,img)
    }
    const prev=g.globalAlpha
    g.globalAlpha=Math.min(1,alpha)
    if(img)g.drawImage(img,x-rx,y-ry,rx*2,ry*2)
    else {g.save();g.translate(x-rx,y-ry);g.scale(rx,ry);glowFill(g,color,1);g.restore()}
    g.globalAlpha=prev
  }
  function glint(x,y,r,color){
    g.fillStyle=color;g.beginPath();g.moveTo(x-r,y)
    g.quadraticCurveTo(x,y,x,y-r*1.45);g.quadraticCurveTo(x,y,x+r,y)
    g.quadraticCurveTo(x,y,x,y+r*1.45);g.quadraticCurveTo(x,y,x-r,y);g.fill()
  }
  function impacts(line,ui){
    const clock=ctx.currentTime, unit=w/3
    g.save();g.globalCompositeOperation='lighter';g.lineCap='round'
    for(const ev of pressed.values()){
      const n=notes[ev.index],l=n.l
      if(!n.d)continue
      const x=X(l+.5,1), pulse=reduced?1:.88+.12*Math.sin(clock*17)
      flare(x,line,unit*.74,unit*.25,tint[l],pulse*.75)
      if(reduced)continue
      g.strokeStyle=tint[l];g.lineWidth=2*ui
      for(let k=0;k<2;k++){
        const a=clock*6+k*Math.PI
        g.beginPath();g.ellipse(x,line,.53*unit,.17*unit,0,a,a+2.1);g.stroke()
        glint(x+Math.cos(a+2.1)*unit*.53,line+Math.sin(a+2.1)*unit*.17,5*ui,'#ffffff')
      }
    }
    for(const b of blooms){
      const p=(clock-b.at)/(reduced?.16:material?(b.kind==='release'?.65:.49):b.kind==='release'?.54:.39)
      if(p<0||p>=1)continue
      const x=X(b.l+.5,1), color=tint[b.l], ease=1-(1-p)**3
      const opacity=(1-p)**2*b.gain
      flare(x,line,unit*(.56+.39*ease),unit*.28,color,opacity*.88)
      if(reduced)continue
      flare(x,line,unit*1.18,unit*.046,color,opacity)
      if(material){
        materialHit(g,material,x,line,unit*(b.kind==='press'?.62:b.kind==='release'?1.13:1),p,b.gain,compact)
        continue
      }
      const radius=unit*(.13+ease*(b.kind==='release'?.78:.56))
      g.globalAlpha=opacity;g.lineWidth=(1+2*(1-p))*ui
      g.strokeStyle=b.grade===0?'#ffe8ad':color
      g.beginPath();g.ellipse(x,line,radius,radius*.36,0,0,Math.PI*2);g.stroke()
      if(b.kind==='press')continue
      // Tapered comet trails, spreading sideways so the next note stays visible.
      const count=compact?3:b.grade===0?7:4
      for(let j=0;j<count;j++){
        const a=(j/(count-1)-.5)*2.78
        const dx=Math.sin(a)*unit*(.58+.20*Math.cos(j*7))
        const dy=-Math.cos(a)*unit*(b.kind==='swipe'?1.12:.44+.22*Math.sin(j*4))
        const px=x+dx*ease,py=line+dy*ease+unit*.21*p*p
        const tail=Math.max(0,ease-.24*(1-p))
        g.globalAlpha=b.gain*(1-p)
        g.fillStyle=j%2?color:'#fff2c4'
        g.beginPath();g.moveTo(x+dx*tail,line+dy*tail+unit*.21*p*p)
        g.lineTo(px-1.2*ui,py);g.lineTo(px+1.2*ui,py);g.fill()
        glint(px,py,(j%2?2.7:4.2)*ui*(1-p),'#fff')
      }
      g.globalAlpha=opacity
      glint(x,line,unit*.13*(1-p),'#fff')
    }
    const age=clock-streakAt
    if(age<.78&&combo&&!reduced){
      const z=1-Math.min(1,age/.72)**.8
      g.globalAlpha=Math.sin(Math.PI*age/.78)*.85
      for(const i of [0,3]){
        quad(i-.02,i+.02,z,Math.min(1,z+.21),'#ffdd90')
        glint(X(i,z),Y(z),8*ui,'#fff3b2')
      }
    }
    g.restore()
  }
  // The stage uses the heard song position, independent of input calibration.
  const palette=[
    ['#36e6ff','#e65cff','#aadfff','#f6aaff'],
    ['#38ffce','#579aff','#9effdc','#68ccff'],
    ['#ff8c49','#ff4d9b','#ffe499','#ffaddb'],
    ['#ffe750','#ff795e','#fff8ae','#ffb670']
  ]
  const track=stageTrack(light)
  const tones=[
    ['#16babb','#327aff','#b0fff5','#75cbff'],
    ['#21edff','#ff459c','#ffe5b8','#ff99ed'],
    ['#ae42ff','#702aff','#ff82fa','#efacff']
  ]
  const build=['#ff7326','#ff3967','#ffefac','#ffba66']
  const spectrum=Array.from({length:17},(_,i)=>{
    const k=i<8?0:1,f=i/8-k
    return tones[k].map((c,j)=>'#'+[1,3,5].map(p=>{
      const channel=v=>parseInt(v.slice(p,p+2),16)
      return Math.round(channel(c)*(1-f)+channel(tones[k+1][j])*f).toString(16).padStart(2,'0')
    }).join(''))
  })
  let colors=spectrum[0],flow=0,drive=0,drop=0,lift=0
  const dust=Array.from({length:68},(_,i)=>{
    const angle=i*2.399963
    return {x:Math.cos(angle),y:Math.sin(angle),z:(i*.618034)%1,velocity:.1+.04*(i%5)}
  })
  let bassLight=0,voiceLight=0,airLight=0,attackLight=0
  function envelope(t,k){
    if(!light||t<0)return 0
    const f=t*100,a=Math.floor(f),i=4*a+k
    return ((light[i]||0)*(1-f+a)+(light[i+4]||0)*(f-a))/255
  }
  function sky(ui){
    const t=time(), x=w*.5,y=Y(0), size=Math.min(w,h*.54)
    if(reduced)return
    const f=Math.max(0,Math.min(track.travel.length-1,t*100)),i=Math.floor(f)
    const energy=track.energy[i]||0
    lift=track.lift[i]||0;drop=track.drop[i]||0
    drive=track.pulse[i]||0
    flow=(track.travel[i]||0)*(1-f+i)+(track.travel[i+1]||track.travel[i]||0)*(f-i)
    colors=lift>.24?build:spectrum[Math.round(16*Math.max(energy,Math.min(1,drop*1.48)))]
    bassLight=envelope(t,0);voiceLight=envelope(t,1)
    airLight=envelope(t,2);attackLight=envelope(t,3)
    const low=bassLight,mid=voiceLight,high=airLight,beat=Math.max(drive,attackLight*.55)
    const power=.36*low+.24*mid+.22*beat+.18*high
    const r=Math.min(size*(.067+.024*low+.041*drive+.022*drop-.025*lift),h*.068)
    g.fillStyle=colors[0];g.globalAlpha=.06+.14*energy+.19*drop+.09*lift
    g.fillRect(0,0,w,h);g.globalAlpha=1
    g.save()
    g.globalCompositeOperation='lighter'
    g.lineCap='round'
    // Two sheets of stage light, each made of three curling filaments.
    for(let side=0;side<2;side++){
      const sign=side?1:-1, color=colors[side]
      const sx=x+sign*w*.42, sy=y+h*(.23-.14*mid+.045*Math.sin(flow*.73+side))
      flare(sx,sy,w*(.31+.24*beat),h*.44,color,.11+.35*mid+.21*drive+.23*drop)
      for(let i=0;i<3;i++){
        if(compact&&i>0)break
        const wave=Math.sin(flow*(.9+i*.16)+i+side)
        const endY=y+h*(.1+.14*wave-.07*mid+i*.067)
        const cx=x+sign*w*(.28+.04*wave)
        g.beginPath();g.moveTo(x,y)
        g.bezierCurveTo(cx,y-h*(.015+.12*mid),cx,y+h*(.26+.09*wave),x+sign*w*.6,endY)
        g.strokeStyle=color;if(!compact){g.lineWidth=(20+16*low)*ui;g.globalAlpha=.02+.08*mid;g.stroke()}
        g.lineWidth=(1.1+1.9*high)*ui;g.globalAlpha=.08+.6*mid;g.stroke()
      }
      // A delayed slice of the song spectrum rises alongside each rail.
      for(let i=0;i<24;i+=compact?4:2){
        const z=.032+i*.024, edge=X(side?3:0,z)+sign*w*.022
        const sample=envelope(t-i*.016,(i+side)%3)
        const len=size*(.008+(.055+.1*z)*sample+.046*drive)
        g.strokeStyle=i%4?color:colors[side+2]
        g.globalAlpha=.35+.46*sample
        g.lineWidth=(1.7+z*3.4)*ui
        g.beginPath();g.moveTo(edge,Y(z));g.lineTo(edge+sign*len,Y(z)-len*.48);g.stroke()
      }
    }
    // Stars stream out of the vanishing point. Their paths never jump on hits.
    for(let i=0;i<dust.length;i+=compact?2:1){
      const d=dust[i],u=(d.z+flow*d.velocity)%1,z=u*u
      const a=d.x*w*.76,b=d.y*h*.68
      if(b>0 && Math.abs(a*z)<w*(.12+.7*b*z/h))continue
      const headX=x+a*z,headY=y+b*z
      if(headY<h*.14||headY>h*.81)continue
      const tail=z*(.018+power*.12+drop**4*.56+drive*.19)
      g.globalAlpha=u*(.14+.71*high+.15*drop)
      g.strokeStyle=colors[i%4];g.lineWidth=ui*(.55+u*1.6)
      g.beginPath();g.moveTo(headX,headY);g.lineTo(headX-a*tail,headY-b*tail);g.stroke()
      if(i%7===0)glint(headX,headY,(1.4+high*3)*ui,'#ffffff')
    }
    // Pulsing solar disc, orbital arcs and waves on musical impacts.
    flare(x,y,r*3.6,r*2.1,colors[1],.40+.29*low)
    g.globalAlpha=.8
    const sun=g.createLinearGradient(0,y-r,0,y)
    sun.addColorStop(0,'#fff7d5');sun.addColorStop(.38,colors[2]);sun.addColorStop(1,colors[1])
    g.fillStyle=sun;g.beginPath();g.arc(x,y,r,Math.PI,Math.PI*2);g.fill()
    for(let i=0;i<3;i++){
      const rad=r+size*(.015+.025*i+.01*mid)
      g.strokeStyle=colors[i];g.lineWidth=ui*(i?1.25:2.3)
      g.globalAlpha=.54+.35*power
      g.beginPath();g.arc(x,y,rad,Math.PI+.05,Math.PI*2-.05);g.stroke()
      const a=Math.PI*(1.5+.47*Math.sin(flow*(.63+i*.12)+i*2.1))
      glint(x+rad*Math.cos(a),y+rad*Math.sin(a),ui*(2.5+3*high),'#ffffff')
    }
    // Nested waves launch from the horizon and sweep past the shoulders.
    if(drop>.65){
      for(let k=0;k<3;k++){
        const p=((1-drop)*4.2-k*.13)/.89
        if(p<0||p>=1)continue
        g.globalAlpha=(1-p)**2*.88;g.strokeStyle=colors[2-k]
        g.lineWidth=(2+8*p)*ui
        g.beginPath();g.ellipse(x,y,r+w*p,r+h*.72*p,0,0,Math.PI*2);g.stroke()
      }
    }
    flare(x,y,w*.51,ui*(8+10*beat),colors[2],.72)
    g.restore()
  }
  function litRoad(ui){
    if(reduced)return
    g.save();g.globalCompositeOperation='lighter'
    for(let side=0;side<2;side++){
      const i=side*3,color=colors[side]
      g.globalAlpha=.09+.21*bassLight+.32*drive+.34*drop
      quad(i-.065,i+.065,0,1.32,color)
      g.globalAlpha=.36+.42*drive+.2*drop
      quad(i-.012,i+.012,0,1.32,color)
    }
    if(drive>.04){
      const z=(1-drive)**2
      g.globalAlpha=.22*drive
      quad(0,3,z,z+.014,colors[2])
    }
    // Energy travels back toward the horizon from the lane that was hit.
    for(const b of blooms){
      const p=(ctx.currentTime-b.at)/.53
      if(p<0||p>1)continue
      const z=(1-p)**2, c=b.l+.5
      g.globalAlpha=b.gain*(1-p)*.22
      quad(b.l+.04,b.l+.96,z,Math.min(1,z+.21),tint[b.l])
      for(let sign=-1;sign<=1;sign+=2){
        const i=c+sign*.45
        g.globalAlpha=b.gain*(1-p)*.75
        quad(i-.012,i+.012,z,Math.min(1,z+.15),tint[b.l])
      }
    }
    g.restore()
  }
  function draw(now,failed){
    const age=ctx.currentTime-recent, ui=Math.min(w/390,h/780,1.4)
    const line=Y(1), zoom=Math.min(w,h*.52)
    g.clearRect(0,0,w,h)
    if(roadRound!==round){
      roadRound=round
      canvas.style.background='radial-gradient(ellipse at 50% 20%, '+(round%2?'#dd258153':'#388bf74d')+', #5327b62c 13%, transparent 56%),rgba(4,5,23,.47)'
    }
    sky(ui)
    quad(0,3,0,1.34,'#060b23e8')
    quad(1,2,0,1.34,'#8378ff12')
    for(let i=0;i<4;i++){
      const side=i===0||i===3, color=colors[i<2?0:1]
      if(side){
        quad(i-.085,i+.085,0,1.34,color+'18')
        quad(i-.028,i+.028,0,1.34,color+'54')
      }
      quad(i-.006,i+.006,0,1.34,side?color:'#b7c7ff66')
    }
    litRoad(ui)
    // Strips along the shoulders reinforce depth without accelerating notes.
    const railPhase=(flow/.37)%1
    for(let i=0;i<5;i++){
      const z=(i+railPhase)/4
      quad(-.105,-.08,z,z+.063,'#6deaffab')
      quad(3.08,3.105,z,z+.063,'#c19affab')
    }
    const span=difficulty==="Expert"?1.28:difficulty==="Hard"?1.36:1.48, project=t=>Math.max(0,1-(t-now)/span)
    const phase=((now/span*6)%1+1)%1
    for(let i=0;i<8;i++){
      const z=(i+phase)/6
      quad(0,3,z,z+.002,'#ac97ff24')
    }
    for(let i=0;i<3;i++){
      const active=failed&&i===lane
      quad(i+.02,i+.98,.954,1.05,active?'#ff2655':age<.16&&i===lane?feedback:'#c7c5ff38')
      quad(i+.035,i+.965,.966,1.038,'#120833be')
      if(age<.23&&i===lane)quad(i+.02,i+.98,.63,.954,feedback+'1f')
    }
    if(rush){
      const ageRush=ctx.currentTime-rushAt
      if(!reduced&&ageRush<.7){
        const z=(1-ageRush/.7)**2
        for(let side=0;side<=3;side+=3){
          glint(X(side,z),Y(z),ui*(8+10*z),gold)
          quad(side-.029,side+.029,z,z+.12,'#fffacc')
        }
      }
      for(let i=0;i<4;i++)quad(i-.01,i+.01,.56,1.06,'#ffc94da6')
      flare(w/2,line,w*.85,ui*(reduced?21:20+12*drive),gold,.53)
    }
    g.fillStyle=rush?'#ffb73999':'#76eaff33';g.fillRect(0,line-5,w,10)
    g.fillStyle='#e8ffff';g.fillRect(0,line-1,w,2)
    let end=first
    while(end<notes.length&&notes[end].t<=now+span)end++
    for(let j=end-1;j>=first;j--){
      if(done[j])continue
      const {l,t,d,s}=notes[j]
      const z=d?Math.min(1,project(t)):project(t)
      const x=X(l+.5,z), y=Y(z), width=w*.312*(.235+.765*z)
      // Leave a visible gap between notes in a fast same-lane run.
      const height=Math.min(zoom*.304*(.24+.76*z),gaps[j]*h*.539/span*.86)
      g.globalAlpha=Math.min(1,z*9)
      if(d){
        const top=project(t+d)
        quad(l+.19,l+.81,top,z,tint[l]+'bb')
        quad(l+.24,l+.76,top,z,dark[l]+'ce')
        quad(l+.44,l+.56,top,z,'#ffffffce')
        quad(l+.19,l+.81,top,Math.min(top+.012,z),'#fff')
      }
      const depth=height/(2*h*.539), bevel=height*.061
      // Polished keycap and a trailing reflection near the strike line.
      if(z>.52&&!reduced&&!compact){
        const trail=g.createLinearGradient(0,Y(z-.19),0,y)
        trail.addColorStop(0,tint[l]+'00');trail.addColorStop(1,tint[l]+'65')
        quad(l+.1,l+.9,z-.19,z,trail)
      }
      tile(l,z,depth,.028,bevel*1.7,'#03051abb')
      tile(l,z,depth,.028,bevel,dark[l])
      if(material&&atlas?.naturalWidth&&atlas.complete){
        const column=(faces[j]+round)%5,side=atlas.naturalWidth/5
        const edge=width+w*.26*depth
        tile(l,z,depth,.028,0,dark[l])
        g.save();g.clip()
        g.drawImage(atlas,column*side+2,(material-1)*side+2,side-4,side-4,x-edge/2,y-height/2,edge,height)
        if(!compact&&!reduced&&z>.42){
          const f=(flow*.54+l*.25)%1
          g.fillStyle='#ffffff20'
          g.fillRect(x-edge*.5,y+height*(.5-f),edge,height*.045)
        }
        g.restore();g.strokeStyle=rush?gold:tint[l];g.lineWidth=rush?2.8:1.8;g.stroke()
      }else{
      const fill=g.createLinearGradient(0,y-height/2,0,y+height/2)
      fill.addColorStop(0,tint[l]);fill.addColorStop(.58,dark[l]);fill.addColorStop(1,tint[l])
      tile(l,z,depth,.028,0,fill,rush?gold:'#ffffffce')
      }
      if(rush){
        quad(l+.07,l+.93,z+depth*.72,z+depth*.88,gold)
        if(z>.5&&!reduced)glint(x,y+height*.39,ui*(4+drive*3),'#fffbe3')
      }
      tile(l,z,depth*.86,.095,0,'#111b531f','#ffffff47')
      quad(l+.14,l+.86,z-depth*.87,z-depth*.82,'#ffffffad')
      if(material){
        g.fillStyle='#060d30a6'
        g.beginPath();g.ellipse(x,y,width*(d?.36:.24),height*(d||s?.26:.17),0,0,Math.PI*2);g.fill()
      }
      if(d){
        const remaining=Math.max(0,Math.min(1,(t+d-now)/d))
        text(now<t?'HOLD':Math.ceil(remaining*100)+'%',x,y+height*.065,Math.min(height*.18,width*.24),'#fff')
        g.fillStyle='#0c164eaa';g.fillRect(x-width*.29,y+height*.16,width*.58,height*.062)
        g.fillStyle='#fff';g.fillRect(x-width*.29,y+height*.16,width*.58*remaining,height*.062)
      }else if(s)text('↑',x,y+height*.17,height*.52,'#fff')
      else {
        const glyph=Math.min(height,width)
        g.lineCap='round'
        g.beginPath();g.moveTo(x-glyph*.175,y-glyph*.035)
        g.lineTo(x,y+glyph*.04);g.lineTo(x+glyph*.175,y-glyph*.035)
        g.strokeStyle='#fff';g.lineWidth=Math.max(1.2,glyph*.043);g.stroke()
        if(!reduced&&z>.5){
          const a=z-depth+.02+depth*1.65*((1-z)*2)
          quad(l+.1,l+.9,a,a+.008,'#ffffff55')
        }
      }
    }
    g.globalAlpha=1
    if(!failed)impacts(line,ui)
    const punch=reduced?0:Math.sin(Math.min(1,age/.16)*Math.PI)
    if(age<.36){
      g.globalAlpha=failed?1:Math.min(1,(.36-age)*9)
      text(label,w/2,h*.906,(21+3*punch)*ui,feedback)
      if(detail)text(detail,w/2,h*.935,12*ui,'#fff')
      g.globalAlpha=1
    }
    text(score.toLocaleString('en'),w/2,h*.085,(34+1.8*punch)*ui,'white')
    text(difficulty.toUpperCase(),w*.05,h*.065,12*ui,'#97edff','left')
    text(rate().toFixed(practice?2:1)+'×',w*.05,h*.092,15*ui,'white','left')
    text(practice?'PRACTICE':round?'ENCORE '+round+'   ·   '+ Math.min(3,round-1)+' / 3 CROWNS':'★'.repeat(stars)+'☆'.repeat(3-stars),w/2,h*.123,15*ui,'#ffe083')
    g.fillStyle='#ffffff35';g.fillRect(.06*w,.153*h,w*.88,4)
    g.fillStyle='#68ebff';g.fillRect(.06*w,.153*h,w*.88*Math.max(0,Math.min(1,time()/length)),4)
    const streak=ctx.currentTime-streakAt<.78&&combo>=streakCount
    if(!failed&&combo>=10&&(!round||ctx.currentTime-flash>=1)){
      const tier=combo>=50?3:combo>=25?2:1
      const c=palette[tier][2]
      for(const sign of [-1,1]){
        const extent=ui*(28+20*attackLight+18*punch)
        g.strokeStyle=c;g.lineWidth=2*ui;g.beginPath()
        g.moveTo(w/2+sign*59*ui,h*.179)
        g.lineTo(w/2+sign*(59*ui+extent),h*.179);g.stroke()
      }
    }
    if(!reduced&&ctx.currentTime-rushAt<.92&&!failed&&(!round||ctx.currentTime-flash>=1)){
      text('GOLD RUSH  ×2',w/2,h*.184,18*ui,gold)
    }else if(combo&&(!round||ctx.currentTime-flash>=1))
      text(combo+' COMBO',w/2,h*.184,(streak?19:15+punch*2)*ui,streak?'#ffdf96':'#b8f9ff')
    if(!practice){
      const c=rush?gold:'#81f7ff',slots=rush?12:8
      // Keep the meter below the judgement text and clear of falling notes.
      const caption=rush?'GOLD RUSH  ×2   ·   '+rush+' LEFT':ctx.currentTime-recordAt<1.4?'NEW BEST!':charge+' / 8 PERFECT   ·   ◆ '+shards
      text(caption,w/2,h*.965,12*ui,c)
      for(let i=0;i<slots;i++){
        g.fillStyle=i<(rush||charge)?c:'#ffffff38'
        g.fillRect(w*.32+i*w*.36/slots,h*.974,w*.36/slots-2,3*ui)
      }
      if(best&&score<=best)text('BEST  '+best.toLocaleString('en'),w*.05,h*.127,10*ui,'#ffdf96','left')
    }
    if(!touch){
      for(let i=0;i<3;i++)text(['D','F','J'][i],X(i+.5,1),h*.864,17*ui,tint[i])
    }
    if(!failed&&age>.31&&!hits&&!counts[4]){
      cue=touch?'TAP AT THE LINE':'D   F   J    ·    HIT AT THE LINE'
      text(cue,w/2,h*.919,15*ui,'#edf9ff')
    }
    if(round&&ctx.currentTime-flash<1)text('ENCORE  ×'+rate().toFixed(1),w/2,h*.194,18*ui,'white')
  }
  bind(window,'resize',resize);resize()
  // Let the first word reach the line even when the singer enters at 0:00.
  const lead=notes[0].word?Math.max(0,1.2-(notes[0].t-begin)/rate()):0
  start=ctx.currentTime+lead-begin/rate();source=schedule(0,ctx.currentTime+lead,begin);tick()
  return {stop,pause,resume}
}
