import "./style/main.scss";
import { Viewer } from "./viewer/viewer";
import * as THREE from "three";

async function main() {
  const container = document.getElementById("app")!;
  const viewer = new Viewer(container, {
    // backgroundColor: 0x0d0d0d,
    enableShadows: true,
  });
  const res = await viewer.add_gltf("/test.glb", true);
  console.log("res:", res);
  viewer.frame_object(res.model, 1.0, 15);
  viewer.start_camera_orbit_animation(25, true);
  // await viewer.add_gltf("/site.glb", false);
}

main().catch(console.error);
