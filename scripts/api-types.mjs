/**
 * Regenerates src/lib/api/schema.d.ts from a commerce-core OpenAPI document.
 *
 * The generated file is committed, and it is the only place request and
 * response types are allowed to come from: the backend's CI verifies its
 * openapi.json on every PR, so the document is the one description of the API
 * that cannot drift in silence. A hand-written type has no such guarantee.
 *
 *   pnpm api:types
 *
 * Reads the contract on commerce-core's main branch. To use another one, such
 * as a change not merged yet, set OPENAPI_SOURCE to a local file or a URL:
 *
 *   OPENAPI_SOURCE=../commerce-core/openapi.json pnpm api:types
 */

import { execFileSync } from 'node:child_process';

import { openApiSource } from './openapi-source.mjs';

const OUT = 'src/lib/api/schema.d.ts';
const source = openApiSource(process.env);

console.log(`Generating ${OUT} from ${source}`);

execFileSync('openapi-typescript', [source, '-o', OUT], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
