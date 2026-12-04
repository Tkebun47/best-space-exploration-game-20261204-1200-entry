// Synthesised sound only: every effect is built from WebAudio oscillators and
// filtered noise, so the game ships no audio files and makes no network request.
// The thrust hum is a live oscillator whose gain follows the throttle.

export function createAudio() {
  let context = null;
  let master = null;
  let thrustOsc = null;
  let thrustGain = null;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
      thrustOsc = context.createOscillator();
      thrustOsc.type = 'sawtooth';
      thrustOsc.frequency.value = 52;
      const lowpass = context.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 320;
      thrustGain = context.createGain();
      thrustGain.gain.value = 0;
      thrustOsc.connect(lowpass);
      lowpass.connect(thrustGain);
      thrustGain.connect(master);
      thrustOsc.start();
    } catch {
      context = null;
      return false;
    }
    return true;
  }

  /** Unlock the audio context from a user gesture (a key press or click). */
  function unlock() {
    if (!ensure()) return;
    if (context.state === 'suspended') context.resume().catch(() => {});
  }

  function tone(frequency, seconds, type, volume, when = 0, slideTo = null) {
    if (!ensure() || muted) return;
    const start = context.currentTime + when;
    const osc = context.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  function noise(seconds, volume, frequency, when = 0) {
    if (!ensure() || muted) return;
    const start = context.currentTime + when;
    const length = Math.max(1, Math.floor(context.sampleRate * seconds));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) data[index] = (Math.random() * 2 - 1) * (1 - index / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(start);
  }

  return {
    unlock,
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    /** Thrust hum follows the throttle, 0 (silent) to 1 (full). */
    setThrust(level) {
      if (!ensure()) return;
      const target = muted ? 0 : level * 0.14;
      thrustGain.gain.setTargetAtTime(target, context.currentTime, 0.08);
      thrustOsc.frequency.setTargetAtTime(52 + level * 38, context.currentTime, 0.1);
    },
    confirm() {
      tone(660, 0.09, 'sine', 0.25);
      tone(990, 0.12, 'sine', 0.2, 0.07);
    },
    scanTick() {
      tone(1180, 0.05, 'square', 0.08);
    },
    scanDone() {
      tone(523, 0.12, 'sine', 0.28);
      tone(659, 0.12, 'sine', 0.28, 0.09);
      tone(784, 0.22, 'sine', 0.3, 0.18);
    },
    discovery() {
      tone(392, 0.14, 'triangle', 0.3);
      tone(523, 0.14, 'triangle', 0.3, 0.1);
      tone(659, 0.18, 'triangle', 0.3, 0.2);
      tone(1047, 0.3, 'sine', 0.22, 0.3);
    },
    refuel() {
      tone(440, 0.1, 'sine', 0.2);
      tone(587, 0.1, 'sine', 0.2, 0.09);
      tone(880, 0.16, 'sine', 0.22, 0.18);
    },
    damage() {
      noise(0.22, 0.5, 220);
      tone(110, 0.25, 'sawtooth', 0.3, 0, 55);
    },
    flareAlarm() {
      tone(880, 0.16, 'square', 0.14);
      tone(880, 0.16, 'square', 0.14, 0.22);
      tone(660, 0.2, 'square', 0.14, 0.44);
    },
    win() {
      const notes = [523, 659, 784, 1047, 784, 1047, 1319];
      notes.forEach((note, index) => tone(note, 0.22, 'triangle', 0.28, index * 0.13));
    },
    lose() {
      tone(330, 0.3, 'sawtooth', 0.22, 0, 220);
      tone(220, 0.5, 'sawtooth', 0.22, 0.28, 110);
    },
  };
}
