export class GameAudio {
  constructor() {
    this.sampleRate = 48000;
    this.enabled = true;
    this.left = new Float32Array(1024);
    this.right = new Float32Array(1024);
    this.count = 0;
    this.nextTime = 0;
    this.playing = new Set();
  }
  async unlock() {
    if (!this.enabled) return;
    this.ctx ??= new AudioContext();
    if (this.ctx.state !== "running") await this.ctx.resume();
  }
  push(left, right) {
    if (!this.enabled || this.ctx?.state !== "running") return;
    this.left[this.count] = left;
    this.right[this.count++] = right;
    if (this.count !== this.left.length) return;
    this.count = 0;
    const now = this.ctx.currentTime;
    if (this.nextTime > now + 0.15) return;
    const buf = this.ctx.createBuffer(2, this.left.length, this.sampleRate);
    buf.copyToChannel(this.left, 0); buf.copyToChannel(this.right, 1);
    const node = this.ctx.createBufferSource();
    node.buffer = buf;
    node.connect(this.ctx.destination);
    this.playing.add(node);
    node.onended = () => { this.playing.delete(node); node.disconnect(); };
    this.nextTime = this.nextTime <= now ? now + 0.032 : this.nextTime;
    node.start(this.nextTime);
    this.nextTime += buf.duration;
  }
  clear() {
    this.count = 0; this.nextTime = 0;
    for (const node of this.playing) node.stop();
    this.playing.clear();
  }
}
