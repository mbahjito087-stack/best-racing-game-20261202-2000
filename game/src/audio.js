// Synthesised sound, no audio files: an engine hum that follows speed, a
// skid hiss, a countdown beep, a lap chime and a finish fanfare — all from
// one WebAudio graph built on the first user gesture. Every call is guarded,
// so a browser without audio (or a headless one) never breaks the game.
export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineGain = null;
  let skidSource = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(context.destination);
      engineOsc.start();
      // Looping noise for the skid: a 1 s buffer of static, replayed.
      const length = context.sampleRate;
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      skidSource = context.createBufferSource();
      skidSource.buffer = buffer;
      skidSource.loop = true;
      const skidFilter = context.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1400;
      skidGain = context.createGain();
      skidGain.gain.value = 0;
      skidSource.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(context.destination);
      skidSource.start();
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, when, duration, volume, type) {
    if (!context) return;
    try {
      const osc = context.createOscillator();
      osc.type = type || 'sine';
      osc.frequency.value = freq;
      const gain = context.createGain();
      gain.gain.setValueAtTime(0, when);
      gain.gain.linearRampToValueAtTime(volume, when + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, when + duration);
      osc.connect(gain);
      gain.connect(context.destination);
      osc.start(when);
      osc.stop(when + duration + 0.05);
    } catch {
      // A beep is garnish; never let it stop the game.
    }
  }

  return {
    /** Call from any user gesture; also resumes a suspended context. */
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (skidGain) skidGain.gain.value = 0;
      return muted;
    },
    isMuted() {
      return muted;
    },
    /** Continuous engine + skid, called every frame with the player's state. */
    update(speedRatio, drifting, racing) {
      if (!context || muted) return;
      try {
        const target = racing ? 0.045 + speedRatio * 0.05 : 0;
        engineGain.gain.setTargetAtTime(target, context.currentTime, 0.08);
        engineOsc.frequency.setTargetAtTime(55 + speedRatio * 165, context.currentTime, 0.06);
        skidGain.gain.setTargetAtTime(drifting && racing ? 0.05 : 0, context.currentTime, 0.05);
      } catch {
        // Ignore audio glitches.
      }
    },
    countBeep(final) {
      if (!ensure() || muted) return;
      beep(final ? 880 : 440, context.currentTime, final ? 0.5 : 0.18, 0.22);
    },
    lapChime() {
      if (!ensure() || muted) return;
      const now = context.currentTime;
      beep(660, now, 0.16, 0.2);
      beep(990, now + 0.12, 0.24, 0.2);
    },
    fanfare() {
      if (!ensure() || muted) return;
      const now = context.currentTime;
      [523, 659, 784, 1047].forEach((freq, index) => {
        beep(freq, now + index * 0.14, 0.3, 0.22, 'triangle');
      });
    },
    bump() {
      if (!ensure() || muted) return;
      beep(140, context.currentTime, 0.12, 0.25, 'square');
    },
  };
}
