import { writeFileSync } from "node:fs";
import Ajv2020 from "ajv/dist/2020.js";
import standalone from "ajv/dist/standalone/index.js";
import { schemas } from "@platform/contracts";
const ajv = new Ajv2020({
  strict: true,
  ownProperties: true,
  coerceTypes: false,
  useDefaults: false,
  removeAdditional: false,
  code: { source: true, esm: true },
});
const exportsByName = {};
for (const [name, schema] of Object.entries(schemas)) {
  ajv.addSchema(schema);
  exportsByName[name] = schema.$id;
}
const code = standalone(ajv, exportsByName);
if (/\brequire\(/.test(code))
  throw new Error("Standalone output needs a runtime helper");
writeFileSync(
  new URL("../packages/core/dist/validators.js", import.meta.url),
  code,
);
