import { BufferAttribute, BufferGeometry, LineSegments, Mesh, Vector3 } from 'three'
import { OutlineMaterial } from './outline_material'

const WELD_FACTOR = 1000

interface Edge {
  a: number
  b: number
  n0: Vector3
  n1: Vector3
}

interface EdgeArrays {
  v_array: number[]
  n0_array: number[]
  n1_array: number[]
  other_vert_array: number[]
}

export class OutlineMesh extends LineSegments {
  constructor(mesh: Mesh, outline_material = new OutlineMaterial()) {
    super(new BufferGeometry(), outline_material)
    this.extract_geometry(mesh.geometry)
  }

  private extract_geometry(geometry: BufferGeometry): void {
    const { v_array, n0_array, n1_array, other_vert_array } = geometry.index
      ? this.extract_indexed(geometry)
      : this.extract_soup()
    const g = this.geometry as BufferGeometry
    g.setAttribute('position', new BufferAttribute(new Float32Array(v_array), 3))
    g.setAttribute('aN0', new BufferAttribute(new Float32Array(n0_array), 3))
    g.setAttribute('aN1', new BufferAttribute(new Float32Array(n1_array), 3))
    g.setAttribute('aOtherVert', new BufferAttribute(new Float32Array(other_vert_array), 4))
  }

  private extract_indexed(geometry: BufferGeometry): EdgeArrays {
    const { welded_indices, welded_vertices } = this.weld_indexed(
      geometry.index!,
      geometry.attributes.position as BufferAttribute
    )
    const edges = this.extract_edges_from_index(welded_indices, welded_vertices)
    const v_array: number[] = []
    const n0_array: number[] = []
    const n1_array: number[] = []
    const other_vert_array: number[] = []

    for (const { a, b, n0, n1 } of edges) {
      const emit_edge = (index: number) => {
        const idx3 = index * 3
        n0_array.push(n0.x, n0.y, n0.z)
        n1_array.push(n1.x, n1.y, n1.z)
        v_array.push(welded_vertices[idx3]!, welded_vertices[idx3 + 1]!, welded_vertices[idx3 + 2]!)
      }
      emit_edge(a)
      emit_edge(b)
      other_vert_array.push(welded_vertices[b * 3]!, welded_vertices[b * 3 + 1]!, welded_vertices[b * 3 + 2]!, 0)
      other_vert_array.push(welded_vertices[a * 3]!, welded_vertices[a * 3 + 1]!, welded_vertices[a * 3 + 2]!, 1)
    }

    return { v_array, n0_array, n1_array, other_vert_array }
  }

  private weld_indexed(
    index_buffer: BufferAttribute,
    position_buffer: BufferAttribute
  ): { welded_vertices: number[]; welded_indices: number[] } {
    const map: Record<string, number> = {}
    const welded_vertices_map: Record<number, number> = {}
    const welded_vertices: number[] = []
    const welded_indices: number[] = []

    for (let v = 0, c = 0; v < position_buffer.count; v++) {
      const v3 = v * 3
      const key = [
        Math.round((position_buffer.array[v3] as number) * WELD_FACTOR),
        Math.round((position_buffer.array[v3 + 1] as number) * WELD_FACTOR),
        Math.round((position_buffer.array[v3 + 2] as number) * WELD_FACTOR),
      ].join(':')
      if (map[key] === undefined) {
        map[key] = c++
        welded_vertices.push(
          position_buffer.array[v3] as number,
          position_buffer.array[v3 + 1] as number,
          position_buffer.array[v3 + 2] as number
        )
      }
      welded_vertices_map[v] = map[key]
    }

    for (let t = 0; t < index_buffer.count; t += 3) {
      for (let i = 0; i < 3; i++) {
        const source = index_buffer.array[t + i] as number
        welded_indices.push(welded_vertices_map[source]!)
      }
    }

    return { welded_vertices, welded_indices }
  }

  private extract_edges_from_index(index_buffer: number[], position_buffer: number[]): Edge[] {
    const face_normals: Vector3[] = []
    const av = new Vector3()
    const bv = new Vector3()
    const cv = new Vector3()

    for (let t = 0; t < index_buffer.length; t += 3) {
      const normal = new Vector3()
      av.fromArray(position_buffer, index_buffer[t]! * 3)
      bv.fromArray(position_buffer, index_buffer[t + 1]! * 3)
      cv.fromArray(position_buffer, index_buffer[t + 2]! * 3)
      normal.crossVectors(bv.clone().sub(av), cv.clone().sub(av))
      face_normals.push(normal.normalize())
    }

    const edge_face_map: Record<number, Record<number, number>> = {}
    const half_edges: [number, number][] = []

    for (let t = 0; t < index_buffer.length / 3; t++) {
      const offset = t * 3
      for (let curr = 0; curr < 3; curr++) {
        const next = (curr + 1) % 3
        const a = index_buffer[offset + curr]!
        const b = index_buffer[offset + next]!
        if (!edge_face_map[a]) edge_face_map[a] = {}
        edge_face_map[a][b] = t
        half_edges.push([a, b])
      }
    }

    const edges: Edge[] = []
    const seen: Record<number, Record<number, boolean>> = {}

    for (const [a, b] of half_edges) {
      if (!seen[a]) seen[a] = {}
      if (!seen[b]) seen[b] = {}
      if (seen[a][b]) continue

      const f0 = edge_face_map[a]?.[b]
      const f1 = edge_face_map[b]?.[a]

      const n0 = f0 !== undefined ? face_normals[f0]! : new Vector3()
      const n1 = f1 !== undefined ? face_normals[f1]! : new Vector3()

      edges.push({ a, b, n0, n1 })
      seen[a][b] = true
      seen[b][a] = true
    }

    return edges
  }

  private extract_soup(): EdgeArrays {
    return { v_array: [], n0_array: [], n1_array: [], other_vert_array: [] }
  }
}
