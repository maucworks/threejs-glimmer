import * as THREE from 'three'
import { OutlineMaterial } from '../outline/outline_material'
import { OutlineMesh } from '../outline/outline_mesh'
import { compute_section_cap, dispose_cap } from './section_cap'

export interface SectionBoxBounds {
  min: { x: number; y: number; z: number }
  max: { x: number; y: number; z: number }
}

interface FaceDesc {
  size: [number, number]
  pos: [number, number, number]
  rot: [number, number, number]
  axis: 'x' | 'y' | 'z'
  sign: -1 | 1
}

/**
 * Clipping-plane section box for architectural cutting.
 *
 * Live dragging with solid caps via triangle/plane intersection +
 * earcut triangulation. Original model stays intact, materials get 6
 * clipping planes, caps are filled meshes clipped by the same planes.
 */
export class SectionBox extends EventTarget {
  private bounds: THREE.Box3
  private planes: THREE.Plane[] = []
  private wireframe: THREE.LineSegments | null = null
  private faces: THREE.Mesh[] = []
  private caps: THREE.Object3D[] = []
  private outline_meshes: OutlineMesh[] = []
  private enabled = false
  private hidden = false

  private scene?: THREE.Scene
  private renderer?: THREE.WebGLRenderer
  private model?: THREE.Object3D
  private camera?: THREE.Camera
  private dom_element?: HTMLElement
  private orbit_controls?: { enabled: boolean }

  private drag_face: THREE.Mesh | null = null
  private drag_plane = new THREE.Plane()
  private drag_start = new THREE.Vector3()
  private bound_handlers: Array<{ el: HTMLElement; type: string; fn: EventListener }> = []
  private cap_color = 0xff6600
  private outline_active = true

  constructor(initial_bounds?: SectionBoxBounds) {
    super()
    if (initial_bounds) {
      this.bounds = new THREE.Box3(
        new THREE.Vector3(initial_bounds.min.x, initial_bounds.min.y, initial_bounds.min.z),
        new THREE.Vector3(initial_bounds.max.x, initial_bounds.max.y, initial_bounds.max.z)
      )
    } else {
      this.bounds = new THREE.Box3()
    }
  }

  get_bounds(): SectionBoxBounds {
    return {
      min: { x: this.bounds.min.x, y: this.bounds.min.y, z: this.bounds.min.z },
      max: { x: this.bounds.max.x, y: this.bounds.max.y, z: this.bounds.max.z },
    }
  }

  set_bounds(bounds: SectionBoxBounds): void {
    this.bounds.min.set(bounds.min.x, bounds.min.y, bounds.min.z)
    this.bounds.max.set(bounds.max.x, bounds.max.y, bounds.max.z)
    if (this.enabled) this.rebuild()
    else this.update_helpers()
    this.emit_bounds_changed()
  }

  get_box3(): THREE.Box3 {
    return this.bounds.clone()
  }

  get_planes(): THREE.Plane[] {
    if (this.planes.length > 0) return [...this.planes]
    if (this.bounds.isEmpty()) return []
    return this.build_planes()
  }

  is_enabled(): boolean {
    return this.enabled
  }

  fit_to_model(model: THREE.Group | THREE.Mesh): void {
    this.bounds.setFromObject(model)
    this.update_helpers()
    this.emit_bounds_changed()
  }

  set_cap_color(color: number): void {
    this.cap_color = color
    if (this.enabled) this.rebuild()
  }

  set_outline_active(active: boolean): void {
    this.outline_active = active
    for (const o of this.outline_meshes) o.visible = active
  }

  enable(
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    model: THREE.Group | THREE.Mesh,
    options?: { cap_color?: number }
  ): void {
    if (options?.cap_color !== undefined) this.cap_color = options.cap_color
    this.scene = scene
    this.renderer = renderer
    this.model = model
    if (this.bounds.isEmpty()) this.bounds.setFromObject(model)
    if (this.bounds.isEmpty()) return
    renderer.localClippingEnabled = true
    this.update_clipping()
    this.build_visuals()
    this.build_caps()
    this.hidden = false
    this.enabled = true
  }

  disable(): void {
    if (!this.enabled) return
    if (this.renderer) this.renderer.localClippingEnabled = false
    this.clear_model_clipping()
    this.sync_outline_clipping([])
    this.remove_visuals()
    this.clear_caps()
    this.planes = []
    this.drag_face = null
    this.enabled = false
    this.hidden = false
  }

  toggle_visibility(): void {
    this.hidden = !this.hidden
    this.set_visible(!this.hidden)
  }

  set_visible(visible: boolean): void {
    if (this.wireframe) this.wireframe.visible = visible
    for (const m of this.faces) m.visible = visible
  }

  enter_edit_mode(
    scene: THREE.Scene,
    camera: THREE.Camera,
    dom_element: HTMLElement,
    orbit_controls?: { enabled: boolean }
  ): void {
    this.scene = scene
    this.camera = camera
    this.dom_element = dom_element
    this.orbit_controls = orbit_controls
    this.build_visuals()
    this.setup_interactions()
  }

  exit_edit_mode(scene: THREE.Scene): void {
    this.remove_listeners()
    this.drag_face = null
    if (this.orbit_controls) this.orbit_controls.enabled = true
    // Only remove visuals when section is not enabled; otherwise keep the box visible
    if (!this.enabled) this.remove_visuals()
    else this.build_visuals()
    void scene
  }

  dispose(): void {
    this.remove_listeners()
    this.remove_visuals()
    this.clear_caps()
    this.bounds.makeEmpty()
    this.planes = []
    this.enabled = false
  }

  private build_planes(): THREE.Plane[] {
    const min = this.bounds.min
    const max = this.bounds.max
    return [
      new THREE.Plane(new THREE.Vector3(-1, 0, 0), max.x),
      new THREE.Plane(new THREE.Vector3(1, 0, 0), -min.x),
      new THREE.Plane(new THREE.Vector3(0, -1, 0), max.y),
      new THREE.Plane(new THREE.Vector3(0, 1, 0), -min.y),
      new THREE.Plane(new THREE.Vector3(0, 0, -1), max.z),
      new THREE.Plane(new THREE.Vector3(0, 0, 1), -min.z),
    ]
  }

  private update_clipping(): void {
    this.planes = this.build_planes()
    if (!this.model) return
    this.model.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return
      const mesh = child as THREE.Mesh
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const m of mats) {
        m.clippingPlanes = this.planes
        m.clipShadows = true
        m.needsUpdate = true
      }
    })
    this.sync_outline_clipping(this.planes)
  }

  private clear_model_clipping(): void {
    if (!this.model) return
    this.model.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return
      const mesh = child as THREE.Mesh
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const m of mats) {
        m.clippingPlanes = []
        m.needsUpdate = true
      }
    })
  }

  private build_visuals(): void {
    if (!this.scene) return
    this.remove_visuals()
    const size = new THREE.Vector3().subVectors(this.bounds.max, this.bounds.min)
    if (size.x <= 0 || size.y <= 0 || size.z <= 0) return
    const cx = (this.bounds.min.x + this.bounds.max.x) / 2
    const cy = (this.bounds.min.y + this.bounds.max.y) / 2
    const cz = (this.bounds.min.z + this.bounds.max.z) / 2
    const box_geo = new THREE.BoxGeometry(size.x, size.y, size.z)
    this.wireframe = new THREE.LineSegments(
      new THREE.EdgesGeometry(box_geo),
      new THREE.LineBasicMaterial({ color: 0xcc6600, transparent: true, opacity: 0.5 })
    )
    this.wireframe.position.set(cx, cy, cz)
    this.scene.add(this.wireframe)

    const guide_mat = new THREE.MeshBasicMaterial({
      color: 0xff6600,
      transparent: true,
      opacity: 0.04,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    const fds: FaceDesc[] = [
      { size: [size.x, size.y], pos: [cx, cy, this.bounds.min.z], rot: [0, 0, 0], axis: 'z', sign: -1 },
      { size: [size.x, size.y], pos: [cx, cy, this.bounds.max.z], rot: [0, Math.PI, 0], axis: 'z', sign: 1 },
      { size: [size.z, size.y], pos: [this.bounds.min.x, cy, cz], rot: [0, Math.PI / 2, 0], axis: 'x', sign: -1 },
      { size: [size.z, size.y], pos: [this.bounds.max.x, cy, cz], rot: [0, -Math.PI / 2, 0], axis: 'x', sign: 1 },
      { size: [size.x, size.z], pos: [cx, this.bounds.min.y, cz], rot: [-Math.PI / 2, 0, 0], axis: 'y', sign: -1 },
      { size: [size.x, size.z], pos: [cx, this.bounds.max.y, cz], rot: [Math.PI / 2, 0, 0], axis: 'y', sign: 1 },
    ]
    for (const f of fds) {
      const g = new THREE.Mesh(new THREE.PlaneGeometry(f.size[0], f.size[1]), guide_mat)
      g.position.set(f.pos[0], f.pos[1], f.pos[2])
      g.rotation.set(f.rot[0], f.rot[1], f.rot[2])
      g.userData = { type: 'section-face', axis: f.axis, sign: f.sign }
      this.scene.add(g)
      this.faces.push(g)
    }
    this.set_visible(!this.hidden)
  }

  private build_caps(): void {
    if (!this.scene || !this.model) return
    this.clear_caps()
    const group = this.model as THREE.Group
    for (const p of this.build_planes()) {
      const cap = compute_section_cap(group, p, {
        color: this.cap_color,
        clipping_planes: this.planes,
      })
      if (cap) {
        this.scene.add(cap)
        this.build_cap_outlines(cap)
        this.caps.push(cap)
      }
    }
  }

  private rebuild(): void {
    this.update_clipping()
    this.build_visuals()
    this.build_caps()
    this.emit_bounds_changed()
  }

  private build_cap_outlines(cap: THREE.Object3D): void {
    cap.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return
      const mesh = child as THREE.Mesh
      if (!mesh.geometry || !mesh.geometry.index) return
      const outline = new OutlineMesh(mesh, new OutlineMaterial(20, true, '#222222'))
      outline.visible = this.outline_active
      this.outline_meshes.push(outline)
      mesh.add(outline)
    })
  }

  private remove_outlines_for_group(objs: THREE.Object3D[]): void {
    const ids = new Set<number>()
    for (const obj of objs) obj.traverse((c) => ids.add(c.id))
    this.outline_meshes = this.outline_meshes.filter((o) => {
      if (o.parent && ids.has(o.parent.id)) {
        o.parent.remove(o)
        o.geometry.dispose()
        const m = o.material
        if (Array.isArray(m)) for (const mm of m) mm.dispose()
        else m.dispose()
        return false
      }
      return true
    })
  }

  private sync_outline_clipping(planes: THREE.Plane[]): void {
    const out = planes.map((p) => ({
      normal: [p.normal.x, p.normal.y, p.normal.z] as [number, number, number],
      constant: p.constant,
    }))
    for (const o of this.outline_meshes) {
      const mat = o.material
      if (!Array.isArray(mat) && mat instanceof OutlineMaterial) mat.set_clip_planes(out)
    }
  }

  private clear_caps(): void {
    if (!this.scene) {
      this.caps = []
      return
    }
    this.remove_outlines_for_group(this.caps)
    for (const c of this.caps) {
      this.scene.remove(c)
      dispose_cap(c)
    }
    this.caps = []
  }

  private remove_visuals(): void {
    if (!this.scene) {
      this.wireframe = null
      this.faces = []
      return
    }
    if (this.wireframe) {
      this.scene.remove(this.wireframe)
      this.wireframe.geometry.dispose()
      ;(this.wireframe.material as THREE.Material).dispose()
      this.wireframe = null
    }
    for (const m of this.faces) {
      this.scene.remove(m)
      m.geometry.dispose()
    }
    this.faces = []
  }

  private update_helpers(): void {
    this.build_visuals()
  }

  private emit_bounds_changed(): void {
    this.dispatchEvent(new CustomEvent('boundschanged', { detail: { bounds: this.get_bounds() } }))
  }

  private hit_face(raycaster: THREE.Raycaster): THREE.Mesh | null {
    const hits = raycaster.intersectObjects(this.faces)
    return hits.length > 0 && hits[0] ? (hits[0].object as THREE.Mesh) : null
  }

  private setup_interactions(): void {
    if (!this.camera || !this.dom_element) return
    this.remove_listeners()
    const camera = this.camera
    const el = this.dom_element
    const raycaster = new THREE.Raycaster()
    const mouse = new THREE.Vector2()

    const set_mouse = (event: PointerEvent) => {
      const rect = el.getBoundingClientRect()
      mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
      mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
    }

    const on_pointer_down = (event: PointerEvent) => {
      set_mouse(event)
      raycaster.setFromCamera(mouse, camera)
      const face = this.hit_face(raycaster)
      if (!face) return
      this.drag_face = face
      if (this.orbit_controls) this.orbit_controls.enabled = false
      el.style.cursor = 'grabbing'
      raycaster.setFromCamera(mouse, camera)
      this.drag_plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), face.position)
      this.drag_start.copy(face.position)
      event.stopPropagation()
    }

    const on_pointer_move = (event: PointerEvent) => {
      if (!this.drag_face) return
      set_mouse(event)
      raycaster.setFromCamera(mouse, camera)
      const hit = new THREE.Vector3()
      if (!raycaster.ray.intersectPlane(this.drag_plane, hit)) return
      const delta = new THREE.Vector3().copy(hit).sub(this.drag_start)
      const axis = this.drag_face.userData.axis as 'x' | 'y' | 'z'
      const sign = this.drag_face.userData.sign as -1 | 1
      const idx = axis === 'x' ? 0 : axis === 'y' ? 1 : 2
      const d = delta.getComponent(idx)
      const min = this.bounds.min
      const max = this.bounds.max
      if (sign === -1) min.setComponent(idx, Math.min(min.getComponent(idx) + d, max.getComponent(idx)))
      else max.setComponent(idx, Math.max(max.getComponent(idx) + d, min.getComponent(idx)))
      this.drag_start.copy(hit)
      this.rebuild()
    }

    const on_pointer_up = () => {
      if (!this.drag_face) return
      this.drag_face = null
      el.style.cursor = 'default'
      if (this.orbit_controls) this.orbit_controls.enabled = true
    }

    this.bound_handlers = [
      { el, type: 'pointerdown', fn: on_pointer_down as EventListener },
      { el, type: 'pointermove', fn: on_pointer_move as EventListener },
      { el, type: 'pointerup', fn: on_pointer_up as EventListener },
    ]
    for (const h of this.bound_handlers) h.el.addEventListener(h.type, h.fn)
  }

  private remove_listeners(): void {
    for (const h of this.bound_handlers) h.el.removeEventListener(h.type, h.fn)
    this.bound_handlers = []
  }
}
