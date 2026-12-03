import { z } from 'zod'
import { SettingsSchema } from '../settings/schema'

/**
 * Schema for annotation objects within a story slide
 */
export const AnnotationSchema = z.object({
  type: z.enum(['2d', '3d']),
  position: z.tuple([z.number(), z.number(), z.number()]), // [x, y, z] in 3D world coordinates
  content: z.string(), // HTML for 2D, plain text for 3D
  style: z.record(z.string()).optional(), // CSS properties for 2D annotations
  anchor: z
    .object({
      model_url: z.string(), // URL of the model the anchor is attached to
      local_position: z.tuple([z.number(), z.number(), z.number()]), // Position in model's local space
    })
    .optional(), // Optional anchor for 3D annotations
})

export type AnnotationType = z.infer<typeof AnnotationSchema>

/**
 * Schema for section box bounds
 */
export const SectionBoxBoundsSchema = z.object({
  min: z.object({
    x: z.number(),
    y: z.number(),
    z: z.number(),
  }),
  max: z.object({
    x: z.number(),
    y: z.number(),
    z: z.number(),
  }),
})

export type SectionBoxBoundsType = z.infer<typeof SectionBoxBoundsSchema>

/**
 * Schema for transition configuration
 */
export const TransitionSchema = z.object({
  duration: z.number().min(0, 'Transition duration must be >= 0').default(1000), // milliseconds, 0 = instant cut
  easing: z.string().default('linear'), // 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out' (unknown falls back to linear)
})

export type TransitionType = z.infer<typeof TransitionSchema>

/**
 * Schema for a single slide in the story
 */
export const StorySlideSchema = z.object({
  id: z.string(),
  title: z.string().optional(),
  description: z.string().optional(),

  // Glimmer settings to apply for this slide
  settings: SettingsSchema.partial(),

  // Camera configuration
  camera: z.object({
    position: z.tuple([z.number(), z.number(), z.number()]),
    target: z.tuple([z.number(), z.number(), z.number()]),
  }),

  // Optional annotations
  annotations: z.array(AnnotationSchema).optional(),

  // Optional per-slide transition (overrides the story default)
  transition: TransitionSchema.optional(),

  // Optional section box
  section_box: SectionBoxBoundsSchema.optional(),
  section_box_enabled: z.boolean().optional().default(false),
})

export type StorySlideType = z.infer<typeof StorySlideSchema>

/**
 * Schema for the complete story
 */
export const StorySchema = z.object({
  version: z.string().default('1.0.0'),
  title: z.string(),
  description: z.string().optional(),
  slides: z.array(StorySlideSchema).min(1, 'Story must have at least one slide'),

  // Optional: default transition settings (for future transitions)
  transition: TransitionSchema.optional(),
})

export type StoryType = z.infer<typeof StorySchema>
