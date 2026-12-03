import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { SSAOPass } from 'three/examples/jsm/postprocessing/SSAOPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import type { Pass } from 'three/examples/jsm/postprocessing/Pass.js'
import type { PostProcessingType } from '../settings/schema'

/**
 * Optional post-processing chain (currently: SSAO for contact grounding).
 *
 * Strictly opt-in: without `postprocessing.ssao.enabled` no composer exists
 * and rendering behaves exactly as before. OutputPass preserves the
 * viewer's tone mapping (ACES) and sRGB output.
 */
export class PostProcessing {
  private renderer: THREE.WebGLRenderer
  private scene: THREE.Scene
  private camera: THREE.Camera
  private composer: EffectComposer | null = null
  private ssao_pass: SSAOPass | null = null

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.renderer = renderer
    this.scene = scene
    this.camera = camera
  }

  public is_active(): boolean {
    return this.composer !== null
  }

  public update(config: PostProcessingType | undefined, width: number, height: number): void {
    const ssao = config?.ssao
    if (!ssao?.enabled) {
      this.teardown()
      return
    }
    if (!this.composer) {
      this.composer = new EffectComposer(this.renderer)
      this.composer.addPass(new RenderPass(this.scene, this.camera))
      this.ssao_pass = new SSAOPass(this.scene, this.camera, width, height)
      this.composer.addPass(this.ssao_pass)
      this.composer.addPass(new OutputPass())
    }
    if (this.ssao_pass) {
      this.ssao_pass.kernelRadius = ssao.kernel_radius
      this.ssao_pass.minDistance = ssao.min_distance
      this.ssao_pass.maxDistance = ssao.max_distance
    }
    this.set_size(width, height)
  }

  public set_size(width: number, height: number): void {
    if (!this.composer) return
    this.composer.setPixelRatio(this.renderer.getPixelRatio())
    this.composer.setSize(width, height)
  }

  public render(): void {
    this.composer?.render()
  }

  public dispose(): void {
    this.teardown()
  }

  private teardown(): void {
    if (this.composer) {
      for (const pass of [...this.composer.passes] as Pass[]) {
        this.composer.removePass(pass)
        pass.dispose?.()
      }
      this.composer.dispose()
      this.composer = null
    }
    this.ssao_pass = null
  }
}
