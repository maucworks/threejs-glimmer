import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment";
import { ModelLoader } from "../components/model_loader";
import { EdgeDecorator } from "../components/edge_decorator";
import type { LineSegments2 } from "three/examples/jsm/lines/LineSegments2";

/**
 * Structure representing a model loaded into the scene, with optional edge decorations.
 */
export interface LoadedModel {
  /** The root THREE.Group of the loaded model. */
  model: THREE.Group;
  /** The threshold and conditional edge lines, or null if edges were not created. */
  edges: [LineSegments2, LineSegments2] | null;
}

/**
 * Viewer configuration options.
 */
export interface ViewerOptions {
  /** Scene background color (default: 0xdeebed). */
  backgroundColor?: number;
  /** Exposure for tone mapping (default: Three.js default). */
  exposure?: number;
  /** Enable shadow mapping (default: true). */
  enableShadows?: boolean;
}

/**
 * A 3D viewer for loading and interacting with glTF models using Three.js.
 *
 * Usage:
 * ```typescript
 * const viewer = new Viewer(containerElement, { backgroundColor: 0x222222 });
 * const loaded = await viewer.add_gltf("/path/to/model.glb", true);
 * viewer.frame_object(loaded.model);
 * ```
 */
export class Viewer {
  /** The main Three.js scene. */
  public scene: THREE.Scene;
  /** The perspective camera used for rendering. */
  public camera: THREE.PerspectiveCamera;
  /** The Three.js WebGL renderer. */
  public renderer: THREE.WebGLRenderer;
  /** OrbitControls for interactive camera manipulation. */
  public controls: OrbitControls;
  /** Model loader instance for loading glTF models. */
  public loader: ModelLoader;

  public sun: THREE.DirectionalLight;
  public ambient: THREE.AmbientLight;
  private container: HTMLElement;
  private pmremGenerator: THREE.PMREMGenerator;
  private _orbit_animation_id?: number;
  private _orbit_restart_timeout_id?: number;
  private _orbit_duration_seconds: number = 5; // Default: 5 seconds per revolution
  private _orbit_clockwise: boolean = true;
  // animation mixers for loaded models
  public mixers: THREE.AnimationMixer[] = [];
  private clock = new THREE.Clock();

  /**
   * Create a new Viewer instance.
   * @param container The HTML element where the viewer will be rendered.
   * @param options Optional viewer configuration.
   */
  constructor(container: HTMLElement, options: ViewerOptions = {}) {
    this.container = container;
    this.loader = new ModelLoader(this);

    // SCENE
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(
      options.backgroundColor ?? 0xdeebed,
    );

    // CAMERA
    const aspect = container.clientWidth / container.clientHeight;
    this.camera = new THREE.PerspectiveCamera(75, aspect, 0.1, 1000);
    this.camera.position.set(0, 2, 5);

    // RENDERER
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = options.enableShadows ?? true;
    container.appendChild(this.renderer.domElement);
    // this.renderer.setAnimationLoop(this.animate);
    // ENVIRONMENT MAP
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    // this.scene.environment = this.pmremGenerator.fromScene(
    //   new RoomEnvironment(),
    //   0.04,
    // ).texture;

    // LIGHTS
    this.ambient = new THREE.AmbientLight(0xddeeff, 2);
    this.scene.add(this.ambient);

    this.sun = new THREE.DirectionalLight(0xffeedd, 10);
    this.sun.position.set(50, 100, 75);
    if (options.enableShadows) {
      // this.renderer.shadowMap.type = THREE.PCFShadowMap // default
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap; // soft shadows
      // this.renderer.shadowMap.type = THREE.VSMShadowMap; // variable size mapping
      this.sun.castShadow = true;
      this.sun.shadow.camera.near = 0.5;
      this.sun.shadow.camera.far = 100;
      this.sun.shadow.camera.left = -100;
      this.sun.shadow.camera.right = 100;
      this.sun.shadow.camera.top = 100;
      this.sun.shadow.camera.bottom = -100;
      this.sun.shadow.mapSize.width = 4096; // Higher values for better shadow quality
      this.sun.shadow.mapSize.height = 4096; // Higher values for better shadow quality

      this.sun.shadow.bias = -0.001; // Experiment with small negative values
    }
    this.scene.add(this.sun);

    // CAMERA CONTROLS
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = false;

    // Setup camera orbit animation user interaction
    this._setup_orbit_animation_user_override();

    // Handle window resizing
    window.addEventListener("resize", () => this.onWindowResize());

    // Start main render loop
    this.animate();
  }

  /**
   * Load a glTF model into the scene.
   * @param url Path or URL to the glTF model file.
   * @param edges If true, computes and adds edge decorations to the model.
   * @returns Promise resolving to a LoadedModel object.
   */
  public async add_gltf(url: string, edges: boolean): Promise<LoadedModel> {
    const model = await this.loader.load(url);

    const res: LoadedModel = {
      model: model,
      edges: null,
    };

    model.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) {
        const mesh = c as THREE.Mesh;
        mesh.castShadow = true; // Enable shadow casting
        mesh.receiveShadow = true; // Enable shadow receiving
      }
    });
    if (edges) {
      model.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          const mesh = c as THREE.Mesh;
          const thresh = EdgeDecorator.thresholdEdges(
            mesh,
            85,
            0x000000,
            1,
          ) as LineSegments2;
          this.add(thresh, false);

          const cond = EdgeDecorator.conditionalEdges(
            mesh,
            0x000000,
            1,
            1,
          ) as LineSegments2;
          this.add(cond, false);
          res.edges = [thresh, cond];
        }
      });
    } else {
      res.edges = null;
    }
    this.add(model);
    return res;
  }

  /**
   * Add an object to the scene.
   * @param object The 3D object to add.
   */
  public add(object: THREE.Object3D, update_shadow_camera = true) {
    this.scene.add(object);
    if (update_shadow_camera) {
      this.update_sun_shadow_camera();
    }
  }

  /**
   * Remove an object from the scene.
   * @param object The 3D object to remove.
   */
  public remove(object: THREE.Object3D) {
    this.scene.remove(object);
    this.update_sun_shadow_camera();
  }

  /**
   * Handle resizing of the renderer and camera when the window or container changes size.
   */
  private onWindowResize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  /**
   * Main render loop. Updates controls and renders the scene.
   * Also ensures LineSegments2 materials have the correct resolution each frame.
   * @private
   */
  public animate = () => {
    requestAnimationFrame(this.animate);
    const delta = this.clock.getDelta();

    this.mixers.forEach((mixer) => mixer.update(delta));

    // Update any LineSegments2 material resolution
    this.scene.traverse((obj) => {
      if ("material" in obj) {
        const mat: any = (obj as any).material;
        if (mat && mat.resolution) {
          this.renderer.getSize(mat.resolution);
          mat.resolution.multiplyScalar(window.devicePixelRatio);
        }
      }
    });

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  /**
   * Frames the camera and controls around a given object, fitting it within the view.
   * @param object The object to frame.
   * @param fitOffset Controls how much empty space to leave around the object (default 1.2).
   */

  public frame_object(
    object: THREE.Object3D,
    fit_offset: number = 1.2,
    height_offset: number = 1.0,
  ) {
    // Compute bounding box of the object (model)
    const box = new THREE.Box3().setFromObject(object);

    // Compute size and center
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());

    // Set controls target to center
    this.controls.target.copy(center);
    this.controls.update();

    // Compute distance the camera should be from the center
    const maxSize = Math.max(size.x, size.y, size.z);
    const fitHeightDistance =
      maxSize / (2 * Math.atan((Math.PI * this.camera.fov) / 360));
    const fitWidthDistance = fitHeightDistance / this.camera.aspect;
    const distance = fit_offset * Math.max(fitHeightDistance, fitWidthDistance);

    // New camera position: ensure a "bird’s-eye" view about 10 units above
    const direction = this.camera.position
      .clone()
      .sub(this.controls.target)
      .normalize();
    this.camera.position.copy(center).add(direction.multiplyScalar(distance));
    this.camera.position.y = center.y + height_offset; // Force the camera to be ~10 units above center

    this.camera.near = distance / 100;
    this.camera.far = distance * 100;
    this.camera.updateProjectionMatrix();

    // Render once after framing
    this.renderer.render(this.scene, this.camera);
  }
  /**
   * Starts a smooth camera orbit animation around the controls target.
   * @param duration_seconds The duration (in seconds) for one full revolution.
   * @param clockwise Whether to orbit clockwise (true) or counterclockwise (false).
   * @param ease_in_seconds How long (in seconds) to ease-in at the start (default 1).
   */
  public start_camera_orbit_animation(
    duration_seconds?: number,
    clockwise?: boolean,
    ease_in_seconds = 1,
  ) {
    if (!duration_seconds) {
      duration_seconds = 5;
    }
    this._orbit_duration_seconds = duration_seconds;
    if (clockwise === undefined) {
      clockwise = true;
    }
    this._orbit_clockwise = clockwise;

    this.stop_camera_orbit_animation();

    const duration = duration_seconds ?? this._orbit_duration_seconds;
    const direction = clockwise ?? this._orbit_clockwise;

    const start_pos = this.camera.position.clone();
    const target = this.controls.target.clone();

    // Project lookat to camera height (horizontal plane)
    const horizontal_target = target.clone();
    horizontal_target.y = start_pos.y;

    const radius = start_pos.distanceTo(horizontal_target);

    const TWO_PI = Math.PI * 2;
    const start_time = performance.now();

    // Find start angle in XZ plane
    const dx = start_pos.x - horizontal_target.x;
    const dz = start_pos.z - horizontal_target.z;
    const start_angle = Math.atan2(dz, dx);

    // Easing function: easeInSine for smooth start
    const ease_in = (t: number) => 1 - Math.cos((t * Math.PI) / 2);

    const animate = (now: number) => {
      const elapsed = (now - start_time) / 1000;
      let orbit_progress = 0;

      if (elapsed < ease_in_seconds) {
        // Ease-in phase: progress is eased from 0 to ease_in_seconds
        orbit_progress = ease_in(elapsed / ease_in_seconds) * ease_in_seconds;
      } else {
        // After ease-in: linear progress at full speed
        orbit_progress =
          elapsed - ease_in_seconds + ease_in(1) * ease_in_seconds;
      }

      // Map orbit_progress to [0, duration]
      const t = (orbit_progress % duration) / duration;
      const angle = start_angle + (direction ? -1 : 1) * t * TWO_PI;

      const x = horizontal_target.x + Math.cos(angle) * radius;
      const z = horizontal_target.z + Math.sin(angle) * radius;
      const new_pos = new THREE.Vector3(x, start_pos.y, z);

      this.camera.position.copy(new_pos);
      this.camera.lookAt(target);
      this.controls.target.copy(target);
      this.renderer.render(this.scene, this.camera);

      this._orbit_animation_id = requestAnimationFrame(animate);
    };

    this._orbit_animation_id = requestAnimationFrame(animate);
  }

  /**
   * Stops any ongoing camera orbit animation.
   */
  public stop_camera_orbit_animation() {
    if (this._orbit_animation_id) {
      cancelAnimationFrame(this._orbit_animation_id);
      this._orbit_animation_id = undefined;
    }
  }

  /**
   * Schedule the camera orbit animation to restart after a given timeout.
   * @param timeout_ms Timeout in milliseconds (default: 5000ms).
   */
  public schedule_camera_orbit_restart(timeout_ms = 5000) {
    if (this._orbit_restart_timeout_id) {
      clearTimeout(this._orbit_restart_timeout_id);
    }
    this._orbit_restart_timeout_id = window.setTimeout(() => {
      // Always restore the original speed/direction
      this.start_camera_orbit_animation(
        this._orbit_duration_seconds,
        this._orbit_clockwise,
      );
    }, timeout_ms);
  }

  /**
   * Handles user interactions with OrbitControls:
   * - Stops camera orbit animation while user is interacting.
   * - Schedules restart after user ends interaction.
   * @private
   */
  private _setup_orbit_animation_user_override() {
    this.controls.addEventListener("start", () => {
      this.stop_camera_orbit_animation();
      if (this._orbit_restart_timeout_id) {
        clearTimeout(this._orbit_restart_timeout_id);
        this._orbit_restart_timeout_id = undefined;
      }
    });

    this.controls.addEventListener("end", () => {
      this.schedule_camera_orbit_restart();
    });
  }

  /**
   * Updates the shadow camera frustum of the directional light (this.sun)
   * based on the bounding box of the current scene.
   */
  private update_sun_shadow_camera() {
    if (!this.sun || !this.sun.castShadow) {
      console.warn("Sun light is not configured or shadows are disabled.");
      return;
    }

    // Calculate the bounding box of the entire scene
    const boundingBox = new THREE.Box3().setFromObject(this.scene);
    const size = boundingBox.getSize(new THREE.Vector3());
    const center = boundingBox.getCenter(new THREE.Vector3());

    // Expand the directional light's shadow camera frustum to cover the scene
    const maxDim = Math.max(size.x, size.y, size.z);
    const padding = 30; // Extra padding to ensure full coverage
    this.sun.shadow.camera.left = -(maxDim / 2 + padding);
    this.sun.shadow.camera.right = maxDim / 2 + padding;
    this.sun.shadow.camera.top = maxDim / 2 + padding;
    this.sun.shadow.camera.bottom = -(maxDim / 2 + padding);
    this.sun.shadow.bias = -0.001; // Experiment with small negative values

    // Set near and far planes based on the scene size
    this.sun.shadow.camera.near = 0.1; // Minimum distance for shadows
    this.sun.shadow.camera.far = size.z * 2; // Extend far enough to cover the scene

    // Update the shadow camera projection matrix
    this.sun.shadow.camera.updateProjectionMatrix();

    console.log("Updated shadow camera frustum based on scene bounding box:", {
      left: this.sun.shadow.camera.left,
      right: this.sun.shadow.camera.right,
      top: this.sun.shadow.camera.top,
      bottom: this.sun.shadow.camera.bottom,
      near: this.sun.shadow.camera.near,
      far: this.sun.shadow.camera.far,
    });
  }
}
