/**
 * Proves that the store builds, answers and recovers without a working API.
 *
 *   pnpm test:outage     (ports 3099 and 5173 must be free)
 *
 * 1. `next build` against an API that accepts connections and never answers.
 * 2. `next start` against the same API: every page answers in a few seconds,
 *    the policies with their text, the home and the catalogue with the notice.
 * 3. The mock backend takes the same port: the same pages show their products
 *    without a restart, so no failure was kept as the page.
 * 4. The API hangs again: the pages keep the products they have in cache.
 *
 * It clears Next's fetch cache first. With products in it the store would
 * serve those instead, which is the better outcome and not the one under test.
 */
import { spawn } from "node:child_process";
import { rmSync } from "node:fs";
import { createServer } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";

const API_PORT = 3099;
const STORE = "http://localhost:5173";
const NEXT = "node_modules/next/dist/bin/next";
const BUILD_LIMIT_MS = 5 * 60_000;
/** One brief timeout (src/lib/api/client.ts), plus room for a slow machine. */
const PAGE_LIMIT_MS = 9_000;
const NOTICE = "As peças não carregaram";

const env = { ...process.env, API_URL: `http://localhost:${API_PORT}` };
const children = [];

function run(args) {
  const child = spawn(process.execPath, args, { env, stdio: "inherit" });

  children.push(child);

  return child;
}

async function read(path) {
  const startedAt = Date.now();
  const response = await fetch(STORE + path, {
    signal: AbortSignal.timeout(PAGE_LIMIT_MS),
  });
  const html = await response.text();

  console.log(`${response.status} ${path} ${Date.now() - startedAt}ms`);

  return { status: response.status, html };
}

async function expectPage(path, text, { absent } = {}) {
  const { status, html } = await read(path);

  if (status !== 200 || !html.includes(text) || (absent && html.includes(absent))) {
    throw new Error(`${path} should answer 200 with “${text}”`);
  }
}

async function until(check, limitMs) {
  const deadline = Date.now() + limitMs;

  for (;;) {
    try {
      return await check();
    } catch (error) {
      if (Date.now() > deadline) throw error;
      await sleep(500);
    }
  }
}

/** Accepts every connection and never answers. */
async function hang() {
  const server = createServer(() => {});

  await new Promise((resolve, reject) => {
    server.once("error", reject).listen(API_PORT, resolve);
  });

  return () =>
    new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    });
}

let answerAgain;

try {
  rmSync(".next/cache/fetch-cache", { recursive: true, force: true });
  answerAgain = await hang();

  const build = run([NEXT, "build"]);
  const code = await Promise.race([
    new Promise((resolve) => build.once("exit", resolve)),
    sleep(BUILD_LIMIT_MS, "timeout", { ref: false }),
  ]);

  if (code !== 0) throw new Error(`build failed: ${code}`);

  run([NEXT, "start", "-p", "5173"]);
  await until(() => fetch(`${STORE}/favicon.ico`), 30_000);

  // More than one round: a limit that holds only most of the time would pass
  // a single one (see `within` in src/lib/api/client.ts).
  for (let round = 0; round < 3; round += 1) {
    await expectPage("/privacidade", "Política de Privacidade");
    await expectPage("/termos", "Termos de Uso");
    await expectPage("/trocas-e-devolucoes", "Trocas");
    await expectPage("/", NOTICE);
    await expectPage("/catalogo", NOTICE);
  }

  await answerAgain();

  const mock = run(["e2e/mock-backend.mjs"]);

  await until(
    () => expectPage("/", "Moletom Careca Preto", { absent: NOTICE }),
    20_000,
  );
  await expectPage("/catalogo", "Moletom Careca Preto", { absent: NOTICE });

  const stopped = new Promise((resolve) => mock.once("exit", resolve));

  mock.kill();
  await stopped;
  answerAgain = await hang();
  await expectPage("/", "Moletom Careca Preto", { absent: NOTICE });
  await expectPage("/catalogo", "Moletom Careca Preto", { absent: NOTICE });

  console.log("outage check passed");
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  for (const child of children) child.kill();
  await answerAgain?.();
}
