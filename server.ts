import { timingSafeEqual } from "node:crypto";
import { networkInterfaces } from "node:os";
import { join, normalize } from "node:path";
import qrcode from "qrcode-generator";
import { CFG, Game, SHIOS, type GameEvent } from "./game";

const PORT = Number(process.env.PORT ?? 3000);
const PUBLIC = join(import.meta.dir, "public");

// Kunci layar besar: hanya halaman/socket yang membawa kunci ini yang boleh memegang kontrol (mulai, reset, target, bot).
const DISPLAY_KEY = process.env.DISPLAY_KEY ?? crypto.randomUUID().replace(/-/g, "").slice(0, 16);

function keyOk(k: unknown): boolean {
  return typeof k === "string" && k.length === DISPLAY_KEY.length && timingSafeEqual(Buffer.from(k), Buffer.from(DISPLAY_KEY));
}

/** Permintaan langsung dari PC server itu sendiri (bukan lewat proxy/tunnel yang juga tiba dari loopback). */
function isLocalDirect(req: Request, srv: Bun.Server<WsData>): boolean {
  const ip = srv.requestIP(req)?.address ?? "";
  const loopback = ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1";
  const proxied = ["x-forwarded-for", "x-real-ip", "forwarded", "cf-connecting-ip"].some((h) => req.headers.has(h));
  return loopback && !proxied;
}

// ---- alamat yang akan di-scan HP ----

function lanIps(): string[] {
  const score = (ip: string) =>
    ip.startsWith("192.168.") ? 0 : ip.startsWith("10.") ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 2 : 3;
  const ips: string[] = [];
  for (const list of Object.values(networkInterfaces()))
    for (const i of list ?? []) if (i.family === "IPv4" && !i.internal) ips.push(i.address);
  return ips.sort((a, b) => score(a) - score(b));
}

const ips = lanIps();
const LAN_JOIN_URL = process.env.PUBLIC_URL ?? `http://${ips[0] ?? "localhost"}:${PORT}/play`;

/** URL join untuk QR. Dibuka lewat localhost -> alamat LAN; lewat domain/tunnel/proxy -> domain itu sendiri. */
function joinUrlFor(req: Request, url: URL): string {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL;
  if (["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) return LAN_JOIN_URL;
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0].trim() ?? url.protocol.slice(0, -1);
  return `${proto}://${url.host}/play`;
}

function qrSvg(text: string): string {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const q = 3; // quiet zone
  let d = "";
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + q} ${r + q}h1v1h-1z`;
  const s = n + q * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}" shape-rendering="crispEdges"><rect width="${s}" height="${s}" fill="#fff"/><path d="${d}"/></svg>`;
}

// ---- game ----

CFG.MATCH_T = Number(process.env.MATCH_SECONDS ?? CFG.MATCH_T); // durasi match, mis. MATCH_SECONDS=20 untuk uji cepat
CFG.BOT_SKILL = Math.min(1, Math.max(0, Number(process.env.BOT_SKILL ?? CFG.BOT_SKILL))); // 0 pemula .. 1 jago, mis. BOT_SKILL=0.6 bun start
const game = new Game();
const sockets = new Map<string, Bun.ServerWebSocket<WsData>>(); // id pemain -> socket
let pendingEvents: GameEvent[] = [];

interface WsData {
  role: "none" | "display" | "player";
  pid: string | null;
}

const send = (ws: Bun.ServerWebSocket<WsData>, m: unknown): void => {
  ws.send(JSON.stringify(m));
};

const server = Bun.serve<WsData>({
  port: PORT,
  hostname: "::", // dual-stack: IPv4 (LAN) + IPv6 (cloudflared meresolve localhost ke ::1)
  fetch(req, srv) {
    const url = new URL(req.url);
    if (url.pathname === "/ws") {
      return srv.upgrade(req, { data: { role: "none", pid: null } }) ? undefined : new Response("upgrade gagal", { status: 400 });
    }
    if (url.pathname === "/api/info") return Response.json({ joinUrl: joinUrlFor(req, url) });
    if (url.pathname === "/api/shios") return Response.json({ shios: SHIOS, taken: game.takenShios() });
    if (url.pathname === "/qr.svg") {
      return new Response(qrSvg(joinUrlFor(req, url)), { headers: { "content-type": "image/svg+xml" } });
    }
    if (url.pathname === "/" || url.pathname === "/display.html") {
      if (!keyOk(url.searchParams.get("key"))) {
        if (isLocalDirect(req, srv)) return Response.redirect(`${url.origin}/?key=${DISPLAY_KEY}`, 302);
        return new Response("Layar besar butuh kunci. Buka alamat 'Layar besar' yang dicetak di terminal server (ada ?key=...).", { status: 403 });
      }
    }
    let path = url.pathname === "/" ? "/display.html" : url.pathname === "/play" ? "/play.html" : url.pathname;
    path = normalize(join(PUBLIC, path));
    if (!path.startsWith(PUBLIC + "/")) return new Response("forbidden", { status: 403 });
    const f = Bun.file(path);
    return f.exists().then((ok) => (ok ? new Response(f, { headers: { "cache-control": "no-cache" } }) : new Response("not found", { status: 404 })));
  },
  websocket: {
    open() {},
    message(ws, raw) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (!parsed || typeof parsed !== "object") return;
      const m = parsed as Record<string, unknown>; // field dicek per-case di bawah
      const d = ws.data;
      const isDisplay = d.role === "display";
      const isHost = d.pid !== null && game.hostId() === d.pid;
      switch (m.t) {
        case "display":
          if (!keyOk(m.key)) {
            send(ws, { t: "denied" });
            ws.close();
            return;
          }
          d.role = "display";
          ws.subscribe("display");
          send(ws, { t: "world", ...game.world() });
          send(ws, { t: "s", ...game.snapshot(), ev: [] });
          break;
        case "join": {
          const token = String(m.id ?? "");
          if (token.length < 8 || token.length > 64) return;
          const name =
            String(m.name ?? "")
              .replace(/[\u0000-\u001f<>]/g, "")
              .trim()
              .slice(0, 12) || "Pemain";
          const shio = typeof m.shio === "number" ? m.shio : undefined;
          if (shio !== undefined && !game.shioAvailable(shio, token)) return send(ws, { t: "taken", taken: game.takenShios() });
          const p = game.join(token, name, shio);
          if (!p) return send(ws, { t: "full" });
          const old = sockets.get(p.id);
          if (old && old !== ws) {
            old.data.pid = null;
            old.close();
          }
          sockets.set(p.id, ws);
          d.role = "player";
          d.pid = p.id;
          send(ws, { t: "welcome", name: p.name, color: p.color, shio: p.shio });
          send(ws, { t: "me", ...game.me(p.id) });
          break;
        }
        case "in":
          if (d.pid) game.setInput(d.pid, Number(m.x), Number(m.y));
          break;
        case "jump":
          if (d.pid) game.jump(d.pid);
          break;
        case "start":
          if (isDisplay || isHost) game.start();
          break;
        case "bot":
          if ((isDisplay || isHost) && game.idle) game.addBot();
          break;
        case "clearBots":
          if ((isDisplay || isHost) && game.idle) game.clearBots();
          break;
        case "target":
          if (isDisplay || isHost) game.setTarget(Number(m.n));
          break;
        case "reset":
          if (isDisplay || (isHost && game.phase === "matchEnd")) game.toLobby(); // host: dari layar akhir kembali ke lobi
          break;
        case "kick": {
          if (!(isDisplay || isHost) || typeof m.id !== "string" || m.id === d.pid) break;
          const gone = game.kick(m.id);
          const s = gone && sockets.get(gone.id);
          if (s) {
            send(s, { t: "kicked" });
            s.data.pid = null;
            sockets.delete(gone.id);
            s.close();
          }
          break;
        }
      }
    },
    close(ws) {
      const pid = ws.data.pid;
      if (pid && sockets.get(pid) === ws) {
        sockets.delete(pid);
        game.disconnect(pid);
      }
    },
  },
});

// ---- loop ----

const STEP = 1 / 60;
let last = performance.now();
let acc = 0;
let n = 0;

function flushEvents() {
  for (const e of game.drainEvents()) {
    pendingEvents.push(e);
    for (const id of e.ids) {
      const ws = sockets.get(id);
      if (ws) send(ws, { t: "ev", k: e.k, p: e.p });
    }
  }
}

setInterval(() => {
  const now = performance.now();
  acc += Math.min(0.1, (now - last) / 1000);
  last = now;
  while (acc >= STEP) {
    acc -= STEP;
    game.tick(STEP);
    flushEvents();
    n++;
    if (n % 2 === 0 && server.subscriberCount("display") > 0) {
      server.publish("display", JSON.stringify({ t: "s", ...game.snapshot(), ev: pendingEvents }));
      pendingEvents = [];
    }
    if (n % 4 === 0) for (const [id, ws] of sockets) send(ws, { t: "me", ...game.me(id) });
  }
}, 8);

console.log(`\n  Layar besar  : http://localhost:${PORT}/        (otomatis membawa kunci bila dibuka dari PC ini)`);
console.log(`  Kunci layar  : ?key=${DISPLAY_KEY}   (perlu bila layar dibuka lewat LAN / tunnel)`);
console.log(`  HP (scan QR) : ${LAN_JOIN_URL}`);
if (ips.length > 1) console.log(`  (IP lain     : ${ips.slice(1).join(", ")} — set PUBLIC_URL jika QR salah)`);
console.log();
