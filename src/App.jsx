import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  FileUp,
  Hand,
  HandGrab,
  Loader2,
  Maximize,
  Minimize,
  MoveHorizontal,
  Pause,
  PencilLine,
  Play,
  Pointer,
  Trash2,
  Undo2,
} from "lucide-react";
import { GESTURE_GUIDE, PEN_COLORS as COLORS } from "./lib/gestureGuide.js";
import { demoDeck } from "./lib/demoDeck.js";
import { drawStrokes, extend } from "./lib/ink.js";
import { tidyStroke } from "./lib/shapes.js";
import { loadPdf } from "./lib/slides.js";
import { InkFilters, PresentingSketch, SketchFrame, SketchRule } from "./Sketch.jsx";
import { useHandControl } from "./useHandControl.js";

const PEN_WIDTH = 0.005; // share of slide width

const GESTURE_ICONS = { swipe: MoveHorizontal, point: Pointer, pinch: PencilLine, palm: Hand, fist: HandGrab };
const SHAPE_TEXT = { line: "Line", ellipse: "Circle", box: "Box" };


export default function App() {
  const [slides, setSlides] = useState([]);
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [color, setColor] = useState(COLORS[0].value);
  const [inkVersion, setInkVersion] = useState(0);
  const [notice, setNotice] = useState(null);
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [deckName, setDeckName] = useState("Demo deck");
  const [hold, setHold] = useState(null);
  const [swipeCue, setSwipeCue] = useState(null); // { direction, key } for the swipe arrow
  const [paused, setPaused] = useState(false);
  const now = useClock();

  const stageRef = useRef(null);
  const inkRef = useRef(null);
  const pointerRef = useRef(null);
  const strokes = useRef([]); // one list of strokes per slide
  const cleared = useRef([]); // per slide, the strokes last cleared, so undo can bring them back
  const active = useRef(null); // the stroke being drawn
  const view = useRef({ index: 0, count: 0, color });
  view.current = { index, count: slides.length, color };

  useEffect(() => {
    demoDeck().then((deck) => {
      strokes.current = deck.map(() => []);
      cleared.current = [];
      setSlides(deck);
    });
  }, []);

  // ---------------------------------------------------------------- ink

  const redraw = useCallback(() => {
    const canvas = inkRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const list = strokes.current[view.current.index] ?? [];
    const all = active.current ? [...list, active.current] : list;
    drawStrokes(ctx, all, canvas.width / dpr, canvas.height / dpr);
  }, []);

  // Keep both canvases the size of the slide, sharp on high-density screens.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;
    const fit = () => {
      const { width, height } = stage.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      for (const canvas of [inkRef.current, pointerRef.current]) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }
      redraw();
    };
    const observer = new ResizeObserver(fit);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [redraw, slides.length]);

  useEffect(redraw, [index, inkVersion, redraw]);

  const flash = useCallback((text) => {
    setNotice({ text, key: Date.now() });
  }, []);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(null), 1400);
    return () => clearTimeout(timer);
  }, [notice]);

  const go = useCallback(
    (step) => {
      const { index: i, count } = view.current;
      const next = i + step;
      if (next < 0 || next >= count) {
        flash(next < 0 ? "First slide" : "Last slide");
        return;
      }
      active.current = null;
      setDirection(step);
      setIndex(next);
    },
    [flash],
  );

  const clearSlide = useCallback(() => {
    const i = view.current.index;
    if (!strokes.current[i]?.length) return;
    cleared.current[i] = strokes.current[i];
    strokes.current[i] = [];
    active.current = null;
    setInkVersion((v) => v + 1);
    flash("Slide cleared. Ctrl+Z brings it back");
  }, [flash]);

  /** Undo the last stroke; on an empty slide, bring back what was cleared. */
  const undo = useCallback(() => {
    const i = view.current.index;
    if (strokes.current[i]?.length) strokes.current[i].pop();
    else if (cleared.current[i]) {
      strokes.current[i] = cleared.current[i];
      cleared.current[i] = null;
    }
    setInkVersion((v) => v + 1);
  }, []);

  const togglePause = useCallback(() => {
    setPaused((was) => {
      flash(was ? "Gestures on" : "Gestures paused");
      return !was;
    });
  }, [flash]);

  // ---------------------------------------------------------------- pointer

  const drawPointer = useCallback((point, kind) => {
    const canvas = pointerRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!point) return;
    const x = point.x * w;
    const y = point.y * h;
    ctx.beginPath();
    if (kind === "laser") {
      const glow = ctx.createRadialGradient(x, y, 0, x, y, 30);
      glow.addColorStop(0, "rgba(255,245,240,1)");
      glow.addColorStop(0.18, "rgba(255,60,40,1)");
      glow.addColorStop(0.45, "rgba(255,60,40,.45)");
      glow.addColorStop(1, "rgba(255,60,40,0)");
      ctx.fillStyle = glow;
      ctx.arc(x, y, 30, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === "pen") {
      ctx.fillStyle = view.current.color;
      ctx.arc(x, y, (PEN_WIDTH * w) / 2 + 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = "rgba(0,0,0,.55)";
      ctx.lineWidth = 1.5;
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.stroke();
    }
  }, []);

  // ---------------------------------------------------------------- hand control

  const hands = useHandControl((events) => {
    for (const e of events) {
      if (e.type === "pointer") drawPointer(e.hidden ? null : e, e.mode);
      else if (e.type === "stroke-start") {
        active.current = { color: view.current.color, width: PEN_WIDTH, points: [{ x: e.x, y: e.y }] };
        redraw();
      } else if (e.type === "stroke-point" && active.current) {
        active.current = extend(active.current, e);
        redraw();
      } else if (e.type === "stroke-end") {
        const stroke = active.current;
        active.current = null;
        if (stroke?.points.length) {
          const canvas = inkRef.current;
          const tidy = tidyStroke(stroke.points, canvas ? canvas.width / canvas.height : 16 / 9);
          strokes.current[view.current.index].push({ ...stroke, points: tidy.points, sharp: tidy.sharp });
          if (SHAPE_TEXT[tidy.shape]) flash(SHAPE_TEXT[tidy.shape]);
        }
        setInkVersion((v) => v + 1);
      } else if (e.type === "hold") setHold(e.progress > 0 ? e : null);
      else if (e.type === "slide") {
        setHold(null);
        setSwipeCue({ direction: e.direction, key: performance.now() });
        go(e.direction === "next" ? 1 : -1);
      } else if (e.type === "clear") clearSlide();
    }
  }, { paused });



  // ---------------------------------------------------------------- keyboard, files, fullscreen

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.("input, textarea")) return;
      if (["ArrowRight", "PageDown", " "].includes(e.key)) go(1);
      else if (["ArrowLeft", "PageUp"].includes(e.key)) go(-1);
      else if (e.key === "z" && (e.ctrlKey || e.metaKey)) undo();
      else if (e.key.toLowerCase() === "c") clearSlide();
      else if (e.key.toLowerCase() === "f") toggleFullscreen();
      else if (e.key.toLowerCase() === "p") togglePause();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, undo, clearSlide, togglePause]);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  async function openPdf(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setLoadingPdf(true);
    try {
      const pages = await loadPdf(file);
      strokes.current = pages.map(() => []);
      cleared.current = [];
      active.current = null;
      setSlides(pages);
      setIndex(0);
      setDeckName(file.name.replace(/\.pdf$/i, ""));
    } catch (cause) {
      console.error(cause);
      flash("That file could not be opened as a PDF");
    } finally {
      setLoadingPdf(false);
    }
  }

  const slide = slides[index];
  const camOn = hands.status === "on";
  const hasInk = (strokes.current[index]?.length ?? 0) > 0;
  const canUndo = hasInk || Boolean(cleared.current[index]);
  const cameraFact =
    hands.status === "loading"
      ? "starting camera"
      : !camOn
        ? "camera off"
        : !hands.handSeen
          ? "show your hand"
          : paused
            ? "gestures paused"
            : hands.talking
              ? "talking, gestures wait"
              : "hand found";
  const penName = COLORS.find((c) => c.value === color)?.name.toLowerCase();
  void inkVersion; // re-render when ink changes, for the undo and clear buttons

  return (
    <div className={`app ${fullscreen ? "is-fullscreen" : ""}`}>
      <InkFilters />
      <main className="layout">
        <section className="stage-wrap" aria-label="Slides">
          <div className="stage-frame">
            <SketchFrame />
            <div ref={stageRef} className="stage" style={{ aspectRatio: slide ? slide.aspect : 16 / 9 }}>
              {slide && (
                <img
                  key={index}
                  src={slide.src}
                  alt={`Slide ${index + 1}`}
                  className={`slide ${direction > 0 ? "from-right" : "from-left"}`}
                  draggable="false"
                />
              )}
              <canvas ref={inkRef} className="layer" aria-hidden="true" />
              <canvas ref={pointerRef} className="layer" aria-hidden="true" />
              {notice && (
                <div key={notice.key} className="notice" role="status">
                  {notice.text}
                </div>
              )}
              {swipeCue && (
                <div
                  key={swipeCue.key}
                  className={`swipe-cue ${swipeCue.direction}`}
                  aria-hidden="true"
                  onAnimationEnd={() => setSwipeCue(null)}
                >
                  {swipeCue.direction === "next" ? <ArrowLeft size={56} strokeWidth={1.5} /> : <ArrowRight size={56} strokeWidth={1.5} />}
                </div>
              )}
              {hold && (
                <div className="clear-ring" role="status" aria-label="Keep your hand still to clear the drawings">
                  <svg viewBox="0 0 44 44">
                    <circle cx="22" cy="22" r="18" className="track" />
                    <circle cx="22" cy="22" r="18" className="fill" style={{ strokeDashoffset: 113 * (1 - hold.progress) }} />
                  </svg>
                  <span>Clearing</span>
                </div>
              )}
            </div>
          </div>

          <div className="controls">
            <button type="button" className="tool" onClick={() => go(-1)} disabled={index === 0} title="Previous (←)">
              <ArrowLeft size={20} strokeWidth={1.5} />
              <span className="sr-only">Previous slide</span>
            </button>
            <span className="counter">
              {slides.length ? index + 1 : 0} / {slides.length}
            </span>
            <button type="button" className="tool" onClick={() => go(1)} disabled={index >= slides.length - 1} title="Next (→)">
              <ArrowRight size={20} strokeWidth={1.5} />
              <span className="sr-only">Next slide</span>
            </button>
            <div className="swatches" role="radiogroup" aria-label="Pen colour">
              {COLORS.map((c, i) => (
                <button
                  key={c.value}
                  type="button"
                  role="radio"
                  aria-checked={color === c.value}
                  title={c.name}
                  className={`swatch blot-${i}`}
                  style={{ "--swatch": c.value }}
                  onClick={() => setColor(c.value)}
                >
                  <span className="sr-only">{c.name}</span>
                </button>
              ))}
            </div>
            <div className="tools-end">
              <button type="button" className="tool" onClick={undo} disabled={!canUndo} title="Undo (Ctrl+Z)">
                <Undo2 size={20} strokeWidth={1.5} />
                <span className="sr-only">Undo</span>
              </button>
              <button type="button" className="tool" onClick={clearSlide} disabled={!hasInk} title="Clear slide (C)">
                <Trash2 size={20} strokeWidth={1.5} />
                <span className="sr-only">Clear slide</span>
              </button>
              <button type="button" className="tool" onClick={toggleFullscreen} title="Full screen (F)">
                {fullscreen ? <Minimize size={20} strokeWidth={1.5} /> : <Maximize size={20} strokeWidth={1.5} />}
                <span className="sr-only">Full screen</span>
              </button>
            </div>
          </div>
        </section>

        <aside className="rail">
          <header className="greet">
            <h1>
              good
              <br />
              {greetingFor(now)}
            </h1>
            <label className={`open ${loadingPdf ? "is-busy" : ""}`}>
              {loadingPdf ? <Loader2 className="spin" size={22} strokeWidth={1.5} /> : <FileUp size={22} strokeWidth={1.5} />}
              <span>{loadingPdf ? "Opening" : <>Open<br />slides</>}</span>
              <input type="file" accept="application/pdf" onChange={openPdf} hidden disabled={loadingPdf} />
            </label>
          </header>
          <SketchRule />
          <ul className="facts">
            <li title={deckName}>{deckName.toLowerCase()}</li>
            <li>{now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</li>
            <li>slide {slides.length ? index + 1 : 0} of {slides.length}</li>
            <li role="status">{cameraFact}</li>
            <li>{penName}</li>
            <li>{hasInk ? `${strokes.current[index].length} marks here` : "no marks here"}</li>
          </ul>
          <p className="byline">airslides, on this computer only</p>

          <div className={`cam ${camOn ? "is-on" : ""} ${camOn && hands.handSeen && hands.control ? "has-hand" : ""}`}>
            <div className="cam-screen">
              <video ref={hands.videoRef} muted playsInline aria-label="Camera preview" />
              <canvas ref={hands.previewRef} aria-hidden="true" />
              <SketchFrame />
            </div>
            {!camOn && <PresentingSketch />}
            <div className="cam-actions">
              {hands.status === "loading" ? (
                <span className="cam-loading">
                  <Loader2 className="spin" size={16} strokeWidth={1.5} /> starting camera
                </span>
              ) : camOn ? (
                <>
                  <button type="button" className="link" onClick={togglePause} title="Pause gestures (P)">
                    {paused ? <Play size={16} strokeWidth={1.5} /> : <Pause size={16} strokeWidth={1.5} />}
                    {paused ? "Resume gestures" : "Pause gestures"}
                  </button>
                  <button type="button" className="link" onClick={hands.stop}>
                    Stop camera
                  </button>
                </>
              ) : (
                <button type="button" className="link strong" onClick={hands.start}>
                  <Camera size={16} strokeWidth={1.5} /> Start camera
                </button>
              )}
            </div>
          </div>
          {hands.error && (
            <p className="error" role="alert">
              {hands.error}
            </p>
          )}

          <ul className={`dock ${camOn ? "is-live" : ""}`} aria-label="Gestures">
            {GESTURE_GUIDE.map(({ pose, icon, name, does, action }) => {
              const Icon = GESTURE_ICONS[icon];
              const on = camOn && (hands.pose === pose || (pose === "swipe" && Boolean(swipeCue)));
              return (
                <li key={pose} className={on ? "is-on" : ""} title={action}>
                  <Icon size={24} strokeWidth={1.4} aria-hidden="true" />
                  <span className="dot" aria-hidden="true" />
                  <strong>{name}</strong>
                  <span>{does}</span>
                </li>
              );
            })}
          </ul>
          <p className="keys" title="While both your hands move as you talk, gestures wait.">
            <kbd>←</kbd> <kbd>→</kbd> move <kbd>C</kbd> clear <kbd>P</kbd> pause <kbd>F</kbd> full screen
          </p>
        </aside>
      </main>
      {fullscreen && camOn && hands.handSeen && hands.control && (
        <span className="live-dot" role="status" aria-label="Gestures on" />
      )}
    </div>
  );
}

/** The time, updated every half minute. */
function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

function greetingFor(date) {
  const h = date.getHours();
  return h < 5 ? "evening" : h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.();
}
