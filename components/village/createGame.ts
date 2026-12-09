import * as Phaser from "phaser";
import type { BuildingId } from "@/lib/buildings";
import { BUILDING_NAMES } from "@/lib/buildings";
import {
  BUILDING_SPOTS,
  COLS,
  GRID,
  ROWS,
  TILE,
  buildingAt,
  findPath,
  isWalkable,
  nearestWalkable,
  spotOf,
  type Point,
} from "@/lib/village-map";

export type VillageOptions = {
  nickname: string;
  fontFamily: string;
  start: Point;
  onEnter: (id: BuildingId) => void;
};

export type VillageController = {
  destroy: () => void;
  walkToBuilding: (id: BuildingId) => void;
  greet: (text: string) => void;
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

const center = (p: Point) => ({ x: p.x * TILE + TILE / 2, y: p.y * TILE + TILE / 2 });

class VillageScene extends Phaser.Scene {
  private opts: VillageOptions;
  private player!: Phaser.GameObjects.Container;
  private tile: Point;
  private walking: Phaser.Tweens.TweenChain | null = null;
  private bubble: Phaser.GameObjects.Container | null = null;
  private marker!: Phaser.GameObjects.Graphics;
  private pendingTarget: BuildingId | null = null;
  ready = false;
  queue: (() => void)[] = [];

  constructor(opts: VillageOptions) {
    super("village");
    this.opts = opts;
    this.tile = isWalkable(opts.start) ? opts.start : spotOf("home").door;
  }

  create() {
    this.drawGround();
    this.drawBuildings();
    this.drawTrees();
    this.makeCharacterTexture("me", 0xf29e4c);

    this.marker = this.add.graphics().setDepth(1);

    const pos = center(this.tile);
    const sprite = this.add.image(0, 0, "me").setScale(0.5).setOrigin(0.5, 0.85);
    const name = this.add
      .text(0, 14, this.opts.nickname, this.textStyle(15))
      .setOrigin(0.5, 0)
      .setResolution(2);
    const nameBg = this.add.graphics();
    nameBg.fillStyle(COLORS.bubble, 0.95);
    nameBg.fillRoundedRect(-name.width / 2 - 8, 13, name.width + 16, name.height + 2, 10);
    this.player = this.add.container(pos.x, pos.y, [sprite, nameBg, name]);
    this.player.setDepth(pos.y);

    const cam = this.cameras.main;
    cam.setBounds(0, 0, COLS * TILE, ROWS * TILE);
    cam.startFollow(this.player, true, 0.15, 0.15);
    cam.centerOn(pos.x, pos.y);

    this.input.on("pointerup", (p: Phaser.Input.Pointer) => {
      if (p.getDistance() > 12) return; // 끌기는 무시
      this.handleTap(p.worldX, p.worldY);
    });

    this.ready = true;
    for (const fn of this.queue.splice(0)) fn();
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

  private drawBuildings() {
    for (const b of BUILDING_SPOTS) {
      const x = b.x * TILE;
      const y = b.y * TILE;
      const w = b.w * TILE;
      const h = b.h * TILE;
      const g = this.add.graphics().setDepth(y + h);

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

      // 창문
      const winY = wallTop + 14;
      const winCount = Math.max(2, Math.floor((w - 40) / 46));
      for (let i = 0; i < winCount; i++) {
        const wx = x + 20 + (i * (w - 40)) / Math.max(1, winCount - 1) - 10;
        if (Math.abs(wx + 10 - (b.door.x * TILE + TILE / 2)) < 26) continue;
        g.fillStyle(0xbfe6f5, 1);
        g.fillRoundedRect(wx, winY, 20, 18, 5);
        g.lineStyle(2, 0x8a6244, 1);
        g.strokeRoundedRect(wx, winY, 20, 18, 5);
      }

      // 문
      const doorX = b.door.x * TILE + TILE / 2;
      g.fillStyle(0x9b6b47, 1);
      g.fillRoundedRect(doorX - 11, y + h - 30, 22, 30, { tl: 11, tr: 11, bl: 0, br: 0 });
      g.fillStyle(0xffe066, 1);
      g.fillCircle(doorX + 6, y + h - 14, 2);

      // 이름 팻말
      const label = this.add
        .text(x + w / 2, y + 6 + (h * 0.42) / 2, BUILDING_NAMES[b.id], this.textStyle(b.id === "hq" ? 20 : 17))
        .setOrigin(0.5)
        .setResolution(2)
        .setDepth(y + h + 1);
      const sign = this.add.graphics().setDepth(y + h + 0.5);
      sign.fillStyle(COLORS.bubble, 1);
      sign.fillRoundedRect(label.x - label.width / 2 - 10, label.y - label.height / 2 - 3, label.width + 20, label.height + 6, 12);
    }
  }

  private makeCharacterTexture(key: string, bodyColor: number) {
    if (this.textures.exists(key)) return;
    const s = 2;
    const g = this.make.graphics({}, false);
    g.fillStyle(0x000000, 0.18);
    g.fillEllipse(20 * s, 44 * s, 22 * s, 5 * s);
    g.fillStyle(0x6b5444, 1);
    g.fillRoundedRect(13 * s, 36 * s, 5 * s, 7 * s, 2.5 * s);
    g.fillRoundedRect(22 * s, 36 * s, 5 * s, 7 * s, 2.5 * s);
    g.fillStyle(bodyColor, 1);
    g.fillRoundedRect(9 * s, 26 * s, 22 * s, 14 * s, 7 * s);
    g.fillStyle(0xffe3c4, 1);
    g.fillCircle(20 * s, 16 * s, 14 * s);
    g.fillStyle(0x7a5638, 1);
    g.slice(20 * s, 15 * s, 14 * s, Phaser.Math.DegToRad(180), Phaser.Math.DegToRad(360), false);
    g.fillPath();
    g.fillStyle(0xffe3c4, 1);
    g.fillEllipse(20 * s, 16 * s, 22 * s, 8 * s);
    g.fillStyle(0x4a3f35, 1);
    g.fillCircle(15 * s, 18 * s, 1.8 * s);
    g.fillCircle(25 * s, 18 * s, 1.8 * s);
    g.fillStyle(0xf7b3a8, 1);
    g.fillCircle(12 * s, 22 * s, 2 * s);
    g.fillCircle(28 * s, 22 * s, 2 * s);
    g.lineStyle(1.3 * s, 0x4a3f35, 1);
    g.beginPath();
    g.arc(20 * s, 21.5 * s, 2.6 * s, Phaser.Math.DegToRad(30), Phaser.Math.DegToRad(150), false);
    g.strokePath();
    g.generateTexture(key, 40 * s, 46 * s);
    g.destroy();
  }

  private handleTap(wx: number, wy: number) {
    const tile = { x: Math.floor(wx / TILE), y: Math.floor(wy / TILE) };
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
    if (!path) return;

    this.showMarker(target);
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
    const id = this.pendingTarget;
    this.pendingTarget = null;
    if (id) this.opts.onEnter(id);
  }

  greet(text: string) {
    this.bubble?.destroy();
    const label = this.add.text(0, 0, text, this.textStyle(16)).setOrigin(0.5).setResolution(2);
    const bg = this.add.graphics();
    const w = label.width + 24;
    const h = label.height + 12;
    bg.fillStyle(0xffffff, 1);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 14);
    bg.fillTriangle(-6, h / 2 - 1, 6, h / 2 - 1, 0, h / 2 + 7);
    this.bubble = this.add.container(0, -48, [bg, label]);
    this.player.add(this.bubble);
    this.bubble.setScale(0.6);
    this.tweens.add({ targets: this.bubble, scale: 1, duration: 180, ease: "Back.Out" });
    const bubble = this.bubble;
    this.time.delayedCall(3000, () => {
      bubble.destroy();
      if (this.bubble === bubble) this.bubble = null;
    });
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
  };
}
