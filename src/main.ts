import './style/main.scss'
import { Viewer } from './viewer/viewer'
// import * as THREE from "three";

async function main() {
  const container = document.getElementById('app')!
  const viewer = new Viewer(container, {
    environment: {
      type: 'hdr',
      url: '/assets/hdr/spot1Lux.hdr',
      sun: {
        color: 0xffffff,
        intensity: 10,
        position: [10, 10, 10],
        shadow: true,
      },
    },
    models: [
      // {
      //   url: '/assets/models/windmolen.glb',
      //   frame_object: { fit_offset: 0, height_offset: 0 },
      // },
      {
        url: '/assets/models/zwaluw_site.glb',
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
}

main().catch(console.error)

// import { GlimmerViewer } from "./components/glimmer_viewer";
// customElements.define("glimmer-viewer", GlimmerViewer);
