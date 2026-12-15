import { z } from "zod";

import { MAX_INSTRUCTION_BYTES, utf8ByteLength } from "@/lib/text";
import type { PromptInput } from "@/types/agent";

export const promptNameMax = 120;

export const promptSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required.")
    .max(promptNameMax, `Keep the name under ${promptNameMax} characters.`),
  content: z
    .string()
    .trim()
    .min(1, "Content is required.")
    .refine(
      (value) => utf8ByteLength(value) <= MAX_INSTRUCTION_BYTES,
      `Keep the prompt under ${MAX_INSTRUCTION_BYTES} bytes.`,
    ),
});

export type PromptValues = z.infer<typeof promptSchema>;

export const promptDefaults: PromptValues = {
  name: "",
  content: "",
};

export function promptInput(values: PromptValues): PromptInput {
  return {
    name: values.name.trim(),
    content: values.content.trim(),
  };
}
