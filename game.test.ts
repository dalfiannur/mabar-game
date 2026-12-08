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

test("kena petasan: mengecil, terpental, kebal sebentar; ledakan beruntun dalam masa kebal tidak mengecilkan lagi", () => {
  const { g, a, b } = setup();
  b.x = 1500;
  a.x = 400;
  a.y = CFG.FLOOR - CFG.PR;
  a.vx = 0;
  g.items.push({ id: 200, k: "bomb", x: 370, y: CFG.FLOOR - CFG.BOMB_R, vy: 0, landed: true, t: 0.01 });
  run(g, 0.05);
  expect(a.stats.hits).toBe(1);
  expect(a.size).toBeCloseTo(1 - CFG.SIZE_BOMB, 5);
  expect(a.vx).toBeGreaterThan(100); // terpental menjauhi ledakan
  expect(a.inv).toBeGreaterThan(0);
  explodeAt(g, a.x); // masih kebal
  expect(a.size).toBeCloseTo(1 - CFG.SIZE_BOMB, 5);
  expect(a.stats.hits).toBe(1);
  run(g, CFG.HIT_INV + 0.1);
  explodeAt(g, a.x); // kebal habis -> kena lagi
  expect(a.stats.hits).toBe(2);
});

test("pemain kebal tidak mengecil tetapi tetap terpental oleh petasan", () => {
  const { g, a } = setup();
  a.x = 400;
  a.y = CFG.FLOOR - CFG.PR;
  a.inv = 1;
  g.items.push({ id: 201, k: "bomb", x: 370, y: CFG.FLOOR - CFG.BOMB_R, vy: 0, landed: true, t: 0.01 });
  run(g, 0.05);
  expect(a.size).toBe(1);
  expect(a.vx).toBeGreaterThan(100);
});

test("tanpa nyawa: berkali-kali kena petasan tidak menyingkirkan pemain, ukuran berhenti di SIZE_MIN", () => {
  const { g, a, b } = setup();
  b.x = 1500;
  a.x = 400;
  a.y = CFG.FLOOR - CFG.PR;
  for (let i = 0; i < 6; i++) {
    run(g, CFG.HIT_INV + 0.1);
    a.x = 400;
    a.y = CFG.FLOOR - a.r; // ledakan sebelumnya melontarkan pemain; kembalikan ke lantai
    a.vx = a.vy = 0;
    explodeAt(g, 400);
  }
  expect(a.stats.hits).toBe(6);
  expect(a.size).toBe(CFG.SIZE_MIN);
  expect(g.phase).toBe("playing"); // match terus berjalan
});

test("angpao menambah skor dan membesarkan karakter secara menetap; emas lebih besar; ada batas atas", () => {
  const { g, a } = setup();
  g.items.push({ id: 1, k: "gold", x: a.x, y: a.y, vy: 0, landed: true, t: 5 });
  run(g, 0.02);
  expect(a.score).toBe(3);
  expect(a.size).toBeCloseTo(1 + CFG.SIZE_GOLD, 5);
  g.items.push({ id: 2, k: "env", x: a.x, y: a.y, vy: 0, landed: true, t: 5 });
  run(g, 0.02);
  expect(a.score).toBe(4);
  expect(a.size).toBeCloseTo(1 + CFG.SIZE_GOLD + CFG.SIZE_GRAB, 5);
  a.size = CFG.SIZE_MAX - 0.01;
  g.items.push({ id: 3, k: "gold", x: a.x, y: a.y, vy: 0, landed: true, t: 5 });
  run(g, 0.02);
  expect(a.size).toBe(CFG.SIZE_MAX);
});

test("karakter besar mendorong lawan lebih jauh daripada tabrakan biasa", () => {
  const shove = (size: number) => {
    const { g, a, b } = setup();
    a.size = size;
    a.r = CFG.PR * size;
    a.x = 700;
    b.x = 700 + a.r + CFG.PR + 2;
    a.y = CFG.FLOOR - a.r;
    b.y = CFG.FLOOR - CFG.PR;
    a.vx = 300;
    b.vx = 0;
    g.tick(1 / 60);
    g.tick(1 / 60);
    return b.vx;
  };
  expect(shove(1.6)).toBeGreaterThan(shove(1) * 1.3);
});

test("karakter besar bergerak lebih lambat dan melompat lebih rendah", () => {
  const run1 = (size: number) => {
    const { g, a, b } = setup();
    b.x = 1500;
    a.size = size;
    a.r = CFG.PR * size;
    a.x = 100;
    a.y = CFG.FLOOR - a.r;
    a.grounded = true;
    g.setInput(a.id, 1, 0);
    run(g, 0.8);
    const dist = a.x - 100;
    g.setInput(a.id, 0, 0);
    run(g, 1.5); // berhenti
    const y0 = a.y;
    g.jump(a.id);
    let minY = y0;
    for (let i = 0; i < 40; i++) {
      g.tick(1 / 60);
      minY = Math.min(minY, a.y);
    }
    return { dist, rise: y0 - minY };
  };
  const small = run1(1);
  const big = run1(1.8);
  expect(big.dist).toBeLessThan(small.dist * 0.8);
  expect(big.rise).toBeLessThan(small.rise * 0.9);
});

test("kena petasan mengecilkan karakter (dibatasi SIZE_MIN); pemain kebal tidak mengecil", () => {
  const { g, a, b } = setup();
  b.x = 1500;
  a.x = 400;
  a.y = CFG.FLOOR - CFG.PR;
  explodeAt(g, 400);
  expect(a.size).toBeCloseTo(1 - CFG.SIZE_BOMB, 5);
  run(g, 0.5); // ukuran kecil dipertahankan (tidak kembali sendiri)
  expect(a.r).toBeCloseTo(CFG.PR * a.size, 0);
  a.size = CFG.SIZE_MIN + 0.05;
  a.inv = 0;
  a.x = 400;
  a.y = CFG.FLOOR - a.r;
  explodeAt(g, 400);
  expect(a.size).toBe(CFG.SIZE_MIN);
  // kebal
  const { g: g2, a: c } = setup();
  c.x = 400;
  c.y = CFG.FLOOR - CFG.PR;
  c.inv = 3;
  explodeAt(g2, 400);
  expect(c.size).toBe(1);
});

test("badan besar lebih mudah terkena petasan (radius kena bertambah)", () => {
  const hitAt = (size: number) => {
    const { g, a, b } = setup();
    b.x = 1500;
    a.size = size;
    a.r = CFG.PR * size;
    a.x = 400 + CFG.BOMB_HIT + 20; // sedikit di luar radius kena normal
    a.y = CFG.FLOOR - a.r;
    explodeAt(g, 400);
    return a.stats.hits;
  };
  expect(hitAt(1)).toBe(0);
  expect(hitAt(1.8)).toBe(1);
});

test("petasan meledak: mengenai yang dekat, hanya mendorong yang agak jauh", () => {
  const { g, a, b } = setup();
  a.x = 400;
  b.x = 400 + (CFG.BOMB_HIT + 60);
  a.y = b.y = CFG.FLOOR - CFG.PR;
  g.items.push({ id: 9, k: "bomb", x: 400, y: CFG.FLOOR - CFG.BOMB_R, vy: 0, landed: true, t: 0.01 });
  run(g, 0.05);
  expect(a.stats.hits).toBe(1);
  expect(b.stats.hits).toBe(0);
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
  expect(b.stats.hits).toBe(1);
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
  expect(b.stats.hits).toBe(1);
  expect(a.score).toBe(0);
});

test("kena petasan menjatuhkan 1 poin sebagai amplop yang bisa direbut", () => {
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

test("angpao yang dijatuhkan korban tidak langsung diambil korban sendiri, tapi bisa diambil lawan", () => {
  const { g, a, b } = setup();
  a.score = 2;
  a.x = 400;
  a.y = CFG.FLOOR - CFG.PR;
  b.x = 1500;
  explodeAt(g, 400);
  a.x = 400; // korban berdiri tepat di bawah angpao yang jatuh
  a.vx = 0;
  a.y = CFG.FLOOR - a.r;
  const env = g.items.find((i) => i.k === "env")!;
  env.x = a.x;
  env.y = a.y;
  run(g, 0.3);
  expect(a.score).toBe(1);
  expect(g.items.some((i) => i.k === "env")).toBe(true);
  b.x = env.x;
  b.y = env.y;
  run(g, 0.1);
  expect(b.score).toBe(1); // lawan boleh mengambil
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

test("ukuran menetap setelah ambil angpao (tidak mengecil sendiri) dan kaki tetap di lantai", () => {
  const { g, a, b } = setup();
  b.x = 1500;
  a.x = 400;
  a.y = CFG.FLOOR - CFG.PR;
  g.items.push({ id: 1, k: "env", x: a.x, y: a.y, vy: 0, landed: true, t: 5 });
  run(g, 0.6);
  expect(a.r).toBeCloseTo(CFG.PR * (1 + CFG.SIZE_GRAB), 1);
  expect(a.y + a.r).toBeLessThanOrEqual(CFG.FLOOR + 0.01);
  run(g, 10);
  expect(a.r).toBeCloseTo(CFG.PR * (1 + CFG.SIZE_GRAB), 1);
});

test("jari-jari besar dipakai di tabrakan: karakter besar tidak menembus lawan", () => {
  const { g, a, b } = setup();
  a.size = CFG.SIZE_MAX;
  a.r = CFG.PR * CFG.SIZE_MAX;
  a.x = 400;
  a.y = CFG.FLOOR - a.r;
  b.x = 400 + a.r + CFG.PR - 5; // overlap dengan jari-jari besar
  b.y = CFG.FLOOR - CFG.PR;
  g.tick(1 / 60);
  expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThanOrEqual(a.r + b.r - 0.5);
});

test("tumbuh lalu mengecil saat berdiri di platform: kaki tetap di platform, tidak jatuh menembus", () => {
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
  expect(a.r).toBeGreaterThan(CFG.PR * 1.2);
  expect(a.y + a.r).toBeCloseTo(pl.y, 0); // kaki tetap di atas platform
  expect(a.grounded).toBe(true);
  a.size = 0.8; // mengecil (mis. kena petasan) tetap berdiri
  run(g, 1);
  expect(a.r).toBeCloseTo(CFG.PR * 0.8, 0);
  expect(a.y + a.r).toBeCloseTo(pl.y, 0);
});

test("karakter ukuran maksimum masih bisa naik ke platform dengan lompat ganda (ada margin)", () => {
  const need = CFG.FLOOR - CFG.PLATS[0].y; // tinggi telapak dari lantai ke permukaan platform
  let best = 0;
  for (let delay = 8; delay <= 40; delay += 4) {
    const { g, a, b } = setup();
    b.x = 1500;
    a.size = CFG.SIZE_MAX;
    a.r = CFG.PR * CFG.SIZE_MAX;
    a.x = (CFG.PLATS[0].x1 + CFG.PLATS[0].x2) / 2;
    a.y = CFG.FLOOR - a.r;
    a.grounded = true;
    g.jump(a.id);
    let minFeet = a.y + a.r;
    for (let i = 0; i < 90; i++) {
      if (i === delay) g.jump(a.id); // lompatan kedua pada waktu berbeda-beda
      g.tick(1 / 60);
      minFeet = Math.min(minFeet, a.y + a.r);
    }
    best = Math.max(best, CFG.FLOOR - minFeet);
  }
  expect(best).toBeGreaterThan(need + 30);
});

test("pemain pertama yang mencapai WIN_SCORE langsung menang, tanpa menunggu waktu habis", () => {
  const { g, a, b } = setup();
  b.x = 1500;
  a.x = 400;
  a.y = CFG.FLOOR - CFG.PR;
  a.score = CFG.WIN_SCORE - 1;
  expect(g.timeLeft).toBeGreaterThan(100);
  g.items.push({ id: 1, k: "env", x: a.x, y: a.y, vy: 0, landed: true, t: 5 });
  run(g, 0.05);
  expect(g.phase).toBe("matchEnd");
  expect(g.winBy).toBe("score");
  expect(g.winners).toEqual([a.id]);
  expect(a.score).toBe(CFG.WIN_SCORE);
});

test("di bawah WIN_SCORE match terus berjalan; batas waktu cadangan memilih skor tertinggi", () => {
  const { g, a } = setup();
  a.score = CFG.WIN_SCORE - 1;
  run(g, 1);
  expect(g.phase).toBe("playing");
  g.timeLeft = 0.01;
  run(g, 0.05);
  expect(g.winBy).toBe("time");
  expect(g.winners).toEqual([a.id]);
});

test("dua pemain mencapai WIN_SCORE pada tick yang sama: seri, keduanya juara", () => {
  const { g, a, b } = setup();
  a.x = 300;
  b.x = 1200;
  a.y = b.y = CFG.FLOOR - CFG.PR;
  a.score = b.score = CFG.WIN_SCORE - 1;
  g.items.push({ id: 1, k: "env", x: a.x, y: a.y, vy: 0, landed: true, t: 5 });
  g.items.push({ id: 2, k: "env", x: b.x, y: b.y, vy: 0, landed: true, t: 5 });
  run(g, 0.05);
  expect(g.winBy).toBe("score");
  expect([...g.winners].sort()).toEqual([a.id, b.id].sort());
});

test("poin kredit jebakan yang mencapai WIN_SCORE juga mengakhiri match", () => {
  const { g, a, b } = setup();
  a.score = CFG.WIN_SCORE - 1;
  a.x = 1500;
  b.x = 400;
  a.y = b.y = CFG.FLOOR - CFG.PR;
  b.lastHitBy = a.id;
  b.lastHitT = CFG.CREDIT_T;
  explodeAt(g, 400);
  expect(g.winBy).toBe("score");
  expect(g.winners).toEqual([a.id]);
});

test("target angpao bisa dipilih 5/10/15 hanya saat lobi/akhir match", () => {
  const g = new Game();
  g.join("token-aaaaaaaa", "A");
  g.addBot();
  expect(g.winScore).toBe(10);
  expect(g.setTarget(5)).toBe(true);
  expect(g.winScore).toBe(5);
  expect(g.setTarget(7)).toBe(false); // bukan pilihan
  expect(g.winScore).toBe(5);
  g.start();
  expect(g.setTarget(15)).toBe(false); // match berjalan
  expect(g.winScore).toBe(5);
});

test("match selesai tepat di target yang dipilih (5 / 10 / 15)", () => {
  const finishAt = (target: number, startScore: number) => {
    const g = new Game();
    const a = g.join("token-aaaaaaaa", "A")!;
    g.join("token-bbbbbbbb", "B");
    g.setTarget(target);
    g.start();
    run(g, CFG.COUNTDOWN + 0.1);
    g.items = [];
    g.envT = 1e9;
    g.bombT = 1e9;
    a.x = 400;
    a.y = CFG.FLOOR - CFG.PR;
    a.score = startScore;
    g.items.push({ id: 1, k: "env", x: a.x, y: a.y, vy: 0, landed: true, t: 5 });
    run(g, 0.05);
    return g.winBy;
  };
  expect(finishAt(5, 4)).toBe("score"); // 4 + 1 = 5
  expect(finishAt(5, 3)).toBeNull(); // 4 < 5
  expect(finishAt(10, 9)).toBe("score");
  expect(finishAt(15, 9)).toBeNull(); // 10 < 15: belum selesai
  expect(finishAt(15, 14)).toBe("score");
});

test("target yang dipilih bertahan antar match", () => {
  const g = new Game();
  const a = g.join("token-aaaaaaaa", "A")!;
  g.join("token-bbbbbbbb", "B");
  g.setTarget(15);
  g.start();
  run(g, CFG.COUNTDOWN + 0.1);
  a.score = 15;
  run(g, 0.05);
  expect(g.phase).toBe("matchEnd");
  run(g, CFG.MATCH_END + 0.1);
  expect(g.phase).toBe("lobby");
  expect(g.winScore).toBe(15);
});

test("mengubah target di layar akhir tidak mengubah target match yang baru selesai", () => {
  const g = new Game();
  const a = g.join("token-aaaaaaaa", "A")!;
  g.join("token-bbbbbbbb", "B");
  g.setTarget(5);
  g.start();
  run(g, CFG.COUNTDOWN + 0.1);
  a.score = 5;
  run(g, 0.05);
  expect(g.phase).toBe("matchEnd");
  expect(g.setTarget(15)).toBe(true);
  const s = g.snapshot();
  expect(s.win).toBe(5); // banner/progres tetap memakai target match tadi
  expect(s.nt).toBe(15); // pilihan untuk match berikutnya
  run(g, CFG.MATCH_END + 0.1);
  expect(g.phase).toBe("lobby");
  expect(g.snapshot().win).toBe(15);
  g.start();
  expect(g.matchTarget).toBe(15);
});

test("bot berkemampuan rendah mengumpulkan angpao jauh lebih lambat daripada bot jago", () => {
  const totalTime = (skill: number) => {
    let sum = 0;
    for (let m = 0; m < 7; m++) {
      const g = new Game();
      g.botSkill = skill;
      g.join("token-aaaaaaaa", "Diam");
      g.addBot();
      g.start();
      let t = 0;
      while (g.phase !== "matchEnd" && t++ < 60 * 400) g.tick(1 / 60);
      sum += g.elapsed;
    }
    return sum;
  };
  // selisih sekitar 2,5x pada simulasi; ambang 1,5x memberi margin untuk keacakan
  expect(totalTime(0.1)).toBeGreaterThan(totalTime(1) * 1.5);
});

test("angpao muncul terbatas (ENV_MAX) dan goyangannya selalu dalam batas simpangan", () => {
  const { g } = setup();
  g.envT = 0;
  g.bombT = 1e9;
  let maxAlive = 0;
  let seenFalling = 0;
  for (let i = 0; i < 60 * 30; i++) {
    g.tick(1 / 60);
    maxAlive = Math.max(maxAlive, g.items.filter((it) => it.k !== "bomb").length);
    for (const it of g.items) {
      if (it.k === "bomb" || it.landed || it.sway === undefined || it.x0 === undefined) continue;
      seenFalling++;
      expect(Math.abs(it.x - it.x0)).toBeLessThanOrEqual(it.sway + 1e-6);
    }
    if (g.phase !== "playing") break;
  }
  expect(seenFalling).toBeGreaterThan(0);
  expect(maxAlive).toBeLessThanOrEqual(CFG.ENV_MAX);
});

test("pemimpin skor hanya ada bila unggul >= 2 poin dan punya >= 3 poin", () => {
  const { g, a, b } = setup();
  expect(g.leader()).toBeNull();
  a.score = 3;
  b.score = 2;
  expect(g.leader()).toBeNull(); // selisih 1
  b.score = 1;
  expect(g.leader()?.id).toBe(a.id);
  a.score = 2;
  b.score = 0;
  expect(g.leader()).toBeNull(); // belum 3 poin
});

test("petasan condong jatuh di dekat pemimpin skor", () => {
  const { g, a, b } = setup();
  a.score = 6;
  b.score = 0;
  a.x = 1400;
  b.x = 100;
  let near = 0;
  const N = 400;
  for (let i = 0; i < N; i++) {
    g.items = [];
    g.bombT = 0;
    g.tick(1 / 60);
    const bomb = g.items.find((it) => it.k === "bomb");
    if (bomb && Math.abs(bomb.x - a.x) <= CFG.LEADER_SPREAD) near++;
  }
  // tanpa bias hanya ~24%; dengan bias ~62%
  expect(near / N).toBeGreaterThan(0.5);
});

test("host bisa mengeluarkan pemain manusia hanya saat lobi/akhir match; bot tidak", () => {
  const g = new Game();
  const a = g.join("token-aaaaaaaa", "A")!;
  const b = g.join("token-bbbbbbbb", "B")!;
  const bot = g.addBot()!;
  expect(g.kick(bot.id)).toBeNull();
  expect(g.kick("p999")).toBeNull();
  const me = g.me(a.id)!;
  expect(me.ps?.map((p) => p.i)).toEqual([b.id]); // daftar untuk host, tanpa dirinya & bot
  expect(g.me(b.id)!.ps).toBeUndefined();
  g.start();
  expect(g.kick(b.id)).toBeNull(); // match berjalan
  g.toLobby();
  expect(g.kick(b.id)?.id).toBe(b.id);
  expect(g.players.has(b.id)).toBe(false);
  expect(g.shioAvailable(b.shio)).toBe(true); // shio kembali bebas
});

test("snapshot memuat waktu berjalan (el) yang dipakai layar untuk menampilkan petunjuk awal", () => {
  const { g } = setup();
  expect(g.snapshot().el).toBeLessThan(0.5);
  run(g, 3);
  expect(g.snapshot().el).toBeGreaterThan(2.9);
  expect(g.snapshot().el).toBeLessThan(3.2);
});
