import * as curlModule from './curlComparison.js'
import * as lateralModule from './lateralRaiseComparison.js'
import * as frontModule from './frontRaiseComparison.js'
import * as pressModule from './shoulderPressComparison.js'
import * as tricepsModule from './tricepExtensionComparison.js'
import * as hammerModule from './hammerCurlComparison.js'
import * as pushupModule from './pushUpComparison.js'
import * as pulldownModule from './latPulldownComparison.js'
import * as pullupModule from './pullUpComparison.js'
import * as squatModule from './squatComparison.js'
import * as deadliftModule from './deadliftComparison.js'
import * as hingeModule from './romanianDeadliftComparison.js'
import * as hipthrustModule from './hipThrustComparison.js'
import * as legextensionModule from './legExtensionComparison.js'
import * as calfModule from './calfRaiseComparison.js'
import * as plankModule from './plankComparison.js'
import * as situpModule from './sitUpComparison.js'

const registry = {
  curl: {
    module: curlModule,
    factory: curlModule.createCurlComparison,
  },

  lateral: {
    module: lateralModule,
    factory: lateralModule.createLateralRaiseComparison,
  },

  front: {
    module: frontModule,
    factory: frontModule.createFrontRaiseComparison,
  },

  press: {
    module: pressModule,
    factory: pressModule.createShoulderPressComparison,
  },

  triceps: {
    module: tricepsModule,
    factory: tricepsModule.createTricepExtensionComparison,
  },

  hammer: {
    module: hammerModule,
    factory: hammerModule.createHammerCurlComparison,
  },

  pushup: {
    module: pushupModule,
    factory: pushupModule.createPushUpComparison,
  },

  pulldown: {
    module: pulldownModule,
    factory: pulldownModule.createLatPulldownComparison,
  },

  pullup: {
    module: pullupModule,
    factory: pullupModule.createPullUpComparison,
  },

  squat: {
    module: squatModule,
    factory: squatModule.createSquatComparison,
  },

  deadlift: {
    module: deadliftModule,
    factory: deadliftModule.createDeadliftComparison,
  },

  hinge: {
    module: hingeModule,
    factory: hingeModule.createRomanianDeadliftComparison,
  },

  hipthrust: {
    module: hipthrustModule,
    factory: hipthrustModule.createHipThrustComparison,
  },

  legextension: {
    module: legextensionModule,
    factory: legextensionModule.createLegExtensionComparison,
  },

  calf: {
    module: calfModule,
    factory: calfModule.createCalfRaiseComparison,
  },

  plank: {
    module: plankModule,
    factory: plankModule.createPlankComparison,
  },

  situp: {
    module: situpModule,
    factory: situpModule.createSitUpComparison,
  },
}

const metricLabels = {
  elbow: 'elbow bend',
  shoulder: 'upper-arm position relative to the torso',
  knee: 'knee bend',
  hip: 'torso-to-thigh position',
  alignment: 'body alignment',
  trunkThigh: 'trunk-to-thigh position',
  ankle: 'lower-leg / foot angle',
}

const metricPoints = {
  elbow: ['shoulder', 'elbow', 'wrist'],
  shoulder: ['elbow', 'shoulder', 'hip'],
  knee: ['hip', 'knee', 'ankle'],
  hip: ['shoulder', 'hip', 'knee'],
  alignment: ['shoulder', 'hip', 'ankle'],
  trunkThigh: ['shoulder', 'hip', 'knee'],
  ankle: ['knee', 'ankle', 'foot'],
}

function configFor(entry) {
  return Object.values(entry.module).find(
    (value) =>
      value &&
      typeof value === 'object' &&
      value.id &&
      value.primary,
  )
}

export function getExerciseRequirements(exerciseId) {
  const entry = registry[exerciseId]

  if (!entry) {
    throw new Error(`Unknown exercise: ${exerciseId}`)
  }

  const config = configFor(entry)
  const primary = config?.primary ?? 'shoulder'

  const optional = exerciseId === 'lateral'
    ? ['elbow']
    : [
        ...new Set(
          (config?.support ?? []).map(
            (rule) => rule.metric,
          ),
        ),
      ].filter((metric) => metric !== primary)

  return {
    required: [primary],
    optional,
  }
}

function prepareOptionalChecks(entry) {
  const config = configFor(entry)
  if (!config) return

  const required = metricPoints[config.primary] ?? []

  const optional = [
    ...new Set(
      (config.support ?? []).flatMap(
        (rule) => metricPoints[rule.metric] ?? [],
      ),
    ),
  ].filter((point) => !required.includes(point))

  const startInstructions =
    config.startCue ??
    'Follow the starting position in the exercise description.'

  config.setup =
    `${startInstructions} Required points: ${required.join(', ')}.` +
    (
      optional.length
        ? ` Optional points for extra checks: ${optional.join(', ')}.`
        : ''
    )

  for (const rule of config.support ?? []) {
    rule.missingCue =
      `Optional ${metricLabels[rule.metric] ?? rule.metric} ` +
      'check unavailable; this rep is partially assessed.'
  }
}

export function createExerciseComparison(anchor) {
  const originalHidden = anchor.hidden
  const controllers = {}

  for (const [id, entry] of Object.entries(registry)) {
    prepareOptionalChecks(entry)
    controllers[id] = entry.factory(anchor)
  }

  let selectedExercise = null

  return {
    configure(exerciseId, side) {
      selectedExercise = exerciseId

      for (const controller of Object.values(controllers)) {
        controller.configure(exerciseId, side)
      }

      anchor.hidden = controllers[exerciseId]
        ? true
        : originalHidden
    },

    update(valuesBySide, now) {
      controllers[selectedExercise]?.update(
        valuesBySide,
        now,
      )
    },

    interrupt() {
      controllers[selectedExercise]?.interrupt()
    },

    dispose() {
      for (const controller of Object.values(controllers)) {
        controller.dispose()
      }

      anchor.hidden = originalHidden
    },
  }
}