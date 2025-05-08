import './style/main.scss'
import { Viewer } from './viewer/viewer'
// import * as THREE from "three";

async function main() {
  const container = document.getElementById('app')!
  const viewer = new Viewer(container, {})
}

main().catch(console.error)

// import { GlimmerViewer } from "./components/glimmer_viewer";
// customElements.define("glimmer-viewer", GlimmerViewer);
