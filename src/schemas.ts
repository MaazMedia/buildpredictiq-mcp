import { z } from "zod";

export const ProjectSchema = z.object({
  name: z.string().min(1),
  location: z.string().min(1).describe("Site location, for example Parramatta NSW"),
  type: z.string().default("Not specified").describe("Project type, for example Residential or Commercial High-Rise"),
  budget: z.string().default("Not specified").describe("Budget in AUD, for example $12,000,000"),
  timeline: z.string().default("Not specified").describe("Programme, for example 18 months"),
  phase: z.string().default("Not specified").describe("Current phase, for example Pre-Construction"),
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
  sessionId: z.string().min(1).describe("Stripe checkout session id, starts with cs_"),
});

export const ListProjectsInput = z.object({
  limit: z.number().int().min(1).max(100).default(25).describe("How many to return. Default 25."),
});

export const ProjectIdInput = z.object({
  id: z.string().regex(/^\d+$/, "id must be a number from list_projects").describe("Analysis id from list_projects"),
});
