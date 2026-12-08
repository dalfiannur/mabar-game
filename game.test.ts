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
