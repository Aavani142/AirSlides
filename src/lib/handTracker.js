import { HandLandmarker } from "@mediapipe/tasks-vision";
// The package does not export its wasm folder, so it is reached by path. Vite
// bundles these files, so nothing is loaded from a CDN and it works offline.
import wasmLoaderPath from "../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url";
import wasmBinaryPath from "../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url";

const MODEL = "/models/hand_landmarker.task";

/** Load hand tracking, on the GPU when the browser allows it. */
export async function createHandTracker() {
  const build = (delegate) =>
    HandLandmarker.createFromOptions(
      { wasmLoaderPath, wasmBinaryPath },
      {
        baseOptions: { modelAssetPath: MODEL, delegate },
        runningMode: "VIDEO",
        numHands: 2, // two moving hands mean talking; see HandPicker
        minHandDetectionConfidence: 0.6,
        minTrackingConfidence: 0.5,
      },
    );
  try {
    return await build("GPU");
  } catch (error) {
    console.warn("GPU unavailable, using the CPU", error);
    return build("CPU");
  }
}

export class CameraError extends Error {}

/** Open the webcam. Errors carry a message that can be shown as is. */
export async function openCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new CameraError("This browser can't use a camera. Try Chrome, Edge or Firefox.");
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 }, facingMode: "user" },
      audio: false,
    });
  } catch (error) {
    if (error.name === "NotAllowedError") {
      throw new CameraError("Camera access was blocked. Allow it in the address bar, then try again.");
    }
    if (error.name === "NotFoundError") throw new CameraError("No camera was found.");
    if (error.name === "NotReadableError") {
      throw new CameraError("The camera is in use by another app. Close it and try again.");
    }
    throw new CameraError("The camera could not be started.");
  }
}

export const closeCamera = (stream) => stream?.getTracks().forEach((track) => track.stop());
