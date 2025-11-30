import * as THREE from 'three'
import type { AnnotationType } from './schema'
import type { AnnotationRenderer, Annotation3DRendererConfig } from './annotation_renderer'

/**
 * Renders 3D sprite-based annotations in the scene.
 * Creates canvas-based sprite labels positioned in 3D space.
 */
export class Annotation3DRenderer implements AnnotationRenderer {
  private group: THREE.Group
  private sprites: THREE.Sprite[] = []

  constructor(config: Annotation3DRendererConfig) {
    this.group = new THREE.Group()
    this.group.name = config.group_name ?? 'story-annotations'
    config.scene.add(this.group)
  }

  /**
   * Render a 3D annotation as a sprite label
   * @param annotation - The annotation to render
   */
  public render(annotation: AnnotationType): void {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')
    if (!context) return

    // Canvas setup
    canvas.width = 512
    canvas.height = 128

    // Draw text
    context.fillStyle = 'rgba(0, 0, 0, 0.7)'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.font = '32px Inter, -apple-system, BlinkMacSystemFont, Arial, sans-serif'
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

    this.group.add(sprite)
    this.sprites.push(sprite)
  }

  /**
   * Clear all rendered 3D annotations
   */
  public clear(): void {
    while (this.group.children.length > 0) {
      const child = this.group.children[0]
      this.group.remove(child)
      if ((child as THREE.Sprite).isSprite) {
        const sprite = child as THREE.Sprite
        sprite.material.dispose()
        if (sprite.material.map) {
          sprite.material.map.dispose()
        }
      }
    }
    this.sprites = []
  }

  /**
   * Dispose of resources and remove group from scene
   */
  public dispose(): void {
    this.clear()
    if (this.group.parent) {
      this.group.parent.remove(this.group)
    }
  }

  /**
   * Get the 3D group containing all sprites
   */
  public get_group(): THREE.Group {
    return this.group
  }
}
