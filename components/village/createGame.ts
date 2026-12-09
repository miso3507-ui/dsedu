import * as Phaser from "phaser";
import type { BuildingId } from "@/lib/buildings";
import { BUILDING_NAMES } from "@/lib/buildings";
import { avatarDataUri } from "@/lib/avatar-svg";
import type { Avatar } from "@/lib/storage";
import {
  BENCHES,
  BUILDING_SPOTS,
  COLS,
  GRID,
  ROWS,
  TILE,
  benchAt,
  buildingAt,
  findPath,
  isWalkable,
  nearestWalkable,
  spotOf,
  type Bench,
  type Point,
} from "@/lib/village-map";

export type VillageOptions = {
  nickname: string;
  avatar: Avatar;
  fontFamily: string;
  start: Point;
  onEnter: (id: BuildingId) => void;
  /** 내 위치·자세가 바뀔 때 (동료에게 알리기) */
  onState?: (s: { x: number; y: number; pose: "stand" | "sit" | "swim" }) => void;
  /** 전광판: 내 캐릭터 없이 마을 전체를 한 화면에 보여 주고, 눌러도 아무 일도 없다 */
  viewer?: boolean;
};

/** 마을에 보이는 다른 사람 */
export type VillagePeer = { id: string; nickname: string; avatar: Avatar; x: number; y: number; pose: string };

export type VillageController = {
  destroy: () => void;
  walkToBuilding: (id: BuildingId) => void;
  greet: (text: string) => void;
  /** 가장 가까운 벤치로 걸어가 앉는다 */
  sitNearestBench: () => void;
  /** 연못 가로 걸어가 수영한다 */
  swim: () => void;
  /** 같은 마을 사람들을 그린다 (없어진 사람은 지운다) */
  setPeers: (peers: VillagePeer[]) => void;
  /** 다른 사람 머리 위에 말풍선 */
  sayPeer: (id: string, text: string) => void;
  /** 전광판 돋보기: 1.25배씩 크게(>1)·작게(<1) */
  zoomBy: (factor: number) => void;
  /** 전광판: 마을 전체가 다시 꼭 맞게 */
  resetView: () => void;
  /** 전광판: 사람들이 모인 곳을 크게 따라가며 보기 */
  followCrowd: () => void;
  /** 전광판: 마을을 옆으로 돌려 가로로 보기 */
  setLandscape: (on: boolean) => void;
};

const STEP_MS = 150;
const COLORS = {
  grassA: 0x9bd17a,
  grassB: 0x93ca71,
  path: 0xf2dfae,
  pathEdge: 0xe6cf98,
  water: 0x8fd3ee,
  waterEdge: 0x6cbfe0,
  trunk: 0x8a6244,
  leafDark: 0x5ea64a,
  leafLight: 0x74bd5c,
  text: "#4A3F35",
  bubble: 0xfff9ec,
};

/** id마다 정해진 작은 비켜서기 (가로 ±12px, 세로 ±7px) */
function spread(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return { x: ((h & 0xff) / 255 - 0.5) * 24, y: (((h >> 8) & 0xff) / 255 - 0.5) * 14 };
}

const center = (p: Point) => ({ x: p.x * TILE + TILE / 2, y: p.y * TILE + TILE / 2 });

class VillageScene extends Phaser.Scene {
  private opts: VillageOptions;
  private player!: Phaser.GameObjects.Container;
  private tile: Point;
  private walking: Phaser.Tweens.TweenChain | null = null;
  private marker!: Phaser.GameObjects.Graphics;
  /** 걸어갈 길에 찍는 점 (남은 칸만) */
  private trail!: Phaser.GameObjects.Graphics;
  private pendingTarget: BuildingId | null = null;
  private pendingSit: Bench | null = null;
  private sitting = false;
  private pendingSwim = false;
  private swimTween: Phaser.Tweens.Tween | null = null;
  private ripple: Phaser.GameObjects.Graphics | null = null;
  private peers = new Map<string, { c: Phaser.GameObjects.Container; sprite: Phaser.GameObjects.Image; pose: string; swim: Phaser.Tweens.Tween | null; ripple: Phaser.GameObjects.Graphics | null }>();
  private bubbles = new Map<Phaser.GameObjects.Container, Phaser.GameObjects.Container>();
  ready = false;
  queue: (() => void)[] = [];

  constructor(opts: VillageOptions) {
    super("village");
    this.opts = opts;
    this.tile = isWalkable(opts.start) ? opts.start : spotOf("home").door;
  }

  preload() {
    this.load.svg("me", avatarDataUri(this.opts.avatar), { width: 80, height: 92 });
  }

  create() {
    this.drawGround();
    this.drawBuildings();
    this.drawTrees();
    this.drawBenches();

    this.marker = this.add.graphics().setDepth(1);
    this.trail = this.add.graphics().setDepth(1);

    const pos = center(this.tile);
    this.player = this.makeCharacter("me", this.opts.nickname, pos.x, pos.y);

    const cam = this.cameras.main;
    if (this.opts.viewer) {
      this.player.setVisible(false);
      cam.setBounds(0, 0, COLS * TILE, ROWS * TILE);
      this.followCrowd();
      this.scale.on("resize", () => (this.following ? this.followCrowd() : this.fitWholeMap(false)));
      // 끌어서 둘러보기, 휠로 돋보기 (손대면 따라가기를 멈춘다)
      this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
        if (!p.isDown) return;
        this.following = false;
        // 화면에서 끈 방향을 (돌린 카메라 기준) 마을 방향으로 바꾼다
        const dx = p.x - p.prevPosition.x;
        const dy = p.y - p.prevPosition.y;
        const r = this.camRot;
        cam.scrollX -= (dx * Math.cos(r) + dy * Math.sin(r)) / cam.zoom;
        cam.scrollY -= (-dx * Math.sin(r) + dy * Math.cos(r)) / cam.zoom;
      });
      this.input.on("wheel", (_p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
        this.following = false;
        this.zoomBy(dy > 0 ? 1 / 1.15 : 1.15);
      });
      this.ready = true;
      for (const fn of this.queue.splice(0)) fn();
      return;
    }
    cam.setBounds(0, 0, COLS * TILE, ROWS * TILE);
    cam.startFollow(this.player, true, 0.15, 0.15);
    cam.centerOn(pos.x, pos.y);

    this.input.on("pointerup", (p: Phaser.Input.Pointer) => {
      if (p.getDistance() > 12) return; // 끌기는 무시
      this.handleTap(p.worldX, p.worldY);
    });

    this.ready = true;
    this.report();
    for (const fn of this.queue.splice(0)) fn();
  }

  private makeCharacter(texture: string, nickname: string, x: number, y: number) {
    const sprite = this.add.image(0, 0, texture).setScale(0.5).setOrigin(0.5, 0.85);
    const name = this.add.text(0, 14, nickname, this.textStyle(15)).setOrigin(0.5, 0).setResolution(2);
    const nameBg = this.add.graphics();
    nameBg.fillStyle(COLORS.bubble, 0.95);
    nameBg.fillRoundedRect(-name.width / 2 - 8, 13, name.width + 16, name.height + 2, 10);
    return this.add.container(x, y, [sprite, nameBg, name]).setDepth(y);
  }

  /** 전광판 돋보기 배율 (1 = 마을 전체가 꼭 맞음) */
  private viewZoom = 1;
  /** 전광판: 사람들이 모인 곳을 따라가는 중 */
  private following = false;

  /** 마을 가로가 화면을 꽉 채우게 크게 보고, 사람들 가운데로 천천히 따라간다 */
  followCrowd() {
    // 가로 보기는 마을 전체가 이미 크게 꽉 차서 따라갈 필요가 없다
    if (this.landscape) {
      this.fitWholeMap();
      return;
    }
    const cam = this.cameras.main;
    const fitH = this.scale.height / (ROWS * TILE);
    const fitW = this.scale.width / (COLS * TILE);
    this.viewZoom = Math.min(4, Math.max(1, Math.max(fitW, fitH * 1.6) / fitH));
    cam.setZoom(fitH * this.viewZoom);
    this.following = true;
  }

  update() {
    if (!this.opts.viewer || !this.following) return;
    const cam = this.cameras.main;
    let x = (COLS * TILE) / 2;
    let y = (ROWS * TILE) / 2;
    if (this.peers.size > 0) {
      x = 0;
      y = 0;
      for (const p of this.peers.values()) {
        x += p.c.x;
        y += p.c.y;
      }
      x /= this.peers.size;
      y /= this.peers.size;
    }
    const mid = cam.midPoint;
    cam.centerOn(mid.x + (x - mid.x) * 0.03, mid.y + (y - mid.y) * 0.03);
  }

  /** 전광판: 마을 전체가 화면에 꼭 맞게. recenter=false면 보던 곳을 그대로 둔다 */
  fitWholeMap(recenter = true) {
    const cam = this.cameras.main;
    const center = { x: cam.midPoint.x, y: cam.midPoint.y };
    if (recenter) {
      this.viewZoom = 1;
      this.following = false;
    }
    cam.setZoom(this.fitBase() * this.viewZoom);
    if (recenter || !this.ready) cam.centerOn((COLS * TILE) / 2, (ROWS * TILE) / 2);
    else cam.centerOn(center.x, center.y);
  }

  zoomBy(factor: number) {
    this.following = false;
    const cam = this.cameras.main;
    const center = { x: cam.midPoint.x, y: cam.midPoint.y };
    this.viewZoom = Math.min(4, Math.max(1, this.viewZoom * factor));
    cam.setZoom(this.fitBase() * this.viewZoom);
    cam.centerOn(center.x, center.y);
  }

  /** 내 위치·자세를 알린다 */
  private report() {
    const pose = this.swimTween ? "swim" : this.sitting ? "sit" : "stand";
    this.opts.onState?.({ x: Math.round(this.player.x), y: Math.round(this.player.y), pose });
  }

  private textStyle(size: number): Phaser.Types.GameObjects.Text.TextStyle {
    return { fontFamily: this.opts.fontFamily, fontSize: `${size}px`, color: COLORS.text };
  }

  private drawGround() {
    const g = this.add.graphics().setDepth(0);
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        g.fillStyle((x + y) % 2 === 0 ? COLORS.grassA : COLORS.grassB, 1);
        g.fillRect(x * TILE, y * TILE, TILE, TILE);
      }
    }
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const t = GRID[y][x];
        const px = x * TILE;
        const py = y * TILE;
        if (t === "path") {
          g.fillStyle(COLORS.pathEdge, 1);
          g.fillRoundedRect(px, py, TILE, TILE, 6);
          g.fillStyle(COLORS.path, 1);
          g.fillRoundedRect(px + 2, py + 2, TILE - 4, TILE - 4, 6);
        } else if (t === "flower") {
          const colors = [0xffffff, 0xffc0cb, 0xffe066];
          colors.forEach((c, i) => {
            g.fillStyle(c, 1);
            g.fillCircle(px + 8 + i * 8, py + 10 + (i % 2) * 10, 3.5);
            g.fillStyle(0xf6a623, 1);
            g.fillCircle(px + 8 + i * 8, py + 10 + (i % 2) * 10, 1.4);
          });
        }
      }
    }
    // 연못은 한 덩어리로 둥글게
    const water = { x: 10, y: 11, w: 3, h: 3 };
    g.fillStyle(COLORS.waterEdge, 1);
    g.fillRoundedRect(water.x * TILE, water.y * TILE, water.w * TILE, water.h * TILE, 30);
    g.fillStyle(COLORS.water, 1);
    g.fillRoundedRect(water.x * TILE + 4, water.y * TILE + 4, water.w * TILE - 8, water.h * TILE - 8, 26);
    g.fillStyle(0xffffff, 0.6);
    g.fillEllipse(water.x * TILE + 30, water.y * TILE + 26, 18, 6);
  }

  private drawTrees() {
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (GRID[y][x] !== "tree") continue;
        const { x: cx, y: cy } = center({ x, y });
        const g = this.add.graphics().setDepth(cy + 8);
        g.fillStyle(0x000000, 0.12);
        g.fillEllipse(cx, cy + 12, 24, 7);
        g.fillStyle(COLORS.trunk, 1);
        g.fillRoundedRect(cx - 4, cy + 1, 8, 12, 3);
        g.fillStyle(COLORS.leafDark, 1);
        g.fillCircle(cx, cy - 6, 14);
        g.fillStyle(COLORS.leafLight, 1);
        g.fillCircle(cx - 4, cy - 9, 9);
        g.fillCircle(cx + 6, cy - 4, 7);
      }
    }
  }

  /** 벤치: 등받이는 캐릭터 뒤, 앉는 판 앞면은 캐릭터 앞에 그려서 앉은 것처럼 보이게 한다 */
  private drawBenches() {
    for (const b of BENCHES) {
      const { x: cx, y: cy } = center(b.at);
      const back = this.add.graphics().setDepth(cy - 20);
      back.fillStyle(0x000000, 0.12);
      back.fillEllipse(cx, cy + 12, 30, 7);
      back.fillStyle(0x8a6244, 1);
      back.fillRoundedRect(cx - 13, cy - 2, 4, 14, 2);
      back.fillRoundedRect(cx + 9, cy - 2, 4, 14, 2);
      back.fillStyle(0xc98f5a, 1);
      back.fillRoundedRect(cx - 15, cy - 12, 30, 6, 3);
      back.fillRoundedRect(cx - 15, cy - 4, 30, 6, 3);
      const front = this.add.graphics().setDepth(cy + 1);
      front.fillStyle(0xb07a48, 1);
      front.fillRoundedRect(cx - 16, cy + 2, 32, 7, 3);
      front.fillStyle(0x8a6244, 1);
      front.fillRoundedRect(cx - 13, cy + 8, 4, 6, 2);
      front.fillRoundedRect(cx + 9, cy + 8, 4, 6, 2);
    }
  }

  sitNearestBench() {
    this.standUp();
    this.pendingTarget = null;
    let best: { bench: Bench; steps: number } | null = null;
    for (const b of BENCHES) {
      const path = findPath(this.tile, b.seat);
      if (path && (!best || path.length < best.steps)) best = { bench: b, steps: path.length };
    }
    if (!best) return;
    this.pendingSit = best.bench;
    this.walkTo(best.bench.seat);
  }

  /** 다른 사람이 이 벤치에 앉아 있나 */
  private benchTaken(b: Bench) {
    const c = center(b.at);
    for (const p of this.peers.values()) {
      if (p.pose === "sit" && Math.abs(p.c.x - c.x) < TILE / 2 && Math.abs(p.c.y - (c.y + 4)) < TILE / 2) return true;
    }
    return false;
  }

  private sitOn(b: Bench) {
    const c = center(b.at);
    this.sitting = true;
    this.player.setPosition(c.x, c.y + 4);
    this.player.setDepth(c.y);
    const sprite = this.player.list[0] as Phaser.GameObjects.Image;
    sprite.setFlipX(false);
    this.tweens.add({ targets: sprite, y: { from: -6, to: 0 }, duration: 160, ease: "Quad.Out" });
    this.report();
  }

  /** 연못 둘레의 들어가는 칸 */
  private static POND_EDGES: Point[] = [
    { x: 9, y: 12 },
    { x: 11, y: 10 },
    { x: 11, y: 14 },
  ];

  swim() {
    this.standUp();
    this.pendingTarget = null;
    this.pendingSit = null;
    let best: { p: Point; steps: number } | null = null;
    for (const p of VillageScene.POND_EDGES) {
      const path = findPath(this.tile, p);
      if (path && (!best || path.length < best.steps)) best = { p, steps: path.length };
    }
    if (!best) return;
    this.pendingSwim = true;
    this.walkTo(best.p);
  }

  private startSwim() {
    const pond = { cx: 11 * TILE + TILE / 2, cy: 12 * TILE + TILE / 2 };
    const sprite = this.player.list[0] as Phaser.GameObjects.Image;
    // 물 위로 윗몸만 보이게 자르고, 물결을 그린다
    sprite.setCrop(0, 0, 80, 58);
    sprite.setY(10);
    this.ripple = this.add.graphics();
    this.ripple.fillStyle(0xffffff, 0.7);
    this.ripple.fillEllipse(0, 2, 34, 9);
    this.ripple.fillStyle(0x8fd3ee, 1);
    this.ripple.fillEllipse(0, 2, 26, 5);
    this.player.addAt(this.ripple, 1);
    this.player.setDepth(pond.cy);
    let lastX = this.player.x;
    this.swimTween = this.tweens.addCounter({
      from: 0,
      to: 360,
      duration: 7000,
      repeat: -1,
      onUpdate: (tw) => {
        const a = Phaser.Math.DegToRad(tw.getValue() ?? 0);
        const x = pond.cx + Math.cos(a) * 22;
        const y = pond.cy + Math.sin(a) * 18;
        sprite.setFlipX(x < lastX);
        lastX = x;
        this.player.setPosition(x, y);
      },
    });
    this.greet("시원해요!");
    this.report();
  }

  private stopSwim() {
    if (!this.swimTween) return;
    this.swimTween.stop();
    this.swimTween = null;
    this.ripple?.destroy();
    this.ripple = null;
    const sprite = this.player.list[0] as Phaser.GameObjects.Image;
    sprite.setCrop();
    sprite.setY(0);
    const c = center(this.tile);
    this.player.setPosition(c.x, c.y);
    this.player.setDepth(c.y);
    this.report();
  }

  private standUp() {
    this.stopSwim();
    this.pendingSwim = false;
    if (!this.sitting) return;
    this.sitting = false;
    const c = center(this.tile);
    this.player.setPosition(c.x, c.y);
    this.player.setDepth(c.y);
    this.report();
  }

  /** 건물 그림 (가로 보기에서는 지붕이 위로 오게 돌려 세운다) */
  private buildingObjs: Phaser.GameObjects.Container[] = [];

  private drawBuildings() {
    for (const o of this.buildingObjs) o.destroy();
    this.buildingObjs = [];
    for (const b of BUILDING_SPOTS) {
      const cx = (b.x + b.w / 2) * TILE;
      const cy = (b.y + b.h / 2) * TILE;
      // 가로 보기: 화면에서 차지하는 모양이 가로·세로가 바뀌므로 바꿔 그린다
      const w = (this.landscape ? b.h : b.w) * TILE;
      const h = (this.landscape ? b.w : b.h) * TILE;
      const x = -w / 2;
      const y = -h / 2;
      const g = this.add.graphics();

      g.fillStyle(0x000000, 0.12);
      g.fillRoundedRect(x + 4, y + h - 10, w - 8, 14, 7);

      // 벽
      const wallTop = y + h * 0.38;
      g.fillStyle(b.wall, 1);
      g.fillRoundedRect(x + 6, wallTop, w - 12, y + h - wallTop, 10);
      g.lineStyle(3, 0xe2cfa8, 1);
      g.strokeRoundedRect(x + 6, wallTop, w - 12, y + h - wallTop, 10);

      // 지붕
      g.fillStyle(b.roof, 1);
      g.fillRoundedRect(x, y + 6, w, h * 0.42, 16);
      g.fillStyle(0xffffff, 0.18);
      g.fillRoundedRect(x + 8, y + 12, w - 16, 8, 4);

      // 문 (세로 보기는 실제 문 칸 위, 가로 보기는 가운데 아래)
      const doorX = this.landscape ? 0 : b.door.x * TILE + TILE / 2 - cx;

      // 창문
      const winY = wallTop + 14;
      const winCount = Math.max(2, Math.floor((w - 40) / 46));
      for (let i = 0; i < winCount; i++) {
        const wx = x + 20 + (i * (w - 40)) / Math.max(1, winCount - 1) - 10;
        if (Math.abs(wx + 10 - doorX) < 26) continue;
        g.fillStyle(0xbfe6f5, 1);
        g.fillRoundedRect(wx, winY, 20, 18, 5);
        g.lineStyle(2, 0x8a6244, 1);
        g.strokeRoundedRect(wx, winY, 20, 18, 5);
      }

      g.fillStyle(0x9b6b47, 1);
      g.fillRoundedRect(doorX - 11, y + h - 30, 22, 30, { tl: 11, tr: 11, bl: 0, br: 0 });
      g.fillStyle(0xffe066, 1);
      g.fillCircle(doorX + 6, y + h - 14, 2);

      // 이름 팻말
      const label = this.add
        .text(0, y + 6 + (h * 0.42) / 2, BUILDING_NAMES[b.id], this.textStyle(b.id === "hq" ? 20 : 17))
        .setOrigin(0.5)
        .setResolution(2);
      const sign = this.add.graphics();
      sign.fillStyle(COLORS.bubble, 1);
      sign.fillRoundedRect(-label.width / 2 - 10, label.y - label.height / 2 - 3, label.width + 20, label.height + 6, 12);

      const c = this.add.container(cx, cy, [g, sign, label]).setDepth((b.y + b.h) * TILE);
      c.setRotation(this.upright());
      this.buildingObjs.push(c);
    }
  }

  /** 가로 보기 */
  private landscape = false;
  /** 카메라를 돌린 각도 */
  private camRot = 0;

  /** 화면에서 똑바로 서 보이게 하는 회전 (카메라를 돌린 만큼 거꾸로) */
  private upright() {
    return this.landscape ? -this.camRot : 0;
  }

  /** 전광판: 세로로 긴 마을을 옆으로 돌려 넓은 화면에 꽉 차게. 글씨·건물·사람은 똑바로 */
  setLandscape(on: boolean) {
    this.landscape = on;
    const cam = this.cameras.main;
    this.camRot = on ? Math.PI / 2 : 0;
    cam.setRotation(this.camRot);
    if (on) cam.removeBounds();
    else cam.setBounds(0, 0, COLS * TILE, ROWS * TILE);
    this.drawBuildings();
    for (const p of this.peers.values()) p.c.setRotation(this.upright());
    // 세로로 돌아오면 다시 사람들을 따라간다
    if (on) this.fitWholeMap();
    else this.followCrowd();
  }

  /** 마을 전체가 꼭 맞는 배율 */
  private fitBase() {
    const mw = (this.landscape ? ROWS : COLS) * TILE;
    const mh = (this.landscape ? COLS : ROWS) * TILE;
    return Math.min(this.scale.width / mw, this.scale.height / mh);
  }

  private handleTap(wx: number, wy: number) {
    const tile = { x: Math.floor(wx / TILE), y: Math.floor(wy / TILE) };
    // 연못을 누르면 수영. 이미 헤엄치는 중이면 그대로 둔다
    if (GRID[tile.y]?.[tile.x] === "water") {
      if (!this.swimTween) this.swim();
      return;
    }
    this.standUp();
    this.pendingSit = null;
    const bench = benchAt(tile);
    if (bench) {
      if (this.benchTaken(bench)) {
        this.greet("이미 다른 분이 앉아 있어요");
        return;
      }
      this.pendingTarget = null;
      this.pendingSit = bench;
      this.walkTo(bench.seat);
      return;
    }
    const building = buildingAt(tile);
    if (building) {
      this.walkToBuilding(building.id);
      return;
    }
    const target = isWalkable(tile) ? tile : nearestWalkable(tile);
    if (!target) return;
    this.pendingTarget = null;
    this.walkTo(target);
  }

  walkToBuilding(id: BuildingId) {
    this.standUp();
    this.pendingSit = null;
    const door = spotOf(id).door;
    this.pendingTarget = id;
    if (door.x === this.tile.x && door.y === this.tile.y) {
      this.arrive();
      return;
    }
    this.walkTo(door);
  }

  private walkTo(target: Point) {
    const path = findPath(this.tile, target);
    this.walking?.stop();
    this.walking = null;
    this.trail.clear();
    if (!path) return;

    this.showMarker(target);
    this.drawTrail(path);
    if (path.length === 0) {
      this.arrive();
      return;
    }

    const sprite = this.player.list[0] as Phaser.GameObjects.Image;
    this.walking = this.tweens.chain({
      targets: this.player,
      tweens: path.map((p) => {
        const c = center(p);
        return {
          x: c.x,
          y: c.y,
          duration: STEP_MS,
          ease: "Linear",
          onStart: () => {
            sprite.setFlipX(p.x < this.tile.x ? true : p.x > this.tile.x ? false : sprite.flipX);
          },
          onUpdate: () => this.player.setDepth(this.player.y),
          onComplete: () => {
            this.tile = p;
            this.drawTrail(path.slice(path.indexOf(p) + 1));
            this.report();
          },
        };
      }),
      onComplete: () => {
        this.walking = null;
        this.arrive();
      },
    });

    this.tweens.add({
      targets: sprite,
      y: { from: 0, to: -3 },
      duration: STEP_MS / 2,
      yoyo: true,
      repeat: path.length - 1,
    });
  }

  private drawTrail(rest: Point[]) {
    this.trail.clear();
    this.trail.fillStyle(0xffffff, 0.85);
    for (const p of rest) {
      const c = center(p);
      this.trail.fillCircle(c.x, c.y + 4, 3.5);
    }
  }

  private showMarker(p: Point) {
    const c = center(p);
    this.marker.clear();
    this.marker.lineStyle(3, 0xffffff, 0.9);
    this.marker.strokeCircle(c.x, c.y + 6, 10);
    this.marker.setAlpha(1);
    this.tweens.add({ targets: this.marker, alpha: 0, duration: 700, delay: 200 });
  }

  private arrive() {
    this.marker.clear();
    this.trail.clear();
    const id = this.pendingTarget;
    this.pendingTarget = null;
    const bench = this.pendingSit;
    this.pendingSit = null;
    if (bench && this.benchTaken(bench)) this.greet("이미 다른 분이 앉아 있어요");
    else if (bench) this.sitOn(bench);
    if (this.pendingSwim) {
      this.pendingSwim = false;
      this.startSwim();
    }
    if (id) this.opts.onEnter(id);
  }

  greet(text: string) {
    this.showBubble(this.player, text);
  }

  private showBubble(target: Phaser.GameObjects.Container, text: string) {
    this.bubbles.get(target)?.destroy();
    const label = this.add.text(0, 0, text, this.textStyle(16)).setOrigin(0.5).setResolution(2);
    label.setWordWrapWidth(180, true);
    const bg = this.add.graphics();
    const w = label.width + 24;
    const h = label.height + 12;
    bg.fillStyle(0xffffff, 1);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 14);
    bg.fillTriangle(-6, h / 2 - 1, 6, h / 2 - 1, 0, h / 2 + 7);
    const bubble = this.add.container(0, -40 - h / 2, [bg, label]);
    target.add(bubble);
    this.bubbles.set(target, bubble);
    bubble.setScale(0.6);
    this.tweens.add({ targets: bubble, scale: 1, duration: 180, ease: "Back.Out" });
    this.time.delayedCall(4000, () => {
      bubble.destroy();
      if (this.bubbles.get(target) === bubble) this.bubbles.delete(target);
    });
  }

  private textureFor(avatar: Avatar, onReady: (key: string) => void) {
    const key = `av-${avatar.shirt}-${avatar.hair}`;
    if (this.textures.exists(key)) return onReady(key);
    this.load.once(`filecomplete-svg-${key}`, () => onReady(key));
    this.load.svg(key, avatarDataUri(avatar), { width: 80, height: 92 });
    this.load.start();
  }

  setPeers(list: VillagePeer[]) {
    const seen = new Set<string>();
    for (const p of list) {
      seen.add(p.id);
      let peer = this.peers.get(p.id);
      if (!peer) {
        const c = this.makeCharacter("me", p.nickname, p.x, p.y);
        const sprite = c.list[0] as Phaser.GameObjects.Image;
        sprite.setVisible(false);
        this.textureFor(p.avatar, (key) => {
          if (!sprite.active) return;
          sprite.setTexture(key).setVisible(true);
        });
        c.setRotation(this.upright());
        peer = { c, sprite, pose: "stand", swim: null, ripple: null };
        this.peers.set(p.id, peer);
      }
      this.applyPeer(peer, p);
    }
    for (const [id, peer] of this.peers) {
      if (seen.has(id)) continue;
      peer.swim?.stop();
      peer.c.destroy();
      this.peers.delete(id);
    }
  }

  private applyPeer(
    peer: { c: Phaser.GameObjects.Container; sprite: Phaser.GameObjects.Image; pose: string; swim: Phaser.Tweens.Tween | null; ripple: Phaser.GameObjects.Graphics | null },
    p: VillagePeer,
  ) {
    if (p.pose === "swim") {
      if (peer.swim) return;
      // 헤엄은 각자 화면에서 연못을 빙글빙글 도는 것으로 보인다
      const pond = { cx: 11 * TILE + TILE / 2, cy: 12 * TILE + TILE / 2 };
      peer.sprite.setCrop(0, 0, 80, 58).setY(10);
      peer.ripple = this.add.graphics();
      peer.ripple.fillStyle(0xffffff, 0.7);
      peer.ripple.fillEllipse(0, 2, 34, 9);
      peer.ripple.fillStyle(0x8fd3ee, 1);
      peer.ripple.fillEllipse(0, 2, 26, 5);
      peer.c.addAt(peer.ripple, 1);
      peer.c.setDepth(pond.cy);
      const start = Math.random() * 360;
      peer.swim = this.tweens.addCounter({
        from: start,
        to: start + 360,
        duration: 7000,
        repeat: -1,
        onUpdate: (tw) => {
          const a = Phaser.Math.DegToRad(tw.getValue() ?? 0);
          peer.c.setPosition(pond.cx + Math.cos(a) * 22, pond.cy + Math.sin(a) * 18);
        },
      });
      peer.pose = "swim";
      return;
    }
    if (peer.swim) {
      peer.swim.stop();
      peer.swim = null;
      peer.ripple?.destroy();
      peer.ripple = null;
      peer.sprite.setCrop().setY(0);
    }
    // 여럿이 한 칸에 겹치지 않게 사람마다 조금씩(늘 같은 만큼) 비켜 세운다. 앉은 사람은 그대로
    const off = p.pose === "sit" ? { x: 0, y: 0 } : spread(p.id);
    const tx = p.x + off.x;
    const ty = p.y + off.y;
    if (tx !== peer.c.x) peer.sprite.setFlipX(tx < peer.c.x);
    peer.pose = p.pose;
    const depth = p.pose === "sit" ? p.y - 4 : ty;
    this.tweens.killTweensOf(peer.c);
    this.tweens.add({
      targets: peer.c,
      x: tx,
      y: ty,
      duration: 240,
      ease: "Linear",
      onUpdate: () => peer.c.setDepth(depth),
    });
  }

  sayPeer(id: string, text: string) {
    const peer = this.peers.get(id);
    if (peer) this.showBubble(peer.c, text);
  }
}

export function createVillageGame(parent: HTMLElement, opts: VillageOptions): VillageController {
  const scene = new VillageScene(opts);
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: "#9BD17A",
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: parent.clientWidth,
      height: parent.clientHeight,
    },
    render: { antialias: true, roundPixels: false },
    banner: false,
    audio: { noAudio: true },
    scene,
  });

  const whenReady = (fn: () => void) => {
    if (scene.ready) fn();
    else scene.queue.push(fn);
  };

  return {
    destroy: () => game.destroy(true),
    walkToBuilding: (id) => whenReady(() => scene.walkToBuilding(id)),
    greet: (text) => whenReady(() => scene.greet(text)),
    sitNearestBench: () => whenReady(() => scene.sitNearestBench()),
    swim: () => whenReady(() => scene.swim()),
    setPeers: (peers) => whenReady(() => scene.setPeers(peers)),
    sayPeer: (id, text) => whenReady(() => scene.sayPeer(id, text)),
    zoomBy: (f) => whenReady(() => scene.zoomBy(f)),
    resetView: () => whenReady(() => scene.fitWholeMap()),
    followCrowd: () => whenReady(() => scene.followCrowd()),
    setLandscape: (on) => whenReady(() => scene.setLandscape(on)),
  };
}
