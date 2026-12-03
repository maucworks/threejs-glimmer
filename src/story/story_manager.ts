import type { Glimmer } from '../glimmer'
import {
  StorySchema,
  StorySlideSchema,
  type StoryType,
  type StorySlideType,
  type AnnotationType,
  type TransitionType,
} from './schema'
import { start_tween, type TweenHandle } from './tween'
import { log } from '../utils/log'
import { GlimmerError, ERROR_CODES } from '../utils/error'
import { Annotation2DRenderer } from './annotation_2d_renderer'
import { Annotation3DRenderer } from './annotation_3d_renderer'
import { TriggerManager } from './trigger_manager'
import { SlideTransitionManager } from './slide_transition_manager'
import { SectionBoxManager } from '../gizmos/section_box_manager'

/**
 * StoryManager orchestrates state-based 3D scene transitions for narrative experiences.
 * Integrates with Glimmer's reactive Settings system to create slide-based presentations.
 *
 * Events:
 * - 'slidechange': Fired when navigating to a new slide
 *   detail: { index: number, prev_index: number, slide: StorySlideType, total: number }
 * - 'storychange': Fired when story structure changes (add/delete/reorder slides)
 *   detail: { action: 'add'|'update'|'delete'|'reorder', slides: StorySlideType[], affected_index?: number }
 */
export class StoryManager extends EventTarget {
  private glimmer: Glimmer
  private story: StoryType
  private current_index: number = 0
  private annotation_container: HTMLElement
  private annotation_2d_renderer: Annotation2DRenderer
  private annotation_3d_renderer: Annotation3DRenderer
  private trigger_manager: TriggerManager
  private transition_manager: SlideTransitionManager
  private section_box_manager: SectionBoxManager
  private sun_tween: TweenHandle | null = null

  /**
   * Create a new StoryManager instance
   * @param glimmer The Glimmer instance to control
   * @param story Story object or JSON string
   */
  constructor(glimmer: Glimmer, story: StoryType | string) {
    super() // EventTarget

    this.glimmer = glimmer

    // Parse and validate story
    if (typeof story === 'string') {
      try {
        const parsed = JSON.parse(story)
        this.story = StorySchema.parse(parsed)
      } catch (error) {
        log.error('Failed to parse story JSON:', error)
        throw new GlimmerError(
          `Invalid story JSON: ${error instanceof Error ? error.message : error}`,
          'StoryManager',
          ERROR_CODES.INVALID_STORY_JSON,
          { error }
        )
      }
    } else {
      this.story = StorySchema.parse(story)
    }

    log.info('StoryManager initialized with story:', this.story.title)

    // Stop auto-orbit animation (StoryManager controls camera)
    this.glimmer.viewer.stop_camera_orbit_animation()

    // Create annotation containers and renderers
    this.annotation_container = this._create_annotation_container()
    this.annotation_2d_renderer = new Annotation2DRenderer({ container: this.annotation_container })
    this.annotation_3d_renderer = new Annotation3DRenderer({
      scene: this.glimmer.viewer.scene,
      group_name: 'story-annotations',
    })

    // Create trigger manager
    this.trigger_manager = new TriggerManager()

    // Create transition manager
    this.transition_manager = new SlideTransitionManager(this.glimmer.viewer.camera, this.glimmer.viewer.controls)

    // Create section box manager
    this.section_box_manager = new SectionBoxManager(this.glimmer.viewer)

    // Navigate to first slide
    this.goto(0)
  }

  /**
   * Navigate to the next slide
   */
  public next(): void {
    if (this.current_index < this.story.slides.length - 1) {
      this.goto(this.current_index + 1)
    } else {
      log.info('Already at last slide')
    }
  }

  /**
   * Navigate to the previous slide
   */
  public prev(): void {
    if (this.current_index > 0) {
      this.goto(this.current_index - 1)
    } else {
      log.info('Already at first slide')
    }
  }

  /**
   * Navigate to the first slide (home)
   */
  public home(): void {
    this.goto(0)
  }

  /**
   * Navigate to a specific slide by index
   * @param index The slide index (0-based)
   */
  public goto(index: number): void {
    if (index < 0 || index >= this.story.slides.length) {
      log.error(`Invalid slide index: ${index}. Valid range: 0-${this.story.slides.length - 1}`)
      return
    }

    const slide = this.story.slides[index]
    const prev_index = this.current_index
    this.current_index = index

    log.info(`Navigating to slide ${index}: ${slide.title || slide.id}`)

    // Capture the current solar time BEFORE applying slide settings,
    // so the sun can tween from here to the slide's datetime.
    const sun_from = this.glimmer.settings.get('environment').sun?.solar?.datetime

    // Update Glimmer settings (triggers reactive updates in Environment, ModelManager, etc.)
    if (slide.settings) {
      this.glimmer.settings.update(slide.settings)
    }

    // Transition to slide (camera + annotations), animated when configured
    const transition = slide.transition ?? this.story.transition
    this.transition_manager.transition_to_slide(slide, transition)
    this._tween_sun_to_slide(slide, transition, sun_from)

    // Handle section box
    this._apply_section_box(slide)

    // Update annotations
    this._render_annotations(slide.annotations || [])

    // Emit custom event for external listeners
    this.dispatchEvent(
      new CustomEvent('slidechange', {
        detail: {
          index: this.current_index,
          prev_index,
          slide,
          total: this.story.slides.length,
        },
      })
    )
  }

  /**
   * Register a trigger for forward navigation
   * @param trigger DOM element or custom event name
   */
  public register_forward(trigger: HTMLElement | string): void {
    this.trigger_manager.register('forward', trigger, () => this.next())
  }

  /**
   * Register a trigger for backward navigation
   * @param trigger DOM element or custom event name
   */
  public register_backward(trigger: HTMLElement | string): void {
    this.trigger_manager.register('backward', trigger, () => this.prev())
  }

  /**
   * Register a trigger for home navigation
   * @param trigger DOM element or custom event name
   */
  public register_home(trigger: HTMLElement | string): void {
    this.trigger_manager.register('home', trigger, () => this.home())
  }

  /**
   * Register keyboard shortcuts for navigation. Defaults to arrow keys.
   * @param shortcuts - Key lists per direction (matched against event.key)
   */
  public register_keyboard(shortcuts: { forward?: string[]; backward?: string[]; home?: string[] } = {}): void {
    const { forward = ['ArrowRight'], backward = ['ArrowLeft'], home = ['Home'] } = shortcuts
    for (const key of forward) this.trigger_manager.register_key(key, () => this.next())
    for (const key of backward) this.trigger_manager.register_key(key, () => this.prev())
    for (const key of home) this.trigger_manager.register_key(key, () => this.home())
  }

  /**
   * Get the current slide index
   */
  public get current_slide_index(): number {
    return this.current_index
  }

  /**
   * Get the current slide
   */
  public get current_slide(): StorySlideType {
    return this.story.slides[this.current_index]
  }

  /**
   * Get the total number of slides
   */
  public get total_slides(): number {
    return this.story.slides.length
  }

  /**
   * Get the story metadata
   */
  public get story_info(): Pick<StoryType, 'version' | 'title' | 'description'> {
    return {
      version: this.story.version,
      title: this.story.title,
      description: this.story.description,
    }
  }

  /**
   * Capture the current viewer state as a new slide
   * @param id Unique identifier for the slide
   * @param title Optional title
   * @returns A new StorySlide object
   */
  public capture_current_state(id: string, title?: string): StorySlideType {
    const camera = this.glimmer.viewer.camera
    const target = this.glimmer.viewer.controls.target

    const slide: StorySlideType = {
      id,
      title,
      settings: JSON.parse(this.glimmer.settings.export()),
      camera: {
        position: [camera.position.x, camera.position.y, camera.position.z],
        target: [target.x, target.y, target.z],
      },
      section_box_enabled: false,
    }

    // Include section box if active
    const bounds = this.section_box_manager.get_bounds()
    if (bounds) {
      slide.section_box = bounds
      slide.section_box_enabled = true
    }

    // Validate the slide
    return StorySlideSchema.parse(slide)
  }

  /**
   * Export the story as JSON
   */
  public export_story(): string {
    return JSON.stringify(this.story, null, 2)
  }

  /**
   * Add a new slide to the story
   * @param slide The slide to add (or use captured state)
   * @param index Optional index to insert at (default: append to end)
   * @returns The index where the slide was added
   */
  public add_slide(slide: StorySlideType, index?: number): number {
    // Validate slide
    const validated_slide = StorySlideSchema.parse(slide)

    // Determine insertion index
    const insert_index =
      index !== undefined ? Math.max(0, Math.min(index, this.story.slides.length)) : this.story.slides.length

    // Insert slide
    this.story.slides.splice(insert_index, 0, validated_slide)

    log.info(`Added slide "${validated_slide.id}" at index ${insert_index}`)

    // Emit storychange event
    this._emit_story_change('add', insert_index)

    return insert_index
  }

  /**
   * Update an existing slide
   * @param index The index of the slide to update
   * @param updates Partial slide data to merge
   */
  public update_slide(index: number, updates: Partial<StorySlideType>): void {
    if (index < 0 || index >= this.story.slides.length) {
      throw new GlimmerError(
        `Invalid slide index: ${index}. Valid range: 0-${this.story.slides.length - 1}`,
        'StoryManager',
        ERROR_CODES.INVALID_STORY_JSON
      )
    }

    // Merge updates with existing slide
    const updated_slide = { ...this.story.slides[index], ...updates }

    // Validate merged slide
    const validated_slide = StorySlideSchema.parse(updated_slide)

    // Update slide
    this.story.slides[index] = validated_slide

    log.info(`Updated slide at index ${index}: "${validated_slide.id}"`)

    // Emit storychange event
    this._emit_story_change('update', index)

    // If we updated the current slide, re-render it
    if (index === this.current_index) {
      this.goto(index)
    }
  }

  /**
   * Delete a slide from the story
   * @param index The index of the slide to delete
   */
  public delete_slide(index: number): void {
    if (this.story.slides.length <= 1) {
      throw new GlimmerError(
        'Cannot delete the last slide. Story must have at least one slide.',
        'StoryManager',
        ERROR_CODES.INVALID_STORY_JSON
      )
    }

    if (index < 0 || index >= this.story.slides.length) {
      throw new GlimmerError(
        `Invalid slide index: ${index}. Valid range: 0-${this.story.slides.length - 1}`,
        'StoryManager',
        ERROR_CODES.INVALID_STORY_JSON
      )
    }

    const deleted_slide = this.story.slides[index]
    this.story.slides.splice(index, 1)

    log.info(`Deleted slide at index ${index}: "${deleted_slide.id}"`)

    // Adjust current index if needed
    if (this.current_index >= this.story.slides.length) {
      this.current_index = this.story.slides.length - 1
    }

    // Emit storychange event
    this._emit_story_change('delete', index)

    // Navigate to adjusted current slide
    this.goto(this.current_index)
  }

  /**
   * Reorder slides by moving a slide from one position to another
   * @param from_index Source index
   * @param to_index Destination index
   */
  public reorder_slides(from_index: number, to_index: number): void {
    if (from_index < 0 || from_index >= this.story.slides.length) {
      throw new GlimmerError(
        `Invalid from_index: ${from_index}. Valid range: 0-${this.story.slides.length - 1}`,
        'StoryManager',
        ERROR_CODES.INVALID_STORY_JSON
      )
    }

    if (to_index < 0 || to_index >= this.story.slides.length) {
      throw new GlimmerError(
        `Invalid to_index: ${to_index}. Valid range: 0-${this.story.slides.length - 1}`,
        'StoryManager',
        ERROR_CODES.INVALID_STORY_JSON
      )
    }

    if (from_index === to_index) {
      return // No-op
    }

    // Remove slide from original position
    const [slide] = this.story.slides.splice(from_index, 1)

    // Insert at new position
    this.story.slides.splice(to_index, 0, slide)

    log.info(`Reordered slide "${slide.id}" from index ${from_index} to ${to_index}`)

    // Adjust current index if needed
    if (this.current_index === from_index) {
      this.current_index = to_index
    } else if (from_index < this.current_index && to_index >= this.current_index) {
      this.current_index--
    } else if (from_index > this.current_index && to_index <= this.current_index) {
      this.current_index++
    }

    // Emit storychange event
    this._emit_story_change('reorder', from_index)
  }

  /**
   * Replace the entire story with new data
   * @param story New story object or JSON string
   */
  public replace_story(story: StoryType | string): void {
    // Parse and validate story
    if (typeof story === 'string') {
      try {
        const parsed = JSON.parse(story)
        this.story = StorySchema.parse(parsed)
      } catch (error) {
        throw new GlimmerError(
          `Invalid story JSON: ${error instanceof Error ? error.message : error}`,
          'StoryManager',
          ERROR_CODES.INVALID_STORY_JSON,
          { error }
        )
      }
    } else {
      this.story = StorySchema.parse(story)
    }

    log.info('Story replaced:', this.story.title)

    // Reset to first slide
    this.current_index = 0
    this.goto(0)

    // Emit storychange event
    this._emit_story_change('replace', 0)
  }

  /**
   * Add an anchor to an annotation in the current slide
   * @param annotation_index - Index of annotation in current slide
   * @param model_url - URL of the model to anchor to
   * @param local_position - Position in model's local coordinate space
   */
  public add_annotation_anchor(
    annotation_index: number,
    model_url: string,
    local_position: [number, number, number]
  ): void {
    const slide = this.story.slides[this.current_index]
    if (!slide.annotations || annotation_index >= slide.annotations.length) {
      throw new GlimmerError(
        `Annotation index ${annotation_index} out of range`,
        'StoryManager.add_annotation_anchor',
        ERROR_CODES.INVALID_SLIDE_INDEX
      )
    }

    slide.annotations[annotation_index].anchor = {
      model_url,
      local_position,
    }

    // Re-render annotations
    this._render_annotations(slide.annotations)

    // Emit story change event
    this._emit_story_change('update', this.current_index)
  }

  /**
   * Remove anchor from an annotation in the current slide
   * @param annotation_index - Index of annotation in current slide
   */
  public remove_annotation_anchor(annotation_index: number): void {
    const slide = this.story.slides[this.current_index]
    if (!slide.annotations || annotation_index >= slide.annotations.length) {
      throw new GlimmerError(
        `Annotation index ${annotation_index} out of range`,
        'StoryManager.remove_annotation_anchor',
        ERROR_CODES.INVALID_SLIDE_INDEX
      )
    }

    delete slide.annotations[annotation_index].anchor

    // Re-render annotations
    this._render_annotations(slide.annotations)

    // Emit story change event
    this._emit_story_change('update', this.current_index)
  }

  /**
   * Get all anchored annotations in the current slide
   * @returns Array of anchored annotations with their indices
   */
  public get_anchored_annotations(): Array<{ index: number; annotation: AnnotationType }> {
    const slide = this.story.slides[this.current_index]
    if (!slide.annotations) return []

    return slide.annotations
      .map((annotation, index) => ({ index, annotation }))
      .filter((item) => item.annotation.anchor !== undefined)
  }

  /**
   * Enters section box edit mode for the current slide
   * Allows interactive adjustment of section box bounds
   */
  public enter_section_box_edit_mode(): void {
    const models = Array.from(this.glimmer.model_manager.models.values())
    const model = models[0]

    if (!model) {
      throw new GlimmerError(
        'No model loaded. Cannot enter section box edit mode.',
        'StoryManager.enter_section_box_edit_mode',
        ERROR_CODES.MODEL_NOT_FOUND
      )
    }

    // Delegate to section box manager
    this.section_box_manager.create_for_model(model)
  }

  /**
   * Exits section box edit mode and saves bounds to current slide
   */
  public exit_section_box_edit_mode(): void {
    // Finalize editing and get bounds
    const bounds = this.section_box_manager.finalize()

    if (!bounds) {
      log.warn('Section box edit mode not active')
      return
    }

    // Save section box to current slide
    const slide = this.story.slides[this.current_index]
    slide.section_box = bounds
    slide.section_box_enabled = true

    // Emit story change event
    this._emit_story_change('update', this.current_index)

    // Apply the section box to the current slide
    this._apply_section_box(slide)

    log.info('Exited section box edit mode and saved to slide')
  }

  /**
   * Clears section box from current slide
   */
  public clear_section_box(): void {
    const slide = this.story.slides[this.current_index]
    delete slide.section_box
    slide.section_box_enabled = false

    // Delegate to section box manager
    this.section_box_manager.clear_result()

    // Emit story change event
    this._emit_story_change('update', this.current_index)

    log.info('Cleared section box from current slide')
  }

  /**
   * Dispose and cleanup resources
   */
  public dispose(): void {
    log.info('Disposing StoryManager')

    // Stop orbit animation (if running)
    this.glimmer.viewer.stop_camera_orbit_animation()

    // Cancel in-flight animations
    this.sun_tween?.cancel()
    this.sun_tween = null
    this.transition_manager.cancel_transition()

    // Dispose trigger manager
    this.trigger_manager.dispose()

    // Remove annotation containers
    this.annotation_container.remove()
    this.annotation_2d_renderer.dispose()
    this.annotation_3d_renderer.dispose()

    // Dispose section box manager
    this.section_box_manager.dispose()
  }

  /**
   * Tween the solar time toward the slide's datetime over the transition
   * duration, so the sun travels with the camera. Only runs when both the
   * current and the target slide carry a valid solar datetime.
   */
  private _tween_sun_to_slide(
    slide: StorySlideType,
    transition: TransitionType | undefined,
    from_iso: string | undefined
  ): void {
    this.sun_tween?.cancel()
    this.sun_tween = null

    const duration = Math.max(0, transition?.duration ?? 0)
    if (duration <= 0) return

    const target_dt = slide.settings.environment?.sun?.solar?.datetime
    if (!from_iso || !target_dt) return

    const from_ms = Date.parse(from_iso)
    const to_ms = Date.parse(target_dt)
    if (Number.isNaN(from_ms) || Number.isNaN(to_ms) || from_ms === to_ms) return

    // Base config comes from the just-applied slide settings; only the
    // datetime travels from the previous slide's value to the target.
    const environment = this.glimmer.settings.get('environment')
    const sun_now = environment.sun
    if (!sun_now?.solar) return
    const solar_now = sun_now.solar
    const env_type = environment.type

    this.sun_tween = start_tween({
      duration_ms: duration,
      easing: transition?.easing,
      on_update: (eased) => {
        const iso = new Date(from_ms + (to_ms - from_ms) * eased).toISOString()
        this.glimmer.settings.update({
          environment: {
            type: env_type,
            transparent: environment.transparent,
            sun: { ...sun_now, solar: { ...solar_now, datetime: iso } },
          },
        })
      },
      on_done: () => {
        this.sun_tween = null
      },
    })
  }

  /**
   * Applies section box to the current slide
   */
  private _apply_section_box(slide: StorySlideType): void {
    // Clear any existing section result
    this.section_box_manager.clear_result()

    // Check if section box is enabled for this slide
    if (!slide.section_box_enabled || !slide.section_box) {
      return
    }

    const models = Array.from(this.glimmer.model_manager.models.values())
    const model = models[0]

    if (!model) {
      log.warn('No model loaded for section box')
      return
    }

    // Apply section box to model via manager
    try {
      this.section_box_manager.apply_to_model(model, slide.section_box)
      log.info('Applied section box to model')
    } catch (error) {
      log.error('Failed to apply section box:', error)
    }
  }

  /**
   * Render annotations for the current slide
   */
  private _render_annotations(annotations: AnnotationType[]): void {
    // Clear existing annotations
    this.annotation_2d_renderer.clear()
    this.annotation_3d_renderer.clear()

    // Render new annotations using appropriate renderer
    annotations.forEach((annotation) => {
      if (annotation.type === '2d') {
        this.annotation_2d_renderer.render(annotation)
      } else if (annotation.type === '3d') {
        this.annotation_3d_renderer.render(annotation)
      }
    })
  }

  /**
   * Create the 2D annotation overlay container
   */
  private _create_annotation_container(): HTMLElement {
    const container = document.createElement('div')
    container.className = 'glimmer-annotations'
    container.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: 1000;
    `

    // Append to viewer's parent container
    const parent = this.glimmer.viewer.renderer.domElement.parentElement
    if (parent) {
      parent.style.position = 'relative' // Ensure parent is positioned
      parent.appendChild(container)
    }

    return container
  }

  /**
   * Emit a storychange event
   */
  private _emit_story_change(
    action: 'add' | 'update' | 'delete' | 'reorder' | 'replace',
    affected_index?: number
  ): void {
    this.dispatchEvent(
      new CustomEvent('storychange', {
        detail: {
          action,
          slides: this.story.slides,
          affected_index,
          total: this.story.slides.length,
        },
      })
    )
  }
}
