import { Glimmer } from '../src/index.ts'

const container = document.getElementById('viewer')!
const status = document.getElementById('status')!
const orbit_toggle = document.getElementById('orbit-toggle') as HTMLButtonElement
const base = import.meta.env.BASE_URL

let auto_orbit = true

const glimmer = new Glimmer(container, {
  environment: {
    type: 'sky',
    sun: { intensity: 1.5 },
  },
  models: [
    {
      url: `${base}assets/models/zwaluw_smooth.glb`,
      shadow: true,
      frame_object: { fit_offset: 1.5, height_offset: 10 },
    },
  ],
})

glimmer.addEventListener('error', () => {
  status.textContent = 'Could not load the 3D model. Check your connection and reload.'
})

async function start(): Promise<void> {
  try {
    await glimmer.initialize()
    status.remove()
    glimmer.viewer.set_auto_orbit(auto_orbit)
  } catch {
    status.textContent = 'Could not load the 3D model. Check your connection and reload.'
  }
}

void start()

orbit_toggle.addEventListener('click', () => {
  auto_orbit = !auto_orbit
  glimmer.viewer.set_auto_orbit(auto_orbit)
  orbit_toggle.textContent = auto_orbit ? '⏸ Pause orbit' : '▶ Resume orbit'
})

window.addEventListener('beforeunload', () => {
  glimmer.dispose()
})
