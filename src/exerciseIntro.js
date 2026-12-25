const descriptions = {
  curl: {
    name: 'Bicep curl',
    description:
      'Start with your arm lowered. Bend your elbow to bring your hand toward your shoulder, then lower it back.',
  },

  hammer: {
    name: 'Hammer curl',
    description:
      'With your palms facing inward, bend your elbows to lift your hands toward your shoulders, then lower them.',
  },

  triceps: {
    name: 'Tricep extension',
    description:
      'Bend and straighten your elbow while keeping your upper arm in the position required for your chosen variation.',
  },

  press: {
    name: 'Shoulder press',
    description:
      'Use a comfortable spread-arm starting position at shoulder level. Face an upright camera, press overhead, then lower fully to the recorded starting position. Keep both shoulders, elbows and wrists visible.',
  },

  lateral: {
    name: 'Lateral raise',
    description:
      'Start with your arms beside your body. Raise them out to the sides toward shoulder height, then lower them.',
  },

  front: {
    name: 'Front raise',
    description:
      'Start with your arm lowered in front of your body. Raise it forward toward shoulder height, then lower it.',
  },

  pushup: {
    name: 'Push-up',
    description:
      'Start in your push-up position. Bend your elbows to lower your body, then press back up.',
  },

  pulldown: {
    name: 'Lat pulldown',
    description:
      'Start with your arms overhead. Pull the handle down in front of you, then return it upward under control.',
  },

  pullup: {
    name: 'Pull-up',
    description:
      'Start hanging from the bar. Pull your body upward, then lower yourself back toward the starting position.',
  },

  squat: {
    name: 'Squat',
    description:
      'Start standing. Bend your hips and knees to lower your body, then return to standing.',
  },

  deadlift: {
    name: 'Deadlift',
    description:
      'From your lifting setup, extend your hips and knees to stand with the weight, then return it under control.',
  },

  hinge: {
    name: 'Romanian deadlift',
    description:
      'Start standing with the weight lowered in front of you. Move your hips backward to lower it, then extend your hips to stand.',
  },

  hipthrust: {
    name: 'Hip thrust / glute bridge',
    description:
      'Start with your hips lowered and knees bent. Raise your hips, then lower them back toward the starting position.',
  },

  legextension: {
    name: 'Leg extension',
    description:
      'Start seated with your knees bent. Straighten your knees to lift the resistance, then bend them to return.',
  },

  calf: {
    name: 'Calf raise',
    description:
      'Start with your heels lowered. Rise onto the balls of your feet, then lower your heels.',
  },

  plank: {
    name: 'Plank',
    description:
      'Support yourself on your forearms and toes. Hold your body steady for the timed assessment.',
  },

  situp: {
    name: 'Sit-up',
    description:
      'Start lying back with your knees bent. Raise your torso, then lower it back toward the starting position.',
  },
}

export function createExerciseIntro({ cameraFrame }) {
  const panel = document.createElement('section')

  panel.className = 'exercise-intro'
  panel.hidden = true
  panel.setAttribute('aria-label', 'Exercise instructions')

  const heading = document.createElement('h2')
  const description = document.createElement('p')

  panel.append(heading, description)
  cameraFrame.after(panel)

  const style = document.createElement('style')

  style.textContent = `
    .exercise-intro {
      margin: 14px 0;
      padding: 16px 18px;
      border: 1px solid #465538;
      border-left: 4px solid #d0fa75;
      border-radius: 12px;
      background: #192016;
      color: #f0f4eb;
    }

    .exercise-intro h2 {
      margin: 0 0 8px;
      color: #d0fa75;
      font-size: 18px;
    }

    .exercise-intro p {
      margin: 0;
      font-size: 16px;
      line-height: 1.6;
    }

    .exercise-intro[hidden] {
      display: none !important;
    }
  `

  document.head.append(style)

  return {
    show(exerciseId) {
      const exercise = descriptions[exerciseId]

      if (!exercise) {
        panel.hidden = true
        return
      }

      heading.textContent =
        `How to perform: ${exercise.name}`

      description.textContent =
        exercise.description

      panel.hidden = false
    },

    hide() {
      panel.hidden = true
    },

    dispose() {
      panel.remove()
      style.remove()
    },
  }
}