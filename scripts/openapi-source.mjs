/** The contract as published on commerce-core's main branch. */
export const DEFAULT_OPENAPI_SOURCE =
  'https://raw.githubusercontent.com/ArtRiv/commerce-core/main/openapi.json';

/** `OPENAPI_SOURCE` takes a local file or a URL; empty counts as unset. */
export function openApiSource(env) {
  return env.OPENAPI_SOURCE || DEFAULT_OPENAPI_SOURCE;
}
