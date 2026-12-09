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
