// All sound is synthesised with Web Audio, nothing is loaded: an engine of two detuned saws whose
// pitch follows revs through six gears, tyre squeal from filtered noise, start beeps, a boost whoosh,
// wall thumps, and a short menu tune on a five-note pelog-like scale.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engine = null;
  let squeal = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    return ctx;
  }

  function noiseBuffer() {
    const len = ctx.sampleRate * 1;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  function startEngine() {
    if (!ensure() || engine) return;
    const a = ctx.createOscillator();
    const b = ctx.createOscillator();
    a.type = 'sawtooth';
    b.type = 'square';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    a.connect(filter);
    b.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    a.start();
    b.start();
    engine = { a, b, filter, gain };

    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer();
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2400;
    bp.Q.value = 3;
    const sg = ctx.createGain();
    sg.gain.value = 0;
    src.connect(bp);
    bp.connect(sg);
    sg.connect(master);
    src.start();
    squeal = { src, bp, gain: sg };
  }

  function stopEngine() {
    if (!engine) return;
    engine.a.stop();
    engine.b.stop();
    squeal.src.stop();
    engine = null;
    squeal = null;
  }

  function beep(freq, dur, type = 'square', vol = 0.25) {
    if (!ensure() || muted) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g);
    g.connect(master);
    o.start();
    o.stop(ctx.currentTime + dur);
  }

  function thump(vol) {
    if (!ensure() || muted) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(120, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(40, ctx.currentTime + 0.25);
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    o.connect(g);
    g.connect(master);
    o.start();
    o.stop(ctx.currentTime + 0.32);
  }

  function whoosh() {
    if (!ensure() || muted) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer();
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(400, ctx.currentTime);
    f.frequency.exponentialRampToValueAtTime(3000, ctx.currentTime + 0.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.4, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start();
    src.stop(ctx.currentTime + 0.62);
  }

  // A short phrase on a five-note scale (roughly pelog: 1 2 3 5 6), played as a title jingle.
  function jingle() {
    if (!ensure() || muted) return;
    const scale = [293.7, 311.1, 370, 440, 466.2, 587.3];
    const notes = [0, 2, 3, 5, 3, 4, 2, 0];
    notes.forEach((n, k) => {
      const t = ctx.currentTime + k * 0.16;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = scale[n];
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      o.connect(g);
      g.connect(master);
      o.start(t);
      o.stop(t + 0.52);
    });
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume();
    },
    startEngine,
    stopEngine,
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    /** Follows the player's car: revs through gears, squeal with slip, louder on throttle. */
    updateCar(car) {
      if (!engine || !ctx) return;
      const kmh = Math.max(0, car.speed * 3.6);
      const gear = Math.min(5, Math.floor(kmh / 42));
      const inGear = (kmh - gear * 42) / 42;
      const rpm = 0.25 + inGear * 0.75 + (car.speed < 1 && car.input.throttle ? 0.4 : 0);
      const base = 55 + rpm * 120 + gear * 6;
      const t = ctx.currentTime;
      engine.a.frequency.setTargetAtTime(base, t, 0.03);
      engine.b.frequency.setTargetAtTime(base * 0.502, t, 0.03);
      engine.filter.frequency.setTargetAtTime(500 + rpm * 1800 + (car.input.throttle ? 600 : 0), t, 0.05);
      engine.gain.gain.setTargetAtTime(0.07 + car.input.throttle * 0.07, t, 0.05);
      const slip = car.drifting ? 0.18 : Math.max(0, Math.min(0.15, (car.slip - 2.5) * 0.03));
      squeal.gain.gain.setTargetAtTime(car.offroad ? 0 : slip, t, 0.04);
      squeal.bp.frequency.setTargetAtTime(1800 + car.slip * 60, t, 0.05);
    },
    event(type) {
      if (type === 'light') beep(440, 0.25);
      else if (type === 'go') beep(880, 0.5);
      else if (type === 'boost') whoosh();
      else if (type === 'crash') thump(0.8);
      else if (type === 'scrape' || type === 'bump') thump(0.25);
      else if (type === 'lap') beep(660, 0.15, 'triangle');
      else if (type === 'final-lap') { beep(660, 0.15, 'triangle'); setTimeout(() => beep(880, 0.3, 'triangle'), 160); }
      else if (type === 'finish') jingle();
      else if (type === 'menu') beep(520, 0.06, 'triangle', 0.15);
      else if (type === 'title') jingle();
    },
  };
}
