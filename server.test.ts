import { afterAll, beforeAll, expect, test } from "bun:test";

// Uji integrasi: menjalankan server sungguhan di port acak dan berbicara lewat HTTP + WebSocket.
// Menunggu memakai peristiwa (pesan masuk / socket tertutup), bukan tidur dengan durasi tebakan.
const PORT = 3300 + Math.floor(Math.random() * 400);
const KEY = "kunci-uji-1234567";
const BASE = `http://127.0.0.1:${PORT}`;
let proc: Bun.Subprocess<"ignore", "pipe", "ignore">;

beforeAll(async () => {
  proc = Bun.spawn(["bun", "server.ts"], {
    cwd: import.meta.dir,
    env: { ...process.env, PORT: String(PORT), DISPLAY_KEY: KEY, MATCH_SECONDS: "60" },
    stdout: "pipe",
    stderr: "ignore",
  });
  // server siap saat baris alamat HP tercetak
  const decoder = new TextDecoder();
  let out = "";
  for await (const chunk of proc.stdout) {
    out += decoder.decode(chunk);
    if (out.includes("HP (scan QR)")) break;
  }
});

afterAll(() => proc.kill());

type Msg = Record<string, unknown>;

async function client() {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
  const opened = Promise.withResolvers<void>();
  const closedP = Promise.withResolvers<void>();
  const waiters: { pred: (m: Msg) => boolean; resolve: (m: Msg) => void }[] = [];
  const last: Record<string, Msg> = {};
  let snapshots = 0;
  let closed = false;
  ws.onopen = () => opened.resolve();
  ws.onerror = () => opened.reject(new Error("ws gagal"));
  ws.onclose = () => {
    closed = true;
    closedP.resolve();
  };
  ws.onmessage = (e) => {
    const m = JSON.parse(String(e.data)) as Msg;
    last[String(m.t)] = m;
    if (m.t === "s") snapshots++;
    const i = waiters.findIndex((w) => w.pred(m));
    if (i >= 0) waiters.splice(i, 1)[0].resolve(m);
  };
  await opened.promise;

  /** Menunggu pesan BARU (setelah dipanggil) yang memenuhi syarat. */
  const wait = (pred: (m: Msg) => boolean) => {
    const { promise, resolve } = Promise.withResolvers<Msg>();
    waiters.push({ pred, resolve });
    return promise;
  };
  const waitType = (t: string) => wait((m) => m.t === t);
  /** Menunggu n snapshot lagi (layar menerima ~30/detik) -> server pasti sudah memproses pesan sebelumnya. */
  const settle = async (n = 3) => {
    const target = snapshots + n;
    while (snapshots < target) await wait((m) => m.t === "s");
    return last.s;
  };
  return {
    ws,
    last,
    wait,
    waitType,
    settle,
    closed: closedP.promise,
    isClosed: () => closed,
    send: (m: Msg) => ws.send(JSON.stringify(m)),
  };
}

async function join(token: string, name: string) {
  const c = await client();
  const welcome = c.waitType("welcome");
  c.send({ t: "join", id: token, name });
  return { ...c, welcome: await welcome };
}

async function display() {
  const c = await client();
  const world = c.waitType("world");
  c.send({ t: "display", key: KEY });
  await world;
  return c;
}

test("halaman layar besar butuh kunci; HP (/play) tidak", async () => {
  const direct = await fetch(`${BASE}/`, { redirect: "manual" });
  expect(direct.status).toBe(302); // dari PC sendiri: dialihkan membawa kunci
  expect(direct.headers.get("location") ?? "").toContain(`key=${KEY}`);
  const via = { "x-forwarded-for": "9.9.9.9" }; // lewat proxy/tunnel
  expect((await fetch(`${BASE}/`, { headers: via })).status).toBe(403);
  expect((await fetch(`${BASE}/?key=salah`, { headers: via })).status).toBe(403);
  expect((await fetch(`${BASE}/?key=${KEY}`, { headers: via })).status).toBe(200);
  expect((await fetch(`${BASE}/play`)).status).toBe(200);
});

test("socket layar tanpa/salah kunci ditolak dan ditutup; kunci benar diterima", async () => {
  const bad = await client();
  const denied = bad.waitType("denied");
  bad.send({ t: "display", key: "salah" });
  await denied;
  await bad.closed;
  expect(bad.last.world).toBeUndefined();

  const none = await client();
  const denied2 = none.waitType("denied");
  none.send({ t: "display" });
  await denied2;

  const ok = await display();
  expect(ok.last.world).toBeDefined();
  await ok.settle(1);
  ok.ws.close();
});

test("pemain non-host tidak bisa mengatur target atau mengeluarkan orang; host bisa", async () => {
  const d = await display();
  const host = await join("token-host-0001", "Host");
  const other = await join("token-other-002", "Lain");

  other.send({ t: "target", n: 5 }); // bukan host
  expect((await d.settle()).nt).toBe(10);
  host.send({ t: "target", n: 5 });
  expect((await d.settle()).nt).toBe(5);

  const players = (await d.settle()).pl as { i: string; n: string }[];
  const otherId = players.find((p) => p.n === "Lain")!.i;
  other.send({ t: "kick", id: otherId }); // non-host mencoba kick
  expect(((await d.settle()).pl as unknown[]).length).toBe(2);

  const kicked = other.waitType("kicked");
  host.send({ t: "kick", id: otherId });
  await kicked;
  await other.closed;
  expect(((await d.settle()).pl as unknown[]).length).toBe(1);

  host.ws.close();
  d.ws.close();
});

test("host tidak bisa mengeluarkan dirinya sendiri", async () => {
  const d = await display();
  const host = await join("token-host-0003", "Solo");
  const hostId = ((await d.settle()).pl as { i: string }[]).find((p) => p.i)!.i;
  host.send({ t: "kick", id: hostId });
  expect(((await d.settle()).pl as unknown[]).length).toBeGreaterThanOrEqual(1);
  expect(host.isClosed()).toBe(false);
  host.ws.close();
  d.ws.close();
});
