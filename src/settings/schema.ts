import { z } from 'zod'

// Define the Zod schema for settings
export const SolarSettingsSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  /** ISO 8601 instant (interpreted as UTC when no offset is present). */
  datetime: z.string().refine((s) => !Number.isNaN(Date.parse(s)), { message: 'Invalid ISO datetime' }),
})
export type SolarSettingsType = z.infer<typeof SolarSettingsSchema>

export const ShadowCsmSettingsSchema = z.object({
  /** Number of shadow cascades (more = crisper near shadows, higher cost). */
  cascades: z.number().int().min(1).max(4).default(3),
  /** Shadow map resolution per cascade. */
  shadow_map_size: z.number().default(4096),
  /** Frustum split scheme: logarithmic concentrates resolution near the camera. */
  split_mode: z.enum(['uniform', 'logarithmic', 'practical']).default('logarithmic'),
  /** Farthest distance covered by the cascades, in world units (meters). */
  max_far: z.number().min(0).default(0),
  /** Shadow map depth offset (normalized depth units — keep tiny; use normal_bias for meter-scale tweaks). */
  shadow_bias: z.number().default(0.0002),
  /**
   * Shadow normal bias in world units. Pushes the shadow lookup along the
   * surface normal; the main cure for acne/moiré on large flat surfaces.
   */
  shadow_normal_bias: z.number().default(0.1),
})
export type ShadowCsmSettingsType = z.infer<typeof ShadowCsmSettingsSchema>

export const ShadowTypeSchema = z.enum(['basic', 'pcf', 'pcfsoft', 'vsm'])
export type ShadowType = z.infer<typeof ShadowTypeSchema>

export const SunSettingsSchema = z.object({
  color: z.number().default(0xff0000),
  intensity: z.number().default(1),
  position: z.tuple([z.number(), z.number(), z.number()]).default([10, 10, 10]),
  shadow: z.boolean().default(true),
  /**
   * Algorithmic sun: overrides position (and any env-map inference) with the
   * true solar position for the given location and moment. Intensity and
   * color are treated as midday references and dim/warm toward the horizon.
   */
  solar: SolarSettingsSchema.optional(),
  /**
   * Cascaded shadow maps: crisp sun shadows on large sites where a single
   * shadow map spreads its texels too thin. Replaces the classic shadow map
   * (tight per-cascade frustums instead of one scene-wide frustum).
   */
  csm: ShadowCsmSettingsSchema.optional(),
  /**
   * Shadow map algorithm. VSM blurs away acne entirely but can leak light
   * through thin geometry; PCF variants keep hard-edged accuracy.
   * Leave unset to keep the renderer's current type.
   */
  shadow_type: ShadowTypeSchema.optional(),
  /**
   * Freeze shadow maps: render them once and reuse until the sun or the
   * models change. Shadow maps are light-space, so orbiting stays free.
   * Big win with large maps on static scenes.
   */
  shadow_frozen: z.boolean().default(false),
})
export type SunSettingsType = z.infer<typeof SunSettingsSchema> // Infer the correct type from the schema

export const EnvironmentSchema = z.object({
  type: z.enum(['sky', 'hdr', 'ultra', 'room', 'none']).default('none'),
  url: z.string().optional(),
  sun: SunSettingsSchema.optional(),
  transparent: z.boolean().default(false),
})
export type EnvironmentType = z.infer<typeof EnvironmentSchema> // Infer the correct type from the schema

export const ModelSettingsSchema = z.object({
  url: z.string(),
  color: z.number().optional(),
  shadow: z.boolean().default(false),
  visible: z.boolean().default(true).optional(),
  position: z.tuple([z.number(), z.number(), z.number()]).optional(),
  rotation: z.tuple([z.number(), z.number(), z.number()]).optional(),
  scale: z
    .union([z.number(), z.tuple([z.number(), z.number(), z.number()])])
    .default(1)
    .optional(),
  conditional_edges: z
    .object({
      color: z.number().optional(),
      line_width: z.number().optional(),
      threshold_angle: z.number().optional(),
    })
    .optional(),
  threshold_edges: z
    .object({
      color: z.number().optional(),
      line_width: z.number().optional(),
      threshold_angle: z.number().optional(),
    })
    .optional(),
  frame_object: z
    .object({
      fit_offset: z.number().optional(),
      height_offset: z.number().optional(),
    })
    .optional(),
})
export type ModelSettingsType = z.infer<typeof ModelSettingsSchema> // Infer the correct type from the schema

export const SsaoSettingsSchema = z.object({
  enabled: z.boolean().default(false),
  kernel_radius: z.number().min(0).max(32).default(8),
  min_distance: z.number().min(0).default(0.005),
  max_distance: z.number().min(0).default(0.1),
})
export type SsaoSettingsType = z.infer<typeof SsaoSettingsSchema>

export const GtaoSettingsSchema = z.object({
  enabled: z.boolean().default(false),
  /** AO radius in world units — scale to the scene (meters for architecture). */
  radius: z.number().min(0).default(1),
  thickness: z.number().min(0).default(1),
  distance_fall_off: z.number().min(0).default(1),
  scale: z.number().min(0).default(1),
  blend_intensity: z.number().min(0).max(2).default(1),
})
/**
 * GTAO is depth-and-normal based. It breaks on scenes with fat-line edge
 * overlays (LineSegments2 has no surface normals, so the AO prepass reads
 * garbage there — expect black blobs, worst on thin/far/animated geometry).
 * Prefer SSAO for edged scenes; reserve GTAO for plain, edge-free models.
 */
export type GtaoSettingsType = z.infer<typeof GtaoSettingsSchema>

export const PostProcessingSchema = z.object({
  ssao: SsaoSettingsSchema.optional(),
  gtao: GtaoSettingsSchema.optional(),
})
export type PostProcessingType = z.infer<typeof PostProcessingSchema>

export const SettingsSchema = z.object({
  environment: EnvironmentSchema.default({ type: 'none' }),
  models: z.array(ModelSettingsSchema).default([]),
  postprocessing: PostProcessingSchema.optional(),
})
export type SettingsType = z.infer<typeof SettingsSchema> // Infer the correct type from the schema
