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

export const SONGS: Song[] = [
  {
    id: "morning",
    name: "아침 출근길",
    bpm: 120,
    melody: [72, 0, 76, 79, 76, 0, 72, 0, 74, 0, 77, 81, 79, 0, 77, 76, 72, 0, 76, 79, 81, 79, 77, 76, 74, 76, 74, 72, 72, 0, 0, 0],
    bass: [48, 0, 55, 0, 48, 0, 55, 0, 53, 0, 60, 0, 55, 0, 59, 0, 48, 0, 55, 0, 53, 0, 57, 0, 55, 0, 55, 0, 48, 0, 0, 0],
  },
  {
    id: "afternoon",
    name: "느긋한 오후",
    bpm: 84,
    melody: [69, 0, 72, 0, 76, 0, 74, 72, 71, 0, 0, 0, 67, 0, 0, 0, 65, 0, 69, 0, 72, 0, 71, 69, 67, 0, 0, 0, 0, 0, 0, 0],
    bass: [45, 0, 52, 0, 45, 0, 52, 0, 43, 0, 50, 0, 43, 0, 50, 0, 41, 0, 48, 0, 41, 0, 48, 0, 43, 0, 50, 0, 43, 0, 0, 0],
  },
  {
    id: "march",
    name: "퇴근 행진곡",
    bpm: 140,
    melody: [67, 67, 72, 0, 72, 74, 76, 0, 76, 77, 79, 0, 76, 0, 72, 0, 74, 74, 77, 0, 76, 74, 72, 0, 71, 72, 74, 71, 72, 0, 0, 0],
    bass: [48, 0, 55, 0, 48, 0, 55, 0, 48, 0, 55, 0, 48, 0, 55, 0, 43, 0, 50, 0, 48, 0, 55, 0, 43, 0, 43, 0, 48, 0, 0, 0],
  },
];

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let timer: ReturnType<typeof setInterval> | null = null;

const freq = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

function note(at: number, midi: number, dur: number, type: OscillatorType, vol: number) {
  if (!ctx || !master) return;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq(midi);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(g).connect(master);
  osc.start(at);
  osc.stop(at + dur + 0.05);
}

/** 곡을 처음부터 되풀이해서 튼다 */
export function playSong(song: Song) {
  stopMusic();
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  ctx ??= new Ctx();
  void ctx.resume();
  master = ctx.createGain();
  master.gain.value = 0.18;
  master.connect(ctx.destination);

  const step = 60 / song.bpm / 2;
  let i = 0;
  let next = ctx.currentTime + 0.1;
  const out = master;
  // 0.1초마다 앞으로 0.3초 안에 칠 음을 미리 예약한다
  timer = setInterval(() => {
    if (!ctx || master !== out) return;
    while (next < ctx.currentTime + 0.3) {
      const k = i % song.melody.length;
      if (song.melody[k]) note(next, song.melody[k], step * 1.6, "triangle", 0.5);
      if (song.bass[k]) note(next, song.bass[k], step * 1.9, "sine", 0.45);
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
