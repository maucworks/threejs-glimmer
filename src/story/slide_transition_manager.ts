import type { Camera, Vector3 } from 'three'
import type { StorySlideType } from './schema'

/**
 * SlideTransitionManager
 *
 * Manages slide transitions for StoryManager, handling camera movements
 * and coordinating the overall transition process.
 *
 * Current implementation: Instant camera cuts (MVP)
 * Future enhancement: Smooth animated transitions with duration/easing
 */
export class SlideTransitionManager extends EventTarget {
  private camera: Camera
  private controls: { target: Vector3; update: () => void }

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

  /**
   * Transition to a new slide
   * Currently performs instant camera cut; future versions will support smooth animations
   * @param slide The target slide to transition to
   */
  public transition_to_slide(slide: StorySlideType): void {
    // Emit transition start event
    this.dispatchEvent(
      new CustomEvent('transitionstart', {
        detail: { slide },
      })
    )

    // Perform instant camera cut (MVP implementation)
    this.set_camera(slide.camera)

    // Emit transition end event
    // Note: For instant transitions, start/end fire immediately
    // Future: For animated transitions, end fires after animation completes
    this.dispatchEvent(
      new CustomEvent('transitionend', {
        detail: { slide },
      })
    )
  }
}
