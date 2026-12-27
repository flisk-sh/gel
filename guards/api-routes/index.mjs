// api-routes: a test compares the routes in the code with the OpenAPI file, or the file is made from the routes. Without one the description
// falls behind on the first change, and nobody notices. GEL can't run the project, so it looks for the test.
import { findApi, isBuild, isTest, sources, specFiles } from "../../lib/api-file.mjs";

export const name = "api-routes";
// libraries that write the description from the routes, or refuse a call that is not in it
const FROM_ROUTES = /@hono\/zod-openapi|hono-openapi|@fastify\/swagger|@nestjs\/swagger|@asteasolutions\/zod-to-openapi|express-openapi|openapi-backend|swagger-jsdoc|\btsoa\b|@elysiajs\/swagger|@ts-rest\/open-api|trpc-openapi|chanfana|itty-router-openapi/;
const TOOLS = /\b(?:schemathesis|dredd|portman|openapi-(?:response|request)-validator|jest-openapi|chai-openapi-response-validator)\b/;
const TEST_FILE = (f) => (isTest(f) || /(^|\/)test_[^/]*\.py$|_test\.(?:py|go|rb)$|_spec\.rb$/.test(f)) && !/(^|\/)node_modules\//.test(f);

export function run({ files, read }) {
  const api = findApi(files, read);
  const specs = specFiles(files);
  const made = sources(files).find((f) => /["'`]?openapi["'`]?\s*:\s*["'`]3\./.test(read(f) ?? ""));
  if (!api || (!specs.length && !made)) return { pass: true, findings: [] };
  const package_ = files.filter((f) => /(^|\/)package\.json$/.test(f) && !isBuild(f)).map((f) => read(f) ?? "").join("\n");
  const compared = FROM_ROUTES.test(package_) || TOOLS.test(package_)
    || files.some((f) => TEST_FILE(f) && /openapi|swagger/i.test(read(f) ?? "") && /\bpaths\b/.test(read(f)))
    || files.some((f) => /^\.github\/workflows\//.test(f) && TOOLS.test(read(f) ?? ""));
  if (compared) return { pass: true, findings: [] };
  return { pass: false, findings: [{ file: specs[0] ?? made, line: 1, message: `no test compares this description with the routes in ${api}: the two drift apart without a sign` }] };
}
