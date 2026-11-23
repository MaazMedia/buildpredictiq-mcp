import { z } from "zod";

export const ProjectSchema = z.object({
  name: z.string().min(1),
  type: z.string(),
  location: z.string().min(1),
  budget: z.string(),
  timeline: z.string(),
  phase: z.string(),
});
export type Project = z.infer<typeof ProjectSchema>;

export const UploadedFileSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.string(),
  size: z.number(),
  data: z.string().describe("base64-encoded file bytes"),
  preview: z.string().optional(),
});
export type UploadedFile = z.infer<typeof UploadedFileSchema>;

export const AnalyzeRiskInput = z.object({
  project: ProjectSchema,
  textInput: z.string().optional(),
  files: z.array(UploadedFileSchema).optional(),
});

export const SignInInput = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const CheckoutInput = z.object({
  planId: z.string().min(1).describe("Stripe price ID (planId alias)"),
});

export const VerifyPaymentInput = z.object({
  sessionId: z.string().min(1),
  userId: z.string().min(1),
  email: z.string().email(),
});
