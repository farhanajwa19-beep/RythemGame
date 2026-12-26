// All transport positions use seconds in the original (1x) recording.
export function play({canvas,ctx,buffer,notes,difficulty,offset=0,onEnd,onProgress=()=>{}}){
  const g=canvas.getContext('2d'), length=Math.min(buffer.duration,300)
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
  const rate=(r=round)=>1+Math.min(r,5)*.1
  const time=()=>paused?position:(ctx.currentTime-start)*rate()
  const judge=()=>time()-shift*rate()
  const finishAt=()=>start+length/rate()
  const snapshot=(reason='')=>({
    score,combo:hits,hits,accuracy:hits?Math.round(sum/hits*10000)/100:0,stars,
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
    for(const i of pressed.values()) if(!notes[i.index].s) release(i)
    pressed.clear()
    onProgress(snapshot())
  }
  function resume(){
    if(!paused||ended)return
    ctx.resume();paused=false;start=ctx.currentTime-position/rate()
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
  function fail(reason,l){
    if(ended||paused)return
    const result=snapshot(reason)
    ended=true;cancelAnimationFrame(frame);queued?.stop();abort.abort()
    lane=l;label='MISS';recent=ctx.currentTime;feedback='#ff4664'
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
    sum+=points;earned+=points;hits++
    score=roundBase+Math.round(earned*1e6/notes.length)
    recent=ctx.currentTime;lane=notes[index].l
    label=['PERFECT+','PERFECT','GREAT','GOOD'][grade]
    feedback=['#ffe59a','#fcfcff','#63ebff','#ceaaff'][grade]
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
      if(n.s||n.d)pressed.set(id,ev)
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
    if(n.s)return fail('Swipe up',n.l)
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
  function tick(stamp){
    if(ended||paused)return
    const now=judge(), speed=rate()
    if(!queued&&finishAt()-ctx.currentTime<.8)queued=schedule(round+1,Math.max(ctx.currentTime,finishAt()))
    for(const [id,ev] of pressed){
      const n=notes[ev.index]
      if(n.s){
        if(now>n.t+.24*speed)return fail('Swipe up',n.l)
      }else if(now>=n.t+n.d){pressed.delete(id);hit(ev)}
    }
    if(first<notes.length&&now>notes[first].t+windowSec*speed){
      let held=false
      for(const ev of pressed.values())if(ev.index===first)held=true
      if(!held)return fail('Missed tile',notes[first].l)
      for(let j=first+1;j<notes.length&&notes[j].t<now-windowSec*speed;j++){
        if(done[j])continue
        let active=false
        for(const ev of pressed.values())if(ev.index===j)active=true
        if(!active)return fail('Missed tile',notes[j].l)
      }
    }
    if(!round)stars=Math.max(stars,Math.min(2,Math.floor(time()/length*3)))
    if(time()>=length&&first===notes.length){
      stars=3;start=finishAt();round++;source=queued;queued=null
      done.fill(0);first=0;roundBase=score;earned=0;flash=ctx.currentTime;lastSave=-Infinity
    }
    if(ctx.currentTime-lastSave>=.5){
      lastSave=ctx.currentTime;onProgress(snapshot())
    }
    draw(displayTime(stamp),false)
    frame=requestAnimationFrame(tick)
  }
  const X=(i,z)=>w/2+(i-1.5)*w/3*(.235+.765*z)
  const Y=z=>h*(.205+.607*z)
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
  function draw(now,failed){
    const age=ctx.currentTime-recent, ui=Math.min(w/390,h/780,1.4)
    const line=Y(1), zoom=Math.min(w,h*.52)
    g.clearRect(0,0,w,h)
    if(roadRound!==round){
      roadRound=round
      canvas.style.background='radial-gradient(ellipse at 50% 20%, '+(round%2?'#f179abbb':'#73dcffbb')+', #723ce655 13%, transparent 56%),rgba(4,5,23,.68)'
    }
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
      quad(i+.02,i+.98,.954,1.05,active?'#ff2655':age<.16&&i===lane?tint[i]:'#c7c5ff38')
      quad(i+.035,i+.965,.966,1.038,'#120833be')
      if(!touch)text(['D','F','J'][i],X(i+.5,1),line+5*ui,14*ui,'#ebeeff96')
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
      const height=Math.min(zoom*.304*(.24+.76*z),gaps[j]*h*.607/span*.86)
      g.globalAlpha=Math.min(1,z*9)
      if(d){
        const top=project(t+d)
        quad(l+.22,l+.78,top,z,tint[l]+'8d')
        quad(l+.47,l+.53,top,z,'#ffffffaa')
      }
      const depth=height/(2*h*.607), bevel=height*.061
      tile(l,z,depth,.028,bevel*1.7,'#03051abb')
      tile(l,z,depth,.028,bevel,dark[l])
      const fill=g.createLinearGradient(0,y-height/2,0,y+height/2)
      fill.addColorStop(0,tint[l]);fill.addColorStop(.58,dark[l]);fill.addColorStop(1,tint[l])
      tile(l,z,depth,.028,0,fill,'#ffffffce')
      tile(l,z,depth*.86,.095,0,'#111b531f','#ffffff47')
      quad(l+.14,l+.86,z-depth*.87,z-depth*.82,'#ffffffad')
      if(s)text('↑',x,y+height*.17,height*.52,'#fff')
      else {
        g.fillStyle='#ffffffec'
        g.fillRect(x-width*.16,y-height*.022,width*.32,height*.044)
      }
    }
    g.globalAlpha=1
    if(age<.31){
      g.globalAlpha=failed?1:Math.min(1,2-age*6)
      const ring=age/.31
      g.beginPath();g.arc(X(lane+.5,1),line,zoom*(.07+ring*.17),0,Math.PI*2)
      g.lineWidth=3*(1-ring);g.strokeStyle=feedback;g.stroke()
      text(label,w/2,line-h*.115-age*35,24*ui,feedback)
      for(let i=0;i<10;i++){
        g.fillStyle=feedback
        g.fillRect(X(lane+.5,1)+Math.sin(i*11)*age*250,line-age*(130+18*i),4,4)
      }
      g.globalAlpha=1
    }
    text(score.toLocaleString('en'),w/2,h*.085,34*ui,'white')
    text(difficulty.toUpperCase(),w*.05,h*.065,12*ui,'#97edff','left')
    text(rate().toFixed(1)+'×',w*.05,h*.092,15*ui,'white','left')
    text(round?'ENCORE '+round+'   ·   '+ Math.min(3,round-1)+' / 3 CROWNS':'★'.repeat(stars)+'☆'.repeat(3-stars),w/2,h*.123,15*ui,'#ffe083')
    g.fillStyle='#ffffff35';g.fillRect(.06*w,.153*h,w*.88,4)
    g.fillStyle='#68ebff';g.fillRect(.06*w,.153*h,w*.88*Math.max(0,Math.min(1,time()/length)),4)
    if(hits)text(hits+' COMBO',w/2,h*.916,19*ui,'white')
    if(round&&ctx.currentTime-flash<1)text('ENCORE  ×'+rate().toFixed(1),w/2,h*.194,18*ui,'white')
  }
  bind(window,'resize',resize);resize()
  start=ctx.currentTime;source=schedule(0,start);tick()
  return {stop,pause,resume}
}
