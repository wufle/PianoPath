/**
 * Background sounds for the jam: a restaurant, a pub, a stadium, the beach,
 * a campfire (src/music/ambience.ts describes them).
 *
 * Each place is a real recording looped, with recorded cheers and applause
 * (public/samples/ambience, CC0, made by scripts/make_ambience.py).
 *
 * If a recording can't be loaded, the place is built from noise, oscillators and
 * filters, rendered ahead of time in an OfflineAudioContext (so it doesn't
 * load the live audio), then looped. Two loops of different lengths play at
 * once so the pattern doesn't repeat noticeably. Little sounds (a clink, a
 * laugh, a whistle) are rendered once into a small bank and dropped in at
 * random. Crowd reactions (cheers, applause) are rendered just before they're
 * needed.
 *
 * Everything goes into the app's main mix, so it is in recordings too.
 */
import { markAppSounding } from '../input/bus';
import {
  applausePlan,
  clapPlan,
  getVenue,
  laughPlan,
  poissonTimes,
  reaction,
  talkerPlan,
  wavePlan,
  whoopPlan,
  type CrowdEvent,
  type OneShot,
  type Reaction,
  type Syllable,
  type Venue,
  type VenueId,
} from '../music/ambience';
import { seeded } from '../music/band/arranger';
import { synth } from './synth';

const BED_RATE = 22050;
const SHOT_RATE = 44100;
/** Seconds of crossfade where each loop joins up with itself. */
const SEAM = 2;
const BED_SECONDS = [17, 23] as const;
/** Loudness of each background loop (RMS) before the volume slider. */
const BED_RMS = 0.05;
/** Peak loudness of the little sounds, relative to the background. */
const SHOT_LEVEL: Record<OneShot, number> = { cutlery: 0.12, glass: 0.13, laugh: 0.2, whistle: 0.1, whoop: 0.18 };
const BANK_SIZE = 6;

type Random = () => number;

// ------------------------------------------------------------ rendering helpers

function render(
  seconds: number,
  rate: number,
  seed: number,
  build: (ctx: OfflineAudioContext, out: AudioNode, random: Random) => void,
): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate);
  build(ctx, ctx.destination, seeded(seed));
  return ctx.startRendering();
}

function rms(buf: AudioBuffer): number {
  let sum = 0;
  let n = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < d.length; i++) sum += d[i]! * d[i]!;
    n += d.length;
  }
  return Math.sqrt(sum / Math.max(1, n));
}

function peak(buf: AudioBuffer): number {
  let p = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) for (const x of buf.getChannelData(c)) p = Math.max(p, Math.abs(x));
  return p;
}

function scale(buf: AudioBuffer, k: number): AudioBuffer {
  if (!Number.isFinite(k)) return buf;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < d.length; i++) d[i]! *= k;
  }
  return buf;
}

/** Fold the extra seconds at the end back over the start, so the loop has no join. */
function loopable(buf: AudioBuffer, seam: number): AudioBuffer {
  const fade = Math.floor(seam * buf.sampleRate);
  const length = buf.length - fade;
  const out = new AudioBuffer({ length, numberOfChannels: buf.numberOfChannels, sampleRate: buf.sampleRate });
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const src = buf.getChannelData(c);
    const dst = out.getChannelData(c);
    dst.set(src.subarray(0, length));
    for (let i = 0; i < fade; i++) {
      const x = i / fade;
      // Equal-power crossfade: the tail fades out as the start fades in.
      dst[i] = src[i]! * Math.sin((x * Math.PI) / 2) + src[length + i]! * Math.cos((x * Math.PI) / 2);
    }
  }
  return out;
}

function noise(ctx: BaseAudioContext, seconds: number, color: 'white' | 'pink' | 'brown', random: Random): AudioBuffer {
  const len = Math.ceil(seconds * ctx.sampleRate);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = random() * 2 - 1;
    if (color === 'white') d[i] = w;
    else if (color === 'pink') {
      // Paul Kellet's quick pink filter.
      b0 = 0.99765 * b0 + w * 0.099046;
      b1 = 0.963 * b1 + w * 0.2965164;
      b2 = 0.57 * b2 + w * 1.0526913;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
    } else {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    }
  }
  return buf;
}

function roomImpulse(ctx: BaseAudioContext, seconds: number, random: Random): AudioBuffer {
  const len = Math.ceil(seconds * ctx.sampleRate);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const k = 0.4 + 0.5 * t;
      lp = lp * k + (random() * 2 - 1) * (1 - k);
      d[i] = lp * Math.exp(-5 * t);
    }
  }
  return buf;
}

/** Where to plug sounds in: straight out, plus some room echo for indoor places. */
function room(ctx: BaseAudioContext, out: AudioNode, seconds: number, wet: number, random: Random): AudioNode {
  const input = ctx.createGain();
  input.connect(out);
  if (seconds > 0) {
    const verb = ctx.createConvolver();
    verb.buffer = roomImpulse(ctx, seconds, random);
    const g = ctx.createGain();
    g.gain.value = wet;
    input.connect(verb).connect(g).connect(out);
  }
  return input;
}

function panned(ctx: BaseAudioContext, dest: AudioNode, pan: number): AudioNode {
  const p = ctx.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan));
  p.connect(dest);
  return p;
}

/** A looping noise source starting somewhere random in the buffer. */
function noiseSource(ctx: BaseAudioContext, buf: AudioBuffer, random: Random, at = 0): AudioBufferSourceNode {
  const s = ctx.createBufferSource();
  s.buffer = buf;
  s.loop = true;
  s.start(at, random() * buf.duration);
  return s;
}

// ------------------------------------------------------------ voices

interface VoiceOpts {
  pan: number;
  /** Low-pass, Hz (distance). */
  cutoff: number;
  level: number;
  /** How breathy (noise) the voice is. */
  breath: number;
  /** Bigger for higher voices (smaller mouths). */
  formants: number;
  offset?: number;
}

/** Made-up speech: a buzzing "voice box" through two moving vowel resonances. */
function voice(
  ctx: BaseAudioContext,
  dest: AudioNode,
  plan: Syllable[],
  white: AudioBuffer,
  o: VoiceOpts,
  random: Random,
) {
  if (plan.length === 0) return;
  const t0 = o.offset ?? 0;
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.value = plan[0]!.pitch;
  const src = ctx.createGain();
  src.gain.value = 0.5;
  osc.connect(src);
  const air = ctx.createGain();
  air.gain.value = o.breath;
  noiseSource(ctx, white, random, t0).connect(air).connect(src);

  const f1 = ctx.createBiquadFilter();
  f1.type = 'bandpass';
  f1.Q.value = 5;
  const f2 = ctx.createBiquadFilter();
  f2.type = 'bandpass';
  f2.Q.value = 7;
  const f2g = ctx.createGain();
  f2g.gain.value = 0.6;
  src.connect(f1);
  src.connect(f2).connect(f2g);
  const env = ctx.createGain();
  env.gain.value = 0;
  f1.connect(env);
  f2g.connect(env);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = o.cutoff;
  const level = ctx.createGain();
  level.gain.value = o.level;
  env
    .connect(lp)
    .connect(level)
    .connect(panned(ctx, dest, o.pan));

  for (const s of plan) {
    const t = t0 + s.t;
    osc.frequency.setValueAtTime(s.pitch, t);
    osc.frequency.linearRampToValueAtTime(s.pitchEnd, t + s.dur);
    f1.frequency.setTargetAtTime(s.f1 * o.formants, Math.max(0, t - 0.01), 0.02);
    f2.frequency.setTargetAtTime(s.f2 * o.formants, Math.max(0, t - 0.01), 0.02);
    env.gain.setTargetAtTime(s.level, t, 0.012);
    env.gain.setTargetAtTime(0, t + s.dur - 0.02, 0.025);
    // A puff of air at the start of a syllable sounds like a consonant.
    air.gain.setValueAtTime(o.breath + 0.5, t);
    air.gain.setTargetAtTime(o.breath, t + 0.02, 0.015);
  }
  const end = t0 + plan.at(-1)!.t + plan.at(-1)!.dur + 0.2;
  osc.start(t0);
  osc.stop(end);
}

function talker(
  ctx: BaseAudioContext,
  dest: AudioNode,
  plan: Syllable[],
  white: AudioBuffer,
  random: Random,
  o: Partial<VoiceOpts>,
) {
  const high = plan[0] ? plan[0].pitch > 165 : false;
  voice(
    ctx,
    dest,
    plan,
    white,
    {
      pan: random() * 1.6 - 0.8,
      cutoff: 2500,
      level: 1,
      breath: 0.12,
      formants: high ? 1.15 : 1,
      ...o,
    },
    random,
  );
}

// ------------------------------------------------------------ the places

function buildCrowd(ctx: BaseAudioContext, dest: AudioNode, v: Venue, seconds: number, random: Random) {
  const white = noise(ctx, 3, 'white', random);
  const crowd = v.crowd!;
  for (let i = 0; i < crowd.talkers; i++) {
    // Some tables are near (louder, clearer), most are further away.
    const far = random();
    talker(ctx, dest, talkerPlan(random, seconds), white, random, {
      cutoff: crowd.cutoff * (0.55 + 0.75 * (1 - far)),
      level: 0.25 + 0.75 * (1 - far) ** 2,
    });
  }
}

function buildRoar(ctx: BaseAudioContext, dest: AudioNode, seconds: number, random: Random) {
  const pink = noise(ctx, 4, 'pink', random);
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 650;
  band.Q.value = 0.5;
  const g = ctx.createGain();
  g.gain.value = 0.6;
  for (let t = 0; t < seconds; t += 1.5 + random() * 2) g.gain.setTargetAtTime(0.45 + random() * 0.4, t, 0.9);
  noiseSource(ctx, pink, random).connect(band).connect(g).connect(dest);
}

function buildWaves(ctx: BaseAudioContext, dest: AudioNode, seconds: number, random: Random) {
  const pink = noise(ctx, 4, 'pink', random);
  const brown = noise(ctx, 4, 'brown', random);
  for (const w of wavePlan(random, seconds)) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(300, 0);
    lp.frequency.setTargetAtTime(500 + 2600 * w.size, w.t, w.rise / 2);
    lp.frequency.setTargetAtTime(380, w.t + w.rise, w.fall / 2.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, 0);
    g.gain.setTargetAtTime(w.size, w.t, w.rise / 3);
    g.gain.setTargetAtTime(0, w.t + w.rise, w.fall / 3);
    const src = noiseSource(ctx, pink, random, w.t);
    src.stop(w.t + w.rise + w.fall * 2);
    src
      .connect(lp)
      .connect(g)
      .connect(panned(ctx, dest, random() * 0.8 - 0.4));
  }
  // The steady wash of the sea, and a breeze.
  const wash = ctx.createBiquadFilter();
  wash.type = 'lowpass';
  wash.frequency.value = 700;
  const washG = ctx.createGain();
  washG.gain.value = 0.12;
  noiseSource(ctx, pink, random).connect(wash).connect(washG).connect(dest);
  const wind = ctx.createBiquadFilter();
  wind.type = 'bandpass';
  wind.frequency.value = 320;
  wind.Q.value = 0.8;
  const windG = ctx.createGain();
  for (let t = 0; t < seconds; t += 2 + random() * 3) windG.gain.setTargetAtTime(0.04 + random() * 0.1, t, 1.5);
  noiseSource(ctx, brown, random).connect(wind).connect(windG).connect(dest);
}

function buildFire(ctx: BaseAudioContext, dest: AudioNode, seconds: number, random: Random) {
  const white = noise(ctx, 2, 'white', random);
  const brown = noise(ctx, 4, 'brown', random);
  // The low roar of the flames.
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 280;
  const roar = ctx.createGain();
  for (let t = 0; t < seconds; t += 0.4 + random()) roar.gain.setTargetAtTime(0.3 + random() * 0.35, t, 0.3);
  noiseSource(ctx, brown, random).connect(lp).connect(roar).connect(dest);
  // Crackles and the odd bigger pop.
  const crack = (t: number, lo: number, hi: number, len: number, level: number) => {
    const s = ctx.createBufferSource();
    s.buffer = white;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = lo + random() * (hi - lo);
    bp.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(level, t);
    g.gain.setTargetAtTime(0, t + 0.001, len / 3);
    s.connect(bp)
      .connect(g)
      .connect(panned(ctx, dest, random() * 1.2 - 0.6));
    s.start(t, random() * 1.5, len * 2);
  };
  for (const t of poissonTimes(random, 7, seconds)) crack(t, 1200, 5000, 0.004 + random() * 0.008, random() ** 2 * 0.9);
  for (const t of poissonTimes(random, 0.35, seconds)) crack(t, 500, 1300, 0.02, 0.9 + random() * 0.6);
  // Crickets: little three-pulse chirps, each cricket at its own pitch and pace.
  for (let c = 0; c < 3; c++) {
    const osc = ctx.createOscillator();
    osc.frequency.value = 4300 + random() * 500;
    const g = ctx.createGain();
    g.gain.value = 0;
    const level = 0.03 + random() * 0.04;
    const every = 0.75 + random() * 0.45;
    for (let t = random(); t < seconds; t += every * (0.92 + random() * 0.16)) {
      for (let p = 0; p < 3; p++) {
        const at = t + p * 0.032;
        g.gain.setTargetAtTime(level, at, 0.002);
        g.gain.setTargetAtTime(0, at + 0.014, 0.003);
      }
    }
    osc.connect(g).connect(panned(ctx, dest, c - 1));
    osc.start(0);
  }
}

/** One loop of a place's background. */
async function renderBed(v: Venue, seconds: number, seed: number): Promise<AudioBuffer> {
  const buf = await render(seconds + SEAM, BED_RATE, seed, (ctx, out, random) => {
    const dest = room(ctx, out, v.room, v.roar ? 0.7 : 0.35, random);
    if (v.crowd) buildCrowd(ctx, dest, v, seconds + SEAM, random);
    if (v.roar) buildRoar(ctx, dest, seconds + SEAM, random);
    if (v.waves) buildWaves(ctx, dest, seconds + SEAM, random);
    if (v.fire) buildFire(ctx, dest, seconds + SEAM, random);
  });
  return loopable(scale(buf, BED_RMS / Math.max(1e-6, rms(buf))), SEAM);
}

// ------------------------------------------------------------ little sounds and reactions

function whistle(ctx: BaseAudioContext, dest: AudioNode, t: number, random: Random) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  g.gain.value = 0;
  const f = 2300 + random() * 900;
  if (random() < 0.5) {
    // A two-note "wheet-whoo".
    osc.frequency.setValueAtTime(f * 0.55, t);
    osc.frequency.exponentialRampToValueAtTime(f, t + 0.22);
    osc.frequency.setValueAtTime(f * 0.6, t + 0.36);
    osc.frequency.exponentialRampToValueAtTime(f * 1.05, t + 0.56);
    osc.frequency.exponentialRampToValueAtTime(f * 0.5, t + 0.9);
    g.gain.setTargetAtTime(1, t, 0.02);
    g.gain.setTargetAtTime(0, t + 0.24, 0.02);
    g.gain.setTargetAtTime(1, t + 0.36, 0.02);
    g.gain.setTargetAtTime(0, t + 0.85, 0.04);
  } else {
    // A long, loud fingers-in-mouth whistle.
    osc.frequency.setValueAtTime(f, t);
    const vib = ctx.createOscillator();
    vib.frequency.value = 6;
    const depth = ctx.createGain();
    depth.gain.value = f * 0.01;
    vib.connect(depth).connect(osc.frequency);
    vib.start(t);
    vib.stop(t + 1.3);
    g.gain.setTargetAtTime(1, t, 0.03);
    g.gain.setTargetAtTime(0, t + 0.8 + random() * 0.4, 0.05);
  }
  osc.connect(g).connect(panned(ctx, dest, random() * 1.4 - 0.7));
  osc.start(t);
  osc.stop(t + 1.4);
}

function clink(ctx: BaseAudioContext, dest: AudioNode, kind: 'glass' | 'cutlery', random: Random) {
  const white = noise(ctx, 0.2, 'white', random);
  const hits = kind === 'glass' ? (random() < 0.4 ? 2 : 1) : 1 + Math.floor(random() * 3);
  let t = 0.01;
  for (let h = 0; h < hits; h++) {
    const f = kind === 'glass' ? 1900 + random() * 1600 : 2600 + random() * 2200;
    const partials = kind === 'glass' ? [1, 2.71, 5.2] : [1, 1.58, 2.4];
    const ring = kind === 'glass' ? 0.25 + random() * 0.3 : 0.03 + random() * 0.04;
    partials.forEach((m, i) => {
      const o = ctx.createOscillator();
      o.frequency.value = f * m * (1 + (random() - 0.5) * 0.01);
      const g = ctx.createGain();
      g.gain.setValueAtTime((0.5 / (i + 1)) * (0.6 + random() * 0.4), t);
      g.gain.setTargetAtTime(0, t, ring / (i + 1));
      o.connect(g).connect(dest);
      o.start(t);
      o.stop(t + ring * 5);
    });
    // The tap itself.
    const s = ctx.createBufferSource();
    s.buffer = white;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(kind === 'glass' ? 0.3 : 0.6, t);
    g.gain.setTargetAtTime(0, t, 0.004);
    s.connect(hp).connect(g).connect(dest);
    s.start(t, 0, 0.03);
    t += 0.02 + random() * (kind === 'glass' ? 0.03 : 0.12);
  }
}

async function renderShot(v: Venue, kind: OneShot, seed: number): Promise<AudioBuffer> {
  const seconds = kind === 'laugh' ? 2 : kind === 'whistle' ? 1.6 : 1.2;
  const buf = await render(seconds + v.room * 0.5, SHOT_RATE, seed, (ctx, out, random) => {
    const dest = room(ctx, out, Math.min(v.room, 2), 0.3, random);
    const white = noise(ctx, 1, 'white', random);
    const near = { pan: 0, cutoff: 3500 };
    if (kind === 'laugh') talker(ctx, dest, laughPlan(random), white, random, { ...near, breath: 0.45 });
    else if (kind === 'whoop') talker(ctx, dest, whoopPlan(random), white, random, { ...near, breath: 0.25 });
    else if (kind === 'whistle') whistle(ctx, dest, 0.02, random);
    else clink(ctx, dest, kind, random);
  });
  return scale(buf, 1 / Math.max(1e-6, peak(buf)));
}

/** Cheering and clapping, rendered for one moment. */
function renderReaction(v: Venue, r: Reaction, seed: number): Promise<AudioBuffer> {
  const seconds = Math.max(r.seconds, r.roar ? 4.5 : 0, r.whoops ? 2.5 : 0, 1.5) + 1;
  return render(seconds + v.room * 0.6, SHOT_RATE, seed, (ctx, out, random) => {
    const dest = room(ctx, out, Math.min(v.room, 2.5), v.roar ? 0.6 : 0.3, random);
    const white = noise(ctx, 2, 'white', random);
    const pink = noise(ctx, 3, 'pink', random);

    // Hands: each person's claps have their own tone and place.
    applausePlan(random, Math.min(r.clappers, 40), r.seconds).forEach((claps) => {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 800 + random() * 1500;
      bp.Q.value = 0.9;
      const g0 = ctx.createGain();
      g0.gain.value = 0.4 + random() * 0.6;
      bp.connect(g0).connect(panned(ctx, dest, random() * 1.8 - 0.9));
      for (const t of claps) {
        const s = ctx.createBufferSource();
        s.buffer = white;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.7 + random() * 0.3, t);
        g.gain.setTargetAtTime(0, t + 0.002, 0.009 + random() * 0.008);
        s.connect(g).connect(bp);
        s.start(t, random() * 1.8, 0.08);
      }
    });
    // A big crowd's applause is a wash of sound.
    if (r.clappers > 25) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1500;
      bp.Q.value = 0.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, 0);
      g.gain.setTargetAtTime(0.5, 0.2, 0.25);
      g.gain.setTargetAtTime(0, r.seconds * 0.7, r.seconds * 0.12);
      noiseSource(ctx, white, random).connect(bp).connect(g).connect(dest);
    }
    // The roar of a stadium swelling up.
    if (r.roar > 0) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 700;
      bp.Q.value = 0.45;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, 0);
      g.gain.setTargetAtTime(r.roar * 1.4, 0.05, 0.35);
      g.gain.setTargetAtTime(0, Math.max(1.8, r.seconds * 0.55), 0.9);
      noiseSource(ctx, pink, random).connect(bp).connect(g).connect(dest);
    }
    // "Woo!"s, early on.
    for (let i = 0; i < r.whoops; i++)
      talker(ctx, dest, whoopPlan(random), white, random, {
        offset: random() * Math.min(2, seconds * 0.5),
        breath: 0.25,
        cutoff: 1800 + random() * 2000,
        level: 0.3 + random() * 0.5,
      });
    for (let i = 0; i < r.whistles; i++) whistle(ctx, dest, 0.2 + random() * 1.5, random);
  }).then((buf) => {
    // Bigger crowds, bigger reactions.
    const target = 0.07 + 0.05 * Math.min(1, r.clappers / 25) + 0.06 * r.roar + (r.clappers ? 0 : 0.02);
    return scale(buf, target / Math.max(1e-6, rms(buf)));
  });
}

/** Takes of the crowd clapping along, one clap each. */
const CLAP_TAKES = 4;
/** How loud the crowd's clapping sits under the band. */
const CLAP_LEVEL = 0.55;

/** One clap from everyone who claps along here: each person a little early or late, with their own hands. */
function renderClaps(v: Venue): Promise<AudioBuffer[]> {
  if (v.clapAlong === 0) return Promise.resolve([]);
  return Promise.all(
    Array.from({ length: CLAP_TAKES }, (_, i) =>
      render(0.45 + Math.min(v.room, 2) * 0.5, SHOT_RATE, 900 + i * 53, (ctx, out, random) => {
        const dest = room(ctx, out, Math.min(v.room, 2), v.roar ? 0.45 : 0.25, random);
        const white = noise(ctx, 1, 'white', random);
        for (const t of clapPlan(random, Math.min(v.clapAlong, 40))) {
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = 900 + random() * 1500;
          bp.Q.value = 0.9;
          const s = ctx.createBufferSource();
          s.buffer = white;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.5 + random() * 0.5, t);
          g.gain.setTargetAtTime(0, t + 0.002, 0.01 + random() * 0.008);
          s.connect(g)
            .connect(bp)
            .connect(panned(ctx, dest, random() * 1.8 - 0.9));
          s.start(t, random() * 0.9, 0.08);
        }
      }).then((buf) => scale(buf, 0.12 / Math.max(1e-6, rms(buf)))),
    ),
  );
}

// ------------------------------------------------------------ playing

/** Whistles are pitched: keep the microphone from taking them for piano notes. */
function quietMic(seconds: number): void {
  for (let m = 93; m <= 106; m++) markAppSounding(m, seconds);
}

interface Loaded {
  venue: Venue;
  beds: AudioBuffer[];
  bank: Map<OneShot, AudioBuffer[]>;
  /** Recorded reactions (when the place is recorded). */
  reactions: Partial<Record<CrowdEvent, AudioBuffer>>;
  /** A few takes of the crowd clapping once, for clapping along (empty if nobody claps along here). */
  claps: AudioBuffer[];
}

const recordingCache = new Map<string, Promise<AudioBuffer>>();

function loadRecording(ctx: BaseAudioContext, name: string): Promise<AudioBuffer> {
  let p = recordingCache.get(name);
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}samples/ambience/${name}.mp3`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.statusText))))
      .then((data) => ctx.decodeAudioData(data));
    recordingCache.set(name, p);
    p.catch(() => recordingCache.delete(name));
  }
  return p;
}

export type AmbienceStatus = 'off' | 'loading' | 'on';

export class Ambience {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private bedGain: GainNode | null = null;
  private sources: AudioBufferSourceNode[] = [];
  private venueId: VenueId | null = null;
  private loaded: Loaded | null = null;
  private cache = new Map<VenueId, Promise<Loaded>>();
  private reactions = new Map<CrowdEvent, Promise<AudioBuffer> | null>();
  private token = 0;
  private volume = 0.5;
  private playing = false;
  private energy = 0;
  private timer: ReturnType<typeof setInterval> | undefined;
  private lastBig = -Infinity;
  private seed = 1;
  private listeners = new Set<() => void>();
  status: AmbienceStatus = 'off';

  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private setStatus(s: AmbienceStatus): void {
    if (s === this.status) return;
    this.status = s;
    this.listeners.forEach((fn) => fn());
  }

  /** Pick a place (null for none). Starts once the browser allows sound. */
  setVenue(id: VenueId | null): void {
    if (id === this.venueId) {
      if (id) this.wake();
      return;
    }
    this.venueId = id;
    // Anything still being made for the last place is no longer wanted.
    this.token++;
    this.stopBed();
    this.reactions.clear();
    this.loaded = null;
    this.setStatus('off');
    if (id) this.wake();
  }

  setVolume(v: number): void {
    this.volume = v;
    if (this.out && this.ctx) this.out.gain.setTargetAtTime(this.gain(), this.ctx.currentTime, 0.1);
  }

  private gain(): number {
    return 2 * this.volume * this.volume;
  }

  /** Is the band playing, and how big? People quieten down to listen; a stadium gets louder. */
  setActivity(playing: boolean, energy: number): void {
    this.playing = playing;
    this.energy = energy;
    if (!this.bedGain || !this.ctx || !this.loaded) return;
    const v = this.loaded.venue;
    const level = (playing ? v.whilePlaying : 1) * (v.roar && playing && energy === 2 ? 1.25 : 1);
    this.bedGain.gain.setTargetAtTime(level, this.ctx.currentTime, 1.2);
  }

  /** Call when sound becomes available (or to retry). */
  wake(): void {
    const id = this.venueId;
    if (!id) return;
    const g = synth.graph();
    if (!g) return;
    if (this.ctx !== g.ctx) {
      this.ctx = g.ctx;
      this.out = g.ctx.createGain();
      this.out.gain.value = this.gain();
      // Around the room echo: the place already sounds like itself (recorded or made up with its own room).
      this.out.connect(g.dry);
      this.loaded = null;
    }
    if (this.loaded || this.status === 'loading') return;
    const token = ++this.token;
    this.setStatus('loading');
    let load = this.cache.get(id);
    if (!load) {
      load = this.load(getVenue(id));
      this.cache.set(id, load);
      // A failed render shouldn't stick.
      load.catch(() => this.cache.delete(id));
    }
    load.then(
      (l) => {
        if (token !== this.token || this.venueId !== id) return;
        this.loaded = l;
        this.startBed(l);
        this.prepareReactions();
        this.setStatus('on');
      },
      () => token === this.token && this.setStatus('off'),
    );
  }

  private async load(v: Venue): Promise<Loaded> {
    try {
      return await this.loadRecorded(v);
    } catch {
      // No recordings (offline, or missing): make the place up instead.
      return this.loadMadeUp(v);
    }
  }

  private async loadRecorded(v: Venue): Promise<Loaded> {
    const ctx = this.ctx!;
    const rec = v.recordings;
    const bed = await loadRecording(ctx, rec.bed);
    const reactions: Loaded['reactions'] = {};
    await Promise.all(
      (['start', 'big', 'end'] as const).map(async (e) => {
        const name = rec[e];
        if (name) reactions[e] = await loadRecording(ctx, name).catch(() => undefined);
      }),
    );
    return { venue: v, beds: [bed], bank: new Map(), reactions, claps: await renderClaps(v) };
  }

  private async loadMadeUp(v: Venue): Promise<Loaded> {
    const beds = await Promise.all(BED_SECONDS.map((s, i) => renderBed(v, s, 100 + i * 17)));
    const bank = new Map<OneShot, AudioBuffer[]>();
    const kinds = new Set<OneShot>(Object.keys(v.events) as OneShot[]);
    for (const kind of kinds) {
      bank.set(kind, await Promise.all(Array.from({ length: BANK_SIZE }, (_, i) => renderShot(v, kind, 500 + i * 31))));
    }
    return { venue: v, beds, bank, reactions: {}, claps: await renderClaps(v) };
  }

  private startBed(l: Loaded): void {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    this.bedGain = ctx.createGain();
    this.bedGain.gain.setValueAtTime(0, now);
    this.bedGain.connect(this.out!);
    this.sources = l.beds.map((buf) => {
      const s = ctx.createBufferSource();
      s.buffer = buf;
      s.loop = true;
      const g = ctx.createGain();
      // Two made-up loops play at once; a recording plays alone.
      g.gain.value = l.beds.length > 1 ? 0.7 : 1;
      s.connect(g).connect(this.bedGain!);
      s.start(now, Math.random() * buf.duration);
      return s;
    });
    // Fades in from silence.
    this.setActivity(this.playing, this.energy);
    clearInterval(this.timer);
    this.timer = setInterval(() => this.sprinkle(0.2), 200);
  }

  private stopBed(): void {
    clearInterval(this.timer);
    this.timer = undefined;
    if (this.ctx && this.bedGain) {
      const now = this.ctx.currentTime;
      const g = this.bedGain;
      g.gain.cancelScheduledValues(now);
      g.gain.setTargetAtTime(0, now, 0.4);
      for (const s of this.sources) s.stop(now + 2.5);
      setTimeout(() => g.disconnect(), 3000);
    }
    this.sources = [];
    this.bedGain = null;
  }

  /** Little sounds now and then: a clink, a laugh, a whistle. */
  private sprinkle(dt: number): void {
    const l = this.loaded;
    if (!l || !this.ctx || this.ctx.state !== 'running') return;
    const chatter = this.playing ? l.venue.whilePlaying : 1;
    for (const [kind, perMinute] of Object.entries(l.venue.events) as [OneShot, number][]) {
      const talky = kind === 'laugh' || kind === 'whoop';
      const rate = (perMinute / 60) * (talky ? chatter : 1);
      if (Math.random() >= rate * dt) continue;
      const list = l.bank.get(kind);
      if (!list?.length) continue;
      this.playShot(list[Math.floor(Math.random() * list.length)]!, SHOT_LEVEL[kind] * (0.4 + Math.random() * 0.6));
      if (kind === 'whistle') quietMic(1.6);
    }
  }

  private playShot(buf: AudioBuffer, level: number, at = 0): void {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource();
    s.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = level;
    const p = ctx.createStereoPanner();
    p.pan.value = Math.random() * 1.4 - 0.7;
    s.connect(g).connect(p).connect(this.out!);
    s.start(Math.max(ctx.currentTime, at));
  }

  /** Render the next cheer and applause ahead of time, so they're ready the moment they're needed. */
  private prepareReactions(): void {
    const v = this.loaded?.venue;
    if (!v) return;
    for (const e of ['start', 'big', 'fill', 'end'] as const) {
      if (this.reactions.has(e) || this.loaded?.reactions[e]) continue;
      // After a fill, a recorded place uses the start of its recorded cheer.
      if (e === 'fill' && (this.loaded?.reactions.big || this.loaded?.reactions.start)) continue;
      const r = reaction(v, e);
      this.reactions.set(e, r ? renderReaction(v, r, this.seed++ * 7919) : null);
    }
  }

  /**
   * The crowd reacts to the band: cheering when it starts or goes big,
   * applause at the end. `delay` is in seconds from now.
   */
  react(e: CrowdEvent, delay = 0): void {
    const l = this.loaded;
    if (!l || !this.ctx) return;
    if (e === 'big') {
      const now = performance.now() / 1000;
      if (now - this.lastBig < 25) return;
      this.lastBig = now;
    }
    const at = this.ctx.currentTime + delay;
    const cheer = e === 'fill' && reaction(l.venue, 'fill') ? (l.reactions.big ?? l.reactions.start) : undefined;
    if (cheer) {
      // Just the first moments of the recorded cheer, softer, fading quickly.
      const s = this.ctx.createBufferSource();
      s.buffer = cheer;
      s.playbackRate.value = 0.96 + Math.random() * 0.08;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.55, at);
      g.gain.setTargetAtTime(0, at + 1.3, 0.35);
      s.connect(g).connect(this.out!);
      s.start(at);
      s.stop(at + 3.5);
      return;
    }
    const recorded = l.reactions[e];
    if (recorded) {
      const s = this.ctx.createBufferSource();
      s.buffer = recorded;
      // A touch faster or slower each time, so it never sounds exactly the same.
      s.playbackRate.value = 0.96 + Math.random() * 0.08;
      s.connect(this.out!);
      s.start(at);
      return;
    }
    const next = this.reactions.get(e);
    this.reactions.delete(e);
    this.prepareReactions();
    if (!next) return;
    const r = reaction(l.venue, e);
    void next.then((buf) => {
      if (this.loaded !== l || !this.ctx) return;
      if (r?.whistles) quietMic(delay + buf.duration);
      const s = this.ctx.createBufferSource();
      s.buffer = buf;
      s.connect(this.out!);
      s.start(Math.max(this.ctx.currentTime, at));
    });
  }

  /** The crowd claps once, at `at` on the audio clock, `level` loud (0–1: how many have joined in). */
  clap(at: number, level: number): void {
    const l = this.loaded;
    if (!l || !this.ctx || !l.claps.length || this.ctx.state !== 'running') return;
    const s = this.ctx.createBufferSource();
    s.buffer = l.claps[Math.floor(Math.random() * l.claps.length)]!;
    s.playbackRate.value = 0.97 + Math.random() * 0.06;
    const g = this.ctx.createGain();
    g.gain.value = CLAP_LEVEL * level * (0.85 + Math.random() * 0.3);
    s.connect(g).connect(this.out!);
    s.start(Math.max(this.ctx.currentTime, at));
  }

  /** Fade everything out (leaving the jam). */
  stop(): void {
    this.token++;
    this.stopBed();
    this.loaded = null;
    this.venueId = null;
    this.reactions.clear();
    this.setStatus('off');
  }
}
