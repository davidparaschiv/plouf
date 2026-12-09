import Phaser from "phaser";

import { treeGiftFiles, treeOrnamentFiles, treeTopperFile } from "./tree-decorations.js";
const width = 480;
const height = 560;
const rows = [{ y: 145, radius: 48 }, { y: 216, radius: 80 }, { y: 289, radius: 112 },
  { y: 364, radius: 142 }, { y: 438, radius: 170 }];

// Five wrapping designs, each placed twice across the back and front rows.
const gifts = [
  [0,104,493,67,61,-.08], [3,167,490,82,63,.02], [1,236,495,61,72,-.03],
  [4,293,490,63,69,.07], [2,362,496,76,59,.08],
  [2,119,523,71,55,-.12], [4,181,524,57,58,-.06], [0,240,526,63,57,.03],
  [3,301,523,78,56,-.03], [1,366,525,59,61,.10],
];

function polygon(graphics, coordinates, color, alpha = 1) {
  graphics.fillStyle(color, alpha).beginPath().moveTo(coordinates[0][0], coordinates[0][1]);
  for (const [x, y] of coordinates.slice(1)) graphics.lineTo(x, y);
  graphics.closePath().fillPath();
}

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
      treeGiftFiles.forEach((file, index) => this.load.image(`gift-${index}`, asset(file)));
    }

    create() {
      this.branchArt = this.add.graphics();
      for (const [index, x, y, giftWidth, giftHeight, angle] of gifts) {
        this.add.image(x, y, `gift-${index}`).setDisplaySize(giftWidth, giftHeight).setRotation(angle);
      }
      this.frontArt = this.add.graphics();
      this.topper = this.add.image(240, 57, "tree-topper").setDisplaySize(86, 86);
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
      const art = this.branchArt.clear();
      const front = this.frontArt.clear();
      art.fillStyle(0x26130e, .46).fillEllipse(240, 512, 385, 51);
      art.fillStyle(0x643a27).fillRoundedRect(224, 438, 32, 71, 8);
      art.fillStyle(0x9d6943).fillRoundedRect(231, 441, 7, 64, 3);

      for (let tier = 4; tier >= 0; tier--) {
        const { y, radius } = rows[tier];
        const root = y - 96;
        const skirt = y + 33;
        const dark = [0x104735, 0x104333, 0x0b382a, 0x0a3227, 0x082b21][tier];
        const outline = [[240, root], [240 + radius * .57, y - 25], [240 + radius, skirt],
          [240 + radius * .77, skirt + 7], [240 + radius * .62, skirt + 3], [240 + radius * .38, skirt + 13],
          [240, skirt + 9], [240 - radius * .4, skirt + 13], [240 - radius * .64, skirt + 4],
          [240 - radius * .81, skirt + 7], [240 - radius, skirt], [240 - radius * .54, y - 27]];
        polygon(art, outline, dark);
        polygon(art, [[240, root], [240, skirt + 9], [240 - radius * .4, skirt + 13],
          [240 - radius, skirt], [240 - radius * .54, y - 27]], 0x2d8460, .30);

        for (let index = 0; index < 38; index++) {
          const phase = index * 2.399 + angle;
          const depth = Math.cos(phase);
          if (depth < .03) continue;
          const spread = .3 + (index % 9) * .075;
          const x = 240 + Math.sin(phase) * radius * spread;
          const twigY = y - 23 + (index % 8) * 7;
          const direction = x < 240 ? -1 : 1;
          art.lineStyle(2, index % 3 ? 0x75b78f : 0x154b38, .20 + depth * .23)
            .lineBetween(x, twigY, x + direction * (8 + tier * 3), twigY + 9);
        }

        art.lineStyle(2, 0xc98d52, .66).beginPath().moveTo(240 - radius * .81, y + 13);
        for (let step = 1; step <= 20; step++) {
          const portion = step / 20;
          art.lineTo(240 + radius * .81 * (2 * portion - 1), y + 13 + Math.sin(portion * Math.PI) * 23);
        }
        art.strokePath();
        for (let light = 0; light < 11; light++) {
          const portion = light / 10;
          const x = 240 + radius * .81 * (2 * portion - 1);
          const lightY = y + 13 + Math.sin(portion * Math.PI) * 23;
          art.fillStyle(0xffbc66, .16).fillCircle(x, lightY, 8);
          art.fillStyle(0xffe6a1, .95).fillCircle(x, lightY, 2.4);
        }
      }

      this.topper.setVisible(crowned);
      if (crowned) {
        for (let halo = 5; halo > 0; halo--) {
          front.fillStyle(0xffc864, .06).fillCircle(240, 57, 32 + halo * 8);
        }
      } else {
        front.lineStyle(1, 0xeecf8c, .35).strokeCircle(240, 57, 21);
      }


      for (const [index, button] of buttons.entries()) {
        const tier = Math.floor(index / 7);
        const row = rows[tier];
        const phase = index % 7 * Math.PI * 2 / 7 + tier * .36 + angle;
        const depth = Math.cos(phase);
        button.hidden = depth < -.06;
        const x = 240 + Math.sin(phase) * row.radius * .83;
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
          sprite.setPosition(x, y).setDisplaySize(59, 59).setDepth(2 + depth);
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
      if (scene?.branchArt) scene.draw();
    },
    destroy() { game.destroy(true); },
  };
}
