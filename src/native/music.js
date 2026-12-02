import processorUrl from './music-worklet.js?url&no-inline';

const audioRoot = import.meta.env.BASE_URL + 'game-art/audio/';
const aliases = {
  attack: 'sword', slash: 'sword', hit: 'sfx-ed-10', damage: 'hurt',
  blocked: 'shield', heal: 'item', unlock: 'unlockDoor', break: 'breakBlock', block: 'shield', pickup: 'item', magic: 'spell', level: 'item',
  select: 'cursor', confirm: 'letter', credits: 'ending', cave: 'battle',
};
const songs = new Set(('title overworld battle town house palace boss greatPalace finalBoss awakening ending ' +
  'battleAlt houseAlt palaceAlt item learn crystal victory gameover hurt death shield spell sword drop ' +
  'encounter fall dialogue breakBlock unlockDoor flyingBlade exit cursor letter erase letterMove ' +
  'sfx-ec-08 sfx-ec-10 sfx-ee-20 sfx-ef-10 sfx-ed-02 sfx-ed-80 sfx-ed-10 sfx-ee-10 sfx-ef-20 sfx-ef-04').split(' '));
const idOf = name => aliases[name] || name;
const combatSounds = ['hurt','sfx-ed-10','sword','shield','spell','item','death','breakBlock','unlockDoor','flyingBlade','crystal','victory','cursor','letter','erase','exit','encounter','dialogue','fall','drop'];
const commonTracks = ['title','overworld','battle','town','house','palace','boss'];
async function asset(file) {
  const response = await fetch(audioRoot + file);
  if (!response.ok) throw Error('无法读取音频资产 ' + file + ' (' + response.status + ')');
  return response;
}

export class NativeMusic {
  constructor() {
    this.ctx = null;
    this.volume = 0.7;
    this.muted = false;
    this.paused = false;
    this.scene = null;
    this.scores = new Map();
    this.samples = new Map();
    this.generation = 0;
    this.disposed = false;
  }
  prepare() {
    if (this.disposed) return;
    if (!this.ctx) {
      const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Context) return;
      this.ctx = new Context({latencyHint: 'interactive'});
    }
    const ctx = this.ctx;
    if (!this.setup) {
      this.setup = (async () => {
        await ctx.audioWorklet.addModule(processorUrl);
        if (this.disposed) return;
        this.node = new AudioWorkletNode(ctx, 'adventure-score-player', {
          numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1],
        });
        this.gain = ctx.createGain();
        this.gain.gain.value = this.muted ? 0 : this.volume;
        // Remove the DC offset of variable-duty pulse waves and DPCM samples.
        this.filter = ctx.createBiquadFilter();
        this.filter.type = 'highpass';
        this.filter.frequency.value = 45;
        this.node.connect(this.filter).connect(this.gain).connect(ctx.destination);
        this.send('pause', {value: this.paused});
        if (this.scene) await this.start(this.scene, 'play', this.generation);
      })().catch(error => { this.setup = null; throw error; });
    }
    return this.setup;
  }
  async prepareEffects() {
    await this.prepare();
    if(this.node)await Promise.all(combatSounds.map(id=>this.load(id)));
  }
  async warmTracks() {
    await this.prepare();
    if(!this.node)return;
    for(const id of commonTracks){
      if(this.disposed)return;
      await this.load(id).catch(()=>{});
    }
  }
  async unlock() {
    const setup=this.prepare();
    if(!this.ctx||this.disposed)return;
    const resumed=this.ctx.resume();
    await Promise.all([setup,resumed]);
  }
  send(type, values = {}) {
    this.node?.port.postMessage({type, ...values});
  }
  async load(id) {
    if (!this.scores.has(id)) {
      const pending = (async () => {
        const score = await (await asset(id + '.json')).json();
        if (this.disposed) return;
        const names = [...new Set(score.samples.map(e => e[1]).filter(Boolean))];
        await Promise.all(names.map(name => {
          if (!this.samples.has(name)) {
            this.samples.set(name, (async () => {
              const data = await (await asset(name + '.wav')).arrayBuffer();
              if (this.disposed) return;
              const pcm = await this.ctx.decodeAudioData(data);
              this.send('sample', {id: name, pcm: pcm.getChannelData(0)});
            })().catch(error => { this.samples.delete(name); throw error; }));
          }
          return this.samples.get(name);
        }));
        this.send('score', {score});
      })().catch(error => { this.scores.delete(id); throw error; });
      this.scores.set(id, pending);
    }
    await this.scores.get(id);
  }
  async start(id, kind, version) {
    await this.load(id);
    if (!this.disposed && version === this.generation) this.send(kind, {id});
  }
  play(name) {
    const id = idOf(name);
    if (!songs.has(id) || this.scene === id) return;
    this.scene = id;
    this.generation++;
    if (this.node) this.start(id, 'play', this.generation).catch(console.error);
  }
  sfx(name) {
    const id = idOf(name);
    if (!songs.has(id) || !this.node || this.paused) return;
    this.start(id, 'sfx', this.generation).catch(console.error);
  }
  setMuted(value) {
    this.muted = Boolean(value);
    this.updateGain();
  }
  setVolume(value) {
    if (!Number.isFinite(value)) return;
    this.volume = Math.max(0, Math.min(1, value));
    this.updateGain();
  }
  updateGain() {
    if (this.gain) this.gain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.012);
  }
  pause() { this.paused = true; this.send('pause', {value: true}); }
  resume() { this.paused = false; this.send('pause', {value: false}); }
  stop() {
    this.generation++;
    this.scene = null;
    this.send('stop');
  }
  dispose() {
    this.stop();
    this.disposed = true;
    this.node?.port.close();
    this.node?.disconnect();
    this.filter?.disconnect();
    this.gain?.disconnect();
    this.ctx?.close().catch(() => {});
    this.scores.clear();
    this.samples.clear();
  }
}
