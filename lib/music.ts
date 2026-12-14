"use client";

// 연수원 1층 그래픽바이대신 전축. 직접 지은 짧은 곡을 Web Audio로 그 자리에서 연주한다.
// 음악 파일을 쓰지 않고, 내 기기에서만 들린다(같은 층 사람에게 보내지 않음).

export type Song = {
  id: string;
  name: string;
  bpm: number;
  /** 8분음표 하나에 한 칸. MIDI 번호, 0은 쉼표 */
  melody: number[];
  bass: number[];
};

// 스트레스 해소용 잔잔한 곡 (5음계, 느린 빠르기, 부드러운 소리)
export const SONGS: Song[] = [
  {
    id: "forest",
    name: "숲속 산책",
    bpm: 66,
    melody: [72, 0, 0, 74, 76, 0, 79, 0, 76, 0, 0, 0, 74, 0, 72, 0, 69, 0, 0, 72, 74, 0, 0, 0, 72, 0, 0, 0, 0, 0, 0, 0],
    bass: [48, 0, 0, 0, 55, 0, 0, 0, 45, 0, 0, 0, 52, 0, 0, 0, 41, 0, 0, 0, 48, 0, 0, 0, 43, 0, 0, 0, 48, 0, 0, 0],
  },
  {
    id: "breath",
    name: "느린 숨 고르기",
    bpm: 56,
    melody: [64, 0, 67, 0, 69, 0, 0, 0, 67, 0, 64, 0, 62, 0, 0, 0, 60, 0, 62, 0, 64, 0, 0, 0, 62, 0, 0, 0, 0, 0, 0, 0],
    bass: [48, 0, 0, 0, 0, 0, 0, 0, 45, 0, 0, 0, 0, 0, 0, 0, 41, 0, 0, 0, 0, 0, 0, 0, 43, 0, 0, 0, 0, 0, 0, 0],
  },
  {
    id: "cloud",
    name: "구름 위 낮잠",
    bpm: 72,
    melody: [76, 79, 84, 79, 76, 0, 0, 0, 74, 77, 81, 77, 74, 0, 0, 0, 72, 76, 79, 76, 72, 0, 0, 0, 71, 74, 79, 74, 71, 0, 0, 0],
    bass: [48, 0, 0, 0, 0, 0, 0, 0, 50, 0, 0, 0, 0, 0, 0, 0, 45, 0, 0, 0, 0, 0, 0, 0, 43, 0, 0, 0, 0, 0, 0, 0],
  },
];

let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  ctx ??= new Ctx();
  void ctx.resume();
  return ctx;
}
let master: GainNode | null = null;
let timer: ReturnType<typeof setInterval> | null = null;

const freq = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

function note(at: number, midi: number, dur: number, type: OscillatorType, vol: number, dest: GainNode | null = master) {
  if (!ctx || !dest) return;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq(midi);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(g).connect(dest);
  osc.start(at);
  osc.stop(at + dur + 0.05);
}

/** 곡을 처음부터 되풀이해서 튼다 */
export function playSong(song: Song) {
  stopMusic();
  // 전축 노래와 마을 배경음악이 겹치지 않게 한다
  stopBgm();
  const c = getCtx();
  if (!c) return;
  master = c.createGain();
  master.gain.value = 0.18;
  master.connect(c.destination);

  const step = 60 / song.bpm / 2;
  let i = 0;
  let next = c.currentTime + 0.1;
  const out = master;
  // 0.1초마다 앞으로 0.3초 안에 칠 음을 미리 예약한다
  timer = setInterval(() => {
    if (!ctx || master !== out) return;
    while (next < ctx.currentTime + 0.3) {
      const k = i % song.melody.length;
      // 음을 길게 끌어 잔잔하게 울리게 한다
      if (song.melody[k]) note(next, song.melody[k], step * 3, "sine", 0.4);
      if (song.bass[k]) note(next, song.bass[k], step * 7, "sine", 0.3);
      next += step;
      i += 1;
    }
  }, 100);
}

export function stopMusic() {
  if (timer) clearInterval(timer);
  timer = null;
  if (master && ctx) {
    const m = master;
    m.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05);
    setTimeout(() => m.disconnect(), 300);
  }
  master = null;
}

// ── 마을 배경음악 ──
// 마을 화면에서 각자 🎵 버튼으로 틀고 끈다. 내 기기에서만 들리고, 건물에 들어가거나 전축을 틀면 멈춘다.

export type BgmSong = {
  id: string;
  name: string;
  bpm: number;
  wave: OscillatorType;
  /** 오르골처럼 톡 튕기고 금방 사라지는 소리 */
  pluck?: boolean;
  /** [MIDI 번호(0은 쉼표), 8분음표 몇 칸] */
  melody: [number, number][];
  bass: [number, number][];
};

const twice = (notes: number[], len: number): [number, number][] => notes.map((m) => [m, len]);

/** 오르골: 화음을 한 칸씩 튕기고 마디 끝에 윗소리를 얹는다 */
function musicBoxMelody(): [number, number][] {
  const chords = [
    [72, 76, 79],
    [69, 72, 76],
    [65, 69, 72],
    [67, 71, 74],
  ];
  const tops = [84, 83, 81, 79, 84, 88, 86, 84];
  const out: [number, number][] = [];
  tops.forEach((top, bar) => {
    const [a, b, c] = chords[bar % 4];
    for (const m of [a, b, c, b + 12, c, b, top, b]) out.push([m < 80 ? m + 12 : m, 1]);
  });
  return out;
}

export const BGM_SONGS: BgmSong[] = [
  {
    id: "walk",
    name: "산책",
    bpm: 110,
    wave: "triangle",
    melody: [
      [72, 2], [74, 2], [76, 4], [79, 2], [76, 2], [74, 4],
      [72, 2], [74, 2], [76, 2], [79, 2], [81, 6], [0, 2],
      [79, 2], [76, 2], [74, 2], [72, 2], [74, 4], [76, 4],
      [72, 2], [69, 2], [67, 4], [72, 6], [0, 2],
    ],
    bass: [48, 48, 53, 53, 48, 48, 53, 53, 45, 45, 50, 50, 43, 43, 48, 48].map((m) => [m, 4] as [number, number]),
  },
  {
    id: "nap",
    name: "오후 낮잠",
    bpm: 76,
    wave: "sine",
    melody: [
      [76, 4], [74, 2], [72, 2], [74, 6], [0, 2],
      [72, 4], [69, 2], [67, 2], [69, 8],
      [72, 4], [74, 2], [76, 2], [79, 4], [76, 4],
      [74, 4], [72, 2], [74, 2], [72, 8],
    ],
    bass: twice([48, 43, 45, 41, 48, 45, 43, 48], 8),
  },
  {
    id: "musicbox",
    name: "오르골",
    bpm: 96,
    wave: "sine",
    pluck: true,
    melody: musicBoxMelody(),
    bass: twice([48, 45, 41, 43, 48, 45, 41, 43], 8),
  },
];

export function findBgm(id: string | null): BgmSong | null {
  return BGM_SONGS.find((s) => s.id === id) ?? null;
}

let bgmMaster: GainNode | null = null;
let bgmTimer: ReturnType<typeof setInterval> | null = null;

/** 한 바퀴 동안 칠 음을 미리 예약하고, 한 바퀴의 길이(초)를 돌려준다 */
function scheduleBgm(song: BgmSong, start: number, dest: GainNode): number {
  const step = 60 / song.bpm / 2;
  let t = start;
  for (const [m, len] of song.melody) {
    const dur = song.pluck ? Math.min(len * step, 0.9) : len * step * 0.95;
    if (m) note(t, m, dur, song.wave, song.pluck ? 0.12 : 0.16, dest);
    t += len * step;
  }
  let b = start;
  for (const [m, len] of song.bass) {
    if (m) note(b, m, len * step, "sine", 0.12, dest);
    b += len * step;
  }
  return t - start;
}

/** 마을 배경음악을 처음부터 되풀이해서 튼다 */
export function playBgm(song: BgmSong) {
  stopBgm();
  stopMusic();
  const c = getCtx();
  if (!c) return;
  const out = c.createGain();
  out.gain.value = 0.3;
  out.connect(c.destination);
  bgmMaster = out;
  let next = c.currentTime + 0.1;
  // 다음 바퀴가 0.5초 안으로 다가오면 한 바퀴를 통째로 예약한다
  const tick = () => {
    if (!ctx || bgmMaster !== out) return;
    while (next < ctx.currentTime + 0.5) next += scheduleBgm(song, Math.max(next, ctx.currentTime + 0.05), out);
  };
  tick();
  bgmTimer = setInterval(tick, 200);
}

export function stopBgm() {
  if (bgmTimer) clearInterval(bgmTimer);
  bgmTimer = null;
  if (bgmMaster && ctx) {
    const m = bgmMaster;
    m.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05);
    setTimeout(() => m.disconnect(), 300);
  }
  bgmMaster = null;
}

/** 휴대폰이 소리를 막아 둔 상태(화면을 아직 누르지 않음)면, 다음에 누를 때 소리를 켠다 */
export function resumeAudio() {
  if (ctx && ctx.state !== "running") void ctx.resume();
}
