import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader";
import { Viewer } from "../viewer/viewer";
// import * as BufferGeometryUtils from "three/examples/jsm/utils/BufferGeometryUtils";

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
          resolve(this.bake_transform(gltf.scene));
        },
        undefined,
        (err) => reject(err),
      );
    });
  }

  /**
   * Merges all mesh geometries in the given object (and children) into one single geometry.
   * - Applies each child's world transform to its geometry
   * - Removes extra attributes such as UVs
   * - Converts to non-indexed geometry
   * - Merges all BufferGeometries into one
   * - Merges vertices and recenters
   */
  private bake_transform(object: THREE.Object3D): THREE.Group {
    const group = new THREE.Group();
    object.updateMatrixWorld(true);

    object.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        const g = mesh.geometry as THREE.BufferGeometry;
        g.applyMatrix4(mesh.matrixWorld);
        // g.toNonIndexed();

        const m = new THREE.Mesh(g, mesh.material);
        m.updateMatrixWorld(true);
        group.add(m);
      }
    });
    return group;
  }
}
