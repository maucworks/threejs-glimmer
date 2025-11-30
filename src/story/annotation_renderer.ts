import * as THREE from 'three'
import type { AnnotationType } from './schema'

/**
 * Base interface for annotation renderers.
 * Implements the Strategy pattern for rendering different annotation types.
 */
export interface AnnotationRenderer {
  /**
   * Render an annotation
   * @param annotation - The annotation to render
   * @returns void
   */
  render(annotation: AnnotationType): void

  /**
   * Clear all rendered annotations
   */
  clear(): void

  /**
   * Dispose of resources
   */
  dispose(): void
}

/**
 * Configuration for 2D annotation renderer
 */
export interface Annotation2DRendererConfig {
  container: HTMLElement
}

/**
 * Configuration for 3D annotation renderer
 */
export interface Annotation3DRendererConfig {
  scene: THREE.Scene
  group_name?: string
}
