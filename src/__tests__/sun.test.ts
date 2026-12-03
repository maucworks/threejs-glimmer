import { describe, it, expect, vi, beforeEach } from 'vitest'
import * as THREE from 'three'
import { Sun } from '../environment/sun'
import { Settings } from '../settings'

function make_sun(
  sun_settings: Record<string, unknown>,
  model_entries: Array<[string, { settings: { shadow: boolean }; group: THREE.Group }]> = []
) {
  Settings.reset()
  const settings = Settings.use({
    environment: { type: 'sky', sun: sun_settings } as never,
  })
  const viewer = {
    scene: { add: vi.fn(), remove: vi.fn() },
    renderer: { shadowMap: {} as Record<string, unknown>, capabilities: { maxTextureSize: 8192 } },
    camera: {},
  }
  const environment = { update_sky_environment: vi.fn(), texture: null }
  const listeners: Record<string, Array<(...args: unknown[]) => void>> = {}
  const model_manager = {
    ready: Promise.resolve(),
    models: new Map(model_entries),
    addEventListener: vi.fn((type: string, fn: (...args: unknown[]) => void) => {
      listeners[type] = [...(listeners[type] ?? []), fn]
    }),
  }
  const sun = new Sun(viewer as never, settings, environment as never, model_manager as never)
  return { sun, viewer, environment, model_manager, listeners, settings }
}

async function flush(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 10))
}

describe('Sun shadow configuration', () => {
  beforeEach(() => {
    Settings.reset()
  })

  it('should freeze shadow maps when shadow_frozen is set', async () => {
    const { viewer } = make_sun({ shadow: true, shadow_frozen: true })
    await flush()
    expect(viewer.renderer.shadowMap.autoUpdate).toBe(false)
    expect(viewer.renderer.shadowMap.needsUpdate).toBe(true)
  })

  it('should keep auto shadow updates by default', async () => {
    const { viewer } = make_sun({ shadow: true })
    await flush()
    expect(viewer.renderer.shadowMap.autoUpdate).toBe(true)
  })

  it('should apply the configured shadow algorithm', async () => {
    const { viewer } = make_sun({ shadow: true, shadow_type: 'vsm' })
    await flush()
    expect(viewer.renderer.shadowMap.type).toBe(THREE.VSMShadowMap)
  })

  it('should map every shadow type to its three.js constant', async () => {
    const cases = [
      ['basic', THREE.BasicShadowMap],
      ['pcf', THREE.PCFShadowMap],
      ['pcfsoft', THREE.PCFSoftShadowMap],
      ['vsm', THREE.VSMShadowMap],
    ] as const
    for (const [name, constant] of cases) {
      const { viewer } = make_sun({ shadow: true, shadow_type: name })
      await flush()
      expect(viewer.renderer.shadowMap.type).toBe(constant)
    }
  })

  it('should default to PCFSoft shadow filtering when unset', async () => {
    const { viewer } = make_sun({ shadow: true })
    await flush()
    expect(viewer.renderer.shadowMap.type).toBe(THREE.PCFSoftShadowMap)
  })

  it('should let an explicit shadow type override the default', async () => {
    const { viewer } = make_sun({ shadow: true, shadow_type: 'basic' })
    await flush()
    expect(viewer.renderer.shadowMap.type).toBe(THREE.BasicShadowMap)
  })

  it('should re-render frozen maps when models change', async () => {
    const { viewer, listeners } = make_sun({ shadow: true, shadow_frozen: true })
    await flush()
    viewer.renderer.shadowMap.needsUpdate = false
    for (const type of ['loaded', 'modelupdated', 'modelremoved']) {
      for (const fn of listeners[type] ?? []) fn()
    }
    expect(viewer.renderer.shadowMap.needsUpdate).toBe(true)
  })

  it('should keep an explicit position when no models are loaded', async () => {
    const { sun } = make_sun({ shadow: true, position: [60, 100, 40] })
    await flush()
    expect(sun.sun!.position.toArray().map((v) => Math.round(v * 10) / 10)).toEqual([60, 100, 40])
    expect(sun.sun!.target.position.toArray()).toEqual([0, 0, 0])
  })

  it('should anchor the shadow rig to an off-center scene', async () => {
    const group = new THREE.Group()
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(100, 100, 100))
    mesh.position.set(500, 0, 0)
    group.add(mesh)
    group.updateMatrixWorld(true)
    const { sun, viewer } = make_sun({ shadow: true, position: [10, 10, 10] }, [
      ['model', { settings: { shadow: true }, group }],
    ])
    await flush()
    // target on the scene center, light pulled back past the scene extent
    expect(sun.sun!.target.position.toArray().map((v) => Math.round(v))).toEqual([500, 0, 0])
    expect(viewer.scene.add).toHaveBeenCalledWith(sun.sun!.target)
    const to_light = sun.sun!.position.clone().sub(sun.sun!.target.position)
    expect(to_light.length()).toBeGreaterThanOrEqual(100)
    // light direction preserved
    const dir = to_light.normalize()
    expect(dir.toArray().map((v) => Math.round(v * 100) / 100)).toEqual([0.58, 0.58, 0.58])
    // shadow camera reaches from the light past the whole scene
    expect(sun.sun!.shadow.camera.far).toBeGreaterThanOrEqual(to_light.length() + 100)
  })

  it('should ignore models without shadows when fitting', async () => {
    const group = new THREE.Group()
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10))
    mesh.position.set(500, 0, 0)
    group.add(mesh)
    group.updateMatrixWorld(true)
    const { sun } = make_sun({ shadow: true, position: [60, 100, 40] }, [
      ['model', { settings: { shadow: false }, group }],
    ])
    await flush()
    expect(sun.sun!.target.position.toArray()).toEqual([0, 0, 0])
  })
})
