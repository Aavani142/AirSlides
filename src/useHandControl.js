import { useCallback, useEffect, useRef, useState } from "react";
import { GestureEngine } from "./lib/engine.js";
import { HandPicker } from "./lib/gestures.js";
import { CameraError, closeCamera, createHandTracker, openCamera } from "./lib/handTracker.js";

const CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11],
  [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

/**
 * Draw the hands on the small camera preview (already mirrored by CSS): the
 * one in control in colour, any other in grey, and all grey while talking.
 */
function drawHands(canvas, video, hands, control, pose, talking) {
  const ctx = canvas.getContext("2d");
  if (canvas.width !== video.videoWidth) {
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
  }
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (const hand of hands) {
    const color = talking || hand !== control ? "rgba(0,0,0,.35)" : pose === "pinch" ? "#C4402B" : "#000";
    drawHand(ctx, canvas, hand, color);
  }
}

function drawHand(ctx, canvas, hand, color) {
  const at = (p) => [p.x * canvas.width, p.y * canvas.height];
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = color;
  for (const [a, b] of CONNECTIONS) {
    ctx.beginPath();
    ctx.moveTo(...at(hand[a]));
    ctx.lineTo(...at(hand[b]));
    ctx.stroke();
  }
  ctx.fillStyle = color;
  for (const p of hand) {
    ctx.beginPath();
    ctx.arc(...at(p), 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Webcam -> hand landmarks -> GestureEngine events, the gesture engine.
 * Per-frame work happens outside React; only the pose, whether
 * a hand is seen and hold progress become state.
 *
 * @param onEvents called with each frame's engine events
 * @param options GestureEngine options, such as zone and paused; may change at any time
 */
export function useHandControl(onEvents, options = {}) {
  const videoRef = useRef(null);
  const previewRef = useRef(null);
  const handlerRef = useRef(onEvents);
  const optionsRef = useRef(options);
  const session = useRef(null);
  const [status, setStatus] = useState("off"); // off | loading | on | error
  const [error, setError] = useState(null);
  const [pose, setPose] = useState("none");
  const [handSeen, setHandSeen] = useState(false);
  const [control, setControl] = useState(false);
  const [talking, setTalking] = useState(false);

  useEffect(() => {
    handlerRef.current = onEvents;
    optionsRef.current = options;
    session.current?.engine.setOptions(options);
  });

  const stop = useCallback(() => {
    const s = session.current;
    session.current = null;
    if (!s) return;
    s.active = false;
    cancelAnimationFrame(s.frame);
    closeCamera(s.stream);
    s.tracker?.close();
    setStatus("off");
    setPose("none");
    setHandSeen(false);
    setControl(false);
    setTalking(false);
  }, []);

  const start = useCallback(async () => {
    if (session.current) return;
    const s = { active: true, engine: new GestureEngine(optionsRef.current), picker: new HandPicker(), lastVideoTime: -1, talking: false };
    session.current = s;
    setStatus("loading");
    setError(null);
    try {
      const [stream, tracker] = await Promise.all([openCamera(), createHandTracker()]);
      s.stream = stream;
      s.tracker = tracker;
      if (!s.active) return stop();
      const video = videoRef.current;
      video.srcObject = stream;
      await video.play();
      setStatus("on");
      s.frame = requestAnimationFrame(function tick() {
        if (!s.active) return;
        if (video.currentTime !== s.lastVideoTime) {
          s.lastVideoTime = video.currentTime;
          const now = performance.now();
          const all = s.tracker.detectForVideo(video, now).landmarks ?? [];
          const { hand, talking: isTalking } = s.picker.push(all, now);
          const events = s.engine.push(hand, now, { talking: isTalking });
          drawHands(previewRef.current, video, all, hand, s.engine.shown.pose, isTalking);
          if (isTalking !== s.talking) {
            s.talking = isTalking;
            setTalking(isTalking);
          }
          for (const event of events) {
            if (event.type === "pose") setPose(event.pose);
            if (event.type === "hand") setHandSeen(event.seen);
            if (event.type === "control") setControl(event.on);
          }
          handlerRef.current(events);
        }
        s.frame = requestAnimationFrame(tick);
      });
    } catch (cause) {
      console.error(cause);
      stop();
      setError(
        cause instanceof CameraError
          ? cause.message
          : "Hand tracking could not start. Reload the page and try again.",
      );
      setStatus("error");
    }
  }, [stop]);

  useEffect(() => stop, [stop]);

  return { videoRef, previewRef, status, error, pose, handSeen, control, talking, start, stop };
}
