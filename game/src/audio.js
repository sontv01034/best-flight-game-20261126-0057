// Ridge Runner — all sound is synthesised with WebAudio: an engine drone
// that follows the throttle, wind that follows the speed, a two-note chime
// for each ring, a thud for a landing and a burst for a crash. No audio
// files, so the game stays offline and under the size cap.
export function createAudio() {
  let context = null;
  let master = null;
  let engineOscA = null;
  let engineOscB = null;
  let engineGain = null;
  let engineFilter = null;
  let windGain = null;
  let windSource = null;
  let muted = false;
  try {
    muted = window.localStorage.getItem('ridge-runner.muted') === '1';
  } catch {
    muted = false;
  }

  /** Must be called from a user gesture (or the first frame) to unlock audio. */
  function ensure() {
    if (context) {
      if (context.state === 'suspended') void context.resume();
      return;
    }
    const AudioContextClass = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContextClass) return;
    context = new AudioContextClass();
    master = context.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(context.destination);

    // Engine: two detuned saws through a low-pass, pitched by throttle.
    engineOscA = context.createOscillator();
    engineOscA.type = 'sawtooth';
    engineOscA.frequency.value = 62;
    engineOscB = context.createOscillator();
    engineOscB.type = 'square';
    engineOscB.frequency.value = 31;
    engineFilter = context.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 320;
    engineGain = context.createGain();
    engineGain.gain.value = 0;
    engineOscA.connect(engineFilter);
    engineOscB.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(master);
    engineOscA.start();
    engineOscB.start();

    // Wind: looped white noise through a band-pass.
    const length = context.sampleRate * 2;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    windSource = context.createBufferSource();
    windSource.buffer = buffer;
    windSource.loop = true;
    const windFilter = context.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.6;
    windGain = context.createGain();
    windGain.gain.value = 0;
    windSource.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    windSource.start();
  }

  /** Per-frame: engine pitch follows throttle, wind follows airspeed. */
  function update(throttle, speed01, running) {
    if (!context) return;
    const now = context.currentTime;
    const targetEngine = running ? 0.05 + throttle * 0.11 : 0;
    engineGain.gain.setTargetAtTime(targetEngine, now, 0.08);
    engineOscA.frequency.setTargetAtTime(58 + throttle * 66, now, 0.1);
    engineOscB.frequency.setTargetAtTime(29 + throttle * 33, now, 0.1);
    engineFilter.frequency.setTargetAtTime(280 + throttle * 900, now, 0.1);
    windGain.gain.setTargetAtTime(running ? speed01 * 0.12 : 0, now, 0.15);
  }

  function blip(frequency, startAt, duration, type, volume) {
    if (!context) return;
    const osc = context.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, context.currentTime + startAt);
    gain.gain.linearRampToValueAtTime(volume, context.currentTime + startAt + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + startAt + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(context.currentTime + startAt);
    osc.stop(context.currentTime + startAt + duration + 0.05);
  }

  function ring() {
    blip(880, 0, 0.35, 'sine', 0.35);
    blip(1318.5, 0.09, 0.5, 'sine', 0.3);
  }

  function thud() {
    if (!context) return;
    const osc = context.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, context.currentTime);
    osc.frequency.exponentialRampToValueAtTime(38, context.currentTime + 0.25);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.5, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.3);
    osc.connect(gain);
    gain.connect(master);
    osc.start();
    osc.stop(context.currentTime + 0.35);
  }

  function crash() {
    if (!context) return;
    const length = context.sampleRate * 0.7;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    const gain = context.createGain();
    gain.gain.value = 0.7;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start();
    thud();
  }

  function toggleMute() {
    muted = !muted;
    try {
      window.localStorage.setItem('ridge-runner.muted', muted ? '1' : '0');
    } catch {
      // Storage can be off: the mute then lasts this visit only.
    }
    if (master) master.gain.value = muted ? 0 : 0.5;
    return muted;
  }

  return { ensure, update, ring, thud, crash, toggleMute, isMuted: () => muted };
}
