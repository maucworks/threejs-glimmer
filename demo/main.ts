import { Glimmer } from '../src/index.ts'

const container = document.getElementById('viewer')!
const status = document.getElementById('status')!
const orbit_toggle = document.getElementById('orbit-toggle') as HTMLButtonElement
const time_slider = document.getElementById('time-slider') as HTMLInputElement
const time_label = document.getElementById('time-label')!
const ssao_toggle = document.getElementById('ssao-toggle') as HTMLInputElement
const gtao_toggle = document.getElementById('gtao-toggle') as HTMLInputElement
const frozen_toggle = document.getElementById('frozen-toggle') as HTMLInputElement
const shadow_select = document.getElementById('shadow-select') as HTMLSelectElement
const base = import.meta.env.BASE_URL

// Demo site coordinates (Streepland area) — replace with the real location.
const LAT = 52.09
const LON = 4.31
const DATE = '2026-06-21'

let auto_orbit = true

// Classic single shadow map (auto-fitted): no cascade machinery, no seams.
function sun_for_hour(hour: number) {
  const h = Math.floor(hour)
  const m = Math.round((hour - h) * 60)
  const hh = String(h).padStart(2, '0')
  const mm = String(m).padStart(2, '0')
  time_label.textContent = `${hh}:${mm}`
  // 'default' maps back to the built-in PCFSoft so the dropdown always wins.
  const shadow_type = (shadow_select.value === 'default' ? 'pcfsoft' : shadow_select.value) as
    'basic' | 'pcf' | 'pcfsoft' | 'vsm'
  return {
    color: 0xffffff,
    intensity: 2.2,
    shadow_frozen: frozen_toggle.checked,
    shadow_type,
    solar: { latitude: LAT, longitude: LON, datetime: `${DATE}T${hh}:${mm}:00Z` },
  }
}

function current_sun() {
  return sun_for_hour(Number(time_slider.value))
}

const glimmer = new Glimmer(container, {
  environment: {
    type: 'sky',
    sun: { ...current_sun() },
  },
  models: [
    {
      url: `${base}assets/models/zwaluw_smooth.glb`,
      shadow: true,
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
    hide_duplicates()
    status.remove()
    glimmer.viewer.set_auto_orbit(auto_orbit)
  } catch {
    status.textContent = 'Could not load the 3D model. Check your connection and reload.'
  }
}

/**
 * zwaluw_site.glb contains static copies of the windmill and the person
 * at the same coordinates as windmolen.glb and ppl.glb. Hide the static
 * copies so each object renders exactly once (animated where applicable).
 */
function hide_duplicates(): void {
  const hidden: Record<string, string[]> = {
    'zwaluw_site.glb': ['vestas_V90', 'vestas_V90-wieken', 'P_Tereza_001'],
  }
  for (const [file, names] of Object.entries(hidden)) {
    const model = glimmer.model_manager.models.get(`${base}assets/models/${file}`)
    model?.group.traverse((o) => {
      if (names.includes(o.name)) o.visible = false
    })
  }
}

void start()

orbit_toggle.addEventListener('click', () => {
  auto_orbit = !auto_orbit
  glimmer.viewer.set_auto_orbit(auto_orbit)
  orbit_toggle.textContent = auto_orbit ? '⏸ Pause orbit' : '▶ Resume orbit'
})

time_slider.addEventListener('input', () => {
  glimmer.settings.update({
    environment: {
      type: 'sky',
      sun: { ...current_sun() },
    },
  })
})

function update_postprocessing(): void {
  glimmer.settings.update({
    postprocessing: {
      ssao: ssao_toggle.checked
        ? { enabled: true, kernel_radius: 16, min_distance: 0.1, max_distance: 2 }
        : { enabled: false },
      gtao: gtao_toggle.checked ? { enabled: true, radius: 2 } : { enabled: false },
    },
  })
}

ssao_toggle.addEventListener('change', update_postprocessing)

gtao_toggle.addEventListener('change', update_postprocessing)

frozen_toggle.addEventListener('change', () => {
  glimmer.settings.update({
    environment: {
      type: 'sky',
      sun: { ...current_sun() },
    },
  })
})

shadow_select.addEventListener('change', () => {
  glimmer.settings.update({
    environment: {
      type: 'sky',
      sun: { ...current_sun() },
    },
  })
})

window.addEventListener('beforeunload', () => {
  glimmer.dispose()
})
