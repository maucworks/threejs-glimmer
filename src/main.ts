import "./style/main.scss";
import { Viewer } from "./viewer/viewer";

async function main() {
  const container = document.getElementById("app")!;
  const viewer = new Viewer(container, {
    // backgroundColor: 0x0d0d0d,
    // enableShadows: true,
  });
  const res = await viewer.add_gltf("/test.glb", true);
  console.log("res:", res);
  viewer.frame_object(res.model);
  viewer.start_camera_orbit_animation(25, true);
}

main().catch(console.error);
