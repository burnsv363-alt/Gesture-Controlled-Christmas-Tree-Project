/**
 * Pure Web Audio API Christmas music box synthesizer.
 * Plays "Jingle Bells" & "We Wish You a Merry Christmas" without external MP3 assets.
 */

interface NoteEvent {
  freq: number;
  beats: number;
}

const NOTE_FREQ: Record<string, number> = {
  REST: 0,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  A5: 880.0,
};

const MELODY: NoteEvent[] = [
  // Jingle Bells chorus
  { freq: NOTE_FREQ.E5, beats: 1 },
  { freq: NOTE_FREQ.E5, beats: 1 },
  { freq: NOTE_FREQ.E5, beats: 2 },
  { freq: NOTE_FREQ.E5, beats: 1 },
  { freq: NOTE_FREQ.E5, beats: 1 },
  { freq: NOTE_FREQ.E5, beats: 2 },
  { freq: NOTE_FREQ.E5, beats: 1 },
  { freq: NOTE_FREQ.G5, beats: 1 },
  { freq: NOTE_FREQ.C5, beats: 1.5 },
  { freq: NOTE_FREQ.D5, beats: 0.5 },
  { freq: NOTE_FREQ.E5, beats: 4 },

  { freq: NOTE_FREQ.F5, beats: 1 },
  { freq: NOTE_FREQ.F5, beats: 1 },
  { freq: NOTE_FREQ.F5, beats: 1.5 },
  { freq: NOTE_FREQ.F5, beats: 0.5 },
  { freq: NOTE_FREQ.F5, beats: 1 },
  { freq: NOTE_FREQ.E5, beats: 1 },
  { freq: NOTE_FREQ.E5, beats: 1 },
  { freq: NOTE_FREQ.E5, beats: 0.5 },
  { freq: NOTE_FREQ.E5, beats: 0.5 },
  { freq: NOTE_FREQ.E5, beats: 1 },
  { freq: NOTE_FREQ.D5, beats: 1 },
  { freq: NOTE_FREQ.D5, beats: 1 },
  { freq: NOTE_FREQ.E5, beats: 1 },
  { freq: NOTE_FREQ.D5, beats: 2 },
  { freq: NOTE_FREQ.G5, beats: 2 },

  // Second half
  { freq: NOTE_FREQ.E5, beats: 1 },
  { freq: NOTE_FREQ.E5, beats: 1 },
  { freq: NOTE_FREQ.E5, beats: 2 },
  { freq: NOTE_FREQ.E5, beats: 1 },
  { freq: NOTE_FREQ.E5, beats: 1 },
  { freq: NOTE_FREQ.E5, beats: 2 },
  { freq: NOTE_FREQ.E5, beats: 1 },
  { freq: NOTE_FREQ.G5, beats: 1 },
  { freq: NOTE_FREQ.C5, beats: 1.5 },
  { freq: NOTE_FREQ.D5, beats: 0.5 },
  { freq: NOTE_FREQ.E5, beats: 4 },

  { freq: NOTE_FREQ.F5, beats: 1 },
  { freq: NOTE_FREQ.F5, beats: 1 },
  { freq: NOTE_FREQ.F5, beats: 1.5 },
  { freq: NOTE_FREQ.F5, beats: 0.5 },
  { freq: NOTE_FREQ.F5, beats: 1 },
  { freq: NOTE_FREQ.E5, beats: 1 },
  { freq: NOTE_FREQ.E5, beats: 1 },
  { freq: NOTE_FREQ.E5, beats: 0.5 },
  { freq: NOTE_FREQ.E5, beats: 0.5 },
  { freq: NOTE_FREQ.G5, beats: 1 },
  { freq: NOTE_FREQ.G5, beats: 1 },
  { freq: NOTE_FREQ.F5, beats: 1 },
  { freq: NOTE_FREQ.D5, beats: 1 },
  { freq: NOTE_FREQ.C5, beats: 3 },
  { freq: NOTE_FREQ.REST, beats: 1 },
];

export class ChristmasMusicBox {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private isPlaying = false;
  private noteIndex = 0;
  private timerId: number | null = null;
  private readonly beatSeconds = 0.34;
  private onPulse?: (intensity: number) => void;

  public setOnPulse(cb: (intensity: number) => void): void {
    this.onPulse = cb;
  }

  public get playing(): boolean {
    return this.isPlaying;
  }

  public toggle(): boolean {
    if (this.isPlaying) {
      this.stop();
    } else {
      this.start();
    }
    return this.isPlaying;
  }

  public start(): void {
    if (this.isPlaying) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.22;

      // Gentle stereo-ish delay echo for dreamy music box feel
      const delay = this.ctx.createDelay(1.0);
      delay.delayTime.value = 0.28;
      const feedback = this.ctx.createGain();
      feedback.gain.value = 0.28;

      delay.connect(feedback);
      feedback.connect(delay);
      delay.connect(this.ctx.destination);

      this.masterGain.connect(this.ctx.destination);
      this.masterGain.connect(delay);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    this.isPlaying = true;
    this.scheduleNext();
  }

  public stop(): void {
    this.isPlaying = false;
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  public playSparkleChime(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const now = this.ctx.currentTime;
    notes.forEach((freq, idx) => {
      this.triggerBell(freq, now + idx * 0.055, 0.55, 0.14);
    });
  }

  private scheduleNext(): void {
    if (!this.isPlaying || !this.ctx) return;
    const note = MELODY[this.noteIndex % MELODY.length];
    this.noteIndex = (this.noteIndex + 1) % MELODY.length;

    const durationSec = note.beats * this.beatSeconds;
    if (note.freq > 0) {
      const now = this.ctx.currentTime;
      this.triggerBell(note.freq, now, Math.max(0.45, durationSec * 1.15), 0.24);
      this.onPulse?.(note.beats >= 1.5 ? 1.0 : 0.65);
      // Soft octave-lower accompaniment on downbeats
      if (note.beats >= 1.5) {
        this.triggerBell(note.freq * 0.5, now, durationSec * 1.4, 0.08);
      }
    }

    this.timerId = window.setTimeout(() => this.scheduleNext(), durationSec * 1000);
  }

  private triggerBell(freq: number, startTime: number, decay: number, peakGain: number): void {
    if (!this.ctx || !this.masterGain) return;

    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    const overtoneEnv = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    // Metallic music-box tine harmonic
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2.0, startTime);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + decay);

    overtoneEnv.gain.setValueAtTime(0.0001, startTime);
    overtoneEnv.gain.exponentialRampToValueAtTime(peakGain * 0.28, startTime + 0.008);
    overtoneEnv.gain.exponentialRampToValueAtTime(0.0001, startTime + decay * 0.38);

    osc.connect(env);
    overtone.connect(overtoneEnv);
    env.connect(this.masterGain);
    overtoneEnv.connect(this.masterGain);

    osc.start(startTime);
    overtone.start(startTime);
    osc.stop(startTime + decay + 0.05);
    overtone.stop(startTime + decay + 0.05);
  }
}
