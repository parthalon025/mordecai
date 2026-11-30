// A small checker for the basic JSON Schema keywords the contract files use
// (ADR 0007: basic keywords only). Test-only; returns one line per problem.
type Json = Record<string, unknown>;

export function schemaErrors(schema: Json, value: unknown, path = "$"): string[] {
  const out: string[] = [];
  const t = schema.type as string | undefined;
  const isObj = (v: unknown): v is Json => !!v && typeof v === "object" && !Array.isArray(v);
  if (t === "object" && !isObj(value)) return [`${path}: not an object`];
  if (t === "array" && !Array.isArray(value)) return [`${path}: not an array`];
  if (t === "string" && typeof value !== "string") return [`${path}: not a string`];
  if (t === "integer" && !Number.isInteger(value)) return [`${path}: not an integer`];
  if (t === "boolean" && typeof value !== "boolean") return [`${path}: not a boolean`];
  if (Array.isArray(schema.enum) && !schema.enum.includes(value)) out.push(`${path}: ${JSON.stringify(value)} not in enum`);
  if (typeof value === "string") {
    if (typeof schema.minLength === "number" && [...value].length < schema.minLength) out.push(`${path}: shorter than ${schema.minLength}`);
    if (typeof schema.maxLength === "number" && [...value].length > schema.maxLength) out.push(`${path}: longer than ${schema.maxLength}`);
  }
  if (typeof value === "number") {
    if (typeof schema.minimum === "number" && value < schema.minimum) out.push(`${path}: below ${schema.minimum}`);
    if (typeof schema.maximum === "number" && value > schema.maximum) out.push(`${path}: above ${schema.maximum}`);
  }
  if (Array.isArray(value)) {
    if (typeof schema.minItems === "number" && value.length < schema.minItems) out.push(`${path}: fewer than ${schema.minItems} items`);
    if (typeof schema.maxItems === "number" && value.length > schema.maxItems) out.push(`${path}: more than ${schema.maxItems} items`);
    if (schema.uniqueItems && new Set(value.map((v) => JSON.stringify(v))).size !== value.length) out.push(`${path}: items not unique`);
    if (isObj(schema.items)) value.forEach((v, i) => out.push(...schemaErrors(schema.items as Json, v, `${path}[${i}]`)));
  }
  if (isObj(value)) {
    const props = (schema.properties ?? {}) as Record<string, Json>;
    for (const k of (schema.required as string[] | undefined) ?? []) if (!(k in value)) out.push(`${path}.${k}: missing`);
    for (const [k, v] of Object.entries(value)) {
      if (props[k]) out.push(...schemaErrors(props[k]!, v, `${path}.${k}`));
      else if (schema.additionalProperties === false) out.push(`${path}.${k}: unknown field`);
    }
  }
  return out;
}
