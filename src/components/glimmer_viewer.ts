import { Viewer } from '../viewer/viewer'

export class GlimmerViewer extends HTMLElement {
  private viewer: Viewer | null = null
  private shadow: ShadowRoot

  constructor() {
    super()
    this.shadow = this.attachShadow({ mode: 'open' })
  }

  connectedCallback() {
    // Create container for viewer
    const container = document.createElement('div')
    container.style.width = '100%'
    container.style.height = '100%'
    container.style.display = 'block'
    this.shadow.appendChild(container)

    // Parse config and model data blocks if present
    const config = this._parseDataBlock('config') || {}
    this.viewer = new Viewer(container, config.viewer)
    this._loadDeclarativeModels(config.models)

    ;(this as any).viewer = this.viewer
    this.dispatchEvent(new CustomEvent('ready', { detail: { viewer: this.viewer } }))
  }

  // Helper to find and parse a <script type="application/json" data-type="blockType"> in the light DOM
  private _parseDataBlock(blockType: string): any {
    // Only look in light DOM (not shadow)
    const script = Array.from(this.querySelectorAll('script[type="application/json"]')).find(
      (s) => s.getAttribute('data-type') === blockType
    )
    if (script && script.textContent) {
      try {
        return JSON.parse(script.textContent)
      } catch (e) {
        console.warn(`Failed to parse data block "${blockType}":`, e)
      }
    }
    return null
  }

  private async _loadDeclarativeModels(models: any[]) {
    if (!this.viewer) return
    // for (const m of models) {
    //   // Example fields: url, name, edges, frame, orbit, color, etc.
    //   const model = await this.viewer.new_model(m.url, m.name);
    //   if (m.conditional_edges) {
    //     const {
    //       color = 0x000000,
    //       lineWidth = 1,
    //       threshold_angle = 1,
    //     } = m.conditional_edges;
    //     model.add_conditional_edges(color, lineWidth, threshold_angle);
    //   }
    //   if (m.threshold_edges) {
    //     const {
    //       color = 0x000000,
    //       lineWidth = 1,
    //       threshold_angle = 80,
    //     } = m.threshold_edges;
    //     model.add_threshold_edges(threshold_angle, color, lineWidth);
    //   }
    //   if (m.color) {
    //     model.set_color(m.color);
    //   }
    //   if (m.frame_object) {
    //     this.viewer.frame_object(
    //       model.group,
    //       m.frame_object.fit_offset ?? 1.2,
    //       m.frame_object.height_offset ?? 1.0,
    //     );
    //   }
    //   if (m.orbit) {
    //     this.viewer.start_camera_orbit_animation(
    //       m.orbit.duration ?? 5,
    //       m.orbit.clockwise ?? true,
    //     );
    //   }
    //   // ...extend as needed
    // }
  }

  disconnectedCallback() {
    if (this.viewer) {
      // Optionally implement this.viewer.dispose()
      this.viewer = null
    }
  }
}
