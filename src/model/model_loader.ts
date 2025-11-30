import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader";
import { GlimmerError, ERROR_CODES } from "../utils/error";

export class ModelLoader {
  private gltf_loader: GLTFLoader;

  constructor(dracoDecoderPath?: string) {
    if (!dracoDecoderPath) {
      dracoDecoderPath = "/examples/jsm/libs/draco/gltf/";
    }
    const draco = new DRACOLoader();
    if (dracoDecoderPath) draco.setDecoderPath(dracoDecoderPath);
    this.gltf_loader = new GLTFLoader();
    this.gltf_loader.setDRACOLoader(draco);
  }

  /**
   * Loads a GLTF/GLB and returns a THREE.Group
   */
  public load_gltf(url: string): Promise<GLTF> {
    return new Promise((resolve, reject) => {
      this.gltf_loader.load(
        url,
        (gltf) => {
          resolve(gltf);
        },
        undefined,
        (err) => {
          reject(
            new GlimmerError(
              `Failed to load model from ${url}`,
              'ModelLoader',
              ERROR_CODES.MODEL_LOAD_FAILED,
              { url, error: err }
            )
          );
        },
      );
    });
  }
}
