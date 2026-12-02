import { Glimmer } from '../src/index.ts'

const container = document.getElementById('viewer')!
const status = document.getElementById('status')!
const orbit_toggle = document.getElementById('orbit-toggle') as HTMLButtonElement
const base = import.meta.env.BASE_URL

let auto_orbit = true

const glimmer = new Glimmer(container, {
  environment: {
    type: 'sky',
    sun: { color: 0xffffff, intensity: 1.8, position: [60, 100, 40] },
  },
  models: [
    {
      url: `${base}assets/models/zwaluw_smooth.glb`,
      shadow: true,
      conditional_edges: { color: 0x000000, line_width: 2, threshold_angle: 2 },
      frame_object: { fit_offset: 1.5, height_offset: 10 },
    },
    {
      url: `${base}assets/models/zwaluw_site.glb`,
      shadow: true,
    },
    {
      url: `${base}assets/models/zwaluw_edge.glb`,
      threshold_edges: { color: 0xaaaaaa, line_width: 1, threshold_angle: 60 },
    },
    {
      url: `${base}assets/models/windmolen.glb`,
      shadow: true,
      conditional_edges: { color: 0x000000, line_width: 1, threshold_angle: 2 },
    },
    {
      url: `${base}assets/models/ppl.glb`,
      shadow: true,
      conditional_edges: { color: 0x000000, line_width: 1, threshold_angle: 2 },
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
