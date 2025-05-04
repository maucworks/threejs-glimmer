import "./style/main.scss";
import { Viewer } from "./viewer/viewer";
// import * as THREE from "three";

async function main() {
  const container = document.getElementById("app")!;
  const viewer = new Viewer(container, {
    // backgroundColor: 0x0d0d0d,
    shadows: true,
  });
  viewer.set_hdr_environment("/assets/hdr/spruit_sunrise_4k.hdr.jpg", true);
  // viewer.set_hdr_environment("/assets/hdr/lobe.hdr");
  // viewer.set_hdr_environment("/assets/hdr/spot1Lux.hdr");
  const res = await viewer.new_model(
    "/assets/models/zwaluw_smooth.glb",
    "zwaluw",
  );
  res.add_conditional_edges(0xff0000, 5, 0.1);
  console.log("res:", res);
  viewer.frame_object(res.group, 1.0, 0);
  viewer.start_camera_orbit_animation(25, true);
  await viewer.new_model("/assets/models/zwaluw_edge.glb", "zwaluw_edge");
  await viewer.new_model(
    "/assets/models/zwaluw_site.glb",
    "zwaluw_site",
    false,
  );
}

main().catch(console.error);

// import { GlimmerViewer } from "./components/glimmer_viewer";
// customElements.define("glimmer-viewer", GlimmerViewer);
