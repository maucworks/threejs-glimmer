import * as THREE from 'three'

import type { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls'

import { Settings } from '../settings'
import { Cursor3D } from '../utils/cursor_3d'
import { OrbitController } from './orbit_controller'
import { RaycastHelper } from './raycast_helper'
export type AnimationCallback = (delta: number) => void
import { log } from '../utils/log'

/**
 * Structure representing a model loaded into the scene, with optional edge decorations.
 */
export interface LoadedModel {
  /** The root THREE.Group of the loaded model. */
  model: THREE.Group
  /** The threshold and conditional edge lines, or null if edges were not created. */
  edges: [LineSegments2, LineSegments2] | null
}

/**
 * A 3D viewer for loading and interacting with glTF models using Three.js.
 *
 * Events:
 * - 'resize': Fired when viewport resizes
 *   detail: { width: number, height: number }
 * - 'camerachange': Fired when camera position/target changes
 *   detail: { position: THREE.Vector3, target: THREE.Vector3 }
 * - 'orbitstart': Fired when user starts orbiting
 *   detail: {}
 * - 'orbitstop': Fired when user stops orbiting
 *   detail: {}
 *
 * Usage:
 * ```typescript
 * const viewer = new Viewer(containerElement, { backgroundColor: 0x222222 });
 * const loaded = await viewer.add_gltf("/path/to/model.glb", true);
 * viewer.frame_object(loaded.model);
 * ```
 */
import { PostProcessing } from './post_processing'

export class Viewer extends EventTarget {
  public settings: Settings
  public scene: THREE.Scene
  public camera: THREE.PerspectiveCamera
  public renderer: THREE.WebGLRenderer
  public controls: OrbitControls

  private container: HTMLElement
  private orbit_controller: OrbitController
  private raycast_helper: RaycastHelper
  // private pmremGenerator: THREE.PMREMGenerator;
  private _resize_handler = () => this.onWindowResize()
  private post_processing: PostProcessing
  private settings_update_handler = () => this.sync_post_processing()
  // animation mixers for loaded models
  private clock = new THREE.Clock()
  private animation_callbacks: Set<AnimationCallback> = new Set()
  private animation_mixers: Set<THREE.AnimationMixer> = new Set()
  private cursor_3d?: Cursor3D
  private _cursor_3d_mouse_handler?: (event: MouseEvent) => void

  /**
   * Create a new Viewer instance.
   * @param container The HTML element where the viewer will be rendered.
   * @param options Optional viewer configuration.
   */
  constructor(container: HTMLElement, settings: Settings) {
    super() // EventTarget

    // MAIN
    this.scene = new THREE.Scene()
    this.settings = settings
    this.container = container
    // RENDERER
    this.renderer = new THREE.WebGLRenderer({ antialias: true })
    this.renderer.setSize(container.clientWidth, container.clientHeight)
    this.renderer.setPixelRatio(window.devicePixelRatio)
    this.renderer.setSize(container.clientWidth, container.clientHeight)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.container.appendChild(this.renderer.domElement)
    // CAMERA
    const aspect = container.clientWidth / container.clientHeight
    this.camera = new THREE.PerspectiveCamera(75, aspect, 0.1, 1000)
    this.camera.position.set(0, 2, 5)
    // CAMERA CONTROLS
    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = false
    // Create orbit controller
    this.orbit_controller = new OrbitController(this.camera, this.controls, this.renderer, this.scene)
    // Create raycast helper
    this.raycast_helper = new RaycastHelper(this.camera, this.renderer.domElement, this.scene.children)
    // Setup camera orbit animation user interaction
    this._setup_orbit_animation_user_override()
    // Handle window resizing
    window.addEventListener('resize', this._resize_handler)
    // Post-processing follows settings (opt-in; off by default)
    this.post_processing = new PostProcessing(this.renderer, this.scene, this.camera)
    this.settings.addEventListener('update', this.settings_update_handler)
    this.sync_post_processing()
    // Start main render loop
    this.animate()

    log.info('Viewer: Initializing...')

    // order is important, Sun creates an eventlistener for environment texture loaded and waits for model_manager to be ready

    // this.environment = new Environment(this, this.settings) // Needs to be created before sun
    // this.model_manager = new ModelManager(this, this.settings) // Needs to be created before environment and sun
    // this.sun = new Sun(this, this.settings, this.environment)
  }

  /*
   * Animation Mixers
   */
  public register_animation_mixer(mixer: THREE.AnimationMixer): void {
    this.animation_mixers.add(mixer)
  }

  public unregister_animation_mixer(mixer: THREE.AnimationMixer): void {
    this.animation_mixers.delete(mixer)
  }

  public update_animation_mixers(delta: number): void {
    for (const mixer of this.animation_mixers) {
      mixer.update(delta)
    }
  }

  /*
   * Animation Callbacks
   */
  public register_animation_callback(callback: AnimationCallback): void {
    this.animation_callbacks.add(callback)
  }

  public unregister_animation_callback(callback: AnimationCallback): void {
    this.animation_callbacks.delete(callback)
  }

  public execute_animation_callbacks(delta: number): void {
    for (const callback of this.animation_callbacks) {
      callback(delta)
    }
  }

  /**
   * Sync the post-processing chain with settings (SSAO is strictly opt-in).
   */
  private sync_post_processing(): void {
    this.post_processing.update(
      this.settings.get('postprocessing'),
      this.container.clientWidth,
      this.container.clientHeight
    )
  }

  /**
   * Render one frame through the active pipeline (composer when SSAO is on).
   */
  public render_frame(): void {
    if (this.post_processing.is_active()) {
      this.post_processing.render()
    } else {
      this.renderer.render(this.scene, this.camera)
    }
  }

  /**
   * Handle resizing of the renderer and camera when the window or container changes size.
   */
  private onWindowResize() {
    const w = this.container.clientWidth
    const h = this.container.clientHeight
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(w, h)
    this.post_processing.set_size(w, h)

    // Emit resize event
    this.dispatchEvent(
      new CustomEvent('resize', {
        detail: { width: w, height: h },
      })
    )
  }

  /**
   * Main render loop. Updates controls and renders the scene.
   * Also ensures LineSegments2 materials have the correct resolution each frame.
   * @private
   */
  private _resolution_materials: Set<any> = new Set()

  public register_resolution_material(mat: any) {
    if (mat && (mat.resolution || (mat.uniforms && mat.uniforms.resolution))) {
      this._resolution_materials.add(mat)
    }
  }

  public unregister_resolution_material(mat: any) {
    this._resolution_materials.delete(mat)
  }

  public animate = () => {
    requestAnimationFrame(this.animate)
    const delta = this.clock.getDelta()
    this.update_animation_mixers(delta)
    this.execute_animation_callbacks(delta)
    // Update tracked resolution-aware materials
    for (const mat of this._resolution_materials) {
      try {
        if (mat.resolution) {
          this.renderer.getSize(mat.resolution)
          mat.resolution.multiplyScalar(window.devicePixelRatio)
        } else if (mat.uniforms && mat.uniforms.resolution && mat.uniforms.resolution.value) {
          const v = mat.uniforms.resolution.value
          this.renderer.getSize(v)
          v.multiplyScalar(window.devicePixelRatio)
        }
      } catch (e) {
        // Ignore errors from disposed materials; remove from set
        this._resolution_materials.delete(mat)
      }
    }

    this.controls.update()
    this.render_frame()
  }

  /**
   * Frames the camera and controls around a given object, fitting it within the view.
   * @param object The object to frame.
   * @param fitOffset Controls how much empty space to leave around the object (default 1.2).
   */

  public frame_object(object: THREE.Object3D, fit_offset: number = 0.2, height_offset: number = 1.0) {
    fit_offset = fit_offset + 1
    // Compute bounding box of the object (model)
    const box = new THREE.Box3().setFromObject(object)
    // Compute size and center
    const size = box.getSize(new THREE.Vector3())
    const center = box.getCenter(new THREE.Vector3())

    // Set controls target to center
    this.controls.target.copy(center)
    this.controls.update()

    // Compute distance the camera should be from the center
    const maxSize = Math.max(size.x, size.y, size.z)
    const fitHeightDistance = maxSize / (2 * Math.atan((Math.PI * this.camera.fov) / 360))
    const fitWidthDistance = fitHeightDistance / this.camera.aspect
    const distance = fit_offset * Math.max(fitHeightDistance, fitWidthDistance)

    // New camera position: ensure a "bird’s-eye" view about 10 units above
    const direction = this.camera.position.clone().sub(this.controls.target).normalize()
    this.camera.position.copy(center).add(direction.multiplyScalar(distance))
    this.camera.position.y = center.y + height_offset // Force the camera to be ~10 units above center

    this.camera.near = distance / 100
    this.camera.far = distance * 100
    this.camera.updateProjectionMatrix()
    // Render once after framing
    this.render_frame()
  }
  /**
   * Starts a smooth camera orbit animation around the controls target.
   * @param duration_seconds The duration (in seconds) for one full revolution.
   * @param clockwise Whether to orbit clockwise (true) or counterclockwise (false).
   * @param ease_in_seconds How long (in seconds) to ease-in at the start (default 1).
   */
  public start_camera_orbit_animation(duration_seconds?: number, clockwise?: boolean, ease_in_seconds = 1) {
    this.orbit_controller.start_animation(duration_seconds, clockwise, ease_in_seconds)
  }

  /**
   * Stops any ongoing camera orbit animation.
   */
  public stop_camera_orbit_animation() {
    this.orbit_controller.stop_animation()
  }

  /**
   * Enable or disable automatic orbit restart after user interaction.
   * When enabled, camera will automatically start orbiting after 5 seconds of inactivity.
   * @param enabled Whether to enable auto-restart (default: true)
   */
  public set_auto_orbit(enabled: boolean) {
    this.orbit_controller.set_auto_restart(enabled)
  }

  /**
   * Schedule the camera orbit animation to restart after a given timeout.
   * @param timeout_ms Timeout in milliseconds (default: 5000ms).
   */
  public schedule_camera_orbit_restart(timeout_ms = 5000) {
    this.orbit_controller.schedule_restart(timeout_ms)
  }

  /**
   * Handles user interactions with OrbitControls:
   * - Stops camera orbit animation while user is interacting.
   * - Schedules restart after user ends interaction.
   * @private
   */
  private _setup_orbit_animation_user_override() {
    // Setup orbit controller to handle user interactions
    this.orbit_controller.setup_user_override()

    // Forward orbit events from controller to viewer
    this.orbit_controller.addEventListener('orbitstart', () => {
      this.dispatchEvent(new CustomEvent('orbitstart', { detail: {} }))
    })

    this.orbit_controller.addEventListener('orbitstop', () => {
      this.dispatchEvent(new CustomEvent('orbitstop', { detail: {} }))
    })

    // Emit camerachange on camera position/target change
    this.controls.addEventListener('change', () => {
      this.dispatchEvent(
        new CustomEvent('camerachange', {
          detail: {
            position: this.camera.position.clone(),
            target: this.controls.target.clone(),
          },
        })
      )
    })
  }

  /**
   * Perform a raycast from a mouse event to intersect scene objects.
   * @param event - Mouse event (click, mousemove, etc.)
   * @param objects - Optional array of objects to raycast against (defaults to all scene children)
   * @returns First intersection result, or null if no hit
   */
  public raycast_from_event(event: MouseEvent, objects?: THREE.Object3D[]): THREE.Intersection | null {
    return this.raycast_helper.raycast_from_event(event, objects, true)
  }

  /**
   * Enable the 3D cursor for visualizing raycast positions.
   * The cursor will update on mouse movement over the canvas.
   * @param objects - Optional array of objects to raycast against
   */
  public enable_3d_cursor(objects?: THREE.Object3D[]): void {
    if (!this.cursor_3d) {
      this.cursor_3d = new Cursor3D(this.scene)
    }
    this.cursor_3d.enable()

    // Setup mouse move handler
    this._cursor_3d_mouse_handler = (event: MouseEvent) => {
      const intersection = this.raycast_from_event(event, objects)
      this.cursor_3d?.update(intersection)
    }

    this.renderer.domElement.addEventListener('mousemove', this._cursor_3d_mouse_handler)
  }

  /**
   * Disable the 3D cursor.
   */
  public disable_3d_cursor(): void {
    if (this.cursor_3d) {
      this.cursor_3d.disable()
    }

    if (this._cursor_3d_mouse_handler) {
      this.renderer.domElement.removeEventListener('mousemove', this._cursor_3d_mouse_handler)
      this._cursor_3d_mouse_handler = undefined
    }
  }

  /**
   * Manually update the 3D cursor position from a mouse event.
   * Only works if cursor is enabled.
   * @param event - Mouse event
   * @param objects - Optional array of objects to raycast against
   */
  public update_3d_cursor(event: MouseEvent, objects?: THREE.Object3D[]): void {
    if (!this.cursor_3d?.enabled) return
    const intersection = this.raycast_from_event(event, objects)
    this.cursor_3d.update(intersection)
  }

  /**
   * Get the 3D cursor instance for direct access (e.g., to change color).
   * @returns Cursor3D instance or undefined if not created
   */
  public get_3d_cursor(): Cursor3D | undefined {
    return this.cursor_3d
  }

  public dispose(): void {
    this.orbit_controller.dispose()
    this.disable_3d_cursor()
    this.settings.removeEventListener('update', this.settings_update_handler)
    this.post_processing.dispose()
    if (this.cursor_3d) {
      this.cursor_3d.dispose()
      this.cursor_3d = undefined
    }
    window.removeEventListener('resize', this._resize_handler)
    // cancel main RAF by not requesting further frames; cannot easily cancel last requestAnimationFrame without id, so flag not needed
    // dispose mixers
    this.animation_mixers.clear()
    this.animation_callbacks.clear()
    // dispose renderer
    this.renderer.dispose()
    // remove canvas
    if (this.renderer.domElement && this.renderer.domElement.parentElement) {
      this.renderer.domElement.parentElement.removeChild(this.renderer.domElement)
    }
    // clear tracked materials
    this._resolution_materials.clear()
  }
}
