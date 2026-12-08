// Slices of the JSON Schemas, for agents. The whole composition schema is about 450 KB (more than many models can hold) and the explainer's about
// 120 KB; an agent writing one scene or one layer needs only that variant. `mr schema --explainer --kind stat` and `mr schema --layer text` print
// it, and either flag without a value lists the names.
type Json = Record<string, any>;

/** The variants of the largest oneOf/anyOf list whose members are told apart by `properties[key].const` (for `type`, smaller lists such as a
 *  gradient's linear/radial exist too; the layer union is the largest). */
export function variantsOf(schema: Json, key: string): Json[] {
  const seen = new Set<unknown>(); let best: Json[] = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    const n = node as Json;
    for (const list of [n.oneOf, n.anyOf]) if (Array.isArray(list) && list.length > best.length && list.every(v => typeof v?.properties?.[key]?.const === 'string')) best = list;
    for (const value of Object.values(n)) walk(value);
  };
  walk(schema);
  return best;
}

/** The names a slice can be asked for. */
export const sliceNames = (schema: Json, key: string): string[] => variantsOf(schema, key).map(v => String(v.properties[key].const));

/** One variant, with the definitions it refers to, so the slice stands on its own. Throws with the valid names when there is no such variant. */
export function schemaSlice(schema: Json, key: string, name: string): Json {
  const variants = variantsOf(schema, key), found = variants.find(v => v.properties[key].const === name);
  if (!found) throw new Error(`No ${key} "${name}". ${key === 'kind' ? 'Scene kinds' : 'Layer types'}: ${variants.map(v => v.properties[key].const).join(', ')}`);
  const refs = new Set<string>(), collect = (node: unknown) => { if (!node || typeof node !== 'object') return; for (const [k, v] of Object.entries(node as Json)) { if (k === '$ref' && typeof v === 'string' && v.startsWith('#/$defs/')) refs.add(v.slice(8)); else collect(v); } };
  collect(found);
  const defs = Object.fromEntries([...refs].filter(r => schema.$defs?.[r]).map(r => [r, schema.$defs[r]]));
  return { $schema: schema.$schema, description: `The "${name}" ${key === 'kind' ? 'scene' : 'layer'} only. The whole schema: mr schema${key === 'kind' ? ' --explainer' : ''}.`, ...found, ...(Object.keys(defs).length ? { $defs: defs } : {}) };
}
