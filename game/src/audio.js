// Golden Boot FC — audio.js
// Every sound is synthesised with WebAudio: no audio files, no network.
// A whistle, a boot on the ball, a thud on the post, and a crowd that
// swells when the ball crosses the line. Muted until the first input,
// as browsers require.

export class SoundBoard {
  constructor() {
    this.context = null;
    this.muted = false;
    this.crowdGain = null;
    this.crowdNodes = null;
  }

  // Lazily created on the first user gesture.
  ensure() {
    if (this.context) {
      if (this.context.state === 'suspended') this.context.resume();
      return;
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    this.context = new AudioContext();
    this.startCrowdBed();
  }

  // A low looped crowd murmur: filtered noise at a low level, so a goal
  // swell has somewhere to rise from.
  startCrowdBed() {
    const ctx = this.context;
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.6;
    this.crowdGain = ctx.createGain();
    this.crowdGain.gain.value = 0.018;
    source.connect(filter).connect(this.crowdGain).connect(ctx.destination);
    source.start();
    this.crowdNodes = { source, filter };
  }

  swellCrowd(amount = 1) {
    if (!this.context || !this.crowdGain) return;
    const now = this.context.currentTime;
    const gain = this.crowdGain.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(0.018 + 0.11 * amount, now + 0.25);
    gain.exponentialRampToValueAtTime(0.018, now + 3.2);
  }

  tone({ frequency = 440, endFrequency = null, duration = 0.15, type = 'sine', volume = 0.2, when = 0 }) {
    if (!this.context) return;
    const ctx = this.context;
    const start = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);
    if (endFrequency !== null) osc.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  kick(power = 0.5) {
    // A short low thump: sine dropping from 160 Hz, louder with power.
    this.tone({ frequency: 160, endFrequency: 55, duration: 0.12, type: 'sine', volume: 0.12 + 0.3 * power });
    this.tone({ frequency: 900, endFrequency: 300, duration: 0.05, type: 'triangle', volume: 0.08 });
  }

  post() {
    // Metallic ring when the ball clips the woodwork.
    this.tone({ frequency: 620, duration: 0.35, type: 'square', volume: 0.07 });
    this.tone({ frequency: 930, duration: 0.3, type: 'sine', volume: 0.06 });
  }

  whistle(blasts = 1) {
    for (let i = 0; i < blasts; i++) {
      this.tone({ frequency: 2350, duration: 0.32, type: 'square', volume: 0.09, when: i * 0.45 });
      this.tone({ frequency: 2480, duration: 0.32, type: 'sine', volume: 0.05, when: i * 0.45 });
    }
  }

  goal() {
    this.whistle(1);
    this.swellCrowd(1);
    // A little rising cheer arpeggio under the crowd.
    [523, 659, 784, 1046].forEach((f, i) => {
      this.tone({ frequency: f, duration: 0.22, type: 'triangle', volume: 0.1, when: 0.1 + i * 0.09 });
    });
  }

  click() {
    this.tone({ frequency: 700, endFrequency: 500, duration: 0.06, type: 'sine', volume: 0.1 });
  }
}
