// Optional worker. The user starts the download explicitly.
// Only remote runtime/model assets are requested. The audio is passed as PCM.
self.onmessage=async({data:samples})=>{
  try{
    const {pipeline,env}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2/dist/transformers.min.js')
    env.allowLocalModels=false
    env.backends.onnx.wasm.numThreads=1
    const transcribe=await pipeline('automatic-speech-recognition','Xenova/whisper-tiny.en',{device:'wasm',dtype:'q8'})
    const starts=[]
    // Bound decoder memory and discard duplicate words in overlapping context.
    for(let i=0;i<samples.length;i+=20*16000){
      const a=Math.max(0,i-32000), b=Math.min(samples.length,i+22*16000)
      postMessage({progress:Math.floor(100*i/samples.length)})
      const result=await transcribe(samples.subarray(a,b),{return_timestamps:'word'})
      for(const item of result.chunks||[]){
        const t=item.timestamp?.[0]
        if(!Number.isFinite(t)||!/[a-z0-9]/i.test(item.text)||/\[|\(|♪/.test(item.text))continue
        const absolute=t+a/16000
        if(absolute<i/16000||absolute>=(i/16000)+20)continue
        const pos=Math.floor(absolute*16000)
        let energy=0
        for(let j=pos;j<Math.min(samples.length,pos+3200);j++)energy+=samples[j]**2
        if(energy>.0032)starts.push(absolute)
      }
    }
    postMessage({starts})
  }catch(e){postMessage({error:e.message})}
}
