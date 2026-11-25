import * as THREE from 'three'
import earcut from 'earcut'

export type Segment = [THREE.Vector3, THREE.Vector3]

export interface SectionCapOptions {
  color?: number
  polygon_offset?: boolean
  polygon_offset_factor?: number
  polygon_offset_units?: number
  side?: THREE.Side
  epsilon?: number
  clipping_planes?: THREE.Plane[]
  plane_offset?: number
}

function snap_endpoints(segments: Segment[], epsilon: number): { segments: Segment[]; points: THREE.Vector3[] } {
  const pts: THREE.Vector3[] = []
  const snap = (p: THREE.Vector3): number => {
    for (let i = 0; i < pts.length; i++) {
      if (pts[i]!.distanceTo(p) <= epsilon) return i
    }
    pts.push(p.clone())
    return pts.length - 1
  }
  const out: Segment[] = []
  for (const [a, b] of segments) {
    const ia = snap(a)
    const ib = snap(b)
    if (ia !== ib) out.push([pts[ia]!, pts[ib]!])
  }
  return { segments: out, points: pts }
}

function signed_area_2d(poly: THREE.Vector2[]): number {
  let area = 0
  for (let i = 0; i < poly.length; i++) {
    const j = (i + 1) % poly.length
    area += poly[i]!.x * poly[j]!.y
    area -= poly[j]!.x * poly[i]!.y
  }
  return area / 2
}

function point_in_polygon(p: THREE.Vector2, vs: THREE.Vector2[], epsilon = 1e-9): boolean {
  let inside = false
  const px = p.x
  const py = p.y
  for (let i = 0, j = vs.length - 1; i < vs.length; j = i++) {
    const xi = vs[i]!.x
    const yi = vs[i]!.y
    const xj = vs[j]!.x
    const yj = vs[j]!.y
    if (
      Math.abs((xj - xi) * (py - yi) - (yj - yi) * (px - xi)) < epsilon &&
      px >= Math.min(xi, xj) - epsilon &&
      px <= Math.max(xi, xj) + epsilon &&
      py >= Math.min(yi, yj) - epsilon &&
      py <= Math.max(yi, yj) + epsilon
    )
      return true
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

function polygon_inside(inner: THREE.Vector2[], outer: THREE.Vector2[]): boolean {
  const cx = inner.reduce((s, p) => s + p.x, 0) / inner.length
  const cy = inner.reduce((s, p) => s + p.y, 0) / inner.length
  return point_in_polygon(new THREE.Vector2(cx, cy), outer)
}

function extract_closed_polygons(segments: Segment[], epsilon: number): THREE.Vector3[][] {
  if (segments.length < 3) return []

  const { points, segments: snapped } = snap_endpoints(segments, epsilon)
  if (snapped.length < 3) return []

  const adj: number[][] = Array.from({ length: points.length }, () => [])
  const edge_key = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`)
  const edge_set = new Set<string>()

  for (const [a, b] of snapped) {
    const ia = points.indexOf(a)
    const ib = points.indexOf(b)
    if (ia === -1 || ib === -1 || ia === ib) continue
    const key = edge_key(ia, ib)
    if (edge_set.has(key)) continue
    edge_set.add(key)
    adj[ia]!.push(ib)
    adj[ib]!.push(ia)
  }

  const used_edges = new Set<string>()
  const polygons: number[][] = []

  for (let start = 0; start < points.length; start++) {
    while (true) {
      let first_neighbor = -1
      for (const n of adj[start]!) {
        const k = edge_key(start, n)
        if (!used_edges.has(k)) {
          first_neighbor = n
          break
        }
      }
      if (first_neighbor === -1) break

      const cycle: number[] = [start]
      let current = start
      let prev = -1
      let next = first_neighbor

      while (true) {
        const k = edge_key(current, next)
        used_edges.add(k)

        if (next === start) {
          if (cycle.length >= 3) polygons.push(cycle)
          break
        }

        cycle.push(next)
        prev = current
        current = next

        let found = false
        for (const n of adj[current]!) {
          if (n === prev) continue
          const kk = edge_key(current, n)
          if (!used_edges.has(kk)) {
            next = n
            found = true
            break
          }
        }

        if (!found) break

        if (cycle.length > points.length + 5) break
      }
    }
  }

  return polygons.map((idxs) => idxs.map((i) => points[i]!))
}

export function triangle_plane_segments(
  plane: THREE.Plane,
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3
): Segment | null {
  let d1 = plane.distanceToPoint(a)
  let d2 = plane.distanceToPoint(b)
  let d3 = plane.distanceToPoint(c)

  const eps = 1e-10
  if (Math.abs(d1) < eps) d1 = 0
  if (Math.abs(d2) < eps) d2 = 0
  if (Math.abs(d3) < eps) d3 = 0

  if (d1 >= 0 === d2 >= 0 && d1 >= 0 === d3 >= 0) return null

  const pts: THREE.Vector3[] = []

  const cross = (p: THREE.Vector3, q: THREE.Vector3, dp: number, dq: number) => {
    if (dp === 0) {
      pts.push(p.clone())
      return
    }
    if (dq === 0) {
      pts.push(q.clone())
      return
    }
    if (dp > 0 !== dq > 0) {
      const t = dp / (dp - dq)
      pts.push(new THREE.Vector3().copy(p).addScaledVector(new THREE.Vector3().copy(q).sub(p), t))
    }
  }

  cross(a, b, d1, d2)
  cross(b, c, d2, d3)
  cross(c, a, d3, d1)

  if (pts.length < 2) return null

  const unique: THREE.Vector3[] = []
  for (const p of pts) {
    if (unique.every((u) => u.distanceTo(p) >= eps)) unique.push(p)
  }

  return unique.length >= 2 ? [unique[0]!, unique[1]!] : null
}

export function dispose_cap(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh || (child as THREE.Line).isLine) {
      const m = child as unknown as THREE.Mesh | THREE.Line
      m.geometry?.dispose()
      if (m.material) {
        const mat = m.material as THREE.Material
        if (Array.isArray(mat)) {
          for (const mm of mat) mm.dispose()
        } else {
          mat.dispose()
        }
      }
    }
  })
}

export function compute_section_cap(
  model_group: THREE.Group,
  plane: THREE.Plane,
  options?: SectionCapOptions
): THREE.Object3D | null {
  const eps = options?.epsilon ?? 1e-3
  const color = options?.color ?? 0xff6600
  const side = options?.side ?? THREE.DoubleSide
  const p_off = options?.polygon_offset ?? true
  const p_fac = options?.polygon_offset_factor ?? -1
  const p_uni = options?.polygon_offset_units ?? -1

  const segs: Segment[] = []
  model_group.traverse((child) => {
    const m = child as THREE.Mesh
    if (!m.isMesh || !m.visible || !m.geometry.index || !m.geometry.attributes.position) return
    const pos = m.geometry.attributes.position
    const idx = m.geometry.index
    const mat = m.matrixWorld
    for (let i = 0; i < idx.count; i += 3) {
      const a = new THREE.Vector3(pos.getX(idx.getX(i)), pos.getY(idx.getX(i)), pos.getZ(idx.getX(i))).applyMatrix4(mat)
      const b = new THREE.Vector3(
        pos.getX(idx.getX(i + 1)),
        pos.getY(idx.getX(i + 1)),
        pos.getZ(idx.getX(i + 1))
      ).applyMatrix4(mat)
      const c = new THREE.Vector3(
        pos.getX(idx.getX(i + 2)),
        pos.getY(idx.getX(i + 2)),
        pos.getZ(idx.getX(i + 2))
      ).applyMatrix4(mat)
      const s = triangle_plane_segments(plane, a, b, c)
      if (s) segs.push(s)
    }
  })

  const polys = extract_closed_polygons(segs, eps)
  if (polys.length === 0) return null

  const up = new THREE.Vector3(0, 1, 0)
  const alt = new THREE.Vector3(1, 0, 0)
  const bx = new THREE.Vector3().crossVectors(plane.normal, Math.abs(plane.normal.dot(up)) < 0.9 ? up : alt).normalize()
  const by = new THREE.Vector3().crossVectors(plane.normal, bx).normalize()
  const to_2d = (poly: THREE.Vector3[]) => poly.map((p) => new THREE.Vector2(p.dot(bx), p.dot(by)))
  const all_2d = polys.map(to_2d)

  const order = all_2d
    .map((p2, i) => ({ i, area: Math.abs(signed_area_2d(p2)) }))
    .sort((a, b) => b.area - a.area)
    .map((x) => x.i)
  const sorted_3d = order.map((i) => polys[i]!)
  const sorted_2d = order.map((i) => all_2d[i]!)

  const plane_offset = options?.plane_offset ?? 1e-4
  const offset_vec = plane.normal.clone().multiplyScalar(plane_offset)

  const caps: THREE.Mesh[] = []
  const used = new Array(sorted_3d.length).fill(false)

  for (let i = 0; i < sorted_3d.length; i++) {
    if (used[i]) continue
    const outer_3d = sorted_3d[i]!
    const outer_2d = sorted_2d[i]!
    const holes_3d: THREE.Vector3[][] = []
    const holes_2d: THREE.Vector2[][] = []
    for (let j = i + 1; j < sorted_3d.length; j++) {
      if (!used[j] && polygon_inside(sorted_2d[j]!, outer_2d)) {
        holes_3d.push(sorted_3d[j]!)
        holes_2d.push(sorted_2d[j]!)
        used[j] = true
      }
    }
    used[i] = true

    if (signed_area_2d(outer_2d) < 0) {
      outer_2d.reverse()
      outer_3d.reverse()
    }
    for (let h = 0; h < holes_2d.length; h++) {
      if (signed_area_2d(holes_2d[h]!) > 0) {
        holes_2d[h]!.reverse()
        holes_3d[h]!.reverse()
      }
    }

    const all_verts_2d = [...outer_2d, ...holes_2d.flat()]
    const coords: number[] = []
    for (const v of all_verts_2d) {
      coords.push(v.x, v.y)
    }
    const hole_indices: number[] = []
    let offset = outer_2d.length
    for (const h of holes_2d) {
      hole_indices.push(offset)
      offset += h.length
    }

    const raw = earcut(coords, hole_indices.length > 0 ? hole_indices : undefined, 2)
    if (!raw || raw.length < 3) continue

    const clean: number[] = []
    for (let k = 0; k < raw.length; k += 3) {
      const a = all_verts_2d[raw[k]!]!
      const b = all_verts_2d[raw[k + 1]!]!
      const c = all_verts_2d[raw[k + 2]!]!
      const area = Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x))
      if (area > 1e-10) clean.push(raw[k]!, raw[k + 1]!, raw[k + 2]!)
    }
    if (clean.length < 3) continue
    const indices = clean

    const all_verts_3d = [...outer_3d, ...holes_3d.flat()]
    const arr = new Float32Array(all_verts_3d.length * 3)
    for (let k = 0; k < all_verts_3d.length; k++) {
      const v = all_verts_3d[k]!.clone().add(offset_vec)
      arr[k * 3] = v.x
      arr[k * 3 + 1] = v.y
      arr[k * 3 + 2] = v.z
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3))
    geo.setIndex(new THREE.BufferAttribute(new Uint16Array(indices), 1))
    const mat = new THREE.MeshBasicMaterial({
      color,
      side,
      polygonOffset: p_off,
      polygonOffsetFactor: p_fac,
      polygonOffsetUnits: p_uni,
    })
    if (options?.clipping_planes) mat.clippingPlanes = options.clipping_planes
    caps.push(new THREE.Mesh(geo, mat))
  }

  if (caps.length === 0) return null
  if (caps.length === 1) return caps[0]!
  const grp = new THREE.Group()
  for (const c of caps) grp.add(c)
  return grp
}
