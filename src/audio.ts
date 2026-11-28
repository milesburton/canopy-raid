import type { GameEvent, ShotKind } from "./sim/types.ts";

/** All sound is synthesised; there are no audio files. */
export const createAudio = () => {
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  let rotor: GainNode | null = null;
  let jet: GainNode | null = null;
  let prop: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let muted = false;
  const lastPlayed = new Map<string, number>();

  const burst = (frequency: number, seconds: number, volume: number, sweep = 1) => {
    if (!context || !master || !noise) return;
    const now = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(frequency, now);
    filter.frequency.exponentialRampToValueAtTime(frequency * sweep, now + seconds);
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    source.connect(filter).connect(gain).connect(master);
    source.start(now, Math.random() * 0.5, seconds);
  };

  const tone = (frequency: number, delay: number) => {
    if (!context || !master) return;
    const at = context.currentTime + delay;
    const source = context.createOscillator();
    source.type = "square";
    source.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.12, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.14);
    source.connect(gain).connect(master);
    source.start(at);
    source.stop(at + 0.15);
  };

  /** A silent looping voice for passing aircraft, to be faded in as they approach. */
  const voice = (source: AudioScheduledSourceNode, cutoff: number): GainNode | null => {
    if (!context || !master) return null;
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(master);
    source.start();
    return gain;
  };

  const near = (distance: number, hearing: number) => Math.max(0, 1 - distance / hearing) ** 2;

  const FIRE: Readonly<Record<ShotKind, () => void>> = {
    cannon: () => burst(1800, 0.07, 0.25),
    rocket: () => burst(500, 0.45, 0.35, 5),
    missile: () => burst(300, 0.8, 0.4, 8),
    bullet: () => burst(2600, 0.04, 0.08),
    flak: () => burst(700, 0.12, 0.2),
    sam: () => {
      tone(880, 0);
      tone(880, 0.18);
      burst(250, 0.9, 0.3, 6);
    },
  };

  return {
    /** Browsers only allow sound after a key press, so call this from one. */
    start: () => {
      if (context) {
        void context.resume();
        return;
      }
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.6;
      master.connect(context.destination);
      noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      const source = context.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 240;
      const chop = context.createGain();
      chop.gain.value = 0.5;
      const blade = context.createOscillator();
      blade.type = "sawtooth";
      blade.frequency.value = 13;
      const depth = context.createGain();
      depth.gain.value = 0.45;
      blade.connect(depth).connect(chop.gain);
      rotor = context.createGain();
      rotor.gain.value = 0;
      source.connect(filter).connect(chop).connect(rotor).connect(master);
      source.start();
      blade.start();
      const roar = context.createBufferSource();
      roar.buffer = noise;
      roar.loop = true;
      jet = voice(roar, 900);
      const drone = context.createOscillator();
      drone.type = "sawtooth";
      drone.frequency.value = 96;
      prop = voice(drone, 420);
    },
    setMuted: (on: boolean) => {
      muted = on;
      if (master) master.gain.value = muted ? 0 : 0.6;
    },
    rotor: (on: boolean) => {
      if (rotor && context) rotor.gain.setTargetAtTime(on ? 0.5 : 0, context.currentTime, 0.2);
    },
    /** Fades other aircraft in and out according to how near they are. */
    traffic: (distances: { readonly jet: number; readonly prop: number }, on: boolean) => {
      if (!context || !jet || !prop) return;
      const now = context.currentTime;
      jet.gain.setTargetAtTime(on ? near(distances.jet, 420) * 0.9 : 0, now, 0.25);
      prop.gain.setTargetAtTime(on ? near(distances.prop, 220) * 0.25 : 0, now, 0.25);
    },
    play: (events: readonly GameEvent[]) => {
      if (!context) return;
      for (const event of events) {
        const key = event.type === "fire" ? event.weapon : event.type;
        // Avoid stacking identical sounds into a roar.
        if (context.currentTime - (lastPlayed.get(key) ?? -1) < 0.06) continue;
        lastPlayed.set(key, context.currentTime);
        if (event.type === "fire") FIRE[event.weapon]();
        else if (event.type === "explosion")
          burst(600, 0.7, Math.min(0.8, event.size * 0.18), 0.15);
        else if (event.type === "hit") burst(3000, 0.08, 0.18, 0.4);
        else if (event.type === "pickup") {
          tone(523, 0);
          tone(784, 0.1);
        }
      }
    },
  };
};
