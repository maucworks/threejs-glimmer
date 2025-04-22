import "./style/main.scss";
import { ConditionalEdgesApp } from "./viewer/conditional_edges_app";

const container = document.getElementById("app") as HTMLElement;

// Initialize Viewer
const viewer = new ConditionalEdgesApp(container);

// Load a GLTF Model with a callback to frame the camera
//viewer.loadGLTF("/test.glb", (model) => {
  //viewer.frameCameraToModel(model);
//});
