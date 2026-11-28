// Runs on the Web Audio render thread. Inputs are editable, pitched scores
// and standard PCM samples. Positions use fractional quarter-frame ticks.
const channels = ['pulse1', 'pulse2', 'triangle', 'noise'];
const duty = [0.125, 0.25, 0.5, 0.75];
const weight = [0.135, 0.135, 0.15, 0.085];

function blep(t, step) {
  if (t < step) {
    t /= step;
    return t + t - t * t - 1;
  }
  if (t > 1 - step) {
    t = (t - 1) / step;
    return t * t + t + t + 1;
  }
  return 0;
}

class Voice {
  constructor(events, channel) {
    this.events = events;
    this.channel = channel;
    this.phase = 0;
    this.lfsr = 1;
    this.reset();
  }
  reset() {
    this.next = 0;
    this.level = 0;
    this.step = 0;
    this.tone = 0;
  }
  seek(tick) {
    while (this.next < this.events.length && this.events[this.next][0] <= tick) {
      const [, step, level, tone] = this.events[this.next++];
      this.step = step;
      this.level = level;
      this.tone = tone;
    }
  }
  sample() {
    if (!this.level) return 0;
    this.phase += this.step;
    if (this.channel === 3) {
      while (this.phase >= 1) {
        this.phase--;
        const feedback = (this.lfsr ^ (this.lfsr >> (this.tone ? 6 : 1))) & 1;
        this.lfsr = (this.lfsr >> 1) | (feedback << 14);
      }
      return (this.lfsr & 1 ? -1 : 1) * this.level;
    }
    this.phase -= Math.floor(this.phase);
    if (this.channel === 2) {
      const index = Math.floor(this.phase * 32);
      return ((index < 16 ? 15 - index : index - 16) / 7.5 - 1) * this.level;
    }
    const d = duty[this.tone];
    const wave = (this.phase < d ? 1 : -1) + blep(this.phase, this.step)
      - blep((this.phase + 1 - d) % 1, this.step);
    return wave * this.level;
  }
}
class Sequence {
  constructor(score, samples) {
    this.score = score;
    this.sampleBank = samples;
    this.voices = score.events.map((v, i) => new Voice(v, i));
    this.uses = score.events.map(v => v.length > 0);
    this.tick = 0;
    this.lastTick = -1;
    this.delta = score.tickHz / sampleRate;
    this.nextSample = 0;
    this.sampleBuffer = null;
    this.done = false;
  }
  clock() {
    let tick = Math.floor(this.tick);
    if (tick >= this.score.duration) {
      if (this.score.loopStart === null) { this.done = true; return; }
      this.tick = this.score.loopStart + (this.tick - this.score.duration);
      tick = Math.floor(this.tick);
      for (const voice of this.voices) voice.reset();
      this.nextSample = 0;
      this.sampleBuffer = null;
      this.lastTick = -1;
    }
    if (tick !== this.lastTick) {
      for (const voice of this.voices) voice.seek(tick);
      while (this.nextSample < this.score.samples.length && this.score.samples[this.nextSample][0] <= tick) {
        const [start, id] = this.score.samples[this.nextSample++];
        this.sampleBuffer = this.sampleBank.get(id);
        this.sampleCursor = Math.floor((tick - start) / this.delta);
      }
      this.lastTick = tick;
    }
    this.tick += this.delta;
  }
  pcm() {
    if (!this.sampleBuffer || this.sampleCursor >= this.sampleBuffer.length) return 0;
    return this.sampleBuffer[this.sampleCursor++] * 0.38;
  }
}

class AdventureScorePlayer extends AudioWorkletProcessor {
  constructor() {
    super();
    this.scores = new Map();
    this.samples = new Map();
    this.effects = [];
    this.music = null;
    this.paused = false;
    this.port.onmessage = ({data}) => {
      if (data.type === 'sample') this.samples.set(data.id, data.pcm);
      if (data.type === 'score') {
        const score = data.score;
        score.events = channels.map((ch, index) => score.voices[ch].map(([t, pitch, level, tone]) => {
          const hz = index === 3 ? pitch : 440 * 2 ** ((pitch - 69) / 12);
          return [t, Math.min(index === 3 ? 48 : 0.49, hz / sampleRate), level / 15, tone];
        }));
        this.scores.set(score.id, score);
      }
      if (data.type === 'play' || data.type === 'sfx') {
        const score = this.scores.get(data.id);
        if (!score) return;
        const seq = new Sequence(score, this.samples);
        if (data.type === 'play') this.music = seq;
        else {
          this.effects = this.effects.filter(e => e.score.id !== score.id).slice(-5);
          this.effects.push(seq);
        }
      }
      if (data.type === 'pause') this.paused = data.value;
      if (data.type === 'stop') { this.music = null; this.effects.length = 0; }
    };
  }
  process(_inputs, outputs) {
    const out = outputs[0][0];
    if (!out || this.paused) return true;
    for (let i = 0; i < out.length; i++) {
      this.music?.clock();
      if (this.music?.done) this.music = null;
      for (let j = this.effects.length - 1; j >= 0; j--) {
        this.effects[j].clock();
        if (this.effects[j].done) this.effects.splice(j, 1);
      }
      let value = this.music?.pcm() || 0;
      for (const effect of this.effects) value += effect.pcm();
      for (let ch = 0; ch < 4; ch++) {
        let output = this.music?.voices[ch].sample() || 0;
        for (const effect of this.effects) {
          if (effect.uses[ch]) output = effect.voices[ch].sample();
        }
        value += output * weight[ch];
      }
      out[i] = value;
    }
    return true;
  }
}
registerProcessor('adventure-score-player', AdventureScorePlayer);
