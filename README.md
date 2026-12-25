# FormCheck

A browser-based exercise form checker built with JavaScript, Vite, and MediaPipe Pose Landmarker.

## Features

- Camera-based pose tracking and visual landmark overlays.
- Joint-angle measurements and exercise-specific movement checks.
- Repetition tracking and on-screen movement feedback.
- Target selection, pose smoothing, and exercise setup guidance.
- Exercise configurations including curls, raises, shoulder presses, push-ups, and squats.

Features and tracking quality vary by exercise.

## Run locally

Use Node.js 22.12 or later in the Node 22 release line, or a newer supported release compatible with Vite.

```sh
npm ci
npm run dev
```

Open the localhost URL printed by Vite. Allow camera access, choose an exercise, follow the camera setup instructions, and select your target. An internet connection is required to download the MediaPipe pose model from Google storage.

```sh
npm run build
npm run preview
```

Camera access requires localhost or HTTPS.

## How it works

MediaPipe estimates pose landmarks from camera frames. JavaScript modules calculate joint angles and apply exercise-specific rules to produce feedback and track movement. The project uses a pretrained model; it does not train a custom pose model.

## Limitations

This is an experimental personal project, not a clinically validated assessment or a substitute for professional exercise guidance. Camera placement, lighting, occlusion, and body proportions affect results. Camera orientation is not automatically verified. A single-camera view cannot fully assess three-dimensional movement.

## Repository contents

- `src/`: application interface, tracking, measurements, and exercise rules.
- `public/wasm/`: MediaPipe runtime assets required by the application.
- `package-lock.json`: dependency versions for reproducible installation.

Generated build output, installed dependencies, and local credentials are excluded through `.gitignore`. Never commit private recordings or credentials.

## Acknowledgements

Uses MediaPipe Tasks Vision and Vite. Third-party software and runtime assets remain subject to their respective licenses.
