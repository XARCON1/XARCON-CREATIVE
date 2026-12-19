export const pulses = [-.64, -.47, -.27, -.12, -.04, .14, .31, .58, .78];
export type SkySize = { width: number; height: number; scale: number };
export type SkyLayer = { index: number; paths: string[]; bitmap: ImageBitmap };
type DrawingContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const { cos, sin } = Math;
const blue = "74,158,255";
const mint = "99,255,205";
const lime = "198,255,126";

function glow(ctx: DrawingContext, x: number, y: number, r: number, rgb: string, power: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},1)`);
  g.addColorStop(.22, `rgba(${rgb},.48)`);
  g.addColorStop(.6, `rgba(${rgb},.10)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.globalAlpha = power;
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

export function drawPlane(ctx: DrawingContext, w: number, h: number, near: boolean) {
  // Keep the same constellation when changing orientation or navigating.
  let seed = near ? 43 : 17;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const mobile = w / 1.16 <= 820;
  const span = Math.min(h, w * .86, 1050);
  const focus = mobile ? Math.min(h * .59, 510) : Math.min(h * .385, 343);
  const heightAt = (u: number, v: number) => {
    if (near) {
      return h + span * (-.075 - .14 * cos(5.7 * u + .75) - .04 * cos(13 * u - .6)
        + .125 * v * cos(7 * u + .3) + .067 * sin(9 * u + 3.1 * v));
    }
    return focus + span * ((.735 - u) * (mobile ? .51 : .85) + .112 * sin(11 * u - 1.03)
      + v * .135 * sin(11 * (u - .758)) + .066 * cos(9 * u + 2.78 * v - 4.55));
  };
  // The extra canvas width leaves space for lateral motion.
  const xAt = (u: number) => (u + .08) * w / 1.16;
  const path = (v: number) => {
    let d = "";
    for (let i = -10; i <= 110; i++) {
      const u = i / 100;
      d += `${d ? "L" : "M"}${xAt(u).toFixed(1)} ${heightAt(u, v).toFixed(1)}`;
    }
    return d;
  };
  ctx.globalCompositeOperation = "lighter";
  const stars = Math.min(900, w * h / 1750);
  for (let i = 0; i < stars; i++) {
    const x = random() * w, y = random() * h;
    const size = .3 + random() ** 5 * (near ? 1.6 : 1.1);
    if (size > 1.46) glow(ctx, x, y, random() * 7 + 3, i % 3 ? blue : mint, .4);
    ctx.globalAlpha = .14 + random() * .6;
    ctx.fillStyle = i % 3 ? "#a9d6ff" : "#cbffb7";
    ctx.fillRect(x, y, size, size);
  }

  const tint = ctx.createLinearGradient(xAt(0), 0, xAt(1), 0);
  tint.addColorStop(0, near ? "#79efd9" : "#488cf5");
  tint.addColorStop(.4, near ? "#488bff" : "#3687fd");
  tint.addColorStop(.68, near ? "#5285ed" : "#51dfed");
  tint.addColorStop(.82, near ? "#4aa7ff" : "#6effb9");
  tint.addColorStop(1, near ? "#84e7ff" : "#d4ff8e");
  const strength = (u: number) => near ? .41 + .3 * cos(6 * u) : .21 + .79 * Math.min(1, u * u * 2);
  for (let i = -2; i <= 32; i++) {
    const u = i / 30;
    const color = near || u < .56 ? blue : u < .85 ? mint : lime;
    glow(ctx, xAt(u), heightAt(u, -.07), Math.min(w * .21, span * .19), color, .132 * strength(u));
  }

  // Folded rows of points with a finer veil of scattered dust at the edges.
  const rows = mobile ? 36 : 58;
  const cols = Math.ceil(Math.min(2200, w) / 5.1);
  ctx.strokeStyle = tint;
  for (const v of [-.76, -.26, -.17, -.09, .15, .48, .66]) {
    const line = new Path2D(path(v));
    const power = (near ? .23 : .68) * (1 - Math.abs(v));
    for (const [width, weight] of [[44, .034], [19, .045], [6, .09], [1.1, .58]]) {
      ctx.globalAlpha = power * weight;
      ctx.lineWidth = width;
      ctx.stroke(line);
    }
  }
  ctx.fillStyle = tint;
  for (let row = 0; row <= rows; row++) {
    const v = row / rows * 2 - 1;
    const intensity = (.18 + .82 * (1 - v * v)) * (near ? .60 : 1);
    const major = row % 12 === 3;
    ctx.lineWidth = major ? .92 : .55;
    ctx.globalAlpha = intensity * (major ? .39 : .136);
    ctx.stroke(new Path2D(path(v)));
    for (let i = 0; i < cols; i++) {
      const u = (i + 3 * sin(3 * v) + random() * .54) / cols * 1.16 - .08;
      const y = heightAt(u, v);
      const x = xAt(u);
      const size = .72 + random() ** 4 * 1.4;
      ctx.globalAlpha = intensity * strength(u) * (.28 + .64 * random());
      ctx.fillRect(x, y, size, size);
      const spread = (random() - .5) * random() ** 2 * span * .32;
      ctx.globalAlpha *= .84;
      ctx.fillRect(x + random() * 5, y + spread, .9, .9);
    }
  }
  for (let i = 0; i < 92; i++) {
    const u = random(), v = random() * 1.64 - .82;
    const x = xAt(u), y = heightAt(u, v);
    const alpha = strength(u) * (.24 + .75 * random());
    glow(ctx, x, y, 3 + random() * 12, near || u < .61 ? blue : mint, alpha * .74);
    glow(ctx, x, y, 3.4, "239,255,238", alpha);
  }
  return pulses.map(path);
}
