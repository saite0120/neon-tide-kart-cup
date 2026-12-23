// Procedural WebAudio: engine hum, drift skid, pickups and a harbour groove.
// Everything is synthesised, so the game ships no sound files at all.

export function createAudio() {
  let context = null;
  let master = null;
  let engineOscillator = null;
  let engineGain = null;
  let skidSource = null;
  let skidGain = null;
  let musicTimer = 0;
  let musicStep = 0;
  let muted = false;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume();
      return true;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    context = new AudioCtor();
    master = context.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(context.destination);

    engineOscillator = context.createOscillator();
    engineOscillator.type = 'sawtooth';
    engineOscillator.frequency.value = 70;
    const engineFilter = context.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 620;
    engineGain = context.createGain();
    engineGain.gain.value = 0;
    engineOscillator.connect(engineFilter).connect(engineGain).connect(master);
    engineOscillator.start();

    const noiseLength = context.sampleRate;
    const noiseBuffer = context.createBuffer(1, noiseLength, context.sampleRate);
    const channel = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseLength; i++) channel[i] = Math.random() * 2 - 1;
    skidSource = context.createBufferSource();
    skidSource.buffer = noiseBuffer;
    skidSource.loop = true;
    const skidFilter = context.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 1400;
    skidFilter.Q.value = 1.4;
    skidGain = context.createGain();
    skidGain.gain.value = 0;
    skidSource.connect(skidFilter).connect(skidGain).connect(master);
    skidSource.start();
    return true;
  }

  function tone(frequency, seconds, type = 'sine', volume = 0.22, slideTo = null, delay = 0) {
    if (!context) return;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    oscillator.connect(gain).connect(master);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.02);
  }

  function noiseBurst(seconds, volume, filterFrequency) {
    if (!context) return;
    const length = Math.floor(context.sampleRate * seconds);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) channel[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFrequency;
    const gain = context.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(master);
    source.start();
  }

  const bassLine = [110, 0, 110, 0, 131, 0, 98, 0, 110, 0, 110, 0, 165, 0, 147, 0];
  const sparkle = [440, 554, 659, 554, 587, 659, 880, 659, 440, 554, 659, 784, 659, 587, 554, 0];

  return {
    unlock() { ensure(); },
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    update(dt, speedRatio, drifting, racing) {
      if (!context) return;
      const now = context.currentTime;
      engineOscillator.frequency.setTargetAtTime(68 + speedRatio * 190, now, 0.06);
      engineGain.gain.setTargetAtTime(racing ? 0.035 + speedRatio * 0.05 : 0, now, 0.09);
      skidGain.gain.setTargetAtTime(drifting && racing ? 0.055 : 0, now, 0.05);
      if (!racing) return;
      musicTimer -= dt;
      if (musicTimer <= 0) {
        musicTimer = 0.21;
        const bass = bassLine[musicStep % bassLine.length];
        const lead = sparkle[musicStep % sparkle.length];
        if (bass) tone(bass, 0.19, 'triangle', 0.11);
        if (lead && musicStep % 2 === 0) tone(lead, 0.16, 'sine', 0.045);
        musicStep++;
      }
    },
    countdown(final) { tone(final ? 880 : 440, final ? 0.5 : 0.22, 'square', 0.16); },
    pickup() { tone(660, 0.12, 'sine', 0.2); tone(880, 0.14, 'sine', 0.2, null, 0.07); tone(1320, 0.2, 'sine', 0.18, null, 0.14); },
    boost() { noiseBurst(0.55, 0.22, 2600); tone(320, 0.5, 'sawtooth', 0.1, 980); },
    shield() { tone(520, 0.35, 'sine', 0.18, 780); },
    drop() { tone(300, 0.25, 'sine', 0.16, 120); },
    spin() { tone(700, 0.7, 'square', 0.13, 160); noiseBurst(0.4, 0.12, 900); },
    bump() { noiseBurst(0.14, 0.2, 500); tone(120, 0.16, 'sine', 0.2, 70); },
    lap(final) {
      const notes = final ? [523, 659, 784, 1047] : [523, 784];
      notes.forEach((note, i) => tone(note, 0.24, 'triangle', 0.2, null, i * 0.11));
    },
    finish() { [523, 659, 784, 1047, 784, 1047].forEach((note, i) => tone(note, 0.34, 'triangle', 0.22, null, i * 0.14)); },
    click() { tone(740, 0.08, 'sine', 0.14); },
  };
}
