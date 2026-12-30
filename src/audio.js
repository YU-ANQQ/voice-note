// Adapted from TinyASR web/index.html for VoiceNote, 2026-12-30. GPL-3.0-or-later.
async function openMic(raw, onChunk) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: raw
      ? {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        }
      : true,
  });
  let ctx;
  try {
    ctx = new AudioContext();
    const proc = `class P extends AudioWorkletProcessor{constructor(){super();this.r=sampleRate/16000;this.t=0;this.p=0;this.q=0;this.o=[]}
process(i){const c=i[0][0];if(!c)return true;const r=this.r,n=c.length,x=new Float32Array(n);
for(let j=0;j<n;j++){const a=j>0?c[j-1]:this.p,b=c[j],d=j+1<n?c[j+1]:c[j];x[j]=r>=2?(a+b+d)/3:b}
let t=this.t;while(t<n-1){const k=Math.floor(t),f=t-k,a=k<0?this.q:x[k];this.o.push(a+(x[k+1]-a)*f);t+=r}
this.t=t-n;this.p=c[n-1];this.q=x[n-1];
if(this.o.length>=640){const o=Float32Array.from(this.o);this.o=[];this.port.postMessage(o,[o.buffer])}return true}}
registerProcessor("p",P)`;

    await ctx.audioWorklet.addModule(
      "data:text/javascript;charset=utf-8," + encodeURIComponent(proc),
    );

    const src = ctx.createMediaStreamSource(stream),
      node = new AudioWorkletNode(ctx, "p");
    node.port.onmessage = (ev) => onChunk(ev.data);
    src.connect(node);
    if (ctx.state === "suspended") await ctx.resume();
    return { stream, ctx };
  } catch (error) {
    closeMic({ stream, ctx });
    throw error;
  }
}
function closeMic(m) {
  m.stream.getTracks().forEach((t) => t.stop());
  m.ctx?.close();
}
function wav(chunks) {
  const n = chunks.reduce((a, c) => a + c.length, 0),
    b = new DataView(new ArrayBuffer(44 + 2 * n));
  const str = (o, t) =>
    [...t].forEach((ch, i) => b.setUint8(o + i, ch.charCodeAt(0)));
  str(0, "RIFF");
  b.setUint32(4, 36 + 2 * n, true);
  str(8, "WAVEfmt ");
  b.setUint32(16, 16, true);
  b.setUint16(20, 1, true);
  b.setUint16(22, 1, true);
  b.setUint32(24, 16000, true);
  b.setUint32(28, 32000, true);
  b.setUint16(32, 2, true);
  b.setUint16(34, 16, true);
  str(36, "data");
  b.setUint32(40, 2 * n, true);
  let o = 44;
  for (const c of chunks)
    for (const v of c) {
      b.setInt16(o, Math.max(-1, Math.min(1, v)) * 32767, true);
      o += 2;
    }
  return new Blob([b], { type: "audio/wav" });
}
