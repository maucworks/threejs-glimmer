import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader";

export class ModelLoader {
  private loader: GLTFLoader;

  constructor(dracoDecoderPath?: string) {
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
          resolve(gltf.scene);
        },
        undefined,
        (err) => reject(err),
      );
    });
  }
}
