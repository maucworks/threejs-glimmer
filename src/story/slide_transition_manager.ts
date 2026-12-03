import type { Camera, Vector3 } from 'three'
import type { StorySlideType, TransitionType } from './schema'
import { start_tween, type TweenHandle } from './tween'

/**
 * SlideTransitionManager
 *
 * Manages slide transitions for StoryManager, handling camera movements
 * and coordinating the overall transition process.
 *
 * Duration 0 (or no transition config) performs an instant camera cut;
 * positive durations animate position and target with easing. A new
 * transition always cancels the running one, so rapid navigation never
 * leaves stale animation loops behind.
 */
export class SlideTransitionManager extends EventTarget {
  private camera: Camera
  private controls: { target: Vector3; update: () => void }
  private active_tween: TweenHandle | null = null

  constructor(camera: Camera, controls: { target: Vector3; update: () => void }) {
    super()
    this.camera = camera
    this.controls = controls
  }

  /**
   * Set camera position and target from slide configuration
   * @param camera_config Camera position and target from slide
   */
  public set_camera(camera_config: StorySlideType['camera']): void {
    this.camera.position.set(...camera_config.position)
    this.controls.target.set(...camera_config.target)
    this.controls.update()
  }

  /** Whether a camera animation is currently running. */
  public get is_transitioning(): boolean {
    return this.active_tween !== null
  }

  /** Abort the running camera animation, if any. */
  public cancel_transition(): void {
    this.active_tween?.cancel()
    this.active_tween = null
  }

  /**
   * Transition to a new slide. Instant cut when duration is 0 or no
   * transition is configured; animated otherwise. Emits `transitionstart`
   * immediately and `transitionend` with `{ slide, cancelled }` on arrival.
   * @param slide The target slide to transition to
   * @param transition Optional duration/easing (slide config wins elsewhere)
   */
  public transition_to_slide(slide: StorySlideType, transition?: TransitionType): void {
    this.cancel_transition()

    // Emit transition start event
    this.dispatchEvent(
      new CustomEvent('transitionstart', {
        detail: { slide },
      })
    )

    const duration = Math.max(0, transition?.duration ?? 0)
    if (duration <= 0) {
      this.set_camera(slide.camera)
      this.dispatchEvent(
        new CustomEvent('transitionend', {
          detail: { slide, cancelled: false },
        })
      )
      return
    }

    const from_position = this.camera.position.toArray()
    const from_target = this.controls.target.toArray()
    const to_position = slide.camera.position
    const to_target = slide.camera.target

    this.active_tween = start_tween({
      duration_ms: duration,
      easing: transition?.easing,
      on_update: (eased) => {
        this.camera.position.set(
          from_position[0]! + (to_position[0] - from_position[0]!) * eased,
          from_position[1]! + (to_position[1] - from_position[1]!) * eased,
          from_position[2]! + (to_position[2] - from_position[2]!) * eased
        )
        this.controls.target.set(
          from_target[0]! + (to_target[0] - from_target[0]!) * eased,
          from_target[1]! + (to_target[1] - from_target[1]!) * eased,
          from_target[2]! + (to_target[2] - from_target[2]!) * eased
        )
        this.controls.update()
      },
      on_done: (cancelled) => {
        this.active_tween = null
        this.dispatchEvent(
          new CustomEvent('transitionend', {
            detail: { slide, cancelled },
          })
        )
      },
    })
  }
}
