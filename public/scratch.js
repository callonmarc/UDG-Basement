/* Plays a song at whatever speed and direction a finger drags it. Short overlapping pieces follow the finger, so a fast drag doesn't squeal. */
const SIZE = 0.07;

class Scratch extends AudioWorkletProcessor {
  constructor() {
    super();
    this.song = [];
    this.rate = 1;
    this.want = 0;
    this.at = 0;
    this.speed = 0;
    this.heads = [];
    this.wait = 0;
    this.gain = 0;
    this.done = false;
    this.port.onmessage = ({ data }) => {
      if (data.song) {
        this.song = data.song;
        this.rate = data.rate / sampleRate;
        this.at = this.want = data.at * data.rate;
        this.perSecond = data.rate;
      } else if (data.stop) this.done = true;
      else this.want = data.at * this.perSecond;
    };
  }

  process(_, [out]) {
    if (!this.song.length) return !this.done;
    const frames = out[0].length;
    const size = Math.round(SIZE * sampleRate);
    for (let i = 0; i < frames; i += 1) {
      const before = this.at;
      this.at += (this.want - this.at) * 0.0012;
      const moved = (this.at - before) / this.rate;
      this.speed += (moved - this.speed) * 0.002;
      const fast = Math.abs(this.speed);
      // Past normal speed the pitch climbs slower than the finger.
      const pitch = Math.sign(this.speed) * (fast > 1 ? Math.min(2.4, Math.sqrt(fast)) : fast);
      this.gain += ((this.done ? 0 : Math.min(1, fast * 4)) - this.gain) * 0.004;
      if (this.wait <= 0) {
        this.heads.push({ at: this.at, age: 0 });
        this.wait = size >> 1;
      }
      this.wait -= 1;
      for (let c = 0; c < out.length; c += 1) out[c][i] = 0;
      for (const head of this.heads) {
        const fade = 0.5 - 0.5 * Math.cos((2 * Math.PI * head.age) / size);
        const whole = Math.floor(head.at);
        const part = head.at - whole;
        for (let c = 0; c < out.length; c += 1) {
          const data = this.song[Math.min(c, this.song.length - 1)];
          const one = data[whole] || 0;
          out[c][i] += (one + ((data[whole + 1] || 0) - one) * part) * fade * this.gain;
        }
        head.at += pitch * this.rate;
        head.age += 1;
      }
      if (this.heads[0].age >= size) this.heads.shift();
    }
    return !(this.done && this.gain < 0.001);
  }
}

registerProcessor("scratch", Scratch);
