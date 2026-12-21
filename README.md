# AirSlides

Present your slides with your hand. Stand in front of your laptop camera and wave to change slides, point to show a laser dot, and pinch to draw on the slide.

Hand tracking runs in the browser on your own computer. Nothing from the camera is uploaded.

![AirSlides: a slide in a hand-drawn frame, with the gesture guide and camera panel beside it](docs/screenshot.png)

## Gestures

| Gesture | What it does |
| --- | --- |
| Swipe | Wave left, quickly, for the next slide. Wave right to go back. |
| Point | Hold one finger up to show a laser dot. |
| Pinch | Touch thumb and index finger together and move to draw. Rough circles, boxes and lines are tidied into clean shapes. |
| Open hand | Hold it still for a second to clear the drawings on the slide. |
| Fist | Does nothing, so you can rest your hand. |

People talk with their hands. While both of your hands are moving, AirSlides takes it as talking and ignores gestures until they settle. If you hold a mic or notes in one hand, the other hand still works.

## Keys

| Key | What it does |
| --- | --- |
| ← → | Previous and next slide |
| C | Clear the drawings on this slide |
| Ctrl+Z | Undo the last drawing, or bring back a cleared slide |
| P | Pause and resume gestures, for example during questions |
| F | Full screen |

In full screen only the slide is shown. The camera keeps tracking your hand, but its picture is never on screen, so the audience doesn't see it on a projector or a shared screen.

## Run it

You need [Node.js](https://nodejs.org) 20.19 or later and a webcam.

```sh
npm install
npm run dev
```

Open the address it prints (usually http://localhost:5173) in Chrome, Edge or Firefox, choose **Start camera**, and allow camera access.

To build a version you can host anywhere as static files:

```sh
npm run build
```

The result is in `dist/`. Browsers only allow the camera on `https://` pages or on `localhost`.

## Use your own slides

Export your deck as a PDF from PowerPoint, Google Slides, Keynote or Canva, then choose **Open slides**. Each page becomes a slide. The built-in demo deck explains the gestures.

## Tips

- Stand 1 to 2 m from the camera so your hand is clearly in the picture.
- Face a light. A window behind you makes your hand hard to see.
- Make swipes quick and sideways. Slow movements are treated as pointing, not swiping.

## Tests

```sh
npm test
```

The tests feed made-up hand positions through the gesture logic, so they run without a camera.

## Built with

- [MediaPipe Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) for hand tracking, bundled with the app so it works offline
- [PDF.js](https://mozilla.github.io/pdf.js/) to open PDF slides
- React and Vite
