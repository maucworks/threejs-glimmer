import './style/main.scss'
import { Glimmer } from './glimmer'
// import * as THREE from "three";

async function main() {
  const container = document.getElementById('app')!
  const glimmer = new Glimmer(container, {
    environment: {
      // type: 'sky',

      // type: 'room',

      type: 'hdr',
      // url: '/assets/hdr/blouberg_sunrise_2_1k.hdr',
      // url: '/assets/hdr/golden_gate_hills_1k.hdr',
      // url: '/assets/hdr/lobe.hdr',
      // url: '/assets/hdr/quarry_01_1k.hdr',
      // url: '/assets/hdr/royal_esplanade_1k.hdr',
      url: '/assets/hdr/san_giuseppe_bridge_2k.hdr',
      // url: '/assets/hdr/spot1Lux.hdr',
      // url: '/assets/hdr/spruit_sunrise_1k.hdr',
      // url: '/assets/hdr/venice_sunset_1k.hdr',
      // url: '/assets/hdr/blouberg_sunrise_2_1k.hdr',
      // url: '/assets/hdr/spot1Lux.hdr',
      sun: {
        color: 0xffffff,
        intensity: 10,
        position: [10, 10, 10],
        shadow: true,
        shadow_frozen: false,
      },
      transparent: false,
    },
    models: [
      // {
      //   url: '/assets/models/windmolen.glb',
      //   frame_object: { fit_offset: 0, height_offset: 0 },
      // },
      {
        url: '/assets/models/zwaluw_site.glb',
        shadow: true,
      },
      {
        conditional_edges: { color: 0x000000, line_width: 2, threshold_angle: 1 },
        url: '/assets/models/zwaluw_smooth.glb',
        frame_object: { fit_offset: 0, height_offset: 0 },
        shadow: true,
      },
      {
        threshold_edges: { color: 0x00ff00, line_width: 2, threshold_angle: 40 },
        shadow: true,
        url: '/assets/models/zwaluw_edge.glb',
      },
    ],
  })

  // Initialize the glimmer instance
  await glimmer.initialize()
}

main().catch(console.error)

// import { GlimmerViewer } from "./components/glimmer_viewer";
// customElements.define("glimmer-viewer", GlimmerViewer);
