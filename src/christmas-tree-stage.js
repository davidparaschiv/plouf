import Phaser from "phaser";

import { treeFirFile, treeGiftFiles, treeOrnamentFiles, treeTopperFile } from "./tree-decorations.js";

const width = 480;
const height = 852;
const centerX = 294;
const treeTop = 129;
const treeWidth = 362;
const treeHeight = 510;
const floorY = treeTop + treeHeight;
const rows = [
  { y: 233, radius: 50 }, { y: 306, radius: 70 }, { y: 376, radius: 94 },
  { y: 449, radius: 120 }, { y: 515, radius: 150 },
];

// Five wrapping designs, each placed twice across the back and front rows.
const gifts = [
  [0,169,609,92,98,-.10], [1,247,615,85,76,.025], [4,325,618,88,84,-.025],
  [0,387,604,85,103,.10], [2,136,655,84,72,-.06],
  [3,199,653,92,78,.06], [4,247,671,71,68,-.08],
  [1,287,642,66,66,.08], [3,326,660,88,80,-.035], [2,382,656,90,81,.06],
];

export function mountChristmasTree(stage, asset) {
  const buttons = [...stage.querySelectorAll("[data-tree-slot]")];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let angle = 0;
  let destination = 0;
  let crowned = false;
  let ornaments = new Map();

  class TreeScene extends Phaser.Scene {
    preload() {
      treeOrnamentFiles.forEach((file, kind) => this.load.image(`ornament-${kind}`, asset(file)));
      this.load.image("tree-topper", asset(treeTopperFile));
      this.load.image("tree-fir", asset(treeFirFile));
      treeGiftFiles.forEach((file, index) => this.load.image(`gift-${index}`, asset(file)));
    }

    create() {
      const shadow = this.add.graphics();
      for (let layer = 6; layer > 0; layer--) {
        shadow.fillStyle(0x301909, .065).fillEllipse(centerX, floorY + 27, 249 + layer * 13, 30 + layer * 6);
      }
      this.fir = this.add.image(centerX, treeTop, "tree-fir").setOrigin(.5, 0).setDisplaySize(treeWidth, treeHeight);
      this.garlands = this.add.graphics();
      for (const [index, x, y, giftWidth, giftHeight, rotation] of gifts) {
        this.add.image(x, y, `gift-${index}`).setDisplaySize(giftWidth, giftHeight).setRotation(rotation);
      }
      this.topperGlow = this.add.graphics();
      this.topper = this.add.image(centerX, treeTop, "tree-topper").setDisplaySize(74, 74);
      this.ornamentSprites = buttons.map(() => this.add.image(0, 0, "ornament-0").setVisible(false));
      this.draw();
    }

    update(_, delta) {
      if (Math.abs(destination - angle) < .001) return;
      angle = reduced ? destination : Phaser.Math.Linear(angle, destination, Math.min(1, delta / 85));
      if (Math.abs(destination - angle) < .001) angle = destination;
      this.draw();
    }

    draw() {
      const garlands = this.garlands.clear();
      const glow = this.topperGlow.clear();
      this.fir.setDisplaySize(treeWidth + Math.sin(angle) * 7, treeHeight);

      // Warm light trails stay just beneath their ring of ornaments.
      for (const { y, radius } of rows) {
        const cord = portion => ({
          x: centerX + radius * (2 * portion - 1),
          y: y + 29 - portion * 21 + Math.sin(portion * Math.PI) * 17,
        });
        const start = cord(0);
        garlands.lineStyle(1.3, 0xf0b95c, .9).beginPath().moveTo(start.x, start.y);
        for (let step = 1; step <= 20; step++) {
          const point = cord(step / 20);
          garlands.lineTo(point.x, point.y);
        }
        garlands.strokePath();
        for (let bulb = 0; bulb < 10; bulb++) {
          const point = cord(((bulb + angle / (Math.PI * 2)) % 10 + 10) % 10 / 10);
          garlands.fillStyle(0xffbd56, .12).fillCircle(point.x, point.y, 7);
          garlands.fillStyle(0xffcf6d, .22).fillCircle(point.x, point.y, 4.5);
          garlands.fillStyle(0xffe6a1).fillCircle(point.x, point.y, 2.2);
        }
      }

      this.topper.setVisible(crowned);
      if (crowned) {
        for (let halo = 5; halo > 0; halo--) {
          glow.fillStyle(0xffc864, .06).fillCircle(centerX, treeTop, 28 + halo * 8);
        }
      }

      for (const [index, button] of buttons.entries()) {
        const tier = Math.floor(index / 7);
        const row = rows[tier];
        const phase = index % 7 * Math.PI * 2 / 7 + tier * .36 + angle;
        const depth = Math.cos(phase);
        button.hidden = depth < -.06;
        const x = centerX + Math.sin(phase) * row.radius * .83;
        const y = row.y - depth * 10;
        button.style.left = `${x / width * 100}%`;
        button.style.top = `${y / height * 100}%`;
        button.style.zIndex = String(2 + Math.floor((depth + 1) * 10));
        const ornament = ornaments.get(index);
        button.classList.toggle("tree-filled-slot", !!ornament);
        button.querySelector(".tree-slot-mark").hidden = !!ornament;
        const label = button.querySelector(".tree-name-label");
        label.textContent = ornament?.name ?? "";
        label.hidden = !ornament;
        const sprite = this.ornamentSprites[index];
        const file = ornament && treeOrnamentFiles[ornament.kind];
        sprite.setVisible(!!file && !button.hidden);
        if (file && !button.hidden) {
          const key = `ornament-${ornament.kind}`;
          if (sprite.texture.key !== key) sprite.setTexture(key);
          const size = 49 + (tier / 4) * 8;
          sprite.setPosition(x, y).setDisplaySize(size, size).setDepth(2 + depth);
        }
      }
    }
  }

  const game = new Phaser.Game({
    type: Phaser.CANVAS, transparent: true, width, height,
    parent: stage.querySelector(".tree-canvas"), scene: TreeScene,
    audio: { noAudio: true }, banner: false,
  });
  return {
    rotate(direction) { destination += direction * Math.PI * 2 / 7; },
    set(nextOrnaments, finished) {
      ornaments = new Map(nextOrnaments.map(ornament => [ornament.slot, ornament]));
      crowned = finished;
      const scene = game.scene?.getScenes(true)[0];
      if (scene?.fir) scene.draw();
    },
    destroy() { game.destroy(true); },
  };
}
