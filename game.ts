// "Rebut Amplop": tampak samping, gravitasi, loncat, tabrakan memantul.
// Amplop jatuh dari atas; pemain berebut sambil menghindari bom jatuh
// atau mendorong lawan ke arah jebakan. Murni logika (tanpa I/O).

export interface Platform {
  x1: number;
  x2: number;
  y: number;
}

export const CFG = {
  W: 1600,
  H: 900,
  FLOOR: 820,
  PR: 30, // radius pemain
  G: 2300,
  JUMP_V: 980,
  JUMP2_V: 900,
  GROUND_ACCEL: 2200,
  AIR_ACCEL: 1300,
  GROUND_DRAG: 4,
  STOP_DRAG: 7,
  AIR_DRAG: 2.2,
  REST: 1.2, // >1: tabrakan "membal" lebih kuat dari fisika asli (arcade)
  MAX_V: 1400,
  MATCH_T: 180, // batas waktu cadangan (detik) bila tak ada yang mencapai WIN_SCORE
  WIN_SCORE: 10, // target awal: yang lebih dulu mengumpulkan 10 poin angpao
  TARGETS: [5, 10, 15], // pilihan target di layar
  COUNTDOWN: 3,
  MATCH_END: 10,
  RESPAWN: 2.2,
  INVULN: 1.6,
  MAX_PLAYERS: 8,
  LIVES: 3,
  SIZE_MIN: 0.7, // skala terkecil (kena petasan -> mengecil)
  SIZE_MAX: 2, // skala terbesar (ambil angpao -> membesar)
  SIZE_GRAB: 0.1, // tambahan skala per angpao biasa
  SIZE_GOLD: 0.25, // angpao emas
  SIZE_BOMB: 0.3, // pengurang skala per ledakan yang mengenai
  SIZE_SLOW: 1, // percepatan jalan = 1 / skala^SIZE_SLOW: karakter besar lebih lambat
  JUMP_SLOW: 0.25, // kecepatan lompat = 1 / skala^JUMP_SLOW (ringan: ukuran ×2 tetap bisa naik ke platform)
  PUSH_VN: 320, // dorongan minimum bila ukuran dua pemain berbeda jauh
  PUSH_MIN_DIFF: 0.15, // selisih skala minimum untuk dorongan ekstra
  TRAP_CREDIT: 1, // poin bagi yang menabrak korban sesaat sebelum kena bom
  CREDIT_T: 3, // detik tabrakan masih dihitung sebagai "dorongan"
  GROW_RATE: 10, // kecepatan membesar/mengecil (per detik)
  MIN_PLAYERS: 2,
  ENV_R: 22, // radius sambar angpao (diperkecil agar tidak terlalu mudah)
  ENV_V: 360, // kecepatan jatuh
  ENV_LIFE: 4, // detik angpao bertahan setelah mendarat
  ENV_MAX: 2, // jumlah angpao maksimum sekaligus (di luar yang dijatuhkan korban)
  ENV_SWAY: 55, // simpangan kiri-kanan saat jatuh: titik mendarat sulit ditebak
  ENV_GAP: [2.6, 4.2], // jeda antar kemunculan angpao (detik)
  GOLD_CHANCE: 0.15,
  BOMB_V: 380,
  BOMB_R: 20,
  BOMB_FUSE: 1.2,
  BOMB_KILL: 130,
  BOMB_PUSH: 300,
  BOMB_MAX: 3,
  BOT_SKILL: 0.3, // kemampuan bot 0..1 (0 = pemula, 1 = nyaris sempurna)
  LEADER_BOMB_P: 0.5, // peluang petasan jatuh dekat pemimpin skor
  LEADER_LEAD: 2, // selisih skor minimum agar dianggap pemimpin
  LEADER_SPREAD: 220, // sebaran posisi jatuh di sekitar pemimpin (px)
  GHOST_CD: 6, // jeda antar petasan hantu (detik)
  GHOST_FIRST: 2, // jeda sebelum hantu boleh menjatuhkan petasan pertama
  GHOST_SPEED: 520, // kecepatan kursor hantu (px/dtk)
  GHOST_EXTRA: 1, // petasan tambahan di atas BOMB_MAX yang boleh dijatuhkan hantu
  PLATS: [
    { x1: 200, x2: 520, y: 640 },
    { x1: 1080, x2: 1400, y: 640 },
    { x1: 640, x2: 960, y: 470 },
  ] satisfies Platform[],
};

export type Phase = "lobby" | "countdown" | "playing" | "matchEnd";
export type PState = "alive" | "dead" | "out";
export type ItemKind = "env" | "gold" | "bomb";

export interface Player {
  id: string; // id publik (aman dikirim ke layar)
  token: string; // rahasia milik HP; dipakai untuk reconnect
  name: string;
  color: string;
  shio: number; // indeks ke SHIOS
  bot: boolean;
  connected: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  pb: number; // posisi bawah sebelum integrasi (untuk deteksi mendarat di platform)
  ix: number;
  iy: number;
  jumpBuf: number;
  jumps: number;
  grounded: boolean;
  state: PState;
  respawnT: number;
  inv: number;
  score: number;
  lives: number;
  size: number; // skala ukuran (menetap: angpao membesarkan, petasan mengecilkan)
  r: number; // radius saat ini (membesar setelah ambil angpao)
  wins: number; // kemenangan match selama sesi (bertahan lewat token)
  lastHitBy: string | null; // id penabrak terakhir
  lastHitT: number; // sisa detik kredit dorongan
  stats: Stats;
  ghostX: number; // posisi kursor saat jadi hantu (tersingkir)
  ghostCd: number; // jeda sampai boleh menjatuhkan petasan lagi
}

export interface Stats {
  traps: number; // lawan yang berhasil dijebak bom
  bumps: number; // tabrakan keras
  golds: number; // amplop emas
  jumps: number;
  deaths: number;
}

export interface Award {
  e: string; // emoji
  t: string; // judul
  i: string; // id pemenang
  v: number;
}

const newStats = (): Stats => ({ traps: 0, bumps: 0, golds: 0, jumps: 0, deaths: 0 });

const AWARD_DEFS: { key: keyof Stats; e: string; t: string }[] = [
  { key: "traps", e: "🪤", t: "Raja Jebakan" },
  { key: "bumps", e: "💥", t: "Raja Tabrakan" },
  { key: "golds", e: "🏅", t: "Kolektor Emas" },
  { key: "jumps", e: "🦘", t: "Si Pelompat" },
  { key: "deaths", e: "💀", t: "Paling Sial" },
];

export interface Item {
  id: number;
  k: ItemKind;
  x: number;
  y: number;
  vy: number;
  landed: boolean;
  t: number; // amplop: sisa umur setelah mendarat; bom: sisa sumbu setelah mendarat
  x0?: number; // titik awal jatuh (untuk goyangan)
  ph?: number; // fase goyangan
  sway?: number; // amplitudo goyangan; kosong = jatuh lurus
  owner?: string; // id hantu yang menjatuhkan petasan ini
}

export interface GameEvent {
  k: "bump" | "jump" | "grab" | "die" | "boom" | "match" | "trap" | "ghost";
  x: number;
  y: number;
  p: number; // bump: kecepatan; grab: nilai
  ids: string[];
}

export interface Shio {
  n: string; // nama
  e: string; // emoji
  c: string; // warna pemain
}

/** 12 shio; tiap shio punya warna sendiri dan hanya boleh dipakai satu pemain. */
export const SHIOS: Shio[] = [
  { n: "Tikus", e: "🐭", c: "#b0bec5" },
  { n: "Kerbau", e: "🐮", c: "#c9a27e" },
  { n: "Macan", e: "🐯", c: "#ff9f1c" },
  { n: "Kelinci", e: "🐰", c: "#ffb3d1" },
  { n: "Naga", e: "🐲", c: "#ffd60a" },
  { n: "Ular", e: "🐍", c: "#80ed99" },
  { n: "Kuda", e: "🐴", c: "#b388ff" },
  { n: "Kambing", e: "🐐", c: "#4dd0e1" },
  { n: "Monyet", e: "🐵", c: "#4c8dff" },
  { n: "Ayam", e: "🐔", c: "#d0ff4d" },
  { n: "Anjing", e: "🐶", c: "#fff1e6" },
  { n: "Babi", e: "🐷", c: "#ff4de1" },
];

const r1 = (n: number) => Math.round(n * 10) / 10;
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export class Game {
  players = new Map<string, Player>();
  items: Item[] = [];
  phase: Phase = "lobby";
  phaseT = 0;
  elapsed = 0;
  timeLeft = CFG.MATCH_T;
  winners: string[] = [];
  winBy: "score" | "time" | "wipe" | null = null;
  winScore: number = CFG.WIN_SCORE; // target aktif (dipilih di layar saat lobi / antar match)
  /** Target match yang sedang/baru berjalan; berbeda dari winScore bila target untuk match berikutnya diubah di layar akhir. */
  matchTarget: number = CFG.WIN_SCORE;
  get shownTarget() {
    return this.phase === "lobby" ? this.winScore : this.matchTarget;
  }
  setTarget(n: number): boolean {
    if (!this.idle || !CFG.TARGETS.includes(n)) return false;
    this.winScore = n;
    return true;
  }
  events: GameEvent[] = [];
  private seq = 0;
  private itemSeq = 0;
  envT = 0; // hitung mundur spawn amplop (publik agar tes bisa menahan spawn acak)
  bombT = 0;
  botSkill = CFG.BOT_SKILL;
  private botMem = new Map<string, { t: number; dir: number; jump: boolean }>();
  awards: Award[] = [];
  private winsByToken = new Map<string, number>();

  connectedCount() {
    let n = 0;
    for (const p of this.players.values()) if (p.connected) n++;
    return n;
  }

  hostId(): string | null {
    for (const p of this.players.values()) if (!p.bot && p.connected) return p.id;
    return null;
  }

  /** Sedang di antara match (lobi / layar akhir): boleh mulai dan kelola bot. */
  get idle() {
    return this.phase === "lobby" || this.phase === "matchEnd";
  }

  canStart() {
    return this.idle && this.connectedCount() >= CFG.MIN_PLAYERS;
  }

  // ---- join / leave ----

  /** Shio bebas? `token` = pemilik yang dikecualikan (untuk ganti shio sendiri). */
  shioAvailable(shio: number, token?: string): boolean {
    if (!Number.isInteger(shio) || shio < 0 || shio >= SHIOS.length) return false;
    for (const p of this.players.values()) if (p.shio === shio && p.token !== token) return false;
    return true;
  }

  takenShios(): number[] {
    return [...this.players.values()].map((p) => p.shio);
  }

  private freeShio(pref?: number): number {
    if (pref !== undefined && this.shioAvailable(pref)) return pref;
    const free = SHIOS.map((_, i) => i).filter((i) => this.shioAvailable(i));
    return free[Math.floor(Math.random() * free.length)] ?? 0;
  }

  /** Masuk atau reconnect memakai token. Shio hanya bisa diganti saat lobi/akhir match. Return null jika penuh. */
  join(token: string, name: string, shio?: number): Player | null {
    for (const p of this.players.values()) {
      if (p.token !== token) continue;
      p.connected = true;
      p.name = name;
      if (shio !== undefined && shio !== p.shio && this.idle && this.shioAvailable(shio, token)) {
        p.shio = shio;
        p.color = SHIOS[shio].c;
      }
      return p;
    }
    if (this.players.size >= CFG.MAX_PLAYERS) return null;
    return this.create(token, name, false, shio);
  }

  addBot(): Player | null {
    if (this.players.size >= CFG.MAX_PLAYERS) return null;
    const shio = this.freeShio();
    return this.create("bot-" + ++this.seq, "Bot " + SHIOS[shio].n, true, shio);
  }

  clearBots() {
    for (const [id, p] of this.players) if (p.bot) this.players.delete(id);
  }

  private create(token: string, name: string, bot: boolean, pref?: number): Player {
    const shio = this.freeShio(pref);
    const p: Player = {
      id: "p" + ++this.seq,
      token,
      name,
      color: SHIOS[shio].c,
      shio,
      bot,
      connected: true,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      pb: 0,
      ix: 0,
      iy: 0,
      jumpBuf: 0,
      jumps: 2,
      grounded: false,
      state: "alive",
      respawnT: 0,
      inv: 0,
      score: 0,
      lives: CFG.LIVES,
      size: 1,
      r: CFG.PR,
      wins: this.winsByToken.get(token) ?? 0,
      lastHitBy: null,
      lastHitT: 0,
      stats: newStats(),
      ghostX: CFG.W / 2,
      ghostCd: 0,
    };
    this.players.set(p.id, p);
    this.place(p, rand(120, CFG.W - 120));
    return p;
  }

  disconnect(id: string) {
    const p = this.players.get(id);
    if (!p) return;
    p.ix = p.iy = 0;
    p.jumpBuf = 0;
    if (this.phase === "lobby" || this.phase === "matchEnd") this.players.delete(id);
    else p.connected = false;

    let humans = 0;
    for (const q of this.players.values()) if (!q.bot && q.connected) humans++;
    if (humans === 0) {
      this.clearBots();
      this.toLobby();
    }
  }

  // ---- input ----

  setInput(id: string, x: number, y: number) {
    const p = this.players.get(id);
    if (!p || p.bot || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    p.ix = x;
    p.iy = y;
  }

  jump(id: string) {
    const p = this.players.get(id);
    if (!p || p.bot) return;
    if (p.state === "out") this.ghostDrop(p);
    else p.jumpBuf = 0.12;
  }

  /** Pemain yang tersingkir ("hantu") menjatuhkan petasan di posisi kursornya. */
  private ghostDrop(p: Player): boolean {
    if (this.phase !== "playing" || p.ghostCd > 0 || this.count("bomb") >= CFG.BOMB_MAX + CFG.GHOST_EXTRA) return false;
    this.items.push({ id: ++this.itemSeq, k: "bomb", x: p.ghostX, y: -30, vy: CFG.BOMB_V, landed: false, t: CFG.BOMB_FUSE, owner: p.id });
    p.ghostCd = CFG.GHOST_CD;
    this.events.push({ k: "ghost", x: p.ghostX, y: 0, p: 0, ids: [p.id] });
    return true;
  }

  /** Host mengeluarkan pemain manusia (hanya saat lobi / akhir match). Return pemain yang dikeluarkan. */
  kick(id: string): Player | null {
    const p = this.players.get(id);
    if (!p || p.bot || !this.idle) return null;
    this.players.delete(id);
    return p;
  }

  start(): boolean {
    if (!this.canStart()) return false;
    for (const [id, p] of this.players) if (!p.connected) this.players.delete(id);
    const list = [...this.players.values()];
    list.forEach((p, i) => {
      p.score = 0;
      p.lives = CFG.LIVES;
      p.stats = newStats();
      p.lastHitBy = null;
      p.lastHitT = 0;
      this.place(p, (CFG.W * (i + 1)) / (list.length + 1));
    });
    this.items = [];
    this.winners = [];
    this.winBy = null;
    this.awards = [];
    this.elapsed = 0;
    this.timeLeft = CFG.MATCH_T;
    this.envT = 1;
    this.bombT = 6;
    this.matchTarget = this.winScore;
    this.phase = "countdown";
    this.phaseT = CFG.COUNTDOWN;
    return true;
  }

  toLobby() {
    for (const [id, p] of this.players) if (!p.connected) this.players.delete(id);
    this.phase = "lobby";
    this.items = [];
    this.winners = [];
    this.winBy = null;
    this.awards = [];
    this.elapsed = 0;
    this.timeLeft = CFG.MATCH_T;
    for (const p of this.players.values()) {
      p.score = 0;
      p.lives = CFG.LIVES;
      p.stats = newStats();
      p.lastHitBy = null;
      p.lastHitT = 0;
      this.place(p, rand(120, CFG.W - 120));
    }
  }

  private place(p: Player, x: number) {
    p.x = x;
    p.y = CFG.FLOOR - CFG.PR;
    p.vx = p.vy = p.ix = p.iy = 0;
    p.jumpBuf = 0;
    p.jumps = 2;
    p.grounded = true;
    p.state = "alive";
    p.inv = 0;
    p.size = 1;
    p.r = CFG.PR;
  }

  private endMatch(reason: "score" | "time" | "wipe") {
    this.winBy = reason;
    let max = 0;
    for (const p of this.players.values()) max = Math.max(max, p.score);
    this.winners = max > 0 ? [...this.players.values()].filter((p) => p.score === max).map((p) => p.id) : [];
    for (const id of this.winners) {
      const w = this.players.get(id);
      if (!w) continue;
      w.wins++;
      this.winsByToken.set(w.token, w.wins);
    }
    this.awards = this.computeAwards();
    this.items = [];
    this.phase = "matchEnd";
    this.phaseT = CFG.MATCH_END;
    for (const p of this.players.values()) {
      if (p.state !== "alive") this.place(p, rand(120, CFG.W - 120));
      p.inv = 0;
    }
    this.events.push({ k: "match", x: CFG.W / 2, y: CFG.H / 2, p: 0, ids: this.winners });
  }

  /** Satu penghargaan per kategori; seri atau nilai 0 = tidak ada. */
  private computeAwards(): Award[] {
    const out: Award[] = [];
    for (const def of AWARD_DEFS) {
      let best: Player | null = null;
      let bv = 0;
      let tie = false;
      for (const p of this.players.values()) {
        const v = p.stats[def.key];
        if (v > bv) {
          best = p;
          bv = v;
          tie = false;
        } else if (v === bv && v > 0) tie = true;
      }
      if (best && !tie) out.push({ e: def.e, t: def.t, i: best.id, v: bv });
    }
    return out;
  }

  private kill(p: Player) {
    if (p.state !== "alive" || p.inv > 0) return;
    p.lives--;
    p.size = Math.max(CFG.SIZE_MIN, p.size - CFG.SIZE_BOMB);
    p.stats.deaths++;
    p.state = p.lives > 0 ? "dead" : "out";
    p.respawnT = CFG.RESPAWN;
    if (p.state === "out") {
      p.ghostX = p.x;
      p.ghostCd = CFG.GHOST_FIRST;
    }

    // kredit bagi yang baru saja menabrak korban
    const attacker = p.lastHitT > 0 && p.lastHitBy ? this.players.get(p.lastHitBy) : undefined;
    p.lastHitBy = null;
    p.lastHitT = 0;
    if (attacker && attacker !== p) {
      attacker.score += CFG.TRAP_CREDIT;
      attacker.stats.traps++;
      this.events.push({ k: "trap", x: p.x, y: p.y, p: CFG.TRAP_CREDIT, ids: [attacker.id, p.id] });
    }

    // korban menjatuhkan 1 poin sebagai amplop yang bisa direbut siapa saja
    const dropped = p.score > 0;
    if (dropped) {
      p.score--;
      this.items.push({
        id: ++this.itemSeq,
        k: "env",
        x: Math.max(60, Math.min(CFG.W - 60, p.x)),
        y: Math.max(40, p.y - 60),
        vy: CFG.ENV_V,
        landed: false,
        t: CFG.ENV_LIFE,
      });
    }
    this.events.push({ k: "die", x: p.x, y: p.y, p: dropped ? 1 : 0, ids: [p.id] });
  }

  private respawn(p: Player) {
    p.state = "alive";
    p.x = rand(120, CFG.W - 120);
    p.r = CFG.PR * p.size; // ukuran tetap terbawa setelah respawn
    p.y = p.r;
    p.vx = p.vy = p.ix = p.iy = 0;
    p.jumps = 2;
    p.grounded = false;
    p.inv = CFG.INVULN;
  }

  // ---- simulasi ----

  tick(dt: number) {
    this.botThink(dt);

    if (this.phase === "countdown") {
      this.phaseT -= dt;
      if (this.phaseT <= 0) this.phase = "playing";
    } else if (this.phase === "playing") {
      this.elapsed += dt;
      this.timeLeft -= dt;
      this.spawnItems(dt);
    } else if (this.phase === "matchEnd") {
      this.phaseT -= dt;
    }

    this.stepPlayers(dt);

    if (this.phase === "playing") {
      this.stepItems(dt);
      const anyoneLeft = [...this.players.values()].some((p) => p.connected && p.state !== "out");
      const reached = [...this.players.values()].some((p) => p.score >= this.matchTarget);
      if (reached) this.endMatch("score");
      else if (this.timeLeft <= 0) this.endMatch("time");
      else if (!anyoneLeft) this.endMatch("wipe");
    } else if (this.phase === "matchEnd" && this.phaseT <= 0) {
      this.toLobby();
    }
  }

  private stepPlayers(dt: number) {
    const live: Player[] = [];
    for (const p of this.players.values()) {
      if (!p.connected) continue;
      if (p.state === "out") {
        if (!p.bot) {
          p.ghostX = Math.max(40, Math.min(CFG.W - 40, p.ghostX + p.ix * CFG.GHOST_SPEED * dt));
          p.ghostCd = Math.max(0, p.ghostCd - dt);
        }
        continue;
      }
      if (p.state === "dead") {
        p.respawnT -= dt;
        if (p.respawnT <= 0) this.respawn(p);
        continue;
      }
      p.inv = Math.max(0, p.inv - dt);
      p.lastHitT = Math.max(0, p.lastHitT - dt);
      const nr = p.r + (CFG.PR * p.size - p.r) * Math.min(1, CFG.GROW_RATE * dt);
      if (p.grounded) p.y -= nr - p.r; // kaki tetap menapak (tidak amblas / melayang) saat ukuran berubah
      p.r = nr;
      p.pb = p.y + p.r;
      const scale = p.r / CFG.PR;
      p.vx += (p.ix * (p.grounded ? CFG.GROUND_ACCEL : CFG.AIR_ACCEL) * dt) / Math.pow(scale, CFG.SIZE_SLOW);
      const drag = p.grounded ? (Math.abs(p.ix) < 0.05 ? CFG.STOP_DRAG : CFG.GROUND_DRAG) : CFG.AIR_DRAG;
      p.vx *= Math.exp(-drag * dt);

      p.jumpBuf = Math.max(0, p.jumpBuf - dt);
      if (p.jumpBuf > 0 && p.jumps > 0) {
        p.vy = -(p.jumps === 2 ? CFG.JUMP_V : CFG.JUMP2_V) / Math.pow(scale, CFG.JUMP_SLOW);
        p.jumps--;
        p.jumpBuf = 0;
        this.events.push({ k: "jump", x: p.x, y: p.y + p.r, p: 0, ids: [p.id] });
        p.stats.jumps++;
      }
      p.vy += CFG.G * dt;
      p.vx = Math.max(-CFG.MAX_V, Math.min(CFG.MAX_V, p.vx));
      p.vy = Math.max(-CFG.MAX_V, Math.min(CFG.MAX_V, p.vy));
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.grounded = false;
      live.push(p);
    }

    // tabrakan antar pemain: memantul, bisa menumpuk di kepala lawan
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i],
          b = live[j];
        let dx = b.x - a.x,
          dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        if (d >= a.r + b.r) continue;
        if (d < 1e-6) {
          dx = Math.random() - 0.5;
          dy = -0.1;
          d = Math.hypot(dx, dy);
        }
        dx /= d;
        dy /= d;
        const za = a.r / CFG.PR;
        const zb = b.r / CFG.PR;
        const ma = za * za; // massa ~ luas: besar susah didorong, mendorong lebih kuat
        const mb = zb * zb;
        const overlap = a.r + b.r - d;
        const sa = (overlap * mb) / (ma + mb);
        const sb = (overlap * ma) / (ma + mb);
        a.x -= dx * sa;
        a.y -= dy * sa;
        b.x += dx * sb;
        b.y += dy * sb;
        // injak kepala: pemain di atas dapat lompatan lagi
        if (dy > 0.6) a.jumps = 2;
        else if (dy < -0.6) b.jumps = 2;
        const vn = (a.vx - b.vx) * dx + (a.vy - b.vy) * dy;
        if (vn <= 0) continue;
        // ukuran berbeda jauh: dorongan minimum supaya yang besar terasa kuat
        const diff = Math.abs(za - zb);
        const vnEff = diff > CFG.PUSH_MIN_DIFF ? Math.max(vn, CFG.PUSH_VN * Math.min(1, diff)) : vn;
        const j2 = ((1 + CFG.REST) * vnEff) / (1 / ma + 1 / mb);
        a.vx -= (j2 / ma) * dx;
        a.vy -= (j2 / ma) * dy;
        b.vx += (j2 / mb) * dx;
        b.vy += (j2 / mb) * dy;
        if (vn > 100) {
          // tabrakan keras: catat penabrak terakhir untuk kredit jebakan
          a.lastHitBy = b.id;
          b.lastHitBy = a.id;
          a.lastHitT = b.lastHitT = CFG.CREDIT_T;
        }
        if (vn > 150) {
          a.stats.bumps++;
          b.stats.bumps++;
          this.events.push({ k: "bump", x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, p: Math.round(vn), ids: [a.id, b.id] });
        }
      }
    }

    // dinding, langit-langit, lantai, platform (satu arah; tekan bawah untuk turun)
    for (const p of live) {
      if (p.x < p.r) {
        p.x = p.r;
        p.vx = Math.abs(p.vx) * 0.6;
      } else if (p.x > CFG.W - p.r) {
        p.x = CFG.W - p.r;
        p.vx = -Math.abs(p.vx) * 0.6;
      }
      if (p.y < p.r) {
        p.y = p.r;
        p.vy = Math.abs(p.vy) * 0.3;
      }
      if (p.y + p.r >= CFG.FLOOR) {
        p.y = CFG.FLOOR - p.r;
        p.vy = Math.min(0, p.vy);
        p.grounded = true;
      } else if (p.vy >= 0 && p.iy < 0.7) {
        for (const pl of CFG.PLATS) {
          if (p.pb <= pl.y + 4 && p.y + p.r >= pl.y && p.x >= pl.x1 - p.r * 0.4 && p.x <= pl.x2 + p.r * 0.4) {
            p.y = pl.y - p.r;
            p.vy = 0;
            p.grounded = true;
            break;
          }
        }
      }
      if (p.grounded) p.jumps = 2;
    }
  }

  // ---- amplop & bom ----

  /** Pemimpin skor: unggul minimal LEADER_LEAD dari peringkat dua dan sudah punya >= 3 poin. */
  leader(): Player | null {
    const list = [...this.players.values()].sort((a, b) => b.score - a.score);
    if (list.length === 0) return null;
    const second = list[1]?.score ?? 0;
    return list[0].score >= 3 && list[0].score - second >= CFG.LEADER_LEAD ? list[0] : null;
  }

  private count(...kinds: ItemKind[]) {
    return this.items.filter((i) => kinds.includes(i.k)).length;
  }

  private spawnItems(dt: number) {
    this.envT -= dt;
    if (this.envT <= 0) {
      this.envT = rand(CFG.ENV_GAP[0], CFG.ENV_GAP[1]);
      if (this.count("env", "gold") < CFG.ENV_MAX) {
        const k: ItemKind = Math.random() < CFG.GOLD_CHANCE ? "gold" : "env";
        const x = rand(80, CFG.W - 80);
        this.items.push({ id: ++this.itemSeq, k, x, y: -30, vy: CFG.ENV_V, landed: false, t: CFG.ENV_LIFE, x0: x, ph: rand(0, Math.PI * 2), sway: CFG.ENV_SWAY });
      }
    }
    this.bombT -= dt;
    if (this.bombT <= 0) {
      this.bombT = rand(2.5, 5) - Math.min(1, this.elapsed / 60);
      if (this.count("bomb") < CFG.BOMB_MAX) {
        const lead = this.leader();
        const x = lead && Math.random() < CFG.LEADER_BOMB_P ? Math.max(80, Math.min(CFG.W - 80, lead.x + rand(-CFG.LEADER_SPREAD, CFG.LEADER_SPREAD))) : rand(80, CFG.W - 80);
        this.items.push({ id: ++this.itemSeq, k: "bomb", x, y: -30, vy: CFG.BOMB_V, landed: false, t: CFG.BOMB_FUSE });
      }
    }
  }

  private stepItems(dt: number) {
    for (const it of [...this.items]) {
      const r = it.k === "bomb" ? CFG.BOMB_R : CFG.ENV_R;
      if (!it.landed) {
        const pb = it.y + r;
        it.y += it.vy * dt;
        if (it.sway) it.x = Math.max(40, Math.min(CFG.W - 40, (it.x0 ?? it.x) + Math.sin(it.y * 0.012 + (it.ph ?? 0)) * it.sway));
        const bottom = it.y + r;
        let land = bottom >= CFG.FLOOR ? CFG.FLOOR : null;
        if (land === null) {
          for (const pl of CFG.PLATS) {
            if (pb <= pl.y + 4 && bottom >= pl.y && it.x >= pl.x1 && it.x <= pl.x2) {
              land = pl.y;
              break;
            }
          }
        }
        if (land !== null) {
          it.y = land - r;
          it.landed = true;
          it.t = it.k === "bomb" ? CFG.BOMB_FUSE : CFG.ENV_LIFE;
        }
      } else {
        it.t -= dt;
      }

      if (it.k === "bomb") {
        let touched = false;
        for (const p of this.players.values()) {
          if (p.state === "alive" && p.connected && Math.hypot(p.x - it.x, p.y - it.y) < p.r + r) touched = true;
        }
        if (touched || (it.landed && it.t <= 0)) this.explode(it);
      } else if (it.landed && it.t <= 0) {
        this.items.splice(this.items.indexOf(it), 1);
      } else {
        let best: Player | null = null;
        let bd = Infinity;
        for (const p of this.players.values()) {
          if (p.state !== "alive" || !p.connected) continue;
          const d = Math.hypot(p.x - it.x, p.y - it.y);
          if (d < p.r + r && d < bd) {
            bd = d;
            best = p;
          }
        }
        if (best) {
          const value = it.k === "gold" ? 3 : 1;
          best.score += value;
          if (it.k === "gold") best.stats.golds++;
          best.size = Math.min(CFG.SIZE_MAX, best.size + (it.k === "gold" ? CFG.SIZE_GOLD : CFG.SIZE_GRAB));
          this.items.splice(this.items.indexOf(it), 1);
          this.events.push({ k: "grab", x: it.x, y: it.y, p: value, ids: [best.id] });
        }
      }
    }
  }

  private explode(b: Item) {
    this.items.splice(this.items.indexOf(b), 1);
    this.events.push({ k: "boom", x: b.x, y: b.y, p: 0, ids: [] });
    for (const p of this.players.values()) {
      if (p.state !== "alive" || !p.connected) continue;
      const d = Math.hypot(p.x - b.x, p.y - b.y);
      if (d < CFG.BOMB_KILL + (p.r - CFG.PR)) { // badan besar lebih mudah kena
        this.kill(p);
        if (p.state === "alive") this.push(p, b, d); // kebal: tetap terpental
      } else if (d < CFG.BOMB_PUSH) {
        this.push(p, b, d);
      }
    }
  }

  private push(p: Player, b: Item, d: number) {
    const nx = d > 1e-3 ? (p.x - b.x) / d : 0;
    const ny = d > 1e-3 ? (p.y - b.y) / d : -1;
    const f = 1 - Math.min(1, d / CFG.BOMB_PUSH);
    p.vx += nx * f * 1000;
    p.vy += ny * f * 700 - 250 * f;
    p.grounded = false;
  }

  // ---- bot ----

  /**
   * Bot sengaja tidak sempurna: memutuskan arah hanya tiap 0,2–0,9 dtk (waktu reaksi),
   * kadang salah pilih angpao atau melamun, jarang menghindari petasan, dan jalan tidak sepenuh tenaga.
   */
  private botThink(dt: number) {
    if (this.phase === "countdown") return;
    const skill = this.botSkill;
    for (const p of this.players.values()) {
      if (!p.bot || p.state !== "alive") continue;
      let m = this.botMem.get(p.id);
      if (!m) {
        m = { t: 0, dir: 0, jump: false };
        this.botMem.set(p.id, m);
      }
      m.t -= dt;
      if (m.t <= 0) {
        m.t = lerp(0.9, 0.2, skill) * rand(0.6, 1.4);
        m.jump = false;

        const envs = this.phase === "playing" ? this.items.filter((it) => it.k !== "bomb") : [];
        let target: Item | null = null;
        let best = Infinity;
        for (const it of envs) {
          const d = Math.abs(it.x - p.x) + Math.abs(it.y - p.y) * 0.5;
          if (d < best) {
            best = d;
            target = it;
          }
        }
        if (envs.length > 1 && Math.random() < (1 - skill) * 0.5) target = envs[Math.floor(Math.random() * envs.length)]; // salah pilih

        let dir = target ? Math.sign(target.x - p.x) * (Math.abs(target.x - p.x) > 12 ? 1 : 0) : Math.sin(this.elapsed * 0.5 + p.x) * 0.3;
        if (Math.random() < (1 - skill) * 0.3) dir = Math.floor(Math.random() * 3) - 1; // melamun
        if (target && target.y < p.y - 50 && Math.abs(target.x - p.x) < 220 && Math.random() < lerp(0.25, 0.9, skill)) m.jump = true;
        if (Math.random() < 0.03) m.jump = true;

        // hindari petasan: hanya yang dekat, dan tidak selalu sadar
        for (const it of this.items) {
          if (it.k !== "bomb") continue;
          if (Math.hypot(it.x - p.x, it.y - p.y) < lerp(110, 220, skill) && Math.random() < lerp(0.35, 0.95, skill)) {
            dir = Math.sign(p.x - it.x) || 1;
            if (it.landed && Math.random() < 0.3) m.jump = true;
          }
        }
        m.dir = dir;
      }
      p.ix = m.dir * lerp(0.6, 1, skill);
      if (m.jump) {
        p.jumpBuf = 0.12;
        m.jump = false;
      }
    }
  }

  // ---- serialisasi ----

  drainEvents(): GameEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  /** Data statis dunia; dikirim sekali ke layar. */
  world() {
    return { W: CFG.W, H: CFG.H, floor: CFG.FLOOR, pr: CFG.PR, plats: CFG.PLATS, matchT: CFG.MATCH_T, lives: CFG.LIVES, shios: SHIOS };
  }

  snapshot() {
    return {
      ph: this.phase,
      pt: r1(Math.max(0, this.phaseT)),
      tl: r1(Math.max(0, this.timeLeft)),
      el: r1(this.elapsed),
      mw: this.winners,
      wb: this.winBy,
      win: this.shownTarget,
      nt: this.winScore,
      aw: this.awards,
      host: this.hostId(),
      can: this.canStart(),
      ld: this.leader()?.id ?? null,
      it: this.items.map((i) => ({
        i: i.id,
        k: i.k,
        x: r1(i.x),
        y: r1(i.y),
        l: i.k === "bomb" ? (i.landed ? r1(i.t / CFG.BOMB_FUSE) : 1) : i.landed ? r1(i.t / CFG.ENV_LIFE) : 1,
        ld: i.landed,
      })),
      pl: [...this.players.values()].map((p) => ({
        i: p.id,
        n: p.name,
        c: p.color,
        sh: p.shio,
        r: r1(p.r),
        x: r1(p.x),
        y: r1(p.y),
        vx: r1(p.vx),
        vy: r1(p.vy),
        st: p.state,
        rt: r1(Math.max(0, p.respawnT)),
        inv: p.inv > 0,
        sz: Math.round(p.size * 100) / 100,
        lv: p.lives,
        g: p.grounded,
        sc: p.score,
        b: p.bot,
        cn: p.connected,
        wn: p.wins,
        gx: r1(p.ghostX),
        gc: r1(p.ghostCd),
      })),
    };
  }

  /** Status ringkas untuk HP satu pemain. */
  me(id: string) {
    const p = this.players.get(id);
    if (!p) return null;
    let rank = 1;
    for (const q of this.players.values()) if (q.score > p.score) rank++;
    return {
      ph: this.phase,
      st: p.state,
      rt: r1(Math.max(0, p.respawnT)),
      sc: p.score,
      lv: p.lives,
      sz: Math.round(p.size * 100) / 100,
      szn: (p.size - CFG.SIZE_MIN) / (CFG.SIZE_MAX - CFG.SIZE_MIN),
      rank,
      n: this.connectedCount(),
      bots: [...this.players.values()].filter((q) => q.bot).length,
      tl: Math.ceil(Math.max(0, this.timeLeft)),
      win: this.shownTarget,
      nt: this.winScore,
      host: this.hostId() === id,
      can: this.canStart(),
      mw: this.winners.includes(id),
      tie: this.winners.length > 1,
      wn: p.wins,
      gc: r1(p.ghostCd),
      gx: r1(p.ghostX),
      ...(this.hostId() === id
        ? { ps: [...this.players.values()].filter((q) => !q.bot && q.id !== id).map((q) => ({ i: q.id, n: q.name, sh: q.shio, cn: q.connected })) }
        : {}),
      sh: p.shio,
    };
  }
}
