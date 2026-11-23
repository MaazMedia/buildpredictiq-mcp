/**
 * Minimal Zod → JSON Schema converter, scoped to the shapes used by this MCP
 * server (objects of strings/numbers/booleans/arrays/nested objects, with
 * optional fields and descriptions). This avoids pulling in an extra runtime
 * dep for a very narrow need.
 */
import {
  z,
  ZodArray,
  ZodBoolean,
  ZodDefault,
  ZodNumber,
  ZodObject,
  ZodOptional,
  ZodString,
  ZodTypeAny,
} from "zod";

export type JsonSchema = {
  type?: string;
  description?: string;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  additionalProperties?: boolean;
  format?: string;
  enum?: unknown[];
  [key: string]: unknown;
};

function convert(schema: ZodTypeAny): JsonSchema {
  const description = schema._def.description as string | undefined;
  let node: JsonSchema;

  if (schema instanceof ZodString) {
    node = { type: "string" };
    const checks = (schema as any)._def.checks as Array<{ kind: string }> | undefined;
    if (checks?.some((c) => c.kind === "email")) node.format = "email";
  } else if (schema instanceof ZodNumber) {
    node = { type: "number" };
  } else if (schema instanceof ZodBoolean) {
    node = { type: "boolean" };
  } else if (schema instanceof ZodArray) {
    node = { type: "array", items: convert(schema.element) };
  } else if (schema instanceof ZodObject) {
    const shape = schema.shape as Record<string, ZodTypeAny>;
    const properties: Record<string, JsonSchema> = {};
    const required: string[] = [];
    for (const [key, value] of Object.entries(shape)) {
      properties[key] = convert(value);
      if (!(value instanceof ZodOptional) && !(value instanceof ZodDefault)) {
        required.push(key);
      }
    }
    node = {
      type: "object",
      properties,
      ...(required.length ? { required } : {}),
      additionalProperties: false,
    };
  } else if (schema instanceof ZodOptional) {
    node = convert(schema.unwrap());
  } else if (schema instanceof ZodDefault) {
    node = convert(schema._def.innerType);
  } else {
    // Fallback — accept anything.
    node = {};
  }

  if (description && !node.description) node.description = description;
  return node;
}

export function zodToJsonSchema(schema: ZodTypeAny): JsonSchema {
  return convert(schema);
}

// Prevent "unused import" in tsc strict mode in some TS versions.
void z;
