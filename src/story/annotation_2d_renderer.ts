import DOMPurify from 'dompurify'
import type { AnnotationType } from './schema'
import type { AnnotationRenderer, Annotation2DRendererConfig } from './annotation_renderer'

/**
 * Renders 2D HTML overlay annotations.
 * Creates positioned div elements with sanitized HTML content.
 */
export class Annotation2DRenderer implements AnnotationRenderer {
  private container: HTMLElement
  private elements: HTMLElement[] = []

  constructor(config: Annotation2DRendererConfig) {
    this.container = config.container
  }

  /**
   * Render a 2D annotation as an HTML overlay
   * @param annotation - The annotation to render
   */
  public render(annotation: AnnotationType): void {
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

    this.container.appendChild(el)
    this.elements.push(el)
  }

  /**
   * Clear all rendered 2D annotations
   */
  public clear(): void {
    this.container.innerHTML = ''
    this.elements = []
  }

  /**
   * Dispose of resources (same as clear for 2D)
   */
  public dispose(): void {
    this.clear()
  }
}
