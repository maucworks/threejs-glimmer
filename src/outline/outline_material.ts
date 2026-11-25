import { Color, ShaderMaterial } from 'three'

const MAX_CLIP_PLANES = 8

const vertex_shader = `
attribute vec3 aN0;
attribute vec3 aN1;
attribute vec4 aOtherVert;
uniform float uAngleThresh;
uniform int uOutline;

varying vec3 vWorldPos;

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.);
  vec4 mvPosition = viewMatrix * worldPos;
  gl_Position = projectionMatrix * mvPosition;
  gl_Position.z -= 0.001;

  vWorldPos = worldPos.xyz;

  vec3 viewDir = normalize(-mvPosition.xyz);

  float l0 = length(aN0);
  float l1 = length(aN1);

  if (l0 * l1 < 0.0001) return;

  float dd = dot(normalize(aN0), normalize(aN1));
  if (acos(dd) > uAngleThresh) return;

  bool isOther = aOtherVert.w > 0.5;
  vec3 a;
  vec3 b;

  if (isOther) {
    a = aOtherVert.xyz;
    b = position;
  } else {
    a = position;
    b = aOtherVert.xyz;
  }

  vec3 ld = normalize(b - a);
  vec3 camToEdge = cameraPosition - a;
  float f = dot(camToEdge, ld);
  vec3 p = a + ld * f;
  p = normalize(p - cameraPosition);

  vec3 vN0 = (modelViewMatrix * vec4(aN0, 0.)).xyz;
  vec3 vN1 = (modelViewMatrix * vec4(aN1, 0.)).xyz;

  bool outline = sign(dot(vN0, viewDir)) * sign(dot(vN1, viewDir)) < 0.;

  if (uOutline == 1 && outline) return;

  gl_Position.z = -2000.;
}
`

const fragment_shader = `
uniform vec3 uColor;
uniform int uClipPlaneCount;
uniform vec4 uClipPlanes[8];

varying vec3 vWorldPos;

void main() {
  for (int i = 0; i < 8; i++) {
    if (i >= uClipPlaneCount) break;
    if (dot(vWorldPos, uClipPlanes[i].xyz) + uClipPlanes[i].w < 0.0) discard;
  }
  gl_FragColor = vec4(uColor, 1.);
}
`

export class OutlineMaterial extends ShaderMaterial {
  constructor(angle_threshold = 0, outline = true, color = '#000000') {
    super({
      vertexShader: vertex_shader,
      fragmentShader: fragment_shader,
      uniforms: {
        uAngleThresh: { value: 0 },
        uOutline: { value: Number(outline) },
        uColor: { value: new Color(color) },
        uClipPlaneCount: { value: 0 },
        uClipPlanes: { value: new Float32Array(MAX_CLIP_PLANES * 4) },
      },
    })
    this.angle_threshold = angle_threshold
  }

  set angle_threshold(degrees: number) {
    this.uniforms.uAngleThresh!.value = ((degrees / 180) * Math.PI) % Math.PI
  }

  get angle_threshold(): number {
    return ((this.uniforms.uAngleThresh!.value as number) * 180) / Math.PI
  }

  set outline(outline: boolean) {
    this.uniforms.uOutline!.value = Number(outline)
  }

  get outline(): boolean {
    return Boolean(this.uniforms.uOutline!.value)
  }

  get outline_color(): Color {
    return this.uniforms.uColor!.value as Color
  }

  set_clip_planes(planes: { normal: [number, number, number]; constant: number }[]): void {
    const u_clip_planes = this.uniforms.uClipPlanes
    const u_clip_plane_count = this.uniforms.uClipPlaneCount
    if (!u_clip_planes || !u_clip_plane_count) return
    const buf = u_clip_planes.value as Float32Array
    const count = Math.min(planes.length, MAX_CLIP_PLANES)
    u_clip_plane_count.value = count
    for (let i = 0; i < count; i++) {
      const p = planes[i]!
      const off = i * 4
      buf[off] = p.normal[0]
      buf[off + 1] = p.normal[1]
      buf[off + 2] = p.normal[2]
      buf[off + 3] = p.constant
    }
  }
}
