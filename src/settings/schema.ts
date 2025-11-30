import { z } from 'zod'

// Define the Zod schema for settings
export const SunSettingsSchema = z.object({
  color: z.number().default(0xff0000),
  intensity: z.number().default(1),
  position: z.tuple([z.number(), z.number(), z.number()]).default([10, 10, 10]),
  shadow: z.boolean().default(true),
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

export const SettingsSchema = z.object({
  environment: EnvironmentSchema.default({ type: 'none' }),
  models: z.array(ModelSettingsSchema).default([]),
})
export type SettingsType = z.infer<typeof SettingsSchema> // Infer the correct type from the schema
