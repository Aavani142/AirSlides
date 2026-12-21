import test from "node:test";
import assert from "node:assert/strict";
import { GestureEngine } from "../src/lib/engine.js";
import {
  classifyPose,
  HandPicker,
  HoldDetector,
  isPinchShape,
  OneEuroFilter,
  PoseFilter,
  SwipeDetector,
  toScreen,
} from "../src/lib/gestures.js";
import { extend } from "../src/lib/ink.js";
import { tidyStroke } from "../src/lib/shapes.js";

/**
 * A synthetic upright hand in raw camera coordinates. `up` lists the straight
 * fingers; the others curl back towards the palm.
 * thumb: "in" | "out" | "right" | "left" (as the presenter sees it) | "pinch"
 */
function hand(up = [], thumb = "in", shiftX = 0) {
  const p = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5 }));
  p[0] = { x: 0.5, y: 0.8 }; // wrist
  const columns = { index: 0.44, middle: 0.5, ring: 0.56, pinky: 0.62 };
  const start = { index: 5, middle: 9, ring: 13, pinky: 17 };
  for (const [name, x] of Object.entries(columns)) {
    const i = start[name];
    p[i] = { x, y: 0.62 }; // knuckle
    if (up.includes(name)) {
      p[i + 1] = { x, y: 0.54 };
      p[i + 2] = { x, y: 0.48 };
      p[i + 3] = { x, y: 0.42 };
    } else {
      p[i + 1] = { x, y: 0.56 };
      p[i + 2] = { x, y: 0.6 };
      p[i + 3] = { x, y: 0.66 }; // tip folded back near the palm
    }
  }
  p[1] = { x: 0.46, y: 0.75 };
  p[2] = { x: 0.42, y: 0.7 };
  const thumbs = {
    in: [{ x: 0.43, y: 0.66 }, { x: 0.45, y: 0.64 }],
    out: [{ x: 0.36, y: 0.68 }, { x: 0.3, y: 0.67 }],
    // Mirrored: the presenter's right is the camera's left.
    right: [{ x: 0.35, y: 0.7 }, { x: 0.28, y: 0.7 }],
    left: [{ x: 0.49, y: 0.7 }, { x: 0.56, y: 0.7 }],
  };
  if (thumb === "pinch") {
    // Index bent forward, thumb tip touching it.
    p[6] = { x: 0.42, y: 0.55 };
    p[7] = { x: 0.4, y: 0.5 };
    p[8] = { x: 0.4, y: 0.47 };
    p[3] = { x: 0.39, y: 0.58 };
    p[4] = { x: 0.4, y: 0.49 };
  } else {
    [p[3], p[4]] = thumbs[thumb];
  }
  return p.map((q) => ({ x: q.x + shiftX, y: q.y }));
}

test("poses are told apart", () => {
  assert.equal(classifyPose(hand(["index"])), "point");
  assert.equal(classifyPose(hand(["index"], "out")), "point"); // thumb does not matter
  assert.equal(classifyPose(hand(["index", "middle"])), "point"); // two fingers: still the laser
  assert.equal(classifyPose(hand(["index", "middle", "ring", "pinky"], "out")), "palm");
  assert.equal(classifyPose(hand([])), "fist");
  assert.equal(classifyPose(hand([], "right")), "fist");
  assert.equal(classifyPose(hand(["pinky"])), "fist"); // a loose pinky still rests
  assert.equal(classifyPose(hand(["index", "ring"])), "none");
});

test("a pinch is recognised, and a fist is not mistaken for one", () => {
  assert.ok(isPinchShape(hand([], "pinch"), 0.3));
  assert.ok(!isPinchShape(hand([]), 0.3));
  assert.ok(!isPinchShape(hand(["index"], "out"), 0.3));
});

test("one stray frame never changes the pose", () => {
  const filter = new PoseFilter(3);
  for (let i = 0; i < 3; i++) filter.push("point");
  assert.equal(filter.push("fist"), "point");
  assert.equal(filter.push("point"), "point");
  filter.push("palm");
  filter.push("palm");
  assert.equal(filter.push("palm"), "palm");
});

test("a hold fills, fires once, and needs a release to fire again", () => {
  const hold = new HoldDetector(1000);
  assert.equal(hold.push(true, 0), 0);
  assert.equal(hold.push(true, 500), 0.5);
  assert.equal(hold.push(true, 1000), 1);
  assert.equal(hold.push(true, 1500), 0);
  assert.equal(hold.push(true, 2500), 0); // still the same hold
  hold.push(false, 2600);
  assert.equal(hold.push(true, 2700), 0);
  assert.equal(hold.push(true, 3700), 1);
});

test("the filter keeps a still hand still and follows a fast one", () => {
  const still = new OneEuroFilter();
  const jitter = [0.5, 0.503, 0.497, 0.502, 0.498, 0.501];
  const out = jitter.map((v, i) => still.push(v, i * 33));
  const spread = Math.max(...out.slice(1)) - Math.min(...out.slice(1));
  assert.ok(spread < 0.003, `still hand moved ${spread}`);

  const fast = new OneEuroFilter();
  let last = 0;
  for (let i = 0; i <= 10; i++) last = fast.push(i * 0.05, i * 33);
  assert.ok(last > 0.42, `fast hand lagged at ${last}`);
});

test("the middle of the camera covers the whole screen", () => {
  assert.deepEqual(toScreen({ x: 0.15, y: 0.15 }, 0.7), { x: 0, y: 0 });
  assert.deepEqual(toScreen({ x: 0.85, y: 0.85 }, 0.7), { x: 1, y: 1 });
  assert.deepEqual(toScreen({ x: 0.02, y: 0.99 }, 0.7), { x: 0, y: 1 });
});

// ---------------------------------------------------------------- engine

const run = (engine, frames, start = 0) =>
  frames.flatMap((h, i) => engine.push(h, start + i * 33).map((e) => ({ ...e, frame: i })));

const PALM = ["index", "middle", "ring", "pinky"];

/** A hand moving sideways by `total` (raw camera x) over `frames` frames. */
const sweep = (up, from, total, frames, thumb = "out") =>
  Array.from({ length: frames }, (_, i) => hand(up, thumb, from + (total * i) / (frames - 1)));

test("a quick wave to the presenter's left goes to the next slide, once", () => {
  const engine = new GestureEngine();
  // Raw camera x grows = the hand moves to the presenter's left.
  const frames = [...Array(5).fill(hand(PALM, "out", -0.15)), ...sweep(PALM, -0.15, 0.3, 7), ...Array(10).fill(hand(PALM, "out", 0.15))];
  const slides = run(engine, frames).filter((e) => e.type === "slide");
  assert.deepEqual(slides.map((e) => e.direction), ["next"]);
});

test("a wave to the right goes back, and works with one finger up", () => {
  const engine = new GestureEngine();
  const frames = [...Array(5).fill(hand(["index"], "in", 0.15)), ...sweep(["index"], 0.15, -0.3, 7, "in")];
  assert.deepEqual(run(engine, frames).filter((e) => e.type === "slide").map((e) => e.direction), ["previous"]);
});

test("a swipe still counts when the blurred hand is lost on the way", () => {
  const engine = new GestureEngine();
  const frames = [...Array(5).fill(hand(PALM, "out", -0.15)), hand(PALM, "out", -0.1), null, null, null, hand(PALM, "out", 0.15)];
  assert.deepEqual(run(engine, frames).filter((e) => e.type === "slide").map((e) => e.direction), ["next"]);
});

test("moving the laser slowly across the slide never changes slide", () => {
  const engine = new GestureEngine();
  const frames = sweep(["index"], -0.2, 0.4, 60, "in"); // 0.4 of the image in 2 s
  assert.equal(run(engine, frames).filter((e) => e.type === "slide").length, 0);
});

test("bringing the hand back after a swipe does not undo it", () => {
  const detector = new SwipeDetector();
  const results = [];
  let t = 0;
  const step = (x) => results.push(detector.push({ x, y: 0.5 }, (t += 33)));
  for (let i = 0; i < 8; i++) step(0.7 - i * 0.05); // swipe left
  for (let i = 0; i < 8; i++) step(0.35 + i * 0.04); // and back, a little slower
  assert.deepEqual(results.filter(Boolean), ["left"]);
});

test("swiping while drawing does not change slide", () => {
  const engine = new GestureEngine();
  const frames = sweep([], -0.15, 0.3, 8, "pinch");
  assert.equal(run(engine, frames).filter((e) => e.type === "slide").length, 0);
});

test("pinching draws one stroke, without the tail where the fingers part", () => {
  const engine = new GestureEngine();
  const frames = [
    ...Array(3).fill(hand(["index"])),
    ...Array.from({ length: 10 }, (_, i) => hand([], "pinch", -i * 0.01)),
    ...Array(12).fill(hand(["index"])),
  ];
  const events = run(engine, frames);
  const types = events.map((e) => e.type).filter((t) => t.startsWith("stroke"));
  assert.equal(types[0], "stroke-start");
  assert.equal(types.at(-1), "stroke-end");
  assert.equal(types.filter((t) => t === "stroke-start").length, 1);
  const points = types.filter((t) => t === "stroke-point").length;
  // 10 pinched frames, less 2 to confirm the pinch, 1 for the start and 2 held back as the tail.
  assert.ok(points >= 4 && points <= 7, `${points} points`);
});

test("losing the hand ends a stroke and hides the pointer", () => {
  const engine = new GestureEngine();
  run(engine, Array(5).fill(hand([], "pinch")));
  const events = engine.push(null, 1000);
  assert.ok(events.some((e) => e.type === "stroke-end"));
  assert.ok(events.some((e) => e.type === "pointer" && e.hidden));
});

test("a short break in a pinch keeps one line", () => {
  const engine = new GestureEngine();
  const frames = [
    ...Array.from({ length: 8 }, (_, i) => hand([], "pinch", -i * 0.005)),
    ...Array(3).fill(hand(["index"], "in", -0.04)), // tracking flicker
    ...Array.from({ length: 8 }, (_, i) => hand([], "pinch", -0.04 - i * 0.005)),
    ...Array(12).fill(hand([])),
  ];
  const types = run(engine, frames).map((e) => e.type);
  assert.equal(types.filter((t) => t === "stroke-start").length, 1);
  assert.equal(types.filter((t) => t === "stroke-end").length, 1);
});

test("holding an open palm still clears; waving it does not", () => {
  const engine = new GestureEngine();
  const events = run(engine, Array(45).fill(hand(PALM, "out")));
  assert.equal(events.filter((e) => e.type === "clear").length, 1);

  const waving = new GestureEngine();
  const frames = Array.from({ length: 60 }, (_, i) => hand(PALM, "out", Math.sin(i / 3) * 0.08));
  assert.equal(run(waving, frames).filter((e) => e.type === "clear").length, 0);
});

const wave = () => [...Array(5).fill(hand(PALM, "out", -0.15)), ...sweep(PALM, -0.15, 0.3, 7), ...Array(10).fill(hand(PALM, "out", 0.15))];

/** Feed frames of several hands through a HandPicker into an engine, as the app does. */
function runHands(frames, engine = new GestureEngine(), picker = new HandPicker()) {
  return frames.flatMap((hands, i) => {
    const { hand: h, talking } = picker.push(hands, i * 33);
    return engine.push(h, i * 33, { talking });
  });
}
const moved = (h, dx, dy) => h.map((q) => ({ x: q.x + dx, y: q.y + dy }));

test("talking with both hands moving changes nothing", () => {
  const left = hand(PALM, "out", -0.25);
  const right = hand(PALM, "out", 0.25);
  // Both hands wave about; one of them makes a swipe-like move along the way.
  const frames = Array.from({ length: 60 }, (_, i) => [
    moved(left, Math.sin(i / 3) * 0.06 + (i > 30 && i < 38 ? (i - 30) * 0.04 : 0), Math.cos(i / 4) * 0.04),
    moved(right, Math.cos(i / 3) * 0.06, Math.sin(i / 4) * 0.05),
  ]);
  const events = runHands(frames);
  assert.equal(events.filter((e) => ["slide", "clear", "stroke-start"].includes(e.type)).length, 0);
});

test("a swipe with one hand, the other holding still, changes slide", () => {
  const mic = hand(["index"], "in", -0.3); // holding a mic: still
  const frames = wave().map((h, i) => [moved(mic, 0.003 * (i % 2), 0), moved(h, 0.15, 0)]); // a little tracking jitter
  const events = runHands(frames);
  assert.deepEqual(events.filter((e) => e.type === "slide").map((e) => e.direction), ["next"]);
});

test("a swipe with one hand alone changes slide", () => {
  const events = runHands(wave().map((h) => [h]));
  assert.deepEqual(events.filter((e) => e.type === "slide").map((e) => e.direction), ["next"]);
});

test("right after talking, gestures wait a moment, then work again", () => {
  const picker = new HandPicker();
  const a = hand(PALM, "out", -0.25);
  const b = hand(PALM, "out", 0.25);
  let t = 0;
  for (let i = 0; i < 15; i++) picker.push([moved(a, (i % 2) * 0.08, 0), moved(b, ((i + 1) % 2) * 0.08, 0)], (t += 33));
  assert.equal(picker.push([a], (t += 33)).talking, true);
  assert.equal(picker.push([a], (t += 1000)).talking, false);
});

test("paused, nothing counts", () => {
  const engine = new GestureEngine({ paused: true });
  assert.equal(run(engine, wave()).filter((e) => e.type === "slide").length, 0);
});

test("ink skips tiny steps", () => {
  let stroke = { color: "red", width: 0.004, points: [] };
  stroke = extend(stroke, { x: 0.1, y: 0.1 });
  stroke = extend(stroke, { x: 0.1005, y: 0.1 }); // too small a step
  stroke = extend(stroke, { x: 0.2, y: 0.1 });
  assert.equal(stroke.points.length, 2);
});

// ---------------------------------------------------------------- shapes

/** A shaky copy of a shape, like one drawn in the air. */
const shaky = (points, amount = 0.006) =>
  points.map((p, i) => ({ x: p.x + Math.sin(i * 2.3) * amount, y: p.y + Math.cos(i * 1.7) * amount }));

test("a wobbly underline becomes a straight, level line", () => {
  const points = shaky(Array.from({ length: 30 }, (_, i) => ({ x: 0.2 + i * 0.015, y: 0.6 + i * 0.0004 })), 0.004);
  const tidy = tidyStroke(points);
  assert.equal(tidy.shape, "line");
  assert.equal(tidy.points.length, 2);
  assert.equal(tidy.points[0].y, tidy.points[1].y);
});

test("a rough loop becomes a circle", () => {
  // Round on screen: the slide is 16:9, so x radius is smaller in slide units.
  const points = shaky(Array.from({ length: 40 }, (_, i) => {
    const a = (i / 39) * Math.PI * 2 * 0.95;
    return { x: 0.5 + (0.1 / (16 / 9)) * Math.cos(a), y: 0.5 + 0.1 * Math.sin(a) };
  }));
  const tidy = tidyStroke(points);
  assert.equal(tidy.shape, "ellipse");
});

test("a rough rectangle becomes a box", () => {
  const corners = [[0.3, 0.3], [0.6, 0.3], [0.6, 0.55], [0.3, 0.55], [0.3, 0.31]];
  const points = [];
  for (let c = 0; c < 4; c++) {
    const [x0, y0] = corners[c];
    const [x1, y1] = corners[c + 1];
    for (let i = 0; i < 10; i++) points.push({ x: x0 + ((x1 - x0) * i) / 10, y: y0 + ((y1 - y0) * i) / 10 });
  }
  const tidy = tidyStroke(shaky(points, 0.004));
  assert.equal(tidy.shape, "box");
  assert.ok(tidy.sharp);
});

test("a scribble stays a scribble", () => {
  const points = Array.from({ length: 40 }, (_, i) => ({ x: 0.2 + i * 0.01, y: 0.5 + Math.sin(i / 2) * 0.08 }));
  assert.equal(tidyStroke(points).shape, "free");
});
