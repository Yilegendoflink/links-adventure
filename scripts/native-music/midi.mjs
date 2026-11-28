// Standard MIDI File type 1, 480 PPQN at 120 BPM. Exact NES envelopes and
// timbres stay in the JSON. MIDI exposes notes, velocity and pitch bend.
function vlq(n) {
  const bytes=[n & 127];
  while ((n=Math.floor(n/128))>0) bytes.unshift((n & 127) | 128);
  return bytes;
}
function chunk(name, bytes) {
  const header=Buffer.alloc(8);
  header.write(name); header.writeUInt32BE(bytes.length,4);
  return Buffer.concat([header,Buffer.from(bytes)]);
}
export function writeMidi(score) {
  const time=t=>Math.round(t*960/score.tickHz);
  const parts = [chunk('MTrk',[0,255,81,3,7,161,32,0,255,47,0])];
  for(const [ch,name] of ['pulse1','pulse2','triangle','noise'].entries()) {
    const entries=score.voices[name];
    if(!entries.length) continue;
    const percussion=ch===3, channel=percussion?9:ch;
    const events=[0,255,3,name.length,...Buffer.from(name)];
    if(!percussion) events.push(0,192+channel,ch===2?38:80);
    let priorTime=0,key=-1,gain=-1,bend=8192;
    function emit(at,data) {
      events.push(...vlq(at-priorTime),...data);
      priorTime=at;
    }
    for(const [tick,pitch,level] of entries) {
      const at=time(tick);
      const note=percussion ? (pitch>10000?42:pitch>2400?38:36) : Math.max(0,Math.min(127,Math.round(pitch)));
      const next=level?note:-1;
      if(key!==next && key>=0) emit(at,[128+channel,key,0]);
      if(level && !percussion) {
        const pitchBend=Math.max(0,Math.min(16383,Math.round(8192+(pitch-note)*4096)));
        if(pitchBend!==bend) { emit(at,[224+channel,pitchBend & 127,pitchBend >> 7]);bend=pitchBend; }
        if(level!==gain) { emit(at,[176+channel,11,Math.round(level*127/15)]);gain=level; }
      }
      if(key!==next && next>=0) emit(at,[144+channel,next,percussion?Math.round(level*127/15):96]);
      key=next;
    }
    if(key>=0) emit(time(score.duration),[128+channel,key,0]);
    emit(time(score.duration),[255,47,0]);
    parts.push(chunk('MTrk',events));
  }
  return Buffer.concat([chunk('MThd',[0,1,0,parts.length,1,224]),...parts]);
}
