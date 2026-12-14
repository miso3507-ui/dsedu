import * as Phaser from "phaser";
import type { BuildingId } from "@/lib/buildings";
import { BUILDING_NAMES } from "@/lib/buildings";
import { avatarDataUri } from "@/lib/avatar-svg";
import { CAT_DATA_URI } from "@/lib/cat";
import { skyNow, type Sky } from "@/lib/village-sky";
import { oxArea, oxPickAt, oxSign, oxZone } from "@/lib/live";
import { gardenView } from "@/lib/garden";
import type { Avatar } from "@/lib/storage";
import {
  BENCHES,
  BUILDING_SPOTS,
  COLS,
  GRID,
  HOOP,
  SIGNS,
  PLAYGROUND,
  POND,
  POND_SWIM,
  ROWS,
  SOCCER_GOAL,
  TILE,
  benchAt,
  buildingAt,
  findPath,
  isWalkable,
  nearestWalkable,
  spotOf,
  type Bench,
  type Point,
  MAILBOX,
  GARDEN_POT,
  NOTICE_BOARD,
  ENTRANCE,
} from "@/lib/village-map";

export type VillageOptions = {
  nickname: string;
  avatar: Avatar;
  fontFamily: string;
  start: Point;
  /** 건물에 들어갈 때. floor: 현수막을 눌러 왔으면 그 교육 층 */
  onEnter: (id: BuildingId, floor?: number | null) => void;
  /** 내 위치·자세가 바뀔 때 (동료에게 알리기) */
  onState?: (s: { x: number; y: number; pose: "stand" | "sit" | "swim" }) => void;
  /** 내 머리 위 말풍선을 같은 마을 사람들에게도 보낼 때 (공놀이 골인 등) */
  onShout?: (text: string) => void;
  /** 숨은 고양이에게 닿았을 때 */
  onCat?: () => void;
  /** 건물 입구 "오시는 길" 표지판을 눌렀을 때 */
  onSign?: (id: "hq" | "training") => void;
  /** 우체통을 눌렀다 */
  onMailbox?: () => void;
  onBoard?: () => void;
  /** 모두의 화분을 눌렀다 */
  onGarden?: () => void;
  /** OX 퀴즈 중 공터 O·X 쪽에 멈춰 섰을 때 */
  onOxZone?: (pick: boolean) => void;
  /** 전광판: 내 캐릭터 없이 마을 전체를 한 화면에 보여 주고, 눌러도 아무 일도 없다 */
  viewer?: boolean;
};

/** 오늘 교육: 그 건물 지붕 위에 현수막 */
export type VillageEvent = { building: BuildingId; title: string; floor: number | null };

/** OX 퀴즈 팻말 */
export type VillageOx = { o: number; x: number; answer: boolean | null; open: boolean };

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
  /** 리액션 이모지를 머리 위로 띄운다 (id 없으면 나) */
  react: (emoji: string, id?: string) => void;
  /** OX 퀴즈: 공터에 O·X 팻말과 고른 사람 수 (null이면 치운다) */
  setOx: (ox: VillageOx | null) => void;
  /** OX 퀴즈: 고른 쪽 공터로 걸어간다 */
  walkToOx: (pick: boolean) => void;
  /** 숨은 고양이 (픽셀 자리). null이면 치운다 */
  setCat: (cat: { x: number; y: number } | null) => void;
  /** 오늘 교육 현수막 (빈 배열이면 걷는다) */
  setEvents: (events: VillageEvent[]) => void;
  /** 전광판 돋보기: 1.25배씩 크게(>1)·작게(<1) */
  zoomBy: (factor: number) => void;
  /** 전광판: 마을 전체가 다시 꼭 맞게 */
  resetView: () => void;
  /** 전광판: 사람들이 모인 곳을 크게 따라가며 보기 */
  followCrowd: () => void;
  /** 전광판: 마을을 옆으로 돌려 가로로 보기 */
  setLandscape: (on: boolean) => void;
  /** 빌린 책을 손에 든 모습 (책 색, null이면 빈손) */
  setHeldBook: (color: string | null) => void;
  /** 모두의 화분: 모두가 준 물 수 */
  setGarden: (waters: number) => void;
  /** 우체통 깃발: 도착한 편지가 있으면 올린다 */
  setMailFlag: (up: boolean) => void;
  /** 마을 입구 아치 플래카드 문구 */
  setEntrance: (text: { title: string; sub: string }) => void;
};

const STEP_MS = 150;
/** 12월에 크리스마스트리가 되는 나무 (본사 오른쪽 앞) */
const XMAS_TREE = { x: 14, y: 7 };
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

// 연수원 앞 공터 (픽셀). 공은 이 안에서만 굴러간다
const FIELD = {
  left: PLAYGROUND.x * TILE + 8,
  right: SOCCER_GOAL[0].x * TILE - 6,
  top: PLAYGROUND.y * TILE + 8,
  bottom: (PLAYGROUND.y + PLAYGROUND.h) * TILE - 6,
};
/** 축구 골대 입구 (왼쪽을 보고 서 있다) */
const GOAL_MOUTH = {
  x: SOCCER_GOAL[0].x * TILE + 4,
  top: SOCCER_GOAL[0].y * TILE + 6,
  bottom: (SOCCER_GOAL[SOCCER_GOAL.length - 1].y + 1) * TILE - 6,
};
/** 농구 골대 림 (기둥 칸 위, 오른쪽으로 나와 있다) */
const RIM = { x: HOOP.x * TILE + TILE / 2 + 16, y: HOOP.y * TILE + TILE / 2 - 36 };
const SOCCER_HOME = { x: (PLAYGROUND.x + 3.5) * TILE, y: (PLAYGROUND.y + 5) * TILE };
const BASKET_HOME = { x: (PLAYGROUND.x + 2.5) * TILE, y: (PLAYGROUND.y + 1.4) * TILE };
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** 축구공을 가장 세게 찼을 때 굴러가는 거리 (px) */
const KICK_MAX = 220;
/** 농구공: 손가락으로 민 길이의 몇 배만큼 날아가나 */
const THROW_SCALE = 1.5;
/** 공을 눌렀나 (손가락이라 조금 넉넉하게) */
const near = (o: Phaser.GameObjects.Container | undefined, x: number, y: number) =>
  !!o && o.visible && Phaser.Math.Distance.Between(o.x, o.y, x, y) < 24;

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
    this.load.svg("cat", CAT_DATA_URI, { width: 44, height: 38 });
  }

  create() {
    this.drawGround();
    this.drawBuildings();
    this.drawTrees();
    this.drawBenches();
    this.drawSign();
    this.drawMailbox();
    this.drawGardenPot();
    this.drawNoticeBoard();
    this.drawPlayground();
    this.drawSky();
    if (!this.opts.viewer) {
      this.soccer = this.makeBall("soccer", SOCCER_HOME.x, SOCCER_HOME.y);
      this.basket = this.makeBall("basket", BASKET_HOME.x, BASKET_HOME.y);
    }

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

    // 누르기: 걷기·앉기·들어가기. 밀기(끌었다 놓기): 축구공 차기, 들고 있는 농구공 던지기
    this.aimG = this.add.graphics().setDepth(100001);
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => this.aimStart(p));
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => this.aimMove(p));
    this.input.on("pointerup", (p: Phaser.Input.Pointer) => {
      if (this.aimEnd(p)) return;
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

  private bookIcon: Phaser.GameObjects.Graphics | null = null;

  /** 빌린 책: 캐릭터 왼손에 작은 책을 그린다 */
  setHeldBook(color: string | null) {
    this.bookIcon?.destroy();
    this.bookIcon = null;
    if (!color) return;
    const g = this.add.graphics();
    g.fillStyle(Phaser.Display.Color.HexStringToColor(color).color, 1);
    g.lineStyle(2, 0x4a3f35, 1);
    g.fillRoundedRect(-19, -20, 10, 13, 2);
    g.strokeRoundedRect(-19, -20, 10, 13, 2);
    g.fillStyle(0xffffff, 1);
    g.fillRect(-11, -18, 1.5, 9);
    this.player.add(g);
    this.bookIcon = g;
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
    if (this.holding && this.basket) {
      const sprite = this.player.list[0] as Phaser.GameObjects.Image;
      this.basket.setPosition(this.player.x + (sprite.flipX ? -13 : 13), this.player.y - 14);
      this.basket.setDepth(this.player.depth + 1);
    }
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
    const water = POND;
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
        if (this.sky.xmas && x === XMAS_TREE.x && y === XMAS_TREE.y) {
          this.drawXmasTree(cx, cy);
          continue;
        }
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

  /** 12월: 본사 앞 나무가 크리스마스트리가 된다. 전구는 번갈아 반짝이고 밤에는 환하다 */
  private drawXmasTree(cx: number, cy: number) {
    const g = this.add.graphics().setDepth(cy + 8);
    g.fillStyle(0x000000, 0.12);
    g.fillEllipse(cx, cy + 13, 26, 7);
    g.fillStyle(COLORS.trunk, 1);
    g.fillRect(cx - 3, cy + 6, 6, 8);
    g.fillStyle(0x2f8f4e, 1);
    g.fillTriangle(cx - 15, cy + 8, cx + 15, cy + 8, cx, cy - 8);
    g.fillTriangle(cx - 12, cy - 1, cx + 12, cy - 1, cx, cy - 16);
    g.fillTriangle(cx - 9, cy - 9, cx + 9, cy - 9, cx, cy - 23);
    if (this.sky.snow) {
      g.fillStyle(0xffffff, 0.9);
      g.fillTriangle(cx - 4, cy - 17, cx + 4, cy - 17, cx, cy - 23);
    }
    // 별
    g.fillStyle(0xffd23f, 1);
    const star = Array.from({ length: 10 }, (_, i) => {
      const r = i % 2 === 0 ? 5 : 2.2;
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      return new Phaser.Math.Vector2(cx + Math.cos(ang) * r, cy - 25 + Math.sin(ang) * r);
    });
    g.fillPoints(star, true);
    const bulbs: [number, number][] = [
      [-8, 4], [3, 5], [10, 3], [-5, -4], [6, -5], [-2, -12], [4, -13],
    ];
    const colors = [0xe85d75, 0xffd23f, 0x5b8fd6, 0xffffff];
    const light = (phase: number) => {
      const lg = this.add.graphics().setDepth(99991);
      bulbs.forEach(([dx, dy], i) => {
        if (i % 2 !== phase) return;
        lg.fillStyle(colors[i % colors.length], 0.35);
        lg.fillCircle(cx + dx, cy + dy, 5);
        lg.fillStyle(colors[i % colors.length], 1);
        lg.fillCircle(cx + dx, cy + dy, 2);
      });
      return lg;
    };
    const a = light(0);
    const b = light(1);
    // 낮에도 보이게 트리 위에 한 벌 더 (어둠 아래)
    const day = this.add.graphics().setDepth(cy + 9);
    bulbs.forEach(([dx, dy], i) => {
      day.fillStyle(colors[i % colors.length], 1);
      day.fillCircle(cx + dx, cy + dy, 2);
    });
    let on = true;
    this.time.addEvent({
      delay: 600,
      loop: true,
      callback: () => {
        on = !on;
        a.setVisible(on);
        b.setVisible(!on);
      },
    });
    b.setVisible(false);
    for (const lg of [a, b]) {
      lg.setAlpha(this.sky.night);
      this.glows.push(lg);
    }
  }

  /** 벤치: 등받이는 캐릭터 뒤, 앉는 판 앞면은 캐릭터 앞에 그려서 앉은 것처럼 보이게 한다 */
  /** 건물 문 옆 나무 표지판: "오시는 길" */
  private drawSign() {
    for (const s of SIGNS) this.drawOneSign(center(s.at));
  }

  private drawOneSign({ x: cx, y: cy }: { x: number; y: number }) {
    const g = this.add.graphics().setDepth(cy);
    g.fillStyle(0x000000, 0.12);
    g.fillEllipse(cx, cy + 13, 22, 6);
    g.fillStyle(0x8a6244, 1);
    g.fillRoundedRect(cx - 2, cy - 2, 4, 16, 2);
    g.fillStyle(0xfff9ec, 1);
    g.lineStyle(3, 0x8a6244, 1);
    g.fillRoundedRect(cx - 19, cy - 16, 38, 18, 5);
    g.strokeRoundedRect(cx - 19, cy - 16, 38, 18, 5);
    this.add
      .text(cx, cy - 7, "오시는 길", { fontFamily: this.opts.fontFamily, fontSize: "9px", color: "#4a3f35" })
      .setOrigin(0.5)
      .setResolution(3)
      .setDepth(cy + 0.5);
  }

  private entranceText = { title: "", sub: "" };
  private entranceObj: Phaser.GameObjects.Container | null = null;

  setEntrance(text: { title: string; sub: string }) {
    if (this.entranceObj && text.title === this.entranceText.title && text.sub === this.entranceText.sub) return;
    this.entranceText = text;
    this.drawEntrance();
  }

  /**
   * 마을 입구 아치: 양쪽 나무 기둥 위 분홍 플래카드(큰 글씨·작은 글씨)와 삼각 깃발.
   * 사람보다 뒤에 그려서 지나가는 사람을 가리지 않는다. 너비를 4.6칸 안으로 묶어 축구장에 닿지 않는다.
   */
  private drawEntrance() {
    this.entranceObj?.destroy();
    this.entranceObj = null;
    if (!this.entranceText.title) return;
    const cx = (ENTRANCE.x + 0.5) * TILE;
    const ground = ENTRANCE.y * TILE + 26;
    const title = this.add
      .text(0, 0, this.entranceText.title, { ...this.textStyle(15), color: "#ffffff" })
      .setOrigin(0.5)
      .setResolution(3);
    const sub = this.entranceText.sub
      ? this.add
          .text(0, 0, this.entranceText.sub, { ...this.textStyle(10), color: "#ffffff" })
          .setOrigin(0.5)
          .setResolution(3)
      : null;
    const maxW = 4.6 * TILE - 20;
    const textW = Math.max(title.width, sub?.width ?? 0);
    const k = textW > maxW ? maxW / textW : 1;
    title.setScale(k);
    sub?.setScale(k);
    const bw = textW * k + 20;
    const bh = title.height * k + (sub ? sub.height * k : 0) + 10;
    const by = -64;
    title.setY(by - bh / 2 + 5 + (title.height * k) / 2);
    sub?.setY(by + bh / 2 - 5 - (sub.height * k) / 2);
    const g = this.add.graphics();
    // 양쪽 나무 기둥 (땅에서 플래카드 위까지)
    g.fillStyle(0x000000, 0.12);
    g.fillEllipse(-bw / 2 - 6, 0, 14, 5);
    g.fillEllipse(bw / 2 + 6, 0, 14, 5);
    g.fillStyle(0x8a6244, 1);
    g.fillRoundedRect(-bw / 2 - 9, by - bh / 2 - 8, 6, -by + bh / 2 + 8, 3);
    g.fillRoundedRect(bw / 2 + 3, by - bh / 2 - 8, 6, -by + bh / 2 + 8, 3);
    g.fillStyle(0xffd23f, 1);
    g.fillCircle(-bw / 2 - 6, by - bh / 2 - 9, 4);
    g.fillCircle(bw / 2 + 6, by - bh / 2 - 9, 4);
    // 천
    g.fillStyle(0xe85d75, 1);
    g.fillRoundedRect(-bw / 2, by - bh / 2, bw, bh, 9);
    g.lineStyle(2, 0xffffff, 0.85);
    g.strokeRoundedRect(-bw / 2 + 3, by - bh / 2 + 3, bw - 6, bh - 6, 7);
    // 아래 삼각 깃발
    const flags = [0xffd23f, 0x3ba776, 0x5b8fd6, 0xffffff];
    const n = Math.max(4, Math.round(bw / 22));
    for (let i = 0; i < n; i++) {
      const fx = -bw / 2 + 9 + (i * (bw - 18)) / (n - 1);
      g.fillStyle(flags[i % flags.length], 1);
      g.fillTriangle(fx - 5, by + bh / 2, fx + 5, by + bh / 2, fx, by + bh / 2 + 8);
    }
    const parts: Phaser.GameObjects.GameObject[] = [g, title];
    if (sub) parts.push(sub);
    const c = this.add.container(cx, ground, parts).setDepth(ENTRANCE.y * TILE - 6 * TILE);
    c.setRotation(this.upright());
    this.tweens.add({ targets: [title, ...(sub ? [sub] : [])], y: "-=1.5", duration: 1000, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
    this.entranceObj = c;
  }

  /** 자유 게시판: 두 칸에 걸친 나무 다리 코르크판, 알록달록 쪽지, 위에 이름표 */
  private drawNoticeBoard() {
    const cx = (NOTICE_BOARD.x + 1) * TILE;
    const cy = NOTICE_BOARD.y * TILE + TILE / 2;
    const g = this.add.graphics().setDepth(cy);
    g.fillStyle(0x000000, 0.12);
    g.fillEllipse(cx, cy + 13, 52, 8);
    g.fillStyle(0x8a5a33, 1);
    g.fillRoundedRect(cx - 22, cy - 6, 5, 19, 2);
    g.fillRoundedRect(cx + 17, cy - 6, 5, 19, 2);
    g.fillStyle(0x8a5a33, 1);
    g.fillRoundedRect(cx - 28, cy - 30, 56, 30, 5);
    g.fillStyle(0xc99a62, 1);
    g.fillRoundedRect(cx - 25, cy - 27, 50, 24, 3);
    const notes: [number, number, number, number, number][] = [
      [-21, -25, 12, 10, 0xffe58a], [-7, -24, 12, 10, 0xbfe6f5], [7, -25, 12, 10, 0xf7c1d9],
      [-16, -13, 12, 9, 0xc9ebb5], [0, -13, 13, 9, 0xffe58a], [14, -13, 9, 9, 0xbfe6f5],
    ];
    for (const [x, y, w, h, c] of notes) {
      g.fillStyle(c, 1);
      g.fillRect(cx + x, cy + y, w, h);
      g.fillStyle(0xe2603f, 1);
      g.fillCircle(cx + x + w / 2, cy + y + 1.5, 1.4);
    }
    const label = this.add
      .text(cx, cy - 34, "자유 게시판", { ...this.textStyle(11), backgroundColor: "#fff9ec", padding: { x: 5, y: 1 } })
      .setOrigin(0.5, 1)
      .setDepth(cy + 0.5);
    label.setRotation(this.upright());
    this.boardLabel = label;
  }
  private boardLabel: Phaser.GameObjects.Text | null = null;

  private mailFlag: Phaser.GameObjects.Graphics | null = null;

  private gardenFlowers: Phaser.GameObjects.Graphics | null = null;
  private gardenLabel: Phaser.GameObjects.Text | null = null;
  private gardenWaters = -1;

  /** 모두의 화분: 테라코타 화분. 꽃은 setGarden이 그린다 */
  private drawGardenPot() {
    const { x: cx, y: cy } = center(GARDEN_POT);
    const g = this.add.graphics().setDepth(cy);
    g.fillStyle(0x000000, 0.12);
    g.fillEllipse(cx, cy + 13, 30, 7);
    g.fillStyle(0xd98b5f, 1);
    g.fillPoints(
      [
        new Phaser.Geom.Point(cx - 13, cy - 3),
        new Phaser.Geom.Point(cx + 13, cy - 3),
        new Phaser.Geom.Point(cx + 9, cy + 13),
        new Phaser.Geom.Point(cx - 9, cy + 13),
      ],
      true,
    );
    g.fillStyle(0xc2744a, 1);
    g.fillRoundedRect(cx - 15, cy - 7, 30, 7, 3);
    g.fillStyle(0x7a5236, 1);
    g.fillEllipse(cx, cy - 6, 24, 4);
    this.gardenFlowers = this.add.graphics().setDepth(cy + 0.5);
    this.gardenLabel = this.add
      .text(cx, cy - 46, "모두의 화분", { ...this.textStyle(10), backgroundColor: "#fff9ec", padding: { x: 4, y: 1 } })
      .setOrigin(0.5, 1)
      .setDepth(cy + 0.6)
      .setRotation(this.upright());
    this.setGarden(0);
  }

  /** 모두가 준 물 수에 맞춰 화분에 꽃을 그린다 (물 10번마다 한 송이) */
  setGarden(waters: number) {
    const f = this.gardenFlowers;
    if (!f || waters === this.gardenWaters) return;
    this.gardenWaters = waters;
    const v = gardenView(waters);
    const { x: cx, y: cy } = center(GARDEN_POT);
    const base = cy - 6;
    f.clear();
    // 새싹: 아직 꽃이 없으면 물 준 만큼 조금씩 큰다
    if (v.flowers === 0) {
      if (v.drops === 0) return;
      const h = 4 + v.drops * 1.2;
      f.lineStyle(2, 0x4e9a3a, 1);
      f.lineBetween(cx, base, cx, base - h);
      f.fillStyle(0x6cbf4e, 1);
      f.fillEllipse(cx - 4, base - h + 1, 7, 4);
      f.fillEllipse(cx + 4, base - h + 1, 7, 4);
      return;
    }
    const spots = [
      [0, -22], [-9, -16], [9, -16], [-5, -30], [6, -29], [-13, -25], [13, -24], [0, -37],
    ];
    const colors = [0xf28db2, 0xffd45c, 0xb79cf2, 0xff9a76, 0x8ec8f2];
    for (let i = 0; i < Math.min(v.flowers, spots.length); i++) {
      const [dx, dy] = spots[i];
      const x = cx + dx;
      const y = cy + dy;
      f.lineStyle(1.5, 0x4e9a3a, 1);
      f.lineBetween(x, y + 3, cx + dx * 0.3, base);
      f.fillStyle(colors[i % colors.length], 1);
      for (let k = 0; k < 5; k++) {
        const a = (k * Math.PI * 2) / 5;
        f.fillCircle(x + Math.cos(a) * 3.2, y + Math.sin(a) * 3.2, 2.8);
      }
      f.fillStyle(0xffe28a, 1);
      f.fillCircle(x, y, 2);
    }
  }

  /** 우체통: 나무 기둥 위 빨간 우체통, 옆에 깃발 */
  private drawMailbox() {
    const { x: cx, y: cy } = center(MAILBOX);
    const g = this.add.graphics().setDepth(cy);
    g.fillStyle(0x000000, 0.12);
    g.fillEllipse(cx, cy + 13, 22, 6);
    g.fillStyle(0x8a6244, 1);
    g.fillRoundedRect(cx - 2, cy - 2, 4, 15, 2);
    g.fillStyle(0xe2603f, 1);
    g.fillRoundedRect(cx - 10, cy - 18, 20, 18, { tl: 9, tr: 9, bl: 3, br: 3 });
    g.lineStyle(2, 0xb8442a, 1);
    g.strokeRoundedRect(cx - 10, cy - 18, 20, 18, { tl: 9, tr: 9, bl: 3, br: 3 });
    g.fillStyle(0x4a3f35, 1);
    g.fillRoundedRect(cx - 6, cy - 9, 12, 3, 1.5);
    this.mailFlag = this.add.graphics().setDepth(cy + 0.5);
    this.setMailFlag(false);
  }

  /** 도착한 편지가 있으면 깃발을 세우고, 없으면 눕힌다 */
  setMailFlag(up: boolean) {
    const f = this.mailFlag;
    if (!f) return;
    const { x: cx, y: cy } = center(MAILBOX);
    f.clear();
    f.fillStyle(0x6b6f78, 1);
    if (up) {
      f.fillRect(cx + 10, cy - 24, 2, 16);
      f.fillStyle(0xf5c542, 1);
      f.fillTriangle(cx + 12, cy - 24, cx + 22, cy - 20, cx + 12, cy - 16);
    } else {
      f.fillRect(cx + 10, cy - 9, 10, 2);
    }
  }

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
    { x: 11, y: 15 },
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
    const pond = POND_SWIM;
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
        const x = pond.cx + Math.cos(a) * pond.rx;
        const y = pond.cy + Math.sin(a) * pond.ry;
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

  // ── 연수원 앞 공터: 축구공은 발로 차고, 농구공은 주워서 골대에 던진다 ──
  // 공은 각자 화면에서 움직인다. 골인하면 말풍선은 같은 마을 사람들에게도 보인다.
  private soccer?: Phaser.GameObjects.Container;
  private basket?: Phaser.GameObjects.Container;
  private goalNet?: Phaser.GameObjects.Graphics;
  /** 농구공을 들고 있다 */
  private holding = false;
  /** 공이 날아가는 중 (그동안은 다시 차거나 던지지 않는다) */
  private ballBusy = false;
  private pendingBall: "soccer" | "basket" | null = null;
  private shotHintShown = false;

  private drawPlayground() {
    const P = PLAYGROUND;
    const x = P.x * TILE + 4;
    const y = P.y * TILE + 4;
    const w = P.w * TILE - 8;
    const h = P.h * TILE - 8;
    const g = this.add.graphics().setDepth(0.5);
    g.fillStyle(0xb6de92, 1);
    g.fillRoundedRect(x, y, w, h, 14);
    g.lineStyle(3, 0xffffff, 0.85);
    g.strokeRoundedRect(x + 6, y + 6, w - 12, h - 12, 10);
    const mx = x + w / 2;
    g.lineBetween(mx, y + 6, mx, y + h - 6);
    g.strokeCircle(SOCCER_HOME.x, SOCCER_HOME.y, 20);
    // 농구 골대 앞 반원, 축구 골대 앞 상자
    const hc = center(HOOP);
    g.beginPath();
    g.arc(hc.x, hc.y, 50, -Math.PI / 2, Math.PI / 2);
    g.strokePath();
    const gx = SOCCER_GOAL[0].x * TILE;
    const gy = SOCCER_GOAL[0].y * TILE;
    const gh = SOCCER_GOAL.length * TILE;
    g.strokeRect(gx - 30, gy - 10, 30, gh + 20);

    // 농구 골대: 기둥, 백보드, 주황 림과 그물
    const hoop = this.add.graphics().setDepth(hc.y + 12);
    hoop.fillStyle(0x000000, 0.12);
    hoop.fillEllipse(hc.x, hc.y + 12, 22, 6);
    hoop.fillStyle(0x7d8794, 1);
    hoop.fillRoundedRect(hc.x - 3, hc.y - 44, 6, 56, 3);
    hoop.fillStyle(0xffffff, 1);
    hoop.fillRoundedRect(hc.x - 6, hc.y - 64, 30, 22, 4);
    hoop.lineStyle(2, 0x7d8794, 1);
    hoop.strokeRoundedRect(hc.x - 6, hc.y - 64, 30, 22, 4);
    hoop.lineStyle(2, 0xe8604c, 1);
    hoop.strokeRect(hc.x + 3, hc.y - 56, 12, 9);
    hoop.lineStyle(1.5, 0xffffff, 0.9);
    for (let i = -6; i <= 6; i += 4) hoop.lineBetween(RIM.x + i, RIM.y, RIM.x + i * 0.6, RIM.y + 12);
    hoop.lineStyle(3, 0xf08a3c, 1);
    hoop.strokeEllipse(RIM.x, RIM.y, 20, 6);

    // 축구 골대: 흰 틀과 그물 (왼쪽을 본다)
    const net = this.add.graphics().setDepth(gy + gh);
    net.fillStyle(0xffffff, 0.3);
    net.fillRect(gx + 6, gy + 2, 20, gh - 4);
    net.lineStyle(1, 0xffffff, 0.8);
    for (let i = 6; i < gh - 2; i += 7) net.lineBetween(gx + 6, gy + i, gx + 26, gy + i);
    for (let i = 10; i < 26; i += 6) net.lineBetween(gx + i, gy + 2, gx + i, gy + gh - 2);
    net.lineStyle(4, 0xffffff, 1);
    net.lineBetween(gx + 4, gy + 2, gx + 4, gy + gh - 2);
    net.lineBetween(gx + 4, gy + 2, gx + 26, gy + 2);
    net.lineBetween(gx + 4, gy + gh - 2, gx + 26, gy + gh - 2);
    this.goalNet = net;
  }

  private makeBall(kind: "soccer" | "basket", x: number, y: number) {
    const shadow = this.add.ellipse(0, 7, 15, 5, 0x000000, 0.15);
    const g = this.add.graphics();
    if (kind === "soccer") {
      g.fillStyle(0xffffff, 1);
      g.fillCircle(0, 0, 7.5);
      g.lineStyle(1.5, 0x4a3f35, 1);
      g.strokeCircle(0, 0, 7.5);
      g.fillStyle(0x4a3f35, 1);
      g.fillCircle(0, 0, 2.6);
      for (const [dx, dy] of [[-4.6, -3.2], [4.6, -3.2], [-3, 5], [3, 5]]) g.fillCircle(dx, dy, 1.6);
    } else {
      g.fillStyle(0xf08a3c, 1);
      g.fillCircle(0, 0, 7.5);
      g.lineStyle(1.3, 0x8a4a1c, 1);
      g.strokeCircle(0, 0, 7.5);
      g.lineBetween(-7.5, 0, 7.5, 0);
      g.lineBetween(0, -7.5, 0, 7.5);
    }
    return this.add.container(x, y, [shadow, g]).setDepth(y);
  }

  /** 공 쪽으로 걸어간다. 축구공은 한 칸 앞에서 멈춰 걸어온 방향으로 찬다 */
  private goToBall(kind: "soccer" | "basket") {
    const ball = kind === "soccer" ? this.soccer : this.basket;
    if (!ball) return;
    this.pendingTarget = null;
    this.pendingSit = null;
    const bt = { x: Math.floor(ball.x / TILE), y: Math.floor(ball.y / TILE) };
    const goal = isWalkable(bt) ? bt : nearestWalkable(bt);
    if (!goal) return;
    const path = findPath(this.tile, goal);
    if (!path) return;
    let target = goal;
    if (kind === "soccer" && path.length > 0) target = path.length > 1 ? path[path.length - 2] : this.tile;
    this.pendingBall = kind;
    this.walkTo(target);
  }

  // ── 밀어서 겨누기: 축구공을 밀면 그 방향·세기로 차고, 농구공을 든 채로 밀면 그 방향·세기로 던진다 ──
  private aimG?: Phaser.GameObjects.Graphics;
  private aim: { kind: "soccer" | "basket"; x: number; y: number } | null = null;
  /** 멀리서 축구공을 밀었을 때, 공까지 걸어가서 찰 방향·세기 */
  private pendingKick: { x: number; y: number } | null = null;
  private kickHintShown = false;

  private aimStart(p: Phaser.Input.Pointer) {
    this.aim = null;
    if (this.ballBusy) return;
    if (near(this.soccer, p.worldX, p.worldY)) this.aim = { kind: "soccer", x: p.worldX, y: p.worldY };
    else if (this.holding) this.aim = { kind: "basket", x: p.worldX, y: p.worldY };
  }

  private aimMove(p: Phaser.Input.Pointer) {
    const g = this.aimG;
    if (!this.aim || !p.isDown || !g) return;
    g.clear();
    const vx = p.worldX - this.aim.x;
    const vy = p.worldY - this.aim.y;
    const len = Math.hypot(vx, vy);
    if (len < 12) return;
    const from = this.aim.kind === "soccer" ? this.soccer! : this.basket!;
    // 화살표 길이 = 세기 (농구는 정확히 어디 떨어질지는 안 보여 준다)
    const k = this.aim.kind === "soccer" ? Math.min(len * 1.4, KICK_MAX) / len : 0.6;
    const ex = from.x + vx * k;
    const ey = from.y + vy * k;
    const power = Math.min(1, len / (this.aim.kind === "soccer" ? KICK_MAX / 1.4 : 140));
    const color = power > 0.8 ? 0xe8604c : power > 0.45 ? 0xf6a623 : 0xffffff;
    g.lineStyle(5, color, 0.9);
    g.lineBetween(from.x, from.y, ex, ey);
    const a = Math.atan2(vy, vx);
    g.fillStyle(color, 0.9);
    g.fillTriangle(
      ex + Math.cos(a) * 10,
      ey + Math.sin(a) * 10,
      ex + Math.cos(a + 2.4) * 9,
      ey + Math.sin(a + 2.4) * 9,
      ex + Math.cos(a - 2.4) * 9,
      ey + Math.sin(a - 2.4) * 9,
    );
  }

  /** 밀기를 끝냈으면 true (누르기로 처리하지 않는다) */
  private aimEnd(p: Phaser.Input.Pointer): boolean {
    const aim = this.aim;
    this.aim = null;
    this.aimG?.clear();
    if (!aim) return false;
    const v = { x: p.worldX - aim.x, y: p.worldY - aim.y };
    if (Math.hypot(v.x, v.y) < 12) return false;
    if (aim.kind === "basket") {
      this.throwBasket(v);
      return true;
    }
    const b = this.soccer!;
    this.standUp();
    if (Phaser.Math.Distance.Between(b.x, b.y, this.player.x, this.player.y) <= TILE * 1.9) {
      this.walking?.stop();
      this.walking = null;
      this.trail.clear();
      this.kickSoccer(v);
    } else {
      this.pendingKick = v;
      this.goToBall("soccer");
    }
    return true;
  }

  /** aim이 있으면 그 방향·세기로, 없으면 걸어온 방향으로 찬다 */
  private kickSoccer(aim?: { x: number; y: number }) {
    const b = this.soccer;
    if (!b || this.ballBusy) return;
    let dx = aim ? aim.x : b.x - this.player.x;
    let dy = aim ? aim.y : b.y - this.player.y;
    const gap = Phaser.Math.Distance.Between(b.x, b.y, this.player.x, this.player.y);
    if (gap > TILE * 1.9) return;
    if (Math.hypot(dx, dy) < 4) {
      dx = 1;
      dy = 0;
    }
    const len = Math.hypot(dx, dy);
    const dist = aim ? clamp(len * 1.4, 40, KICK_MAX) : 110;
    dx /= len;
    dy /= len;
    if (!aim && !this.kickHintShown) {
      this.kickHintShown = true;
      this.time.delayedCall(800, () => this.greet("공을 손가락으로 밀면 그쪽으로 차요"));
    }
    const sprite = this.player.list[0] as Phaser.GameObjects.Image;
    if (Math.abs(dx) > 0.2) sprite.setFlipX(dx < 0);
    // 발로 차는 몸짓
    this.tweens.add({ targets: sprite, x: { from: 0, to: dx * 6 }, angle: { from: 0, to: dx * 8 }, duration: 90, yoyo: true });

    let ex = b.x + dx * dist;
    let ey = b.y + dy * dist;
    let scored = false;
    if (dx > 0 && ex >= GOAL_MOUTH.x) {
      const t = (GOAL_MOUTH.x - b.x) / dx;
      const yAt = b.y + dy * t;
      if (t >= 0 && yAt > GOAL_MOUTH.top && yAt < GOAL_MOUTH.bottom) {
        scored = true;
        ex = GOAL_MOUTH.x + 14;
        ey = yAt;
      }
    }
    if (!scored) {
      // 공터 끝에 닿으면 튕겨 나온다
      if (ex < FIELD.left) ex = 2 * FIELD.left - ex;
      if (ex > FIELD.right) ex = 2 * FIELD.right - ex;
      if (ey < FIELD.top) ey = 2 * FIELD.top - ey;
      if (ey > FIELD.bottom) ey = 2 * FIELD.bottom - ey;
      ex = clamp(ex, FIELD.left, FIELD.right);
      ey = clamp(ey, FIELD.top, FIELD.bottom);
    }
    this.ballBusy = true;
    const look = b.list[1] as Phaser.GameObjects.Graphics;
    this.tweens.add({ targets: look, angle: look.angle + (dx >= 0 ? 1 : -1) * 600, duration: 700, ease: "Cubic.Out" });
    this.tweens.add({
      targets: b,
      x: ex,
      y: ey,
      duration: scored ? 500 : 700,
      ease: "Cubic.Out",
      onUpdate: () => b.setDepth(b.y),
      onComplete: () => {
        if (!scored) {
          this.ballBusy = false;
          return;
        }
        this.cheer("골인! ⚽");
        if (this.goalNet) this.tweens.add({ targets: this.goalNet, alpha: { from: 0.35, to: 1 }, duration: 120, yoyo: true, repeat: 3 });
        // 잠깐 뒤 공을 가운데에 다시 놓는다
        this.time.delayedCall(1300, () => this.resetBall(b, SOCCER_HOME));
      },
    });
  }

  private resetBall(b: Phaser.GameObjects.Container, home: { x: number; y: number }) {
    this.tweens.add({
      targets: b,
      alpha: 0,
      duration: 200,
      onComplete: () => {
        b.setPosition(home.x, home.y).setDepth(home.y);
        this.tweens.add({ targets: b, alpha: 1, duration: 250 });
        this.ballBusy = false;
      },
    });
  }

  private pickBasket() {
    const b = this.basket;
    if (!b || this.ballBusy) return;
    if (Phaser.Math.Distance.Between(b.x, b.y, this.player.x, this.player.y) > TILE * 1.6) return;
    this.holding = true;
    (b.list[0] as Phaser.GameObjects.Ellipse).setVisible(false);
    if (!this.shotHintShown) {
      this.shotHintShown = true;
      this.greet("골대 쪽으로 손가락을 밀어 던져요");
    }
  }

  /** 들고 있는 농구공을 발밑에 내려놓는다 (공터 밖이면 공터에 다시 놓는다) */
  private dropBasket() {
    const b = this.basket;
    if (!b || !this.holding) return;
    this.holding = false;
    (b.list[0] as Phaser.GameObjects.Ellipse).setVisible(true);
    const inField =
      this.player.x >= FIELD.left && this.player.x <= FIELD.right && this.player.y >= FIELD.top && this.player.y <= FIELD.bottom;
    const at = inField ? { x: this.player.x + 12, y: this.player.y + 4 } : BASKET_HOME;
    b.setPosition(at.x, at.y).setDepth(at.y);
  }

  /** 골대를 눌렀을 때: 던지는 방법 안내 */
  private shoot() {
    this.greet(this.holding ? "골대 쪽으로 손가락을 밀어 던져요" : "먼저 농구공을 주워 보세요");
  }

  /**
   * 들고 있는 농구공을 민 방향·세기(v, 화면에서 민 길이)로 던진다.
   * 떨어지는 곳이 림에 가까우면 골인, 조금 빗나가면 림에 맞고 튕긴다.
   */
  private throwBasket(v: { x: number; y: number }) {
    const b = this.basket;
    if (!b || !this.holding || this.ballBusy) return;
    this.walking?.stop();
    this.walking = null;
    this.trail.clear();
    this.pendingTarget = null;
    this.holding = false;
    this.ballBusy = true;

    const sprite = this.player.list[0] as Phaser.GameObjects.Image;
    if (Math.abs(v.x) > 4) sprite.setFlipX(v.x < 0);
    this.tweens.add({ targets: sprite, y: { from: 0, to: -6 }, duration: 120, yoyo: true });

    const sx = b.x;
    const sy = b.y - 6;
    const tx = sx + v.x * THROW_SCALE;
    const ty = sy + v.y * THROW_SCALE;
    const miss = Phaser.Math.Distance.Between(tx, ty, RIM.x, RIM.y);
    const made = miss < 12 || (miss < 24 && Math.random() < 0.4);
    const rim = !made && miss < 30;
    // 골인이면 림 한가운데로, 아니면 민 곳으로 날아간다
    const ex = made ? RIM.x : tx;
    const ey = made ? RIM.y - 2 : ty;
    const len = Math.hypot(ex - sx, ey - sy);
    const peak = 30 + len * 0.35;
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 450 + len * 2,
      onUpdate: (tw) => {
        const t = tw.getValue() ?? 0;
        b.setPosition(sx + (ex - sx) * t, sy + (ey - sy) * t - Math.sin(Math.PI * t) * peak);
        b.setDepth(100000);
      },
      onComplete: () => {
        if (made) {
          this.cheer("골인! 🏀");
          // 그물을 지나 떨어진다
          this.tweens.add({
            targets: b,
            y: RIM.y + 14,
            duration: 160,
            onComplete: () => this.bounceDown(b, { x: RIM.x + 14, y: RIM.y + 48 }),
          });
          return;
        }
        if (rim) {
          this.greet("아깝다! 림에 맞았어요");
          this.bounceDown(b, { x: RIM.x + Phaser.Math.Between(30, 80), y: RIM.y + 40 + Phaser.Math.Between(0, 40) });
          return;
        }
        // 너무 짧거나 길면 세기를, 옆으로 빗나가면 방향을 알려 준다
        const tooShort = Phaser.Math.Distance.Between(sx, sy, tx, ty) < Phaser.Math.Distance.Between(sx, sy, RIM.x, RIM.y) - 20;
        const tooLong = Phaser.Math.Distance.Between(sx, sy, tx, ty) > Phaser.Math.Distance.Between(sx, sy, RIM.x, RIM.y) + 20;
        this.greet(tooShort ? "조금 더 세게!" : tooLong ? "조금 더 살살!" : "방향이 빗나갔어요");
        this.bounceDown(b, { x: tx, y: ty + 30 });
      },
    });
  }

  /** 공이 땅으로 통통 떨어진다 */
  private bounceDown(b: Phaser.GameObjects.Container, to: { x: number; y: number }) {
    const x = clamp(to.x, FIELD.left + 30, FIELD.right);
    const y = clamp(to.y, FIELD.top, FIELD.bottom);
    this.tweens.add({ targets: b, x, duration: 600, ease: "Linear" });
    this.tweens.add({
      targets: b,
      y,
      duration: 600,
      ease: "Bounce.Out",
      onComplete: () => {
        b.setDepth(b.y);
        (b.list[0] as Phaser.GameObjects.Ellipse).setVisible(true);
        this.ballBusy = false;
      },
    });
  }

  /** 내 머리 위 말풍선 + 같은 마을 사람들에게도 */
  private cheer(text: string) {
    this.greet(text);
    this.opts.onShout?.(text);
  }


  /** 건물 그림 (가로 보기에서는 지붕이 위로 오게 돌려 세운다) */
  private buildingObjs: Phaser.GameObjects.Container[] = [];
  /** 지금 하늘 (밤낮·계절) */
  private sky: Sky = skyNow();
  private skyRect: Phaser.GameObjects.Rectangle | null = null;
  /** 밤에 켜지는 불들 (밤일수록 진하게) */
  private glows: Phaser.GameObjects.GameObject[] = [];

  /** 마을 위에 밤낮 색을 덮고, 겨울이면 눈을 뿌린다. 1분마다 다시 계산한다 */
  private drawSky() {
    this.skyRect = this.add
      .rectangle(-1000, -1000, COLS * TILE + 2000, ROWS * TILE + 2000, this.sky.tint, this.sky.alpha)
      .setOrigin(0)
      .setDepth(99990);
    if (this.sky.snow) {
      if (!this.textures.exists("snowflake")) {
        const t = this.make.graphics({ x: 0, y: 0 }, false);
        t.fillStyle(0xffffff, 1);
        t.fillCircle(3, 3, 3);
        t.generateTexture("snowflake", 6, 6);
        t.destroy();
      }
      this.add
        .particles(0, 0, "snowflake", {
          x: { min: -40, max: COLS * TILE + 40 },
          y: { min: -20, max: ROWS * TILE },
          lifespan: { min: 4000, max: 7000 },
          speedY: { min: 14, max: 34 },
          speedX: { min: -10, max: 10 },
          scale: { min: 0.4, max: 1.1 },
          alpha: { start: 0.95, end: 0, ease: "Quad.easeIn" },
          frequency: 30,
          quantity: 1,
        })
        .setDepth(99992);
    }
    this.time.addEvent({ delay: 60_000, loop: true, callback: () => this.applySky() });
  }

  private applySky() {
    const next = skyNow();
    this.sky = { ...next, snow: this.sky.snow, xmas: this.sky.xmas };
    this.skyRect?.setFillStyle(next.tint, next.alpha);
    for (const g of this.glows) (g as Phaser.GameObjects.Container).setAlpha(next.night);
  }

  private drawBuildings() {
    for (const o of this.buildingObjs) o.destroy();
    this.buildingObjs = [];
    this.glows = this.glows.filter((g) => g.active);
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
      if (this.sky.snow) {
        // 겨울: 지붕에 눈이 소복이
        g.fillStyle(0xffffff, 0.96);
        g.fillRoundedRect(x + 2, y + 3, w - 4, 13, { tl: 16, tr: 16, bl: 6, br: 6 });
        for (let i = 0; i < Math.floor(w / 26); i++) g.fillCircle(x + 14 + i * 26, y + 16, 5);
      }

      // 문 (세로 보기는 실제 문 칸 위, 가로 보기는 가운데 아래)
      const doorX = this.landscape ? 0 : b.door.x * TILE + TILE / 2 - cx;

      // 창문
      const winY = wallTop + 14;
      const winCount = Math.max(2, Math.floor((w - 40) / 46));
      const wins: number[] = [];
      for (let i = 0; i < winCount; i++) {
        const wx = x + 20 + (i * (w - 40)) / Math.max(1, winCount - 1) - 10;
        if (Math.abs(wx + 10 - doorX) < 26) continue;
        wins.push(wx);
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

      // 밤에 켜지는 불: 창문과 문 위 등 (어둠 위에 그려서 환하게 보인다)
      const lg = this.add.graphics();
      for (const wx of wins) {
        lg.fillStyle(0xffd76a, 0.28);
        lg.fillCircle(wx + 10, winY + 9, 20);
        lg.fillStyle(0xffeaa6, 1);
        lg.fillRoundedRect(wx, winY, 20, 18, 5);
        lg.lineStyle(2, 0x8a6244, 1);
        lg.strokeRoundedRect(wx, winY, 20, 18, 5);
      }
      lg.fillStyle(0xffd76a, 0.35);
      lg.fillCircle(doorX, y + h - 38, 16);
      lg.fillStyle(0xfff3c4, 1);
      lg.fillCircle(doorX, y + h - 38, 4);
      const glow = this.add.container(cx, cy, [lg]).setDepth(99991).setRotation(this.upright()).setAlpha(this.sky.night);
      this.buildingObjs.push(glow);
      this.glows.push(glow);
    }
  }

  private ox: VillageOx | null = null;
  private oxObjs: Phaser.GameObjects.GameObject[] = [];

  setOx(ox: VillageOx | null) {
    if (JSON.stringify(ox) === JSON.stringify(this.ox)) return;
    this.ox = ox;
    this.drawOx();
  }

  /** 공터 왼쪽 O, 오른쪽 X 팻말. 정답이 나오면 맞은 쪽이 통통 튀고 틀린 쪽은 흐려진다 */
  private drawOx() {
    for (const o of this.oxObjs) o.destroy();
    this.oxObjs = [];
    const ox = this.ox;
    if (!ox) return;
    for (const pick of [true, false]) {
      // 바닥: O 쪽 파랑, X 쪽 빨강
      const a = oxArea(pick);
      const floor = this.add.graphics().setDepth(0.6);
      floor.fillStyle(pick ? 0x3b7fd6 : 0xe0525e, ox.answer === null ? 0.22 : ox.answer === pick ? 0.32 : 0.08);
      floor.fillRoundedRect(a.x + 4, a.y + 4, a.w - 8, a.h - 8, 12);
      this.oxObjs.push(floor);
      const s = oxSign(pick);
      const color = pick ? 0x3b7fd6 : 0xe0525e;
      const g = this.add.graphics();
      g.fillStyle(0x000000, 0.12);
      g.fillRoundedRect(-27, -23, 56, 52, 14);
      g.fillStyle(0xffffff, 1);
      g.fillRoundedRect(-28, -26, 56, 52, 14);
      g.lineStyle(4, color, 1);
      g.strokeRoundedRect(-28, -26, 56, 52, 14);
      const mark = this.add
        .text(0, -6, pick ? "O" : "X", { fontFamily: "Jua, sans-serif", fontSize: "30px", color: pick ? "#3b7fd6" : "#e0525e" })
        .setOrigin(0.5);
      const n = this.add
        .text(0, 16, `${pick ? ox.o : ox.x}명`, { fontFamily: "Jua, sans-serif", fontSize: "14px", color: COLORS.text })
        .setOrigin(0.5);
      const c = this.add.container(s.x, s.y, [g, mark, n]).setDepth(99993).setRotation(this.upright());
      if (ox.answer !== null) {
        if (ox.answer === pick) {
          this.tweens.add({ targets: c, scale: 1.25, duration: 380, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
        } else c.setAlpha(0.35);
      }
      this.oxObjs.push(c);
    }
  }

  walkToOx(pick: boolean) {
    if (this.opts.viewer) return;
    const tiles = oxZone(pick).filter((t) => isWalkable(t));
    if (!tiles.length) return;
    const t = tiles[Math.floor(Math.random() * tiles.length)];
    this.standUp();
    this.pendingSit = null;
    this.pendingBall = null;
    this.pendingTarget = null;
    this.pendingCat = false;
    // 이미 그쪽에 서 있으면 그 자리에서 답한다
    if (oxPickAt(this.tile) === pick) {
      this.arrive();
      return;
    }
    this.walkTo(t);
  }

  private catObj: Phaser.GameObjects.Image | null = null;
  private pendingCat = false;

  setCat(cat: { x: number; y: number } | null) {
    if (this.catObj && cat && this.catObj.getData("x") === cat.x && this.catObj.getData("y") === cat.y) return;
    this.catObj?.destroy();
    this.catObj = null;
    if (!cat) return;
    const img = this.add.image(cat.x, cat.y - 4, "cat").setDepth(cat.y + 6);
    img.setData("x", cat.x).setData("y", cat.y);
    img.setRotation(this.upright());
    // 살금살금 숨 쉬는 것처럼 커졌다 작아졌다
    this.tweens.add({ targets: img, scaleX: 1.06, scaleY: 0.94, duration: 700, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
    this.catObj = img;
  }

  private walkToCat() {
    if (!this.catObj) return;
    const tile = { x: Math.floor(this.catObj.getData("x") / TILE), y: Math.floor(this.catObj.getData("y") / TILE) };
    this.standUp();
    this.pendingSit = null;
    this.pendingBall = null;
    this.pendingTarget = null;
    this.pendingCat = true;
    if (tile.x === this.tile.x && tile.y === this.tile.y) {
      this.arrive();
      return;
    }
    this.walkTo(tile);
  }

  private todayList: VillageEvent[] = [];
  private eventObjs: Phaser.GameObjects.GameObject[] = [];
  private bannerHits: { id: BuildingId; floor: number | null; x0: number; x1: number; y0: number; y1: number }[] = [];
  private pendingFloor: number | null = null;

  setEvents(list: VillageEvent[]) {
    const key = (l: VillageEvent[]) => JSON.stringify(l);
    if (key(list) === key(this.todayList)) return;
    this.todayList = list;
    this.drawEvents();
  }

  /** 오늘 교육이 있는 건물: 지붕 위 현수막이 살랑이고, 문 앞에 꽃가루가 날린다 */
  private drawEvents() {
    for (const o of this.eventObjs) o.destroy();
    this.eventObjs = [];
    this.bannerHits = [];
    if (!this.todayList.length) return;
    if (!this.textures.exists("confetti")) {
      const t = this.make.graphics({ x: 0, y: 0 }, false);
      t.fillStyle(0xffffff, 1);
      t.fillRect(0, 0, 7, 4);
      t.generateTexture("confetti", 7, 4);
      t.destroy();
    }
    const byBuilding = new Map<BuildingId, VillageEvent[]>();
    for (const e of this.todayList) byBuilding.set(e.building, [...(byBuilding.get(e.building) ?? []), e]);
    for (const [id, list] of byBuilding) {
      const b = spotOf(id);
      const cx = (b.x + b.w / 2) * TILE;
      const cy = (b.y + b.h / 2) * TILE;
      const h = (this.landscape ? b.w : b.h) * TILE;
      const first = list[0];
      const name = first.title.length > 12 ? `${first.title.slice(0, 11)}…` : first.title;
      const text = list.length > 1 ? `오늘 ${name} 외 ${list.length - 1}개` : `오늘 ${name}`;
      const label = this.add.text(0, 0, text, { ...this.textStyle(15), color: "#ffffff" }).setOrigin(0.5).setResolution(2);
      const bw = label.width + 30;
      const bh = label.height + 10;
      const by = -h / 2 - 2;
      label.setY(by);
      const g = this.add.graphics();
      // 양쪽 깃대와 끈
      g.lineStyle(3, 0x8a6244, 1);
      g.lineBetween(-bw / 2 - 6, by - bh / 2 - 8, -bw / 2 - 6, by + bh / 2 + 6);
      g.lineBetween(bw / 2 + 6, by - bh / 2 - 8, bw / 2 + 6, by + bh / 2 + 6);
      g.fillStyle(0xffd23f, 1);
      g.fillCircle(-bw / 2 - 6, by - bh / 2 - 9, 3);
      g.fillCircle(bw / 2 + 6, by - bh / 2 - 9, 3);
      // 천
      g.fillStyle(0xe85d75, 1);
      g.fillRoundedRect(-bw / 2, by - bh / 2, bw, bh, 8);
      g.lineStyle(2, 0xffffff, 0.8);
      g.strokeRoundedRect(-bw / 2 + 3, by - bh / 2 + 3, bw - 6, bh - 6, 6);
      // 아래 작은 삼각 깃발
      const flags = [0xffd23f, 0x3ba776, 0x5b8fd6, 0xffffff];
      for (let i = 0; i < 6; i++) {
        const fx = -bw / 2 + 10 + (i * (bw - 20)) / 5;
        g.fillStyle(flags[i % flags.length], 1);
        g.fillTriangle(fx - 5, by + bh / 2, fx + 5, by + bh / 2, fx, by + bh / 2 + 8);
      }
      const c = this.add.container(cx, cy, [g, label]).setDepth((b.y + b.h) * TILE + 2);
      c.setRotation(this.upright());
      this.tweens.add({ targets: c, y: cy - 3, duration: 900, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
      this.eventObjs.push(c);
      this.bannerHits.push({
        id,
        floor: first.floor,
        x0: cx - bw / 2 - 10,
        x1: cx + bw / 2 + 10,
        y0: cy + by - bh / 2 - 12,
        y1: cy + by + bh / 2 + 12,
      });

      const door = center(b.door);
      const confetti = this.add
        .particles(door.x, door.y - 46, "confetti", {
          x: { min: -44, max: 44 },
          lifespan: 2000,
          speedY: { min: 15, max: 55 },
          speedX: { min: -25, max: 25 },
          gravityY: 30,
          rotate: { min: 0, max: 360 },
          alpha: { start: 1, end: 0 },
          tint: [0xe85d75, 0xffd23f, 0x3ba776, 0x5b8fd6, 0xffffff],
          frequency: 140,
          quantity: 2,
        })
        .setDepth((b.y + b.h) * TILE + 3);
      this.eventObjs.push(confetti);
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
    this.drawEvents();
    this.drawEntrance();
    for (const p of this.peers.values()) p.c.setRotation(this.upright());
    this.catObj?.setRotation(this.upright());
    this.boardLabel?.setRotation(this.upright());
    this.gardenLabel?.setRotation(this.upright());
    this.drawOx();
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
    this.pendingBall = null;
    this.pendingKick = null;
    // 숨은 고양이: 걸어가서 닿으면 찾기
    this.pendingCat = false;
    if (this.catObj && Phaser.Math.Distance.Between(wx, wy, this.catObj.x, this.catObj.y) < 30) {
      this.walkToCat();
      return;
    }
    // 오늘 교육 현수막: 그 건물로 걸어가 교육 층으로 들어간다
    const banner = this.bannerHits.find((h) => wx >= h.x0 && wx <= h.x1 && wy >= h.y0 && wy <= h.y1);
    if (banner) {
      this.walkToBuilding(banner.id);
      this.pendingFloor = banner.floor;
      return;
    }
    // 건물 입구 표지판: 오시는 길 창을 연다
    const sign = SIGNS.find((s) => {
      const sc = center(s.at);
      return Math.abs(wx - sc.x) <= 22 && wy >= sc.y - 22 && wy <= sc.y + 16;
    });
    if (sign) {
      this.opts.onSign?.(sign.id);
      return;
    }
    // 자유 게시판: 게시판 창을 연다
    {
      const bx = (NOTICE_BOARD.x + 1) * TILE;
      const by = NOTICE_BOARD.y * TILE + TILE / 2;
      if (Math.abs(wx - bx) <= 32 && wy >= by - 46 && wy <= by + 16) {
        this.opts.onBoard?.();
        return;
      }
    }
    // 모두의 화분: 물 주기 창을 연다
    {
      const pc = center(GARDEN_POT);
      if (Math.abs(wx - pc.x) <= 18 && wy >= pc.y - 42 && wy <= pc.y + 24) {
        this.opts.onGarden?.();
        return;
      }
    }
    // 우체통: 편지 창을 연다
    const mb = center(MAILBOX);
    if (Math.abs(wx - mb.x) <= 18 && wy >= mb.y - 26 && wy <= mb.y + 16) {
      this.opts.onMailbox?.();
      return;
    }
    // OX 퀴즈 중에는 공터 O·X 쪽 어디를 눌러도 (팻말·골대·공 위라도) 그쪽으로 가서 답한다
    if (this.ox?.open && !this.opts.viewer) {
      const side = ([true, false] as const).find((pick) => {
        const a = oxArea(pick);
        return wx >= a.x && wx < a.x + a.w && wy >= a.y - TILE && wy < a.y + a.h;
      });
      if (side !== undefined) {
        this.dropBasket();
        if (oxPickAt(tile) === side && isWalkable(tile)) {
          this.standUp();
          this.pendingSit = null;
          this.pendingTarget = null;
          this.walkTo(tile);
        } else this.walkToOx(side);
        return;
      }
    }
    // 공터: 축구공을 누르면 가서 차고, 농구공을 누르면 주우러 가고, 골대를 누르면 던진다
    if (!this.ballBusy && near(this.soccer, wx, wy)) {
      this.standUp();
      this.goToBall("soccer");
      return;
    }
    if (!this.holding && !this.ballBusy && near(this.basket, wx, wy)) {
      this.standUp();
      this.goToBall("basket");
      return;
    }
    if (GRID[tile.y]?.[tile.x] === "hoop" || Phaser.Math.Distance.Between(wx, wy, RIM.x, RIM.y) < 26) {
      this.standUp();
      this.shoot();
      return;
    }
    // 연못을 누르면 수영. 이미 헤엄치는 중이면 그대로 둔다
    if (GRID[tile.y]?.[tile.x] === "water") {
      this.dropBasket();
      if (!this.swimTween) this.swim();
      return;
    }
    this.standUp();
    this.pendingSit = null;
    const bench = benchAt(tile);
    if (bench) {
      this.dropBasket();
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
    this.pendingFloor = null;
    this.standUp();
    this.pendingSit = null;
    this.pendingBall = null;
    this.dropBasket();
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
    const ball = this.pendingBall;
    this.pendingBall = null;
    const kick = this.pendingKick;
    this.pendingKick = null;
    if (ball === "soccer") this.kickSoccer(kick ?? undefined);
    else if (ball === "basket") this.pickBasket();
    const floor = this.pendingFloor;
    this.pendingFloor = null;
    // OX 퀴즈: 공터 O·X 쪽에 멈추면 그게 내 답
    if (this.ox?.open && !this.opts.viewer) {
      const pick = oxPickAt(this.tile);
      if (pick !== null) this.opts.onOxZone?.(pick);
    }
    if (this.pendingCat) {
      this.pendingCat = false;
      if (this.catObj) this.opts.onCat?.();
    }
    if (id) this.opts.onEnter(id, floor);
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
      const pond = POND_SWIM;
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
          peer.c.setPosition(pond.cx + Math.cos(a) * pond.rx, pond.cy + Math.sin(a) * pond.ry);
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

  /** 머리 위로 이모지가 둥실 떠올랐다 사라진다 */
  react(emoji: string, id?: string) {
    const c = id ? this.peers.get(id)?.c : this.opts.viewer ? undefined : this.player;
    if (!c) return;
    const t = this.add
      .text(c.x + Phaser.Math.Between(-10, 10), c.y - 52, emoji, { fontSize: "26px" })
      .setOrigin(0.5)
      .setDepth(100002)
      .setRotation(this.upright());
    this.tweens.add({
      targets: t,
      y: t.y - 56,
      alpha: { from: 1, to: 0 },
      scale: { from: 0.7, to: 1.15 },
      duration: 1600,
      ease: "Quad.easeOut",
      onComplete: () => t.destroy(),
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
    setHeldBook: (color) => whenReady(() => scene.setHeldBook(color)),
    setMailFlag: (up) => whenReady(() => scene.setMailFlag(up)),
    setGarden: (w) => whenReady(() => scene.setGarden(w)),
    setEntrance: (text) => whenReady(() => scene.setEntrance(text)),
    setPeers: (peers) => whenReady(() => scene.setPeers(peers)),
    sayPeer: (id, text) => whenReady(() => scene.sayPeer(id, text)),
    setEvents: (events) => whenReady(() => scene.setEvents(events)),
    setCat: (cat) => whenReady(() => scene.setCat(cat)),
    react: (emoji, id) => whenReady(() => scene.react(emoji, id)),
    setOx: (ox) => whenReady(() => scene.setOx(ox)),
    walkToOx: (pick) => whenReady(() => scene.walkToOx(pick)),
    zoomBy: (f) => whenReady(() => scene.zoomBy(f)),
    resetView: () => whenReady(() => scene.fitWholeMap()),
    followCrowd: () => whenReady(() => scene.followCrowd()),
    setLandscape: (on) => whenReady(() => scene.setLandscape(on)),
  };
}
