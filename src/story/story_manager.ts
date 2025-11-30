import * as THREE from 'three'
import DOMPurify from 'dompurify'
import type { Glimmer } from '../glimmer'
import { StorySchema, StorySlideSchema, type StoryType, type StorySlideType, type AnnotationType } from './schema'
import { log } from '../utils/log'
import { GlimmerError, ERROR_CODES } from '../utils/error'

/**
 * StoryManager orchestrates state-based 3D scene transitions for narrative experiences.
 * Integrates with Glimmer's reactive Settings system to create slide-based presentations.
 * 
 * Events:
 * - 'slidechange': Fired when navigating to a new slide
 *   detail: { index: number, prev_index: number, slide: StorySlideType, total: number }
 */
export class StoryManager extends EventTarget {
  private glimmer: Glimmer
  private story: StoryType
  private current_index: number = 0
  private annotation_container: HTMLElement
  private annotation_3d_group: THREE.Group
  
  // Event trigger tracking
  private forward_triggers: Set<HTMLElement | string> = new Set()
  private backward_triggers: Set<HTMLElement | string> = new Set()
  private home_triggers: Set<HTMLElement | string> = new Set()
  private trigger_handlers: Map<HTMLElement | string, () => void> = new Map()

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
    
    // Create annotation containers
    this.annotation_container = this._create_annotation_container()
    this.annotation_3d_group = new THREE.Group()
    this.annotation_3d_group.name = 'story-annotations'
    this.glimmer.viewer.scene.add(this.annotation_3d_group)
    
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
    
    // Update Glimmer settings (triggers reactive updates in Environment, ModelManager, etc.)
    if (slide.settings) {
      this.glimmer.settings.update(slide.settings)
    }
    
    // Set camera position (instant cut for MVP)
    this._set_camera(slide.camera)
    
    // Update annotations
    this._render_annotations(slide.annotations || [])
    
    // Emit custom event for external listeners
    this.dispatchEvent(
      new CustomEvent('slidechange', {
        detail: {
          index: this.current_index,
          prev_index,
          slide,
          total: this.story.slides.length
        }
      })
    )
  }

  /**
   * Register a trigger for forward navigation
   * @param trigger DOM element or custom event name
   */
  public register_forward(trigger: HTMLElement | string): void {
    this.forward_triggers.add(trigger)
    const handler = () => this.next()
    this.trigger_handlers.set(trigger, handler)
    this._bind_trigger(trigger, handler)
    log.info('Registered forward trigger:', trigger)
  }

  /**
   * Register a trigger for backward navigation
   * @param trigger DOM element or custom event name
   */
  public register_backward(trigger: HTMLElement | string): void {
    this.backward_triggers.add(trigger)
    const handler = () => this.prev()
    this.trigger_handlers.set(trigger, handler)
    this._bind_trigger(trigger, handler)
    log.info('Registered backward trigger:', trigger)
  }

  /**
   * Register a trigger for home navigation
   * @param trigger DOM element or custom event name
   */
  public register_home(trigger: HTMLElement | string): void {
    this.home_triggers.add(trigger)
    const handler = () => this.home()
    this.trigger_handlers.set(trigger, handler)
    this._bind_trigger(trigger, handler)
    log.info('Registered home trigger:', trigger)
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
      description: this.story.description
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
        target: [target.x, target.y, target.z]
      }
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
   * Dispose and cleanup resources
   */
  public dispose(): void {
    log.info('Disposing StoryManager')
    
    // Stop orbit animation (if running)
    this.glimmer.viewer.stop_camera_orbit_animation()
    
    // Remove all event listeners
    for (const [trigger, handler] of this.trigger_handlers.entries()) {
      this._unbind_trigger(trigger, handler)
    }
    this.trigger_handlers.clear()
    this.forward_triggers.clear()
    this.backward_triggers.clear()
    this.home_triggers.clear()
    
    // Remove annotation containers
    this.annotation_container.remove()
    this.glimmer.viewer.scene.remove(this.annotation_3d_group)
    
    // Dispose 3D annotations
    this.annotation_3d_group.traverse((obj) => {
      if ((obj as THREE.Sprite).isSprite) {
        const sprite = obj as THREE.Sprite
        sprite.material.dispose()
        if (sprite.material.map) {
          sprite.material.map.dispose()
        }
      }
    })
  }

  /**
   * Set camera position and target
   */
  private _set_camera(camera: StorySlideType['camera']): void {
    this.glimmer.viewer.camera.position.set(...camera.position)
    this.glimmer.viewer.controls.target.set(...camera.target)
    this.glimmer.viewer.controls.update()
  }

  /**
   * Bind a trigger (DOM element click or custom window event)
   */
  private _bind_trigger(trigger: HTMLElement | string, handler: () => void): void {
    if (typeof trigger === 'string') {
      window.addEventListener(trigger, handler)
    } else {
      trigger.addEventListener('click', handler)
    }
  }

  /**
   * Unbind a trigger
   */
  private _unbind_trigger(trigger: HTMLElement | string, handler: () => void): void {
    if (typeof trigger === 'string') {
      window.removeEventListener(trigger, handler)
    } else {
      trigger.removeEventListener('click', handler)
    }
  }

  /**
   * Render annotations for the current slide
   */
  private _render_annotations(annotations: AnnotationType[]): void {
    // Clear existing annotations
    this.annotation_container.innerHTML = ''
    
    // Clear 3D annotations
    while (this.annotation_3d_group.children.length > 0) {
      const child = this.annotation_3d_group.children[0]
      this.annotation_3d_group.remove(child)
      if ((child as THREE.Sprite).isSprite) {
        const sprite = child as THREE.Sprite
        sprite.material.dispose()
        if (sprite.material.map) {
          sprite.material.map.dispose()
        }
      }
    }
    
    // Render new annotations
    annotations.forEach(annotation => {
      if (annotation.type === '2d') {
        this._create_2d_annotation(annotation)
      } else if (annotation.type === '3d') {
        this._create_3d_annotation(annotation)
      }
    })
  }

  /**
   * Create 2D HTML overlay annotation
   */
  private _create_2d_annotation(annotation: AnnotationType): void {
    const el = document.createElement('div')
    el.className = 'glimmer-annotation-2d'
    // Sanitize HTML content to prevent XSS attacks
    el.innerHTML = DOMPurify.sanitize(annotation.content)
    el.style.position = 'absolute'
    el.style.pointerEvents = 'auto'
    
    // Set position using first two elements of position array (x%, y%)
    el.style.left = `${annotation.position[0]}%`
    el.style.top = `${annotation.position[1]}%`
    el.style.transform = 'translate(-50%, -50%)' // Center on position
    
    // Apply custom styles
    if (annotation.style) {
      Object.assign(el.style, annotation.style)
    }
    
    this.annotation_container.appendChild(el)
  }

  /**
   * Create 3D sprite-based label
   */
  private _create_3d_annotation(annotation: AnnotationType): void {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')
    if (!context) return
    
    // Canvas setup
    canvas.width = 512
    canvas.height = 128
    
    // Draw text
    context.fillStyle = 'rgba(0, 0, 0, 0.7)'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.font = '32px Arial'
    context.fillStyle = 'white'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(annotation.content, canvas.width / 2, canvas.height / 2)
    
    // Create sprite
    const texture = new THREE.CanvasTexture(canvas)
    const material = new THREE.SpriteMaterial({ map: texture })
    const sprite = new THREE.Sprite(material)
    
    sprite.position.set(...annotation.position)
    sprite.scale.set(4, 1, 1) // Adjust scale as needed
    
    this.annotation_3d_group.add(sprite)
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
}
