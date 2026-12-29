// BeatFlow chart format v3. No clocks, randomness, or DOM dependencies.
const FRAME = 100; // analysis frames per second
const N = 512;
const TAU = 2 * Math.PI;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(x, hi));

// Hann-windowed, bit-reversed radix-2 FFT. Reuse the work arrays across frames.
function spectrum(signal, hz) {
  const real = new Float32Array(N), imag = new Float32Array(N);
  const win = new Float32Array(N), cos = new Float32Array(N), sin = new Float32Array(N);
  const reverse = new Uint16Array(N);
  for (let i = 0; i < N; ++i) {
    cos[i] = Math.cos(TAU * i / N);
    sin[i] = -Math.sin(TAU * i / N);
    win[i] = (1 - cos[i]) / N;
    reverse[i] = (reverse[i >> 1] >> 1) | ((i & 1) * (N >> 1));
  }
  return (frame, mag) => {
    let p = Math.round(frame * hz / FRAME) - N / 2;
    imag.fill(0);
    for (let i = 0; i < N; i++, p++)
      real[reverse[i]] = (signal[p] || 0) * win[i];
    for (let half = 1; half < N; half <<= 1) {
      const step = N / (half * 2);
      for (let base = 0; base < N; base += half * 2) {
        for (let i = base, k = 0; i < base + half; i++, k += step) {
          const j = i + half;
          const a = real[j] * cos[k] - imag[j] * sin[k];
          const b = real[j] * sin[k] + imag[j] * cos[k];
          real[j] = real[i] - a; imag[j] = imag[i] - b;
          real[i] += a; imag[i] += b;
        }
      }
    }
    for (let i = 1; i < N / 2; ++i)
      mag[i] = Math.log1p(180 * Math.sqrt(real[i] ** 2 + imag[i] ** 2));
  };
}

function extract(input, rate, duration, light) {
  // Box-filter while reducing the input bandwidth. Preserve the exact timebase.
  const stride = Math.max(1, Math.round(rate / 12000)), hz = rate / stride;
  const data = new Float32Array(Math.floor(duration * hz));
  let peak = 0;
  for (let i = 0, p = 0; i < data.length; i++) {
    let v = 0;
    for (let j = 0; j < stride; j++) v += input[p++];
    data[i] = v / stride;
    peak = Math.max(peak, Math.abs(data[i]));
  }
  if (peak < 1e-6) return [];
  for (let i = 0; i < data.length; i++) data[i] /= peak;
  const fft = spectrum(data, hz);
  const count = Math.floor(duration * FRAME);
  // Pack four envelopes per 10ms: low, mid, high and transient energy.
  // Measurements reuse the chart FFT and do not depend on which notes survive.
  const lows=new Float32Array(count)
  const flux = new Float32Array(count), bass = new Float32Array(count);
  let prev = new Float32Array(N / 2 + 1), mag = prev.slice();
  // Track narrow spectral peaks separately so a kick cannot drown out
  // a quieter pitch change or the next attack of a repeated sung note.
  const tone = new Float32Array(count), pitch = new Uint16Array(count);
  const amplitude = new Float32Array(count), tonal = new Float32Array(count);
  const lo = Math.ceil(165*N/hz), hi = Math.min(N/2-2,Math.floor(1600*N/hz));
  const impact=new Float32Array(count),midPower=new Float32Array(count);
  const low = Math.round(200 * N / hz);
  for (let f = 0; f < count; f++) {
    fft(f, mag);
    for(let k=lo;k<=hi;k++){
      if(mag[k]<=mag[k-1] || mag[k]<mag[k+1])continue;
      const prominence=mag[k]-.5*(mag[k-2]+mag[k+2]);
      // Lower fundamentals overlap bass. Require harmonic support and a
      // sustained pitched attack before letting them compete with a drum.
      if(k*hz/N<300 && (Math.max(mag[k*2-1],mag[k*2],mag[k*2+1])<.58 || Math.max(mag[k*3-1],mag[k*3],mag[k*3+1])<.44))continue
      if(prominence>0.38 && mag[k]>tone[f]){
        tone[f]=mag[k];pitch[f]=k;
      }
    }
    // Track amplitude across adjacent bins. A sustained note can oscillate
    // between FFT bins without a fresh attack (vibrato).
    let power=0, local=0;
    for(let i=1;i<N/2;i++){
      const bin=Math.expm1(mag[i])**2;
      power+=bin;
      if(i<=low)lows[f]+=bin;
      if(i*hz/N<=2300)midPower[f]+=bin;
      // Linear rather than log energy keeps a quiet click from competing
      // with a real kick or snare just because it is locally isolated.
      if(i*hz/N<=2300){
        const rise=Math.max(0,Math.expm1(mag[i])-Math.expm1(prev[i]));
        impact[f]+=rise*rise;
      }
      if(pitch[f] && Math.abs(i-pitch[f])<=3)local+=bin;
    }
    amplitude[f]=Math.sqrt(power);
    tonal[f]=local/(power||1);
    let kick = 0, body = 0, air = 0;
    for (let i = 1; i < N / 2; i++) {
      // Compare against neighboring bins too, suppressing glissando/vibrato.
      const rise = mag[i] - Math.max(prev[i], prev[i - 1], prev[i + 1]);
      if (rise <= 0) continue;
      if (i <= low) kick += rise;
      else if (i <= low * 10) body += rise;
      else air += rise;
    }
    bass[f] = kick;
    flux[f] = 2.6 * kick + body + 0.48 * air;
    const tmp = mag; mag = prev; prev = tmp;
  }
  const bands=[lows,new Float32Array(count),new Float32Array(count),impact]
  for(let f=0;f<count;f++){
    bands[2][f]=Math.sqrt(Math.max(0,amplitude[f]*amplitude[f]-midPower[f]))
    bands[1][f]=Math.max(0,midPower[f]-lows[f])
  }
  for(let k=0;k<4;k++){
    const band=bands[k],sorted=band.slice().sort()
    const ref=Math.max(1e-6,sorted[Math.floor(count*.965)]||0,(sorted.at(-1)||0)*.12)
    let env=0
    for(let f=0;f<count;f++){
      const v=Math.min(1,k===2?band[f]/ref:Math.sqrt(band[f]/ref))
      env+=(v-env)*(v>env?(k===3?.93:.68):k===3?.115:.062)
      light[4*f+k]=Math.round(env*255)
    }
  }
  const events = [];
  for (let f = 1; f < count - 1; f++) {
    if (flux[f] < 0.18 || flux[f] < flux[f - 1] || flux[f] <= flux[f + 1]) continue;
    if(tonal[f]>.92 && f>=5){
      const edge=Math.abs(pitch[f]-pitch[f-4])>3;
      const soft=amplitude[f]<1.35*amplitude[f-4];
      if(!edge && soft)continue;
    }
    const a = Math.max(0, f - 35), b = Math.min(count, f + 36);
    let sum = 0, strongest = 0;
    for (let i = a; i < b; i++) {
      sum += flux[i];
      strongest = Math.max(strongest, flux[i]);
    }
    const mean = sum / (b - a);
    if (flux[f] < 1.35 * mean + 0.06 || flux[f] < 0.065 * strongest) continue;
    // The steepest rise of a centered analysis window precedes the transient.
    const sub = (flux[f + 1] - flux[f - 1]) / (2 * (2 * flux[f] - flux[f + 1] - flux[f - 1]));
    const t = (f + sub) / FRAME + 0.004;
    const strength = Math.sqrt(flux[f] / strongest) * Math.min(1, flux[f] / (3 * mean + 0.5));
    const e = {t, strength, low: Math.min(1, 4 * bass[f] / flux[f]), raw: flux[f]};
    const last = events.at(-1);
    if (last && t - last.t < 0.065) {
      if (e.raw > last.raw) events[events.length - 1] = e;
    } else events.push(e);
  }
  // Require a stable pitch after a fresh attack or a pitch step.
  // Merge with nearby broadband onsets rather than double-triggering.
  let cursor=0, prior=-100;
  const melodic=[];
  for(let f=6;f<count-6;f++){
    if(f-prior<12 || tone[f]<1.12)continue;
    let stable=0, past=0, peak=0;
    for(let k=0;k<6;k++){
      if(Math.abs(pitch[f+k]-pitch[f])<=1 && tone[f+k]>1.05)stable++;
      if(Math.abs(pitch[f-1-k]-pitch[f])<=1)past++;
      peak=Math.max(peak,tone[f+k]);
    }
    if(stable<5)continue;
    const attack=peak-Math.min(tone[f-1],tone[f-2],tone[f-3])>.8;
    const step=past<=1 && Math.abs(pitch[f]-pitch[f-4])>=3;
    if(!attack&&!step)continue;
    prior=f;
    let onset=f;
    while(onset>f-4 && Math.abs(pitch[onset-1]-pitch[f])<=1 && tone[onset-1]<tone[onset])onset--;
    const t=onset/FRAME-.004;
    let tail=f+1;
    while(tail<count && tail-f<160 && tone[tail]>.95 &&
          Math.abs(pitch[tail]-pitch[f])<=3)tail++;
    const sustain=(tail-f)/FRAME;
    if(pitch[f]*hz/N<300 && sustain<.12)continue
    // Keep separate candidates when a drum and a tone are syncopated.
    // Only merge genuinely simultaneous attacks.
    while(cursor<events.length && events[cursor].t<t-.032)cursor++;
    const near=events[cursor];
    if(near && near.t<=t+.032){
      near.melodic=true;
      near.sustain=sustain;
      near.pitch=pitch[f];
      near.voiceTime=t;
    }else melodic.push({t,strength:.55,low:0,melodic:true,sustain,pitch:pitch[f]});
  }
  const combined=events.concat(melodic).sort((a,b)=>a.t-b.t);
  const sorted=midPower.slice().sort()
  const reference=Math.max(sorted[Math.floor(.93*count)]||0,(sorted.at(-1)||0)*.12,1e-8)
  for(const e of combined){
    const f=Math.round(e.t*FRAME)
    let before=Infinity,after=0,attack=0
    for(let j=Math.max(0,f-7);j<Math.min(count,f+8);j++){
      if(j<f-2)before=Math.min(before,midPower[j])
      if(j>=f-1)after=Math.max(after,midPower[j])
      if(Math.abs(j-f)<=2)attack=Math.max(attack,impact[j])
    }
    e.volume=Math.sqrt(after/reference)
    e.impact=Math.sqrt(attack/reference)
    e.contrast=(after-before)/(after+1e-8)
  }
  const peaks=combined.map(e=>e.impact).sort((a,b)=>b-a)
  const high=Math.max(peaks[Math.floor(peaks.length*.12)]||0,(peaks[0]||0)*.32,.035)
  for(const e of combined){
    e.main=e.volume>=.26 && e.impact>=Math.max(.045,high*.27) &&
      (e.contrast>.26 || e.impact>high*.65) && e.strength>=.36 &&
      (e.low>.12 || e.raw>7) && !(e.melodic&&e.sustain>.15&&e.low<.1)
  }
  return combined;
}

// Vote with pairs of onsets, including longer multiples for tempo precision.
// Tempo biases note selection only. Never force a transient onto a rigid grid.
function pulse(events, from, to, fallback) {
  const hist = new Float32Array(191);
  for (let i = from; i < to; i++) {
    const a = events[i];
    for (let j = i + 1; j < to; j++) {
      const b = events[j], dt = b.t - a.t;
      if (dt > 3.6) break;
      const weight = (j === i + 1 ? 1.7 : 1) * a.strength * b.strength * (1 + 0.3 * (a.low + b.low));
      for (let n = 1; n <= 4; n++) {
        const estimate = n * 60 / dt;
        if (estimate > 195) break;
        if (estimate < 64) continue;
        const radius = Math.max(1.5, estimate * 0.018 / Math.sqrt(n));
        for (let k = Math.max(68, Math.ceil(estimate - radius)); k <= Math.min(190, estimate + radius); k++)
          hist[k] += weight * (1 - Math.abs(estimate - k) / radius) / Math.sqrt(n);
      }
    }
  }
  let bpm = fallback, best = 0;
  for (let k = 68; k <= 190; k++) {
    const score = hist[k] * (1 - Math.abs(120 - k) / 300) * (Math.abs(k - fallback) <= 2 ? 1.08 : 1);
    if (score > best) { best = score; bpm = k; }
  }
  return bpm;
}

function accents(events, bpm, duration) {
  for (let start = 0, from = 0, to = 0; start < duration; start += 6) {
    while (from < events.length && events[from].t < start - 3) from++;
    while (to < events.length && events[to].t < start + 9) to++;
    const period = 60 / pulse(events, from, to, bpm);
    let x = 0, y = 0, weight = 0;
    for (let i = from; i < to; i++) {
      const e = events[i], angle = TAU * e.t / period;
      const w = e.strength ** 2 * (1 + e.low);
      x += w * Math.cos(angle); y += w * Math.sin(angle); weight += w;
    }
    const phase = Math.atan2(y, x);
    const confidence = Math.min(1, 3 * Math.hypot(x,y) / (weight || 1));
    for (let i = from; i < to; i++) {
      const e = events[i];
      if (e.t < start || e.t >= start + 6) continue;
      const match = Math.cos(TAU * e.t / period - phase);
      e.beat = confidence * Math.max(0, match) ** 4;
      e.period = period;
      e.rank = e.strength * (1 + 0.2 * e.low + 0.48 * e.beat);
      if(e.melodic)e.rank=Math.max(e.rank,.76+.15*e.beat);
    }
  }
}

function chart(events, duration, level) {
  const spacing = [0.38, 0.24, 0.165, 0.125][level];
  const threshold = [0.63, 0.44, 0.30, 0.20][level];
  // Strongest events reserve space first, so a grace note can't steal a downbeat.
  const occupied = new Uint8Array(Math.ceil(duration * 1000) + 1);
  const melodicOccupied=occupied.slice();
  const selected = [];
  // Reserve the entire sung phrase, including space between successive attacks.
  // Fallback pulses must be strong, sparse and outside that reservation.

  const protectedMs=new Uint8Array(occupied.length)
  {
    for(const e of events){
      if(!e.melodic||e.sustain<.055)continue
      const pad=.34
      protectedMs.fill(1,Math.max(0,Math.floor((e.t-pad)*1000)),
        Math.ceil((e.t+(e.sustain||0)+pad)*1000))
    }
  }
  for (const e of events) {
    if (e.t < 1.35 || e.t > duration - 0.32 || e.rank < threshold) continue;
    const ms = Math.round(e.t * 1000);
    if(!e.melodic && protectedMs[ms])continue

    const melodicGap=[.32,.17,.145,.125][level];
    if ((e.melodic?melodicOccupied:occupied)[ms]) continue;
    const mr=Math.round(1000*melodicGap);
    melodicOccupied.fill(1,Math.max(0,ms-mr+1),ms+mr);
    const r = Math.round(1000 * Math.max(spacing, e.period * [0.78,0.39,0.27,0.19][level]));
    const radius=e.melodic?mr:Math.max(r,Math.round(1000*Math.max(.34,e.period*.76)));
    occupied.fill(1, Math.max(0, ms - radius + 1), ms + radius);
    selected.push(e);
  }
  selected.sort((a,b) => a.t - b.t);
  const result = [], lanes = [0,1,2,1,0,2,0,1,2,0,2,1,0,1,2,0];
  const freeAt=[-1,-1,-1];
  let lastSpecial = -1, lastDouble = -5, step = 0;
  for (let i = 0; i < selected.length; i++) {
    const e = selected[i], t = Math.round(e.t * 1000) / 1000;
    const before = t - (selected[i-1]?.t ?? 0), after = (selected[i+1]?.t ?? duration) - t;
    if (before > 1.7 * e.period) step = 0;
    let l = lanes[step++ % lanes.length], d = 0, s = '';
    const previous = result.at(-1);
    if (previous && l === previous.l) l = (l + 1) % 3;
    if(t<freeAt[l])l=freeAt.indexOf(Math.min(...freeAt));
    if ((i >= 3 || e.sustain>.49) && t - lastSpecial >= 1.2) {
      if (e.sustain>.49 && after>.64) {
        d=Math.floor(Math.min(1.35,after-.25,e.sustain)*100)/100;
      } else if (!e.melodic && e.main && i>=3 && level >= 2 && t - lastDouble > [0,7,4,2.5][level] && e.rank >= 1.21 &&
          before > 0.40 && after > 0.40 && t>=freeAt[0] && t>=freeAt[2]) {
        freeAt[0]=t+.37;result.push({t,l:0,d,s}); l = 2; lastDouble = t;
      } else if (i>=3 && level >= 2 && before > 0.22 && after > 0.32 && e.rank > 0.54 && e.low < 0.72) {
        s = 'up';

      }
      if (s || d || lastDouble === t) lastSpecial = t;
    }
    freeAt[l]=t+d+.37;
    result.push({t,l,d,s});
  }
  return result;
}

// Reward groups of equally spaced melodic onsets. The ranking controls
// competition for playable space only. Never quantize the note time.
function rankEvents(events){
  const tones=events.filter(e=>e.melodic);
  for(let i=0;i<tones.length-2;i++){
    const a=tones[i], b=tones[i+1], c=tones[i+2];
    const gap=b.t-a.t;
    if(gap<.145 || gap>.8 || Math.abs(c.t-b.t-gap)>.057)continue;
    a.phrase=b.phrase=c.phrase=true;
  }
  for(const e of events){
    if(!e.melodic){
      // Tempo can guide spacing, but cannot promote a background pulse.
      e.rank=.54+Math.min(1,e.impact)+.28*e.strength
      e.rank+=.14*e.low+.06*e.beat
    }else{
      e.t=e.voiceTime??e.t
      if(e.phrase)e.rank+=1.24;

    }
  }
}
export function analyze(samples, rate) {
  if (!Number.isFinite(rate) || rate < 8000 || rate > 384000)
    throw new RangeError('Unsupported sample rate');
  const duration = Math.min(300, samples.length / rate);
  const light=new Uint8Array(4*Math.floor(duration*FRAME))
  let events = extract(samples, rate, duration, light);
  events=events.filter(e=>(e.melodic&&e.volume>=.055)||e.main)
  const bpm = events.length >= 4 ? pulse(events, 0, events.length, 0) : 0;
  accents(events, bpm || 120, duration);
  rankEvents(events);
  events.sort((a,b) => b.rank - a.rank || a.t - b.t);
  const charts = {};
  ['Easy','Normal','Hard','Expert'].forEach((name,i) => {
    charts[name] = chart(events, duration, i);
  });
  const mainTimes=events.filter(e=>e.main).sort((a,b)=>b.impact-a.impact).map(e=>e.t)
  return {version:7, bpm, charts,mainTimes,light};
}
