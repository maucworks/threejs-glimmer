import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { SSAOPass } from 'three/examples/jsm/postprocessing/SSAOPass.js'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import type { Pass } from 'three/examples/jsm/postprocessing/Pass.js'
import type { PostProcessingType } from '../settings/schema'
import { log } from '../utils/log'

/**
 * Optional post-processing chain (SSAO and/or GTAO for contact grounding).
 *
 * Strictly opt-in: without an enabled AO pass no composer exists and
 * rendering behaves exactly as before. OutputPass preserves the viewer's
 * tone mapping (ACES) and sRGB output. A composer that fails to build
 * (weak GPU, missing float buffers) falls back to direct rendering.
 *
 * Future depth-aware passes (e.g. contact shadows) plug in here: build the
 * composer with a depth-textured render target (see build_composer) and read
 * it back via depth_texture(). Nothing constructs that path yet on purpose —
 * no dead runtime, just a documented seam.
 */
export class PostProcessing {
  private renderer: THREE.WebGLRenderer
  private scene: THREE.Scene
  private camera: THREE.Camera
  private composer: EffectComposer | null = null
  private ssao_pass: SSAOPass | null = null
  private gtao_pass: GTAOPass | null = null
  private chain_key: string | null = null
  private gtao_params_key: string | null = null

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.renderer = renderer
    this.scene = scene
    this.camera = camera
  }

  public is_active(): boolean {
    return this.composer !== null
  }

  /**
   * Depth texture of the composer's read buffer, for future depth-aware
   * passes (contact shadows). Null unless the composer was built with a
   * depth-textured target — currently never, until such a pass lands.
   */
  public depth_texture(): THREE.DepthTexture | null {
    return null
  }

  public update(config: PostProcessingType | undefined, width: number, height: number): void {
    const want_ssao = !!config?.ssao?.enabled
    const want_gtao = !!config?.gtao?.enabled
    const key = `${want_ssao}:${want_gtao}`
    if (key !== this.chain_key) {
      this.teardown()
      this.chain_key = key
    }
    if (key === 'false:false') return
    // A composer that fails to build (weak GPU, missing float buffers) must
    // never take down the viewer: fall back to direct rendering instead.
    try {
      if (!this.composer) {
        this.build_composer(width, height, want_ssao, want_gtao)
      }
    } catch (error) {
      log.warn('Post-processing unavailable, falling back to direct rendering:', error)
      this.teardown()
      return
    }
    if (this.ssao_pass && config?.ssao) {
      const ssao = config.ssao
      this.ssao_pass.kernelRadius = ssao.kernel_radius
      this.ssao_pass.minDistance = ssao.min_distance
      this.ssao_pass.maxDistance = ssao.max_distance
    }
    if (this.gtao_pass && config?.gtao) {
      const gtao = config.gtao
      this.gtao_pass.blendIntensity = gtao.blend_intensity
      // updateGtaoMaterial recompiles on some fields — only call on change.
      const params_key = JSON.stringify([gtao.radius, gtao.thickness, gtao.distance_fall_off, gtao.scale])
      if (params_key !== this.gtao_params_key) {
        this.gtao_pass.updateGtaoMaterial({
          radius: gtao.radius,
          thickness: gtao.thickness,
          distanceFallOff: gtao.distance_fall_off,
          scale: gtao.scale,
        })
        this.gtao_params_key = params_key
      }
    }
    this.set_size(width, height)
  }

  public set_size(width: number, height: number): void {
    if (!this.composer) return
    this.composer.setPixelRatio(this.renderer.getPixelRatio())
    this.composer.setSize(width, height)
  }

  public render(): void {
    if (!this.composer) return
    try {
      this.composer.render()
    } catch (error) {
      log.warn('Post-processing render failed, falling back to direct rendering:', error)
      this.teardown()
      this.renderer.render(this.scene, this.camera)
    }
  }

  public dispose(): void {
    this.teardown()
  }

  /**
   * Build the chain for the enabled passes. Depth-aware passes plug in here:
   * construct the composer with a depth-textured render target and expose it
   * via depth_texture() (see also: future contact-shadow pass).
   */
  private build_composer(width: number, height: number, want_ssao: boolean, want_gtao: boolean): void {
    // Multisampled target: direct rendering gets 4x MSAA from the canvas,
    // without this the composer output aliases (bright fringes on dark lines).
    const rt = new THREE.WebGLRenderTarget(width, height, { samples: 4, type: THREE.HalfFloatType })
    this.composer = new EffectComposer(this.renderer, rt)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    if (want_ssao) {
      this.ssao_pass = new SSAOPass(this.scene, this.camera, width, height)
      this.composer.addPass(this.ssao_pass)
    }
    if (want_gtao) {
      this.gtao_pass = new GTAOPass(this.scene, this.camera, width, height)
      this.composer.addPass(this.gtao_pass)
    }
    this.composer.addPass(new OutputPass())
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
    this.gtao_pass = null
    this.gtao_params_key = null
  }
}
