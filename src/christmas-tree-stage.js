import Phaser from "phaser";

export const ornamentIcons = ["🔴", "🎀", "🔔", "🍬", "❄️"];
const width = 480;
const height = 560;
const rows = [{ y: 145, radius: 48 }, { y: 216, radius: 80 }, { y: 289, radius: 112 },
  { y: 364, radius: 142 }, { y: 438, radius: 170 }];

function polygon(graphics, coordinates, color, alpha = 1) {
  graphics.fillStyle(color, alpha).beginPath().moveTo(coordinates[0][0], coordinates[0][1]);
  for (const [x, y] of coordinates.slice(1)) graphics.lineTo(x, y);
  graphics.closePath().fillPath();
}

function star(graphics, x, y, radius) {
  const tips = Array.from({ length: 10 }, (_, index) => {
    const angle = index * Math.PI / 5 - Math.PI / 2;
    const distance = radius * (index % 2 ? .46 : 1);
    return [x + Math.cos(angle) * distance, y + Math.sin(angle) * distance];
  });
  for (let halo = 5; halo > 0; halo--) {
    graphics.fillStyle(0xffc864, .06).fillCircle(x, y, radius + halo * 8);
  }
  polygon(graphics, tips, 0xffc35d);
  polygon(graphics, [tips[0], tips[2], [x, y], tips[8]], 0xffedb5);
}

function drawOrnament(graphics, x, y, kind) {
  graphics.lineStyle(1.5, 0xffd48d, .9).lineBetween(x, y - 20, x, y - 9);
  graphics.fillStyle(0x07190f, .4).fillEllipse(x + 2, y + 9, 29, 12);
  switch (kind) {
    case 0:
      graphics.fillStyle(0x8e253f).fillCircle(x, y + 1, 13);
      graphics.fillStyle(0xde4760).fillCircle(x - 2, y - 1, 10);
      graphics.fillStyle(0xffc7ad, .85).fillEllipse(x - 5, y - 5, 7, 4);
      graphics.fillStyle(0xf7cb77).fillRoundedRect(x - 4, y - 14, 8, 5, 2);
      break;
    case 1:
      polygon(graphics, [[x,y],[x-8,y+18],[x-4,y+11],[x-13,y+12]], 0xad3558);
      polygon(graphics, [[x,y],[x+10,y+17],[x+7,y+9],[x+14,y+11]], 0xbd3c5b);
      graphics.fillStyle(0xe87392).fillEllipse(x - 9, y - 2, 19, 13).fillEllipse(x + 9, y - 2, 19, 13);
      graphics.fillStyle(0xffafbf).fillCircle(x, y, 4);
      break;
    case 2:
      polygon(graphics, [[x,y-13],[x+7,y-9],[x+9,y+7],[x+14,y+11],[x-14,y+11],[x-9,y+7],[x-7,y-9]], 0xe9a64a);
      graphics.fillStyle(0xffd88b).fillEllipse(x, y + 10, 28, 8);
      graphics.fillStyle(0x875020).fillEllipse(x, y + 12, 21, 4);
      graphics.fillStyle(0xffcc66).fillCircle(x, y + 15, 3);
      graphics.lineStyle(2, 0xffefb8).lineBetween(x - 4, y - 8, x - 6, y + 4);
      break;
    case 3:
      graphics.lineStyle(8, 0xffeedc).beginPath().moveTo(x - 4, y + 13)
        .lineTo(x - 4, y - 3).arc(x + 3, y - 3, 7, Math.PI, 0).strokePath();
      graphics.lineStyle(4, 0xbd3454);
      for (let stripe = 0; stripe < 3; stripe++) {
        const stripeY = y + 10 - stripe * 7;
        graphics.lineBetween(x - 7, stripeY, x - 1, stripeY - 3);
      }
      graphics.lineBetween(x + 3, y - 13, x + 5, y - 7);
      break;
    case 4:
      graphics.fillStyle(0xc2ffff, .20).fillCircle(x, y, 17);
      graphics.lineStyle(2.5, 0xe1ffff);
      for (let ray = 0; ray < 6; ray++) {
        const angle = ray * Math.PI / 3;
        const dx = Math.cos(angle), dy = Math.sin(angle);
        graphics.lineBetween(x, y, x + dx * 14, y + dy * 14);
        graphics.lineBetween(x + dx * 8, y + dy * 8, x + dx * 12 - dy * 4, y + dy * 12 + dx * 4);
        graphics.lineBetween(x + dx * 8, y + dy * 8, x + dx * 12 + dy * 4, y + dy * 12 - dx * 4);
      }
      break;
  }
}

export function mountChristmasTree(stage) {
  const buttons = [...stage.querySelectorAll("[data-tree-slot]")];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let angle = 0;
  let destination = 0;
  let crowned = false;
  let ornaments = new Map();

  class TreeScene extends Phaser.Scene {
    create() {
      this.branchArt = this.add.graphics();
      this.frontArt = this.add.graphics();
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

      if (crowned) star(front, 240, 57, 34);
      else front.lineStyle(1, 0xeecf8c, .35).strokeCircle(240, 57, 21);

      const visibleOrnaments = [];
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
        if (ornament && !button.hidden) visibleOrnaments.push({ x, y, depth, kind: ornament.kind });
      }
      for (const { x, y, kind } of visibleOrnaments.sort((a, b) => a.depth - b.depth)) {
        drawOrnament(front, x, y, kind);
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
