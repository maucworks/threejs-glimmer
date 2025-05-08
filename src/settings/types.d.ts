import { z } from "zod";
import { SettingsSchema } from "./settings";
// TypeScript type for settings inferred from Zod schema
export type SettingsType = z.infer<typeof SettingsSchema>;

export type AnimationCallback = (delta: number) => void;
