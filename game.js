// All transport positions use seconds in the original (1x) recording.
export function play({canvas,ctx,buffer,notes,light,difficulty,offset=0,onEnd,onProgress=()=>{},onPause,practice=false,from=0,speed=1}){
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
  const tint=['#4aeaff','#ae95ff','#ff82c9'], dark=['#0066d4','#7331d6','#d61c75']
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
    score,combo:bestCombo,hits,accuracy:hits+counts[4]?Math.round(sum/(hits+counts[4])*10000)/100:0,stars,
    counts:counts.slice(),early,late,at:Math.max(0,Math.min(length,time())),
    crowns:Math.max(0,Math.min(round-1,3)),progress:Math.min(1,Math.max(0,time()/length)),reason
  })
  function resize(){
    ratio=Math.min(1.25,devicePixelRatio||1)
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
    score=roundBase+Math.round(earned*1e6/notes.length)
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
      if(slowFrames>18)compact=true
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
    const pts=[[X(a,back),Y(back)+drop],[X(b,back),Y(back)+drop],
      [X(b,front),Y(front)+drop],[X(a,front),Y(front)+drop]]
    const r=.105
    g.beginPath()
    for(let i=0;i<4;i++){
      const [x,y]=pts[i],prev=pts[(i+3)%4],next=pts[(i+1)%4]
      const px=x+(prev[0]-x)*r,py=y+(prev[1]-y)*r
      if(i)g.lineTo(px,py);else g.moveTo(px,py)
      g.quadraticCurveTo(x,y,x+(next[0]-x)*r,y+(next[1]-y)*r)
    }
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
  function flare(x,y,rx,ry,color,alpha){
    g.save();g.translate(x,y);g.scale(rx,ry)
    const glow=g.createRadialGradient(0,0,0,0,0,1)
    glow.addColorStop(0,'#ffffff');glow.addColorStop(.13,color)
    glow.addColorStop(.4,color+'85');glow.addColorStop(1,color+'00')
    g.fillStyle=glow;g.globalAlpha=alpha;g.fillRect(-1,-1,2,2);g.restore()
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
      const p=(clock-b.at)/(reduced?.16:b.kind==='release'?.54:.39)
      if(p<0||p>=1)continue
      const x=X(b.l+.5,1), color=tint[b.l], ease=1-(1-p)**3
      const opacity=(1-p)**2*b.gain
      flare(x,line,unit*(.56+.39*ease),unit*.28,color,opacity*.88)
      if(reduced)continue
      flare(x,line,unit*1.18,unit*.046,color,opacity)
      const radius=unit*(.13+ease*(b.kind==='release'?.78:.56))
      g.globalAlpha=opacity;g.lineWidth=(1+2*(1-p))*ui
      g.strokeStyle=b.grade===0?'#ffe8ad':color
      g.beginPath();g.ellipse(x,line,radius,radius*.36,0,0,Math.PI*2);g.stroke()
      if(b.kind==='press')continue
      // Tapered comet trails, spreading sideways so the next note stays visible.
      const count=b.grade===0?7:4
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
    const tier=combo>=50?3:combo>=25?2:combo>=10?1:0
    const colors=palette[tier], age=ctx.currentTime-recent
    const hit=hits&&combo?Math.max(0,1-age/.48)**2:0
    const surge=combo?Math.max(0,1-(ctx.currentTime-streakAt)/1.05):0
    bassLight=envelope(t,0);voiceLight=envelope(t,1)
    airLight=envelope(t,2);attackLight=envelope(t,3)
    if(reduced)return
    const low=bassLight,mid=voiceLight,high=airLight,beat=attackLight
    const power=.36*low+.24*mid+.22*beat+.18*high
    const r=Math.min(size*(.086+.021*low+.013*beat+.018*hit),h*.064)
    g.save()
    g.globalCompositeOperation='lighter'
    g.lineCap='round'
    // Two sheets of stage light, each made of three curling filaments.
    for(let side=0;side<2;side++){
      const sign=side?1:-1, color=colors[side]
      const sx=x+sign*w*.42, sy=y+h*(.13+.05*Math.sin(t*.73+side))
      flare(sx,sy,w*.39,h*.34,color,.19+.31*mid+.14*hit)
      for(let i=0;i<3;i++){
        if(compact&&i===1)continue
        const wave=Math.sin(t*(.9+i*.16)+i+side)
        const endY=y+h*(.1+.14*wave-.07*mid+i*.067)
        const cx=x+sign*w*(.28+.04*wave)
        g.beginPath();g.moveTo(x,y)
        g.bezierCurveTo(cx,y-h*(.015+.12*mid),cx,y+h*(.26+.09*wave),x+sign*w*.6,endY)
        g.strokeStyle=color;g.lineWidth=(20+16*low)*ui;g.globalAlpha=.045+.04*mid;g.stroke()
        g.lineWidth=(1.1+1.9*high)*ui;g.globalAlpha=.27+.36*mid;g.stroke()
      }
      // A delayed slice of the song spectrum rises alongside each rail.
      for(let i=0;i<26;i+=compact?2:1){
        const z=.032+i*.024, edge=X(side?3:0,z)+sign*w*.022
        const sample=envelope(t-i*.016,(i+side)%3)
        const len=size*(.008+(.055+.1*z)*sample+.034*hit)
        g.strokeStyle=i%4?color:colors[side+2]
        g.globalAlpha=.35+.46*sample
        g.lineWidth=(1.7+z*3.4)*ui
        g.beginPath();g.moveTo(edge,Y(z));g.lineTo(edge+sign*len,Y(z)-len*.48);g.stroke()
      }
    }
    // Stars stream out of the vanishing point. Their paths never jump on hits.
    for(let i=0;i<dust.length;i+=compact?2:1){
      const d=dust[i],u=(d.z+t*d.velocity)%1,z=u*u
      const a=d.x*w*.76,b=d.y*h*.68
      if(b>0 && Math.abs(a*z)<w*(.12+.7*b*z/h))continue
      const headX=x+a*z,headY=y+b*z
      if(headY<h*.14||headY>h*.81)continue
      const tail=z*(.025+power*.12+surge*.31+hit*.15)
      g.globalAlpha=u*(.4+.5*high)
      g.strokeStyle=colors[i%4];g.lineWidth=ui*(.55+u*1.6)
      g.beginPath();g.moveTo(headX,headY);g.lineTo(headX-a*tail,headY-b*tail);g.stroke()
      if(i%7===0)glint(headX,headY,(1.4+high*3)*ui,'#ffffff')
    }
    // Pulsing solar disc, orbital arcs and an expanding halo at each streak.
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
      const a=Math.PI*(1.5+.47*Math.sin(t*(.63+i*.12)+i*2.1))
      glint(x+rad*Math.cos(a),y+rad*Math.sin(a),ui*(2.5+3*high),'#ffffff')
    }
    if(surge>0){
      g.globalAlpha=surge*.65;g.lineWidth=ui*(1+4*surge);g.strokeStyle='#ffe298'
      g.beginPath();g.arc(x,y,r+w*.62*(1-surge),0,Math.PI*2);g.stroke()
    }
    flare(x,y,w*.51,ui*(8+10*beat),colors[2],.72)
    g.restore()
  }
  function litRoad(ui){
    if(reduced)return
    const tier=combo>=50?3:combo>=25?2:combo>=10?1:0
    g.save();g.globalCompositeOperation='lighter'
    for(let side=0;side<2;side++){
      const i=side*3,color=palette[tier][side]
      g.globalAlpha=.14+.36*bassLight
      quad(i-.065,i+.065,0,1.32,color)
      g.globalAlpha=.45+.42*attackLight
      quad(i-.012,i+.012,0,1.32,color)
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
      const side=i===0||i===3, color=i<2?'#6deaff':'#c19aff'
      if(side){
        quad(i-.085,i+.085,0,1.34,color+'18')
        quad(i-.028,i+.028,0,1.34,color+'54')
      }
      quad(i-.006,i+.006,0,1.34,side?color:'#b7c7ff66')
    }
    litRoad(ui)
    // Strips along the shoulders reinforce depth without accelerating notes.
    const railPhase=(now/.37)%1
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
    g.fillStyle='#76eaff33';g.fillRect(0,line-5,w,10)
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
      if(z>.52&&!reduced){
        const trail=g.createLinearGradient(0,Y(z-.19),0,y)
        trail.addColorStop(0,tint[l]+'00');trail.addColorStop(1,tint[l]+'65')
        quad(l+.1,l+.9,z-.19,z,trail)
      }
      tile(l,z,depth,.028,bevel*1.7,'#03051abb')
      tile(l,z,depth,.028,bevel,dark[l])
      const fill=g.createLinearGradient(0,y-height/2,0,y+height/2)
      fill.addColorStop(0,tint[l]);fill.addColorStop(.58,dark[l]);fill.addColorStop(1,tint[l])
      tile(l,z,depth,.028,0,fill,'#ffffffce')
      tile(l,z,depth*.86,.095,0,'#111b531f','#ffffff47')
      quad(l+.14,l+.86,z-depth*.87,z-depth*.82,'#ffffffad')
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
    if(combo&&(!round||ctx.currentTime-flash>=1))
      text(combo+' COMBO',w/2,h*.184,(streak?19:15+punch*2)*ui,streak?'#ffdf96':'#b8f9ff')
    if(!touch){
      for(let i=0;i<3;i++)text(['D','F','J'][i],X(i+.5,1),h*.976,17*ui,tint[i])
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
