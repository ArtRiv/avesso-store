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
 * 4. The API is gone and a customer's access token has expired: each page of
 *    theirs tries to renew once, keeps the session and renders, with no loop.
 * 5. The API hangs again: the pages keep the products they have in cache.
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
const PAUSED = "Não conseguimos confirmar sua sessão agora";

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

/**
 * Opens a page as a browser does whose access token has expired, following
 * redirects and keeping cookies. The refresh cookie only goes to /api/auth.
 */
async function visitExpired(path) {
  const jar = new Map([
    ["av_session", "1"],
    ["av_rt", "outage-check"],
  ]);
  let url = new URL(path, STORE);

  for (let hop = 0; hop < 3; hop += 1) {
    const cookie = [...jar]
      .filter(([name]) => name !== "av_rt" || url.pathname.startsWith("/api/auth"))
      .map(([name, value]) => `${name}=${value}`)
      .join("; ");
    const response = await fetch(url, {
      headers: { cookie },
      redirect: "manual",
      signal: AbortSignal.timeout(PAGE_LIMIT_MS),
    });
    const html = await response.text();

    for (const line of response.headers.getSetCookie()) {
      const [, name, value] = /^([^=]+)=([^;]*)/.exec(line);

      if (value) jar.set(name, value);
      else jar.delete(name);
    }

    const location = response.headers.get("location");

    if (!location) return { status: response.status, html, jar, hops: hop };

    url = new URL(location, url);
  }

  throw new Error(`${path} keeps redirecting`);
}

async function expectPaused(path) {
  const { status, html, jar, hops } = await visitExpired(path);

  console.log(`${status} ${path} signed in, after ${hops} redirects`);

  const kept = ["av_session", "av_rt", "av_pause"].every((name) => jar.has(name));

  if (status !== 200 || hops !== 2 || !kept || !html.includes(PAUSED)) {
    throw new Error(`${path} should keep the session and say “${PAUSED}”`);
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

  // Nothing listens on the port here, so the renewal fails at once.
  await expectPaused("/sacola");
  await expectPaused("/checkout");
  await expectPaused("/minha-conta/pedidos");
  await expectPaused("/pedido/qualquer");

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
