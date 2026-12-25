import './style.css'

import {
  measurePressDirection3D,
  worldPoseForTarget,
} from './pressDirection3D.js'

import {
  createExerciseComparison,
  getExerciseRequirements,
} from './comparison/index.js'

import {
  FilesetResolver,
  PoseLandmarker,
} from '@mediapipe/tasks-vision'

import {
  arms,
  shoulders,
  legs,
  hips,
  core,
  ankles,
} from './bodyAngles.js'

import {
  PersonTracker,
  ANGLE_JOINTS,
  JOINT_IDS,
  requiredPoints,
} from './personTracker.js'

import { PoseSmoother } from './poseSmoother.js'
import { createCameraRepFeedback } from './cameraRepFeedback.js'
import { createExerciseIntro } from './exerciseIntro.js'

const measurements = {
  elbow: arms.elbowAngle,
  shoulder: shoulders.upperArmAngle,
  knee: legs.kneeAngle,
  hip: hips.hipAngle,
  alignment: core.bodyAlignmentAngle,
  trunkThigh: core.trunkThighAngle,
  ankle: ankles.lowerLegFootAngle,
}

const views = {
  front: 'Front',
  left: 'Left side',
  right: 'Right side',
}

const sideViews = ['left', 'right']
const frontViews = ['front']

function profile(name, supportedViews) {
  return { name, supportedViews }
}

const exercises = {
  curl: profile('Bicep curl', sideViews),
  hammer: profile('Hammer curl', sideViews),
  triceps: profile('Tricep extension', sideViews),
  press: profile('Shoulder press', frontViews),
  lateral: profile('Lateral raise', frontViews),
  front: profile('Front raise', sideViews),
  pushup: profile('Push-up', sideViews),
  pulldown: profile('Lat pulldown', frontViews),
  pullup: profile('Pull-up', frontViews),
  squat: profile('Squat', sideViews),
  deadlift: profile('Deadlift', sideViews),
  hinge: profile('Romanian deadlift', sideViews),
  hipthrust: profile('Hip thrust / glute bridge', sideViews),
  legextension: profile('Leg extension', sideViews),
  calf: profile('Calf raise (angle only)', sideViews),
  plank: profile('Plank', sideViews),
  situp: profile('Sit-up (segment angle)', sideViews),
}

document.querySelector('#app').innerHTML = `
  <header>
    <a class="logo" href="/">↗ FormCheck</a>
    <span class="badge">Single-target movement tracking</span>
  </header>

  <main>
    <section class="intro">
      <p class="eyebrow">YOUR PERSONAL MOVEMENT STUDIO</p>
      <h1>Make every rep count.</h1>
      <p>
        Choose an exercise, enable the camera,
        and tap yourself to lock the target.
      </p>
    </section>

    <div class="layout">
      <section class="card">
        <div class="camera-view">
          <span class="camera-status" id="camera-status">
            Camera off
          </span>

          <div class="video-stage" id="video-stage" hidden>
            <video
              id="camera"
              autoplay
              playsinline
              muted
            ></video>

            <canvas
              id="pose-overlay"
              aria-hidden="true"
            ></canvas>
          </div>

          <div class="placeholder" id="camera-placeholder">
            <div class="camera-icon" aria-hidden="true">◎</div>
            <h2>Your movement starts here</h2>
            <p>Enable your camera, then tap yourself.</p>
          </div>

          <div
            class="camera-prompt"
            id="camera-prompt"
            role="status"
            aria-live="polite"
            aria-atomic="true"
            hidden
          ></div>
        </div>

        <section
          id="required-points-card"
          class="exercise-intro"
          aria-label="Required tracking points"
          hidden
        >
          <h2>Required tracking points</h2>
          <p id="required-points"></p>
          <p id="optional-points"></p>
        </section>

        <div class="controls">
          <button id="camera-button" type="button">
            Enable camera
          </button>

          <button id="setup-button" type="button">
            Review camera setup
          </button>

          <span class="muted" id="exercise-caption"></span>
        </div>

        <section
          class="target-setup"
          aria-label="Target selection"
        >
          <p
            id="status"
            role="status"
            aria-live="polite"
          ></p>

          <div class="target-actions">
            <button id="lock-target" type="button" disabled>
              Lock target
            </button>

            <button id="change-target" type="button" hidden>
              Select again
            </button>
          </div>
        </section>

        <div id="comparison-host" hidden>
          <div id="angle-metrics" hidden></div>
        </div>
      </section>

      <aside>
        <section class="card panel">
          <h2>Workout setup</h2>
          <label for="exercise">Exercise</label>

          <select id="exercise">
            ${Object.entries(exercises)
              .map(([id, item]) => `
                <option value="${id}">${item.name}</option>
              `)
              .join('')}
          </select>

          <p id="fixed-camera-view"></p>

          <div id="side-camera-controls">
            <label for="camera-position">Side to check</label>

            <select id="camera-position">
              <option value="left">My left side</option>
              <option value="right">My right side</option>
            </select>

            <p class="muted">
              Place the camera beside your selected body side.
            </p>
          </div>

          <div class="feedback" id="tracking-mode"></div>
        </section>

        <section class="card panel" id="setup-panel">
          <h2>Camera setup</h2>

          <p id="recommended-views"></p>
          <p id="exercise-instructions"></p>

          <p class="muted">
            Lock your target first, even if some exercise
            joints are missing. Then adjust your position
            until the required points are visible.
          </p>

          <p class="muted">
            Leave room for the full movement.
            Camera orientation is not automatically verified.
          </p>
        </section>
      </aside>
    </div>
  </main>
`

const video = document.querySelector('#camera')
const videoStage = document.querySelector('#video-stage')
const canvas = document.querySelector('#pose-overlay')
const context = canvas.getContext('2d')

const cameraButton = document.querySelector('#camera-button')
const cameraStatus = document.querySelector('#camera-status')
const cameraPrompt = document.querySelector('#camera-prompt')
const placeholder = document.querySelector('#camera-placeholder')
const status = document.querySelector('#status')

const requiredPointsCard =
  document.querySelector('#required-points-card')

const requiredLabel = document.querySelector('#required-points')
const optionalLabel = document.querySelector('#optional-points')
const exerciseSelect = document.querySelector('#exercise')
const cameraPosition = document.querySelector('#camera-position')
const setupButton = document.querySelector('#setup-button')
const lockTargetButton = document.querySelector('#lock-target')
const changeTargetButton = document.querySelector('#change-target')
const comparisonHost = document.querySelector('#comparison-host')
const angleMetrics = document.querySelector('#angle-metrics')

const exerciseIntro = createExerciseIntro({
  cameraFrame: videoStage.closest('.camera-view'),
})

const comparison = createExerciseComparison(angleMetrics)

const cameraRepFeedback = createCameraRepFeedback({
  comparisonHost,
  prompt: cameraPrompt,

  getSides() {
    return activeSides()
  },
})

const poseSmoother = new PoseSmoother()
const overlayStyle = document.createElement('style')

overlayStyle.textContent = `
  .camera-view {
    position: relative;
    padding: 0;
  }

  .video-stage {
    position: relative;
    width: 100%;
    cursor: pointer;
  }

  .video-stage #camera {
    display: block;
    width: 100%;
    height: auto;
    max-height: none;
    transform: none;
  }

  .video-stage canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    transform: none;
  }

  .camera-status {
    z-index: 3;
    pointer-events: none;
  }

  .camera-prompt {
    position: absolute;
    left: 12px;
    right: 12px;
    bottom: 12px;
    z-index: 4;
    padding: 14px 18px;
    border-radius: 12px;
    color: #fff;
    background: rgba(0, 0, 0, 0.82);
    text-align: center;
    pointer-events: none;
    white-space: pre-line;
    line-height: 1.45;
  }

  .target-setup {
    padding: 12px 0;
  }

  .target-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }

  #required-points {
    text-transform: none;
    overflow-wrap: anywhere;
  }

  #optional-points {
    margin-top: 8px;
    font-size: 14px;
  }

  #comparison-host {
    margin-top: 16px;
  }

  #comparison-host [data-message],
  #comparison-host [data-phase],
  #comparison-host [role="status"] {
    display: none !important;
  }

  [hidden] {
    display: none !important;
  }

  button:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
`

document.head.append(overlayStyle)

let cameraStream = null
let poseLandmarker = null
let animationFrame = null
let lastVideoTime = -1
let lastTimestamp = 0

let starting = false
let disposed = false
let session = 0
let measuring = false

function selectedProfile() {
  return exercises[exerciseSelect.value]
}

function currentView() {
  return selectedProfile().supportedViews.includes('front')
    ? 'front'
    : cameraPosition.value
}

function activeSides() {
  return currentView() === 'front'
    ? ['left', 'right']
    : [currentView()]
}

function getRequiredPoints() {
  return requiredPoints(
    getExerciseRequirements(exerciseSelect.value).required,
    activeSides(),
  )
}

const personTracker = new PersonTracker(getRequiredPoints)

function setText(element, text) {
  if (element.textContent !== text) {
    element.textContent = text
  }
}

function clearDrawing() {
  context.clearRect(0, 0, canvas.width, canvas.height)
}

function updateTargetControls() {
  const locked = Boolean(personTracker.target)

  lockTargetButton.hidden = locked
  changeTargetButton.hidden = !locked

  lockTargetButton.disabled =
    !cameraStream ||
    personTracker.people.length === 0
}

function hideExerciseCards() {
  exerciseIntro.hide()
  requiredPointsCard.hidden = true
}

function showExerciseCards() {
  exerciseIntro.show(exerciseSelect.value)
  requiredPointsCard.hidden = false
}

function resetTargetSelection() {
  hideExerciseCards()

  poseSmoother.reset()
  personTracker.reset()
  cameraRepFeedback.reset()

  measuring = false
  comparisonHost.hidden = true

  clearDrawing()
  updateTargetControls()
  setText(status, '')

  if (cameraStream) {
    setText(cameraStatus, 'Select target')
  }
}

function configureExercise() {
  const item = selectedProfile()
  const sides = activeSides()
  const isFront = currentView() === 'front'

  document.querySelector('#side-camera-controls').hidden =
    isFront

  cameraPosition.disabled = isFront

  setText(
    document.querySelector('#fixed-camera-view'),
    isFront
      ? 'Required camera view: Front. Both sides are measured.'
      : 'Required camera view: Side. Choose left or right.',
  )

  setText(
    document.querySelector('#recommended-views'),
    isFront
      ? 'Face the front of your torso toward the camera.'
      : 'Position yourself sideways, with the selected side nearest the camera.',
  )

  setText(
    document.querySelector('#exercise-instructions'),
    'Required for movement tracking: ' +
      getRequiredPoints()
        .map((point) => point.label)
        .join(', ') +
      '. Additional points are optional for supporting checks.',
  )

  setText(
    document.querySelector('#tracking-mode'),
    isFront
      ? 'Measures your left and right sides simultaneously.'
      : `Measures your ${sides[0]} side.`,
  )

  setText(
    document.querySelector('#exercise-caption'),
    `${item.name} · ${views[currentView()]}`,
  )

  const policy =
    getExerciseRequirements(exerciseSelect.value)

  const essential = getRequiredPoints()

  const essentialIds = new Set(
    essential.map((point) => point.id),
  )

  const optional = requiredPoints(policy.optional, sides)
    .filter((point) => !essentialIds.has(point.id))

  setText(
    requiredLabel,
    essential.map((point) => point.label).join(', ') + '.',
  )

  optionalLabel.hidden = optional.length === 0

  setText(
    optionalLabel,
    optional.length
      ? 'Optional for extra checks: ' +
        optional.map((point) => point.label).join(', ') +
        '. Missing these points does not stop counting; unavailable checks are marked partial.'
      : '',
  )

  comparison.configure(
    exerciseSelect.value,
    sides[0],
  )

  angleMetrics.hidden = true
  resetTargetSelection()
}

function reviewSetup() {
  document.querySelector('#setup-panel').scrollIntoView({
    behavior: 'smooth',
    block: 'center',
  })
}

function lockTarget() {
  if (!cameraStream || personTracker.target) return

  const candidate = personTracker.people[0]
  if (!candidate) return

  const selected = personTracker.select(
    candidate.id,
    performance.now(),
  )

  if (!selected) return

  showExerciseCards()

  poseSmoother.reset()
  cameraRepFeedback.reset()

  comparison.configure(
    exerciseSelect.value,
    activeSides()[0],
  )

  angleMetrics.hidden = true
  comparisonHost.hidden = true
  measuring = false

  clearDrawing()
  updateTargetControls()

  setText(cameraStatus, 'Target locked')
  setText(status, '')

  cameraRepFeedback.setTracking({
    locked: true,
    phase: 'visibility',
    displayLandmarks: candidate.landmarks,
  })
}

function handleChangeTarget() {
  comparison.interrupt()
  resetTargetSelection()
}

function handleVideoTap(event) {
  if (!cameraStream || personTracker.target) return

  const candidate = personTracker.people[0]
  if (!candidate) return

  const rect = video.getBoundingClientRect()
  if (!rect.width || !rect.height) return

  const point = {
    x: (event.clientX - rect.left) / rect.width,
    y: (event.clientY - rect.top) / rect.height,
  }

  const box = candidate.descriptor.box

  const inside =
    point.x >= box.left &&
    point.x <= box.right &&
    point.y >= box.top &&
    point.y <= box.bottom

  if (!inside) return

  lockTarget()
}

function pauseMeasurement() {
  if (!measuring) return

  measuring = false
  comparison.interrupt()
}

function renderTrackerState(state) {
  updateTargetControls()

  setText(
    cameraStatus,
    state.locked
      ? 'Target locked'
      : state.people.length
        ? 'Select target'
        : 'Waiting for target',
  )

  setText(status, '')
  cameraRepFeedback.setTracking(state)
}

function updateExerciseMeasurements(
  pose,
  now,
  worldPose = null,
) {
  const dimensions = {
    width: video.videoWidth,
    height: video.videoHeight,
  }

  const rawBySide = {}
  let essentialsFinite = true

  const policy =
    getExerciseRequirements(exerciseSelect.value)

  const ids = [
    ...new Set([
      ...policy.required,
      ...policy.optional,
    ]),
  ]

  for (const side of activeSides()) {
    rawBySide[side] = {}

    for (const id of ids) {
      const angle = measurements[id](
        pose,
        side,
        dimensions,
      )

      rawBySide[side][id] =
        Number.isFinite(angle) ? angle : null

      if (
        policy.required.includes(id) &&
        !Number.isFinite(angle)
      ) {
        essentialsFinite = false
      }
    }
  }

  if (exerciseSelect.value === 'press') {
    for (const side of activeSides()) {
      rawBySide[side].pressPosition =
        shoulders.pressPosition(
          pose,
          side,
          dimensions,
        )

      rawBySide[side].pressDirection =
        measurePressDirection3D(
          pose,
          worldPose,
          side,
        )
    }
  }

  if (!essentialsFinite) {
    pauseMeasurement()

    cameraRepFeedback.pause(
      'Adjust your position so the required joints can be measured.',
    )

    return
  }

  comparisonHost.hidden = false
  measuring = true

  comparison.update(rawBySide, now)
}

function drawTargetBox(people) {
  clearDrawing()

  const candidate = people[0]
  if (!candidate) return

  const box = candidate.descriptor.box

  const x = box.left * canvas.width
  const y = box.top * canvas.height

  const width =
    (box.right - box.left) * canvas.width

  const height =
    (box.bottom - box.top) * canvas.height

  context.strokeStyle = '#d0fa75'
  context.fillStyle = '#d0fa75'
  context.lineWidth = Math.max(2, canvas.width / 400)

  context.strokeRect(x, y, width, height)

  context.font =
    `${Math.max(16, canvas.width / 48)}px Arial`

  context.fillText(
    'Tap to lock',
    x + 6,
    Math.max(26, y + 26),
  )
}

function drawPose(landmarks) {
  clearDrawing()
  if (!landmarks) return

  const smoothed = poseSmoother.update(
    landmarks,
    performance.now(),
  )

  if (!smoothed) return

  const primary =
    getExerciseRequirements(exerciseSelect.value)
      .required[0]

  const names = ANGLE_JOINTS[primary]
  if (!names) return

  context.strokeStyle = '#d0fa75'
  context.lineWidth = Math.max(2, canvas.width / 300)
  context.lineCap = 'round'

  for (const side of activeSides()) {
    const ids = names.map(
      (name) => JOINT_IDS[side][name],
    )

    for (let i = 0; i < 2; i += 1) {
      const a = smoothed[ids[i]]
      const b = smoothed[ids[i + 1]]

      if (
        !a?.displayVisible ||
        !b?.displayVisible
      ) {
        continue
      }

      context.beginPath()

      context.moveTo(
        a.x * canvas.width,
        a.y * canvas.height,
      )

      context.lineTo(
        b.x * canvas.width,
        b.y * canvas.height,
      )

      context.stroke()
    }

    for (const id of ids) {
      const point = smoothed[id]
      if (!point?.displayVisible) continue

      context.beginPath()

      context.arc(
        point.x * canvas.width,
        point.y * canvas.height,
        Math.max(4, canvas.width / 180),
        0,
        Math.PI * 2,
      )

      context.fillStyle = '#ffffff'
      context.fill()
      context.stroke()
    }
  }
}

async function loadTrackingModel() {
  if (poseLandmarker) return

  setText(
    status,
    'Loading the tracking model. The first load may take a moment.',
  )

  const vision =
    await FilesetResolver.forVisionTasks('/wasm')

  if (disposed) return

  const modelPath =
    'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task'

  async function createModel(delegate) {
    return PoseLandmarker.createFromOptions(
      vision,
      {
        baseOptions: {
          modelAssetPath: modelPath,
          delegate,
        },

        runningMode: 'VIDEO',
        numPoses: 1,

        minPoseDetectionConfidence: 0.6,
        minPosePresenceConfidence: 0.6,
        minTrackingConfidence: 0.6,

        outputSegmentationMasks: false,
      },
    )
  }

  let model

  try {
    model = await createModel('GPU')
  } catch (gpuError) {
    console.warn(
      'GPU tracking could not start. Trying CPU.',
      gpuError,
    )

    if (disposed) return

    model = await createModel('CPU')
  }

  if (disposed) {
    model.close()
    return
  }

  poseLandmarker = model
}

function trackMovement() {
  if (
    !cameraStream ||
    !poseLandmarker ||
    disposed
  ) {
    return
  }

  try {
    if (
      video.readyState >= 2 &&
      video.currentTime !== lastVideoTime
    ) {
      lastVideoTime = video.currentTime

      if (
        canvas.width !== video.videoWidth ||
        canvas.height !== video.videoHeight
      ) {
        canvas.width = video.videoWidth
        canvas.height = video.videoHeight
      }

      lastTimestamp = Math.max(
        performance.now(),
        lastTimestamp + 1,
      )

      const results =
        poseLandmarker.detectForVideo(
          video,
          lastTimestamp,
        )

      const state = personTracker.update(
        results.landmarks ?? [],
        lastTimestamp,
      )

      renderTrackerState(state)

      if (!state.locked) {
        pauseMeasurement()
        drawTargetBox(state.people)
      } else {
        drawPose(state.displayLandmarks)

        if (state.landmarks) {
          updateExerciseMeasurements(
            state.landmarks,
            lastTimestamp,
            worldPoseForTarget(
              state.landmarks,
              results,
            ),
          )
        } else {
          pauseMeasurement()
        }
      }
    }

    animationFrame =
      requestAnimationFrame(trackMovement)
  } catch (error) {
    console.error('Tracking error:', error)
    stopCamera()

    setText(
      status,
      'Tracking stopped because of an error. Try enabling the camera again.',
    )
  }
}

function stopCamera() {
  hideExerciseCards()

  session += 1
  measuring = false

  cameraRepFeedback.pause('Camera stopped.')
  comparison.interrupt()

  poseSmoother.reset()
  personTracker.reset()

  if (animationFrame !== null) {
    cancelAnimationFrame(animationFrame)
    animationFrame = null
  }

  if (cameraStream) {
    cameraStream.getTracks().forEach(
      (track) => track.stop(),
    )

    cameraStream = null
  }

  video.pause()
  video.srcObject = null

  videoStage.hidden = true
  placeholder.hidden = false
  cameraPrompt.hidden = true

  clearDrawing()
  lastVideoTime = -1

  updateTargetControls()

  cameraButton.textContent = 'Enable camera'
  setText(cameraStatus, 'Camera off')
}

async function handleCameraClick() {
  if (starting || disposed) return

  if (cameraStream) {
    stopCamera()

    setText(
      status,
      'Camera stopped. Your completed rep history remains below.',
    )

    return
  }

  starting = true
  cameraButton.disabled = true
  cameraButton.textContent = 'Starting…'

  const currentSession = ++session

  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Camera API unavailable')
    }

    await loadTrackingModel()

    if (
      currentSession !== session ||
      disposed
    ) {
      return
    }

    const stream =
      await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },

        audio: false,
      })

    if (
      currentSession !== session ||
      disposed
    ) {
      stream.getTracks().forEach(
        (track) => track.stop(),
      )

      return
    }

    cameraStream = stream
    video.srcObject = stream

    videoStage.hidden = false
    placeholder.hidden = true
    cameraPrompt.hidden = false

    await video.play()

    if (
      currentSession !== session ||
      disposed
    ) {
      return
    }

    resetTargetSelection()

    cameraButton.textContent = 'Stop camera'
    trackMovement()
  } catch (error) {
    if (
      currentSession !== session ||
      disposed
    ) {
      return
    }

    console.error('Camera startup error:', error)
    stopCamera()

    const messages = {
      NotAllowedError:
        'Camera permission was blocked. Allow camera access and try again.',

      NotFoundError:
        'No camera was found.',

      NotReadableError:
        'Close other apps using the camera, then try again.',
    }

    setText(
      status,
      messages[error.name] ||
        'Could not start tracking. Check your internet connection and public/wasm files.',
    )
  } finally {
    starting = false
    cameraButton.disabled = false
  }
}

function handleVisibilityChange() {
  if (!document.hidden) return

  stopCamera()

  setText(
    status,
    'Camera stopped because the tab was hidden. Enable it to resume.',
  )
}

exerciseSelect.addEventListener('change', configureExercise)
cameraPosition.addEventListener('change', configureExercise)
setupButton.addEventListener('click', reviewSetup)
cameraButton.addEventListener('click', handleCameraClick)
lockTargetButton.addEventListener('click', lockTarget)
changeTargetButton.addEventListener('click', handleChangeTarget)
videoStage.addEventListener('click', handleVideoTap)

document.addEventListener(
  'visibilitychange',
  handleVisibilityChange,
)

window.addEventListener('pagehide', stopCamera)

configureExercise()

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    disposed = true
    stopCamera()

    exerciseSelect.removeEventListener(
      'change',
      configureExercise,
    )

    cameraPosition.removeEventListener(
      'change',
      configureExercise,
    )

    setupButton.removeEventListener(
      'click',
      reviewSetup,
    )

    cameraButton.removeEventListener(
      'click',
      handleCameraClick,
    )

    lockTargetButton.removeEventListener(
      'click',
      lockTarget,
    )

    changeTargetButton.removeEventListener(
      'click',
      handleChangeTarget,
    )

    videoStage.removeEventListener(
      'click',
      handleVideoTap,
    )

    document.removeEventListener(
      'visibilitychange',
      handleVisibilityChange,
    )

    window.removeEventListener(
      'pagehide',
      stopCamera,
    )

    exerciseIntro.dispose()
    cameraRepFeedback.dispose()
    comparison.dispose()

    overlayStyle.remove()
    poseLandmarker?.close()
  })
}