// Input can be Enhanced LRC or JSON with one start (in seconds) per word.
// Never persist or display the transcript.
export function readStarts(text){
  let times=[]
  if(/^\s*([\[{])/.test(text)){
    try{
      const data=JSON.parse(text)
      const words=data.words??data.chunks??data
      if(Array.isArray(words))times=words.map(w=>typeof w==='number'?w:w?.start??w?.timestamp?.[0])
    }catch{}
  }
  if(!times.length){
    for(const line of text.split(/\r?\n/)){
      if(!/<\d+:\d+/.test(line))continue
      for(const m of line.matchAll(/[<\[](\d+):(\d+(?:\.\d+)?)[>\]]([^<\[]*)/g)){
        if(m[3].trim())times.push(+m[1]*60+Number(m[2]))
      }
    }
  }
  return times.filter(t=>Number.isFinite(t)&&t>=0)
}

export function wordNotes(times,duration){
  const result=[], order=[0,1,2,1,0,2,1,2]
  let last=-1
  for(const time of [...times].sort((a,b)=>a-b)){
    if(!Number.isFinite(time)||time<0||time>=Math.min(duration,300))continue
    // Coalesce duplicate timestamps and fragments inside a very fast word.
    if(time-last<.095)continue
    let l=order[result.length%order.length]
    const recent=result.slice(-2)
    if(recent.some(n=>n.l===l&&time-n.t<.38))l=[0,1,2].find(k=>recent.every(n=>n.l!==k))
    result.push({l,t:time,d:0,s:'',word:true})
    last=time
  }
  return result
}

// Preserve every saved word. Reserve space on both sides before adding
// only prominent transients, strongest first, in the remaining gaps.
export function blendWords(times,mainTimes,duration,level){
  const starts=wordNotes(times,duration).map(n=>n.t)
  const spacing={Easy:.68,Normal:.48,Hard:.40,Expert:.35}[level]
  const pulses=[]
  for(const t of mainTimes){
    if(t<1.35||t>duration-.32||starts.some(x=>Math.abs(x-t)<.36))continue
    if(pulses.every(x=>Math.abs(t-x)>=spacing-.02))pulses.push(t)
  }
  return wordNotes([...starts,...pulses],duration)
}
