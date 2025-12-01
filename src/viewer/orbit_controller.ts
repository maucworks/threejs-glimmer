import * as THREE from 'three'
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls'

/**
 * Manages smooth camera orbit animation around a target point.
 *
 * Events:
 * - 'orbitstart': Fired when orbit animation starts
 *   detail: {}
 * - 'orbitstop': Fired when orbit animation stops
 *   detail: {}
 *
 * Usage:
 * ```typescript
 * const controller = new OrbitController(camera, controls, renderer, scene);
 * controller.start_animation(30, true); // 30s clockwise
 * controller.setup_user_override(); // Stop on user interaction
 * ```
 */
export class OrbitController extends EventTarget {
  private camera: THREE.PerspectiveCamera
  private controls: OrbitControls
  private renderer: THREE.WebGLRenderer
  private scene: THREE.Scene

  private _orbit_animation_id?: number
  private _orbit_restart_timeout_id?: number
  private _orbit_duration_seconds: number = 45
  private _orbit_clockwise: boolean = true
  private _auto_restart_enabled: boolean = true

  constructor(
    camera: THREE.PerspectiveCamera,
    controls: OrbitControls,
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene
  ) {
    super()
    this.camera = camera
    this.controls = controls
    this.renderer = renderer
    this.scene = scene
  }

  /**
   * Starts a smooth camera orbit animation around the controls target.
   * @param duration_seconds The duration (in seconds) for one full revolution.
   * @param clockwise Whether to orbit clockwise (true) or counterclockwise (false).
   * @param ease_in_seconds How long (in seconds) to ease-in at the start (default 1).
   */
  public start_animation(duration_seconds?: number, clockwise?: boolean, ease_in_seconds = 1): void {
    if (!duration_seconds) {
      duration_seconds = 30
    }
    this._orbit_duration_seconds = duration_seconds
    if (clockwise === undefined) {
      clockwise = true
    }
    this._orbit_clockwise = clockwise

    this.stop_animation()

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
  public stop_animation(): void {
    if (this._orbit_animation_id) {
      cancelAnimationFrame(this._orbit_animation_id)
      this._orbit_animation_id = undefined
    }
  }

  /**
   * Schedule the camera orbit animation to restart after a given timeout.
   * @param timeout_ms Timeout in milliseconds (default: 5000ms).
   */
  public schedule_restart(timeout_ms = 5000): void {
    if (!this._auto_restart_enabled) {
      return
    }
    if (this._orbit_restart_timeout_id) {
      clearTimeout(this._orbit_restart_timeout_id)
    }
    this._orbit_restart_timeout_id = window.setTimeout(() => {
      // Always restore the original speed/direction
      this.start_animation(this._orbit_duration_seconds, this._orbit_clockwise)
    }, timeout_ms)
  }

  /**
   * Enable or disable automatic orbit restart after user interaction
   * @param enabled Whether to enable auto-restart (default: true)
   */
  public set_auto_restart(enabled: boolean): void {
    this._auto_restart_enabled = enabled
    if (!enabled && this._orbit_restart_timeout_id) {
      clearTimeout(this._orbit_restart_timeout_id)
      this._orbit_restart_timeout_id = undefined
    }
  }

  /**
   * Handles user interactions with OrbitControls:
   * - Stops camera orbit animation while user is interacting.
   * - Schedules restart after user ends interaction.
   * - Emits orbitstart/orbitstop events
   */
  public setup_user_override(): void {
    this.controls.addEventListener('start', () => {
      this.stop_animation()
      if (this._orbit_restart_timeout_id) {
        clearTimeout(this._orbit_restart_timeout_id)
        this._orbit_restart_timeout_id = undefined
      }
      // Emit orbitstart event when user starts interacting
      this.dispatchEvent(new CustomEvent('orbitstart', { detail: {} }))
    })

    this.controls.addEventListener('end', () => {
      if (this._auto_restart_enabled) {
        this.schedule_restart()
      }
      // Emit orbitstop event when user stops interacting
      this.dispatchEvent(new CustomEvent('orbitstop', { detail: {} }))
    })
  }

  /**
   * Clean up resources.
   */
  public dispose(): void {
    this.stop_animation()
    if (this._orbit_restart_timeout_id) {
      clearTimeout(this._orbit_restart_timeout_id)
      this._orbit_restart_timeout_id = undefined
    }
  }
}
