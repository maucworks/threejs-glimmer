import { z } from "zod";

// Define the Zod schema for settings
export const SunSettingsSchema = z.object({
  color: z.number().default(0xffffff),
  intensity: z.number().default(1),
  position: z.tuple([z.number(), z.number(), z.number()]).default([10, 10, 10]),
  shadow: z.boolean().default(true),
});

export const EnvironmentSchema = z.object({
  type: z.enum(["sky", "hdr", "ultra", "room", "none"]).default("none"),
  url: z.string().optional(),
  sun: SunSettingsSchema.optional(),
});

export const ModelSettingsSchema = z.object({
  url: z.string(),
  color: z.number().optional(),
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
});

export const SettingsSchema = z.object({
  shadows: z.boolean().default(true),
  background_color: z.number().default(0x222222),
  environment: EnvironmentSchema.default({ type: "none" }),
  models: z.array(ModelSettingsSchema).default([]),
});

