import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader";
import { UltraHDRLoader } from "three/examples/jsm/loaders/UltraHDRLoader";
// import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment";
import { ModelLoader } from "../components/model_loader";
import { Model } from "../components/model";
// import { EdgeDecorator } from "../components/edge_decorator";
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
  shadows?: boolean;
}

export enum EnvironmentType {
  SKY = "sky",
  HDR = "hdr",
  ULTRA = "ultra",
  ROOM = "room",
  NONE = "none",
}

export type SunSettings = {
  color?: number;
  intensity?: number;
  position?: THREE.Vector3;
  distance?: number;
  castShadow?: boolean;
  shadowMapSize?: number;
  shadowCameraNear?: number;
  shadowCameraFar?: number;
  shadowCameraLeft?: number;
  shadowCameraRight?: number;
  shadowCameraTop?: number;
  shadowCameraBottom?: number;
  shadowBias?: number;
  shadowRadius?: number;
  shadowBlurSamples?: number;
};

export type SunOptions = {
  enabled: boolean;
  shadow: boolean;
  settings?: SunSettings;
};

export interface Environment {
  type: EnvironmentType;
  url?: string;
  sun: SunOptions;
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
  // Model loader instance for loading glTF models.
  public loader: ModelLoader;

  public models: Model[] = [];
  public sun: THREE.DirectionalLight | null = null;
  public ambient: THREE.AmbientLight | null = null;

  public options: ViewerOptions = {};
  private container: HTMLElement;
  // private pmremGenerator: THREE.PMREMGenerator;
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
    this.options = options;
    this.container = container;
    this.loader = new ModelLoader();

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
    this.renderer.shadowMap.enabled = options.shadows ?? true;
    container.appendChild(this.renderer.domElement);

    // LIGHTS
    // this.set_ambient_lighting(0xddeeff, 2);
    // this.create_sun(this.scene, 0xffeedd, 2);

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

  public add_model(model: Model, fit_shadow: boolean = true) {
    this.models.push(model);
    this.scene.add(model.group);
    this.mixers.push(...model.mixers);
    // console.log("mixers:", this.mixers);
    console.log("Added model:", model.group.name);
    console.log(
      "Current models:",
      this.models.map((m) => m.group.name),
    );
    if (fit_shadow) {
      this.create_sun(model.group);
    }
  }

  public remove_model(model: Model) {
    this.models = this.models.filter((m) => m !== model);
    this.scene.remove(model.group);
    this.mixers = this.mixers.filter((m) => !model.mixers.includes(m));
    console.log("Removed model:", model.group.name);
  }

  public get_models() {
    return this.models;
  }

  public find_model(name: string) {
    return this.models.find((m) => m.group.name === name);
  }

  public async new_model(
    url: string,
    name: string = "undefined",
    fit_shadow: boolean = true,
  ): Promise<Model> {
    const model = new Model(this.scene, this.loader, url, name);
    await model.load();
    this.add_model(model, fit_shadow);

    return model;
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

  create_sun(
    fit_object: THREE.Object3D = this.scene,
    color: number = 0xffeedd,
    intensity: number = 2,
  ): void {
    const bb = new THREE.Box3().setFromObject(fit_object);
    const size = bb.getSize(new THREE.Vector3());
    const maxDim = Math.max(10, Math.max(size.x, size.y, size.z));
    let pos = new THREE.Vector3(0, 1, 0).normalize();
    // Remove the existing sun from the scene (if it exists)
    if (this.sun) {
      pos = this.sun.position.clone();
      this.scene.remove(this.sun);
      this.sun.dispose(); // Dispose of the light to free resources
    }
    // const pos = this._infer_sun_position_from_env_map().multiplyScalar(maxDim);
    console.log("Sun position:", pos);

    // Create a new sun (DirectionalLight)
    this.sun = new THREE.DirectionalLight(color, intensity);
    this.sun.position.copy(pos);

    if (this.options.shadows) {
      this.sun.castShadow = true;

      // Calculate and set shadow map size
      const baseResolution = 512;
      const scaleFactor = Math.ceil(maxDim / 100); // Adjust divisor for sensitivity
      const mapSize = Math.min(
        Math.pow(2, Math.ceil(Math.log2(baseResolution * scaleFactor))),
        this.renderer.capabilities.maxTextureSize, // Ensure it's within the device limit
      );
      console.log("Shadow map size:", mapSize);
      this.sun.shadow.mapSize.width = mapSize;
      this.sun.shadow.mapSize.height = mapSize;

      // Configure shadow camera frustum
      const padding = 30; // Extra padding for coverage

      this.sun.shadow.camera.left = -(maxDim / 2 + padding);
      this.sun.shadow.camera.right = maxDim / 2 + padding;
      this.sun.shadow.camera.top = maxDim / 2 + padding;
      this.sun.shadow.camera.bottom = -(maxDim / 2 + padding);
      this.sun.shadow.camera.near = 0.1;
      this.sun.shadow.camera.far = maxDim * 2; // Extend far enough to cover the scene

      // Configure shadow bias and other shadow settings
      this.sun.shadow.bias = -0.001; // Adjust to avoid shadow acne
      this.sun.shadow.radius = 3;
      this.sun.shadow.blurSamples = 16; // For VSMShadowMap only
      console.log(`Recreated sun with shadow map size: ${mapSize}x${mapSize}`);
    }

    // Add the new sun to the scene
    this.scene.add(this.sun);
  }

  set_hdr_environment(url: string, ultra: boolean = false): void {
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    pmremGenerator.compileEquirectangularShader();
    let loader: RGBELoader | UltraHDRLoader;
    if (ultra) {
      console.log("Using UltraHDRLoader");
      loader = new UltraHDRLoader();
    } else {
      console.log("Using RGBELoader");
      loader = new RGBELoader();
    }

    loader.load(
      `${url}`,
      (texture) => {
        console.log("Loaded HDR texture:", texture);
        const env_map = pmremGenerator.fromEquirectangular(texture).texture;

        this.scene.background = env_map;
        this.scene.environment = env_map;
        const pos = this._infer_sun_position_from_env_map(texture);
        console.log("Inferred sun position:", pos);
        this.sun?.position.copy(pos);
        texture.dispose();
        pmremGenerator.dispose();
      },
      undefined,
      (error) => {
        console.error("Error loading HDR texture:", error);
      },
    );
  }

  set_ambient_lighting(color: number = 0xddeeff, intensity: number = 2) {
    this.ambient = new THREE.AmbientLight(color, intensity);
    this.scene.add(this.ambient);
  }

  private _infer_sun_position_from_env_map(
    texture: THREE.Texture,
  ): THREE.Vector3 {
    // const texture = this.env_map as THREE.Texture;
    // console.log("texture:", texture);
    // if (!texture || !texture.image || !texture.image.data) {
    // console.warn("Scene background is not a valid environment map texture.");
    // return new THREE.Vector3(0, 1, 0).normalize(); // Default fallback direction
    // }

    const width = texture.image.width;
    const height = texture.image.height;
    const data = texture.image.data; // Float32Array with RGBE format

    let maxLuminance = 0;
    const brightestPixels: { x: number; y: number }[] = [];

    // Iterate through all pixels to find the brightest ones
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];

      const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;

      if (luminance > maxLuminance) {
        maxLuminance = luminance;
        brightestPixels.length = 0; // Clear the array as we found a new max
        const pixelIndex = i / 4;
        brightestPixels.push({
          x: pixelIndex % width,
          y: Math.floor(pixelIndex / width),
        });
      } else if (luminance === maxLuminance) {
        const pixelIndex = i / 4;
        brightestPixels.push({
          x: pixelIndex % width,
          y: Math.floor(pixelIndex / width),
        });
      }
    }

    // Average the positions of all brightest pixels
    let avgX = 0;
    let avgY = 0;
    brightestPixels.forEach((pixel) => {
      avgX += pixel.x;
      avgY += pixel.y;
    });
    avgX /= brightestPixels.length;
    avgY /= brightestPixels.length;

    // Convert average pixel coordinates to spherical coordinates
    let phi = (avgX / width) * 2 * Math.PI; // longitude [0, 2π]
    phi = (phi + Math.PI) % (2 * Math.PI);
    const theta = (avgY / height) * Math.PI; // latitude [0, π]

    // Convert spherical to Cartesian coordinates
    // No need to invert because this is the position on the unit sphere
    const position = new THREE.Vector3(
      Math.sin(theta) * Math.cos(phi), // x
      Math.cos(theta), // y (up)
      Math.sin(theta) * Math.sin(phi), // z
    );

    position.normalize(); // Ensure the vector is a unit vector

    return position.multiplyScalar(100); // Scale to a reasonable distance
  }
}
