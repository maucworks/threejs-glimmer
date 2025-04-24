import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader";
import { Viewer } from "../viewer/viewer";

export class ModelLoader {
  private loader: GLTFLoader;
  private viewer: Viewer;

  constructor(viewer: Viewer, dracoDecoderPath?: string) {
    this.viewer = viewer;
    if (!dracoDecoderPath) {
      dracoDecoderPath = "/examples/jsm/libs/draco/gltf/";
    }
    const draco = new DRACOLoader();
    if (dracoDecoderPath) draco.setDecoderPath(dracoDecoderPath);
    this.loader = new GLTFLoader();
    this.loader.setDRACOLoader(draco);
  }

  /**
   * Loads a GLTF/GLB and returns a THREE.Group
   */
  public load(url: string): Promise<THREE.Group> {
    return new Promise((resolve, reject) => {
      this.loader.load(
        url,
        (gltf) => {
          const model = gltf.scene;
          if (gltf.animations.length > 0) {
            const mixer = new THREE.AnimationMixer(model);
            mixer.clipAction(gltf.animations[0]).play();
            this.viewer.mixers.push(mixer);
          }
          resolve(gltf.scene);
        },
        undefined,
        (err) => reject(err),
      );
    });
  }
}
