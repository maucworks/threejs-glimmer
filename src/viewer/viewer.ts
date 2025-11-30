import * as THREE from 'three'

import type { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls'

import { Settings } from '../settings'
import { Cursor3D } from '../utils/cursor_3d'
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
export class Viewer extends EventTarget {
  public settings: Settings
  public scene: THREE.Scene
  public camera: THREE.PerspectiveCamera
  public renderer: THREE.WebGLRenderer
  public controls: OrbitControls

  private container: HTMLElement
  // private pmremGenerator: THREE.PMREMGenerator;
  private _orbit_animation_id?: number
  private _orbit_restart_timeout_id?: number
  private _orbit_duration_seconds: number = 45 // Default: 5 seconds per revolution
  private _orbit_clockwise: boolean = true
  private _resize_handler = () => this.onWindowResize()
  // animation mixers for loaded models
  private clock = new THREE.Clock()
  private animation_callbacks: Set<AnimationCallback> = new Set()
  private animation_mixers: Set<THREE.AnimationMixer> = new Set()
  private raycaster: THREE.Raycaster = new THREE.Raycaster()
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
    // Setup camera orbit animation user interaction
    this._setup_orbit_animation_user_override()
    // Handle window resizing
    window.addEventListener('resize', this._resize_handler)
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
   * Handle resizing of the renderer and camera when the window or container changes size.
   */
  private onWindowResize() {
    const w = this.container.clientWidth
    const h = this.container.clientHeight
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(w, h)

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
    this.renderer.render(this.scene, this.camera)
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
    this.renderer.render(this.scene, this.camera)
  }
  /**
   * Starts a smooth camera orbit animation around the controls target.
   * @param duration_seconds The duration (in seconds) for one full revolution.
   * @param clockwise Whether to orbit clockwise (true) or counterclockwise (false).
   * @param ease_in_seconds How long (in seconds) to ease-in at the start (default 1).
   */
  public start_camera_orbit_animation(duration_seconds?: number, clockwise?: boolean, ease_in_seconds = 1) {
    if (!duration_seconds) {
      duration_seconds = 30
    }
    this._orbit_duration_seconds = duration_seconds
    if (clockwise === undefined) {
      clockwise = true
    }
    this._orbit_clockwise = clockwise

    this.stop_camera_orbit_animation()

    const duration = duration_seconds ?? this._orbit_duration_seconds
    const direction = clockwise ?? this._orbit_clockwise

    const start_pos = this.camera.position.clone()
    const target = this.controls.target.clone()

    // Project lookat to camera height (horizontal plane)
    const horizontal_target = target.clone()
    horizontal_target.y = start_pos.y

    const radius = start_pos.distanceTo(horizontal_target)

    const TWO_PI = Math.PI * 2
    const start_time = performance.now()

    // Find start angle in XZ plane
    const dx = start_pos.x - horizontal_target.x
    const dz = start_pos.z - horizontal_target.z
    const start_angle = Math.atan2(dz, dx)

    // Easing function: easeInSine for smooth start
    const ease_in = (t: number) => 1 - Math.cos((t * Math.PI) / 2)

    const animate = (now: number) => {
      const elapsed = (now - start_time) / 1000
      let orbit_progress = 0

      if (elapsed < ease_in_seconds) {
        // Ease-in phase: progress is eased from 0 to ease_in_seconds
        orbit_progress = ease_in(elapsed / ease_in_seconds) * ease_in_seconds
      } else {
        // After ease-in: linear progress at full speed
        orbit_progress = elapsed - ease_in_seconds + ease_in(1) * ease_in_seconds
      }

      // Map orbit_progress to [0, duration]
      const t = (orbit_progress % duration) / duration
      const angle = start_angle + (direction ? -1 : 1) * t * TWO_PI

      const x = horizontal_target.x + Math.cos(angle) * radius
      const z = horizontal_target.z + Math.sin(angle) * radius
      const new_pos = new THREE.Vector3(x, start_pos.y, z)

      this.camera.position.copy(new_pos)
      this.camera.lookAt(target)
      this.controls.target.copy(target)
      this.renderer.render(this.scene, this.camera)

      this._orbit_animation_id = requestAnimationFrame(animate)
    }

    this._orbit_animation_id = requestAnimationFrame(animate)
  }

  /**
   * Stops any ongoing camera orbit animation.
   */
  public stop_camera_orbit_animation() {
    if (this._orbit_animation_id) {
      cancelAnimationFrame(this._orbit_animation_id)
      this._orbit_animation_id = undefined
    }
  }

  /**
   * Schedule the camera orbit animation to restart after a given timeout.
   * @param timeout_ms Timeout in milliseconds (default: 5000ms).
   */
  public schedule_camera_orbit_restart(timeout_ms = 5000) {
    if (this._orbit_restart_timeout_id) {
      clearTimeout(this._orbit_restart_timeout_id)
    }
    this._orbit_restart_timeout_id = window.setTimeout(() => {
      // Always restore the original speed/direction
      this.start_camera_orbit_animation(this._orbit_duration_seconds, this._orbit_clockwise)
    }, timeout_ms)
  }

  /**
   * Handles user interactions with OrbitControls:
   * - Stops camera orbit animation while user is interacting.
   * - Schedules restart after user ends interaction.
   * @private
   */
  private _setup_orbit_animation_user_override() {
    this.controls.addEventListener('start', () => {
      this.stop_camera_orbit_animation()
      if (this._orbit_restart_timeout_id) {
        clearTimeout(this._orbit_restart_timeout_id)
        this._orbit_restart_timeout_id = undefined
      }

      // Emit orbitstart event
      this.dispatchEvent(new CustomEvent('orbitstart', { detail: {} }))
    })

    this.controls.addEventListener('end', () => {
      this.schedule_camera_orbit_restart()

      // Emit orbitstop event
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
    const rect = this.renderer.domElement.getBoundingClientRect()
    const mouse = new THREE.Vector2()
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1

    this.raycaster.setFromCamera(mouse, this.camera)
    const targets = objects ?? this.scene.children
    const intersections = this.raycaster.intersectObjects(targets, true)

    // Filter out non-mesh objects (like helpers, lights, etc.)
    const valid_intersections = intersections.filter((i) => (i.object as THREE.Mesh).isMesh)

    return valid_intersections.length > 0 ? valid_intersections[0] : null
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
    this.stop_camera_orbit_animation()
    this.disable_3d_cursor()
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
