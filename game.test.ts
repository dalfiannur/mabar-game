import { expect, test } from "bun:test";
import { CFG, Game } from "./game";

const run = (g: Game, sec: number) => {
  for (let i = 0; i < sec * 60; i++) g.tick(1 / 60);
};

/** Mulai match 2 pemain dan lewati hitung mundur. */
function setup() {
  const g = new Game();
  const a = g.join("token-aaaaaaaa", "A")!;
  const b = g.join("token-bbbbbbbb", "B")!;
  expect(g.start()).toBe(true);
  run(g, CFG.COUNTDOWN + 0.1);
  expect(g.phase).toBe("playing");
  // jauhkan dari jebakan & item acak supaya tes deterministik
  g.items = [];
  g.envT = 1e9;
  g.bombT = 1e9;
  return { g, a, b };
}

test("start butuh minimal 2 pemain; reconnect memakai token yang sama", () => {
  const g = new Game();
  const a = g.join("token-aaaaaaaa", "A")!;
  expect(g.start()).toBe(false);
  expect(g.join("token-aaaaaaaa", "A2")!.id).toBe(a.id);
});

/** Taruh bom mendarat dengan sumbu hampir habis, lalu biarkan meledak. */
function explodeAt(g: Game, x: number) {
  g.items.push({ id: 100 + g.items.length, k: "bomb", x, y: CFG.FLOOR - CFG.BOMB_R, vy: 0, landed: true, t: 0.01 });
  run(g, 0.05);
}

test("terkena bom mengurangi nyawa lalu respawn kebal sementara", () => {
  const { g, a } = setup();
  a.x = 400;
  a.y = CFG.FLOOR - CFG.PR;
  explodeAt(g, 400);
  expect(a.lives).toBe(CFG.LIVES - 1);
  expect(a.state).toBe("dead");
  run(g, CFG.RESPAWN + 0.1);
  expect(a.state).toBe("alive");
  expect(a.inv).toBeGreaterThan(0);
});

test("pemain kebal tidak kehilangan nyawa oleh bom", () => {
  const { g, a } = setup();
  a.x = 400;
  a.y = CFG.FLOOR - CFG.PR;
  a.inv = 1;
  explodeAt(g, 400);
  expect(a.lives).toBe(CFG.LIVES);
  expect(a.state).toBe("alive");
});

test("nyawa habis -> match selesai bila semua pemain habis nyawa", () => {
  const { g, a, b } = setup();
  a.lives = 1;
  b.lives = 1;
  a.x = 620;
  b.x = 780;
  a.y = b.y = CFG.FLOOR - CFG.PR;
  explodeAt(g, 700);
  expect(a.lives).toBe(0);
  expect(b.lives).toBe(0);
  expect(g.phase).toBe("matchEnd");
});

test("pemain tanpa nyawa tetap out saat yang lain masih bermain", () => {
  const { g, a, b } = setup();
  a.lives = 1;
  a.x = 400;
  a.y = CFG.FLOOR - CFG.PR;
  b.x = 1500; // jauh dari bom
  b.y = CFG.FLOOR - CFG.PR;
  explodeAt(g, 400);
  expect(a.state).toBe("out");
  run(g, CFG.RESPAWN + 1);
  expect(a.state).toBe("out");
  expect(g.phase).toBe("playing");
});

test("amplop menambah skor dan memberi power; emas lebih besar", () => {
  const { g, a } = setup();
  g.items.push({ id: 1, k: "gold", x: a.x, y: a.y, vy: 0, landed: true, t: 5 });
  run(g, 0.02);
  expect(a.score).toBe(3);
  expect(a.power).toBeGreaterThan(CFG.POWER_T - 0.1);
  g.items.push({ id: 2, k: "env", x: a.x, y: a.y, vy: 0, landed: true, t: 5 });
  run(g, 0.02);
  expect(a.score).toBe(4);
});

test("pemain berkekuatan mendorong lawan lebih jauh daripada tabrakan biasa", () => {
  const shove = (power: number) => {
    const { g, a, b } = setup();
    a.x = 700;
    b.x = 700 + CFG.PR * 2 + 2;
    a.y = b.y = CFG.FLOOR - CFG.PR;
    a.vx = 300;
    b.vx = 0;
    a.power = power;
    g.tick(1 / 60);
    g.tick(1 / 60);
    return b.vx;
  };
  expect(shove(CFG.POWER_T)).toBeGreaterThan(shove(0) * 1.3);
});

test("bom meledak: membunuh yang dekat, mendorong yang agak jauh", () => {
  const { g, a, b } = setup();
  a.x = 400;
  b.x = 400 + (CFG.BOMB_KILL + 60);
  a.y = b.y = CFG.FLOOR - CFG.PR;
  g.items.push({ id: 9, k: "bomb", x: 400, y: CFG.FLOOR - CFG.BOMB_R, vy: 0, landed: true, t: 0.01 });
  run(g, 0.05);
  expect(a.lives).toBe(CFG.LIVES - 1);
  expect(b.lives).toBe(CFG.LIVES);
  expect(b.vx).toBeGreaterThan(50);
});

test("waktu habis: pemilik skor tertinggi menang", () => {
  const { g, a } = setup();
  a.score = 5;
  g.timeLeft = 0.01;
  run(g, 0.05);
  expect(g.phase).toBe("matchEnd");
  expect(g.winners).toEqual([a.id]);
});

test("tabrakan keras lalu korban kena bom: penabrak dapat poin kredit", () => {
  const { g, a, b } = setup();
  a.x = 700;
  b.x = 700 + CFG.PR * 2 + 2;
  a.y = b.y = CFG.FLOOR - CFG.PR;
  a.vx = 600;
  a.inv = 5; // kebal supaya ledakan di dekatnya hanya mengenai b
  run(g, 0.1);
  expect(b.lastHitBy).toBe(a.id);
  explodeAt(g, b.x);
  expect(b.lives).toBe(CFG.LIVES - 1);
  expect(a.score).toBe(CFG.TRAP_CREDIT);
  expect(a.stats.traps).toBe(1);
});

test("kredit kedaluwarsa: bom setelah CREDIT_T tidak memberi poin", () => {
  const { g, a, b } = setup();
  b.lastHitBy = a.id;
  b.lastHitT = CFG.CREDIT_T;
  b.x = 1200;
  a.x = 200;
  a.y = b.y = CFG.FLOOR - CFG.PR;
  run(g, CFG.CREDIT_T + 0.2);
  explodeAt(g, 1200);
  expect(b.lives).toBe(CFG.LIVES - 1);
  expect(a.score).toBe(0);
});

test("kehilangan nyawa menjatuhkan 1 poin sebagai amplop yang bisa direbut", () => {
  const { g, a, b } = setup();
  a.score = 2;
  a.x = 400;
  a.y = CFG.FLOOR - CFG.PR;
  b.x = 1500;
  explodeAt(g, 400);
  expect(a.score).toBe(1);
  expect(g.items.filter((i) => i.k === "env")).toHaveLength(1);
  // skor 0 tidak menjatuhkan apa-apa dan tidak negatif
  g.items = [];
  b.score = 0;
  b.x = 1200;
  b.y = CFG.FLOOR - CFG.PR;
  explodeAt(g, 1200);
  expect(b.score).toBe(0);
  expect(g.items.filter((i) => i.k === "env")).toHaveLength(0);
});

test("kemenangan sesi bertahan antar match dan setelah keluar-masuk dengan token sama", () => {
  const { g, a } = setup();
  a.score = 5;
  g.timeLeft = 0.01;
  run(g, 0.05);
  expect(a.wins).toBe(1);
  g.disconnect(a.id); // di matchEnd pemain dihapus
  const back = g.join("token-aaaaaaaa", "A")!;
  expect(back.wins).toBe(1);
});

test("penghargaan: satu pemenang per kategori, seri tidak dapat", () => {
  const { g, a, b } = setup();
  a.stats.traps = 2;
  b.stats.traps = 1;
  a.stats.golds = 1;
  b.stats.golds = 1; // seri -> tidak ada penghargaan
  g.timeLeft = 0.01;
  run(g, 0.05);
  const titles = g.awards.map((w) => w.t);
  expect(titles).toContain("Raja Jebakan");
  expect(g.awards.find((w) => w.t === "Raja Jebakan")!.i).toBe(a.id);
  expect(titles).not.toContain("Kolektor Emas");
});

test("satu pemain + bot bisa mulai; saat match berjalan tidak idle dan tidak bisa mulai lagi", () => {
  const g = new Game();
  g.join("token-aaaaaaaa", "A");
  expect(g.canStart()).toBe(false);
  g.addBot();
  expect(g.canStart()).toBe(true);
  expect(g.start()).toBe(true);
  expect(g.idle).toBe(false);
  expect(g.canStart()).toBe(false);
});

test("shio unik per pemain; shio yang sudah dipakai ditolak, bot mengambil yang bebas", () => {
  const g = new Game();
  const a = g.join("token-aaaaaaaa", "A", 4)!; // Naga
  expect(a.shio).toBe(4);
  expect(g.shioAvailable(4)).toBe(false);
  expect(g.shioAvailable(4, "token-aaaaaaaa")).toBe(true); // pemilik sendiri boleh memilihnya lagi
  const b = g.join("token-bbbbbbbb", "B", 4)!; // diminta tapi sudah dipakai -> dapat shio lain
  expect(b.shio).not.toBe(4);
  const bots = Array.from({ length: 6 }, () => g.addBot()!);
  const all = [a, b, ...bots].map((p) => p.shio);
  expect(new Set(all).size).toBe(all.length);
  expect(g.shioAvailable(99)).toBe(false);
});

test("ganti shio hanya saat lobi/akhir match", () => {
  const g = new Game();
  const a = g.join("token-aaaaaaaa", "A", 0)!;
  g.join("token-bbbbbbbb", "B", 1);
  g.join("token-aaaaaaaa", "A", 7);
  expect(a.shio).toBe(7); // lobi: boleh
  expect(a.color).toBe("#4dd0e1");
  g.start();
  g.join("token-aaaaaaaa", "A", 9);
  expect(a.shio).toBe(7); // match berjalan: diabaikan
});

test("ambil angpao membuat karakter membesar lalu mengecil lagi setelah power habis", () => {
  const { g, a, b } = setup();
  b.x = 1500;
  a.x = 400;
  a.y = CFG.FLOOR - CFG.PR;
  g.items.push({ id: 1, k: "env", x: a.x, y: a.y, vy: 0, landed: true, t: 5 });
  run(g, 0.6);
  expect(a.r).toBeGreaterThan(CFG.PR * 1.4);
  expect(a.r).toBeLessThanOrEqual(CFG.PR * CFG.GROW + 0.01);
  expect(a.y + a.r).toBeLessThanOrEqual(CFG.FLOOR + 0.01); // tetap di atas lantai
  run(g, CFG.POWER_T + 1);
  expect(a.r).toBeCloseTo(CFG.PR, 0);
});

test("jari-jari besar dipakai di tabrakan: karakter besar tidak menembus lawan", () => {
  const { g, a, b } = setup();
  a.r = CFG.PR * CFG.GROW;
  a.power = 10;
  a.growTo = CFG.GROW;
  a.x = 400;
  a.y = CFG.FLOOR - a.r;
  b.x = 400 + a.r + CFG.PR - 5; // overlap dengan jari-jari besar
  b.y = CFG.FLOOR - CFG.PR;
  g.tick(1 / 60);
  expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThanOrEqual(a.r + b.r - 0.5);
});

test("tumbuh saat berdiri di platform (angpao emas): kaki tetap di platform, tidak jatuh menembus", () => {
  const { g, a, b } = setup();
  const pl = CFG.PLATS[0];
  b.x = 1500;
  a.x = (pl.x1 + pl.x2) / 2;
  a.y = pl.y - CFG.PR;
  a.vy = 0;
  a.grounded = true;
  run(g, 0.2); // mendarat stabil di platform
  g.items.push({ id: 5, k: "gold", x: a.x, y: a.y, vy: 0, landed: true, t: 5 });
  run(g, 1);
  expect(a.r).toBeGreaterThan(CFG.PR * 1.6);
  expect(a.y + a.r).toBeCloseTo(pl.y, 0); // kaki tetap di atas platform
  expect(a.grounded).toBe(true);
  run(g, CFG.GOLD_POWER_T + 1); // mengecil lagi tetap berdiri
  expect(a.y + a.r).toBeCloseTo(pl.y, 0);
});
