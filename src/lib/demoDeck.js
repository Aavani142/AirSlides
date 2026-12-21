/**
 * The built-in deck. It teaches the gestures, so the app can be tried and
 * demonstrated before any slides are loaded. Drawn like the rest of the app:
 * black ink on paper, every line by a slightly unsteady hand.
 */
const SLIDES = [
  { title: "airslides", body: "Stand in front of your laptop camera\nand present with your hand: wave, point\nand draw in the air.", art: "wave" },
  { title: "swipe to change slides", body: "Wave your hand to the left, quickly,\nfor the next slide. Wave right to go back.\nOpen hand or one finger, both work.", art: "swipe" },
  { title: "point for the laser", body: "Hold one finger up and a red dot\nfollows it. It leaves no mark,\nand it aims the pen.", art: "laser" },
  { title: "pinch to draw", body: "Touch thumb and index finger together\nand move. Circle it, box it or underline it:\nthe shape comes out clean.", art: "draw" },
  { title: "hold an open hand to clear", body: "Keep your open hand still for a second\nand the drawings on this slide are wiped.", art: "clear" },
  { title: "now present your own", body: "Save your deck from PowerPoint, Google\nSlides, Keynote or Canva as a PDF,\nthen choose Open slides.", art: "pdf" },
];

const W = 1920;
const H = 1080;
const PAPER = "#F3ECD9";
const INK = "#111";
const RED = "#C4402B";
const HAND = "Quicksand, system-ui, sans-serif";
const NOTE = "'Courier Prime', 'Courier New', monospace";

/** A small seeded random, so every slide is drawn the same way each time. */
function pen(seed) {
  let s = seed;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  const wobble = (n) => (rand() - 0.5) * 2 * n;

  /** A line drawn twice, each pass a little off and slightly bowed. */
  function line(ctx, x1, y1, x2, y2, passes = 2) {
    for (let p = 0; p < passes; p++) {
      const bow = wobble(Math.hypot(x2 - x1, y2 - y1) * 0.015);
      const mx = (x1 + x2) / 2 + bow;
      const my = (y1 + y2) / 2 + bow;
      ctx.beginPath();
      ctx.moveTo(x1 + wobble(3), y1 + wobble(3));
      ctx.quadraticCurveTo(mx, my, x2 + wobble(3), y2 + wobble(3));
      ctx.globalAlpha = p === 0 ? 1 : 0.55;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** A loop that does not quite close, as a pen circles something. */
  function ellipse(ctx, cx, cy, rx, ry) {
    for (let p = 0; p < 2; p++) {
      ctx.beginPath();
      const start = rand() * Math.PI * 2;
      const steps = 40;
      for (let i = 0; i <= steps + 3; i++) {
        const a = start + (i / steps) * Math.PI * 2;
        const r = 1 + wobble(0.035);
        const x = cx + Math.cos(a) * rx * r;
        const y = cy + Math.sin(a) * ry * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.globalAlpha = p === 0 ? 1 : 0.5;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function rect(ctx, x, y, w, h) {
    line(ctx, x, y, x + w, y);
    line(ctx, x + w, y, x + w, y + h);
    line(ctx, x + w, y + h, x, y + h);
    line(ctx, x, y + h, x, y);
  }

  function arrow(ctx, x1, y1, x2, y2) {
    line(ctx, x1, y1, x2, y2);
    const a = Math.atan2(y2 - y1, x2 - x1);
    for (const side of [-1, 1]) {
      line(ctx, x2, y2, x2 - Math.cos(a + side * 0.5) * 60, y2 - Math.sin(a + side * 0.5) * 60, 1);
    }
  }

  return { line, ellipse, rect, arrow, wobble };
}

/** An open hand, fingers up, centred on (0, 0): the same hand as the app's sketch. */
function hand(ctx, scale = 1) {
  ctx.save();
  ctx.scale(scale, scale);
  ctx.translate(-230, -90);
  const outline = new Path2D(
    "M224 136 C222 124 216 110 214 100 C210 94 202 86 198 79 C196 74 201 72 205 75 C210 80 215 86 220 89 " +
      "L219 51 C219 45 227 44 228 50 L230 82 L232 42 C232.5 36 241 36 241.5 42 L241 81 " +
      "L244 48 C245 42 253 43 253 49 L251 86 L256 64 C257 59 265 60 264.5 66 L259 100 " +
      "C258 112 254 124 252 136",
  );
  ctx.lineWidth /= scale;
  ctx.stroke(outline);
  ctx.translate(1.2, 0.8);
  ctx.globalAlpha = 0.45;
  ctx.stroke(outline);
  ctx.restore();
}

function art(ctx, kind, n) {
  const p = pen(97 + n * 31);
  ctx.save();
  ctx.translate(1500, 760);
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = INK;
  if (kind === "wave") {
    hand(ctx, 2.6);
    ctx.lineWidth = 5;
    for (const r of [150, 205]) {
      ctx.beginPath();
      ctx.arc(40, -30, r, -0.55, 0.35);
      ctx.stroke();
    }
  } else if (kind === "swipe") {
    hand(ctx, 2.2);
    ctx.lineWidth = 5;
    p.arrow(ctx, 180, 170, -220, 170);
  } else if (kind === "laser") {
    ctx.save();
    ctx.translate(-40, 60);
    ctx.rotate(-0.35);
    hand(ctx, 2.2);
    ctx.restore();
    const glow = ctx.createRadialGradient(150, -220, 0, 150, -220, 70);
    glow.addColorStop(0, "rgba(255,240,230,1)");
    glow.addColorStop(0.25, "rgba(216,50,30,1)");
    glow.addColorStop(1, "rgba(216,50,30,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(150, -220, 70, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === "draw") {
    ctx.strokeStyle = RED;
    p.ellipse(ctx, -120, -80, 110, 80);
    ctx.strokeStyle = INK;
    p.rect(ctx, 50, -170, 200, 160);
    ctx.strokeStyle = RED;
    p.line(ctx, -230, 110, 250, 104);
  } else if (kind === "clear") {
    ctx.globalAlpha = 0.25;
    ctx.strokeStyle = RED;
    p.ellipse(ctx, -60, 0, 140, 100);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = INK;
    ctx.setLineDash([22, 18]);
    ctx.strokeRect(-240, -170, 400, 330);
    ctx.setLineDash([]);
  } else if (kind === "pdf") {
    p.rect(ctx, -140, -190, 280, 360);
    p.line(ctx, 60, -190, 140, -110);
    for (let i = 0; i < 4; i++) p.line(ctx, -100, -100 + i * 50, 60 - (i % 2) * 50, -100 + i * 50, 1);
    ctx.fillStyle = INK;
    ctx.font = `700 64px ${NOTE}`;
    ctx.textAlign = "center";
    ctx.fillText("PDF", 0, 130);
  }
  ctx.restore();
}

function render(slide, n) {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);

  // The slide number, as a typed note with a dot.
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(152, 140, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = `400 34px ${NOTE}`;
  ctx.fillText(`${n + 1} / ${SLIDES.length}`, 180, 152);

  // Title: lowercase and spaced out, with a pen rule under it.
  ctx.font = `400 ${slide.title.length > 16 ? 92 : 132}px ${HAND}`;
  if ("letterSpacing" in ctx) ctx.letterSpacing = "0.1em";
  ctx.fillText(slide.title, 140, 400);
  if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
  ctx.lineWidth = 3.5;
  ctx.lineCap = "round";
  ctx.strokeStyle = INK;
  pen(11 + n).line(ctx, 140, 460, 1080, 456);

  ctx.font = `400 38px ${NOTE}`;
  slide.body.split("\n").forEach((line, i) => ctx.fillText(line, 140, 570 + i * 64));

  art(ctx, slide.art, n);
  return { src: canvas.toDataURL("image/png"), aspect: W / H };
}

/** Wait for the web fonts, so the slides are not drawn in a fallback face. */
export async function demoDeck() {
  try {
    await Promise.all([
      document.fonts.load(`400 132px ${HAND}`),
      document.fonts.load(`400 40px ${NOTE}`),
      document.fonts.load(`700 64px ${NOTE}`),
    ]);
  } catch {
    // Drawn in the system fonts instead.
  }
  return SLIDES.map(render);
}
