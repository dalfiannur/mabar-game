# Rebut Angpao 🧧 (tema Tahun Baru Imlek)

Game multiplayer lokal: 1 PC + layar besar sebagai arena, HP tiap pemain sebagai kontroler.

## Jalankan
```
bun install
bun start            # PUBLIC_URL=http://IP:3000/play bun start jika QR salah IP
```
Buka `http://localhost:3000/` di PC (layar besar, tekan **F** untuk fullscreen). Dari PC server sendiri alamat itu otomatis dialihkan membawa **kunci layar** (`?key=…`).
Pemain scan QR di layar (HP & PC satu Wi-Fi) → langsung jadi kontroler.

**Kunci layar:** hanya halaman yang membawa kunci yang boleh mulai/reset/ganti target/menambah bot di layar besar; socket layar tanpa kunci ditolak. Kunci acak dicetak di terminal saat server start; tetapkan sendiri dengan `DISPLAY_KEY=…`. Bila layar dibuka dari perangkat lain atau lewat tunnel, pakai alamat berkunci itu (`http://IP:3000/?key=…`).

## Aturan
- **Tujuan: lebih dulu mengumpulkan angpao sebanyak target** (pilihan **5 / 10 / 15**, bawaan 10). Pilih lewat tombol di layar besar (klik, atau tekan 1 / 2 / 3) sebelum mulai; terkunci saat match berjalan dan bertahan antar match. Angpao jatuh dari atas: merah +1, emas +3. Pemain pertama yang mencapai target langsung juara (kalau dua pemain mencapainya di saat yang sama, keduanya juara).
- **Karakter = 12 shio** (🐭🐮🐯🐰🐲🐍🐴🐐🐵🐔🐶🐷). Tiap pemain memilih shio sendiri di HP saat masuk (satu shio hanya untuk satu pemain), dan bisa menggantinya lewat tombol "Ganti shio" di lobi / layar akhir match.
- **Ukuran karakter menetap sepanjang match.** Ambil angpao → **membesar** (merah +0,1; emas +0,25; maks ×2). Kena petasan → **mengecil** (−0,3; min ×0,7). Karakter besar **bergerak dan melompat lebih lambat, tapi dorongannya lebih kuat** (massa ∝ luas; ukuran sangat berbeda memberi dorongan ekstra) dan lebih mudah terkena ledakan. Karakter kecil lincah tapi mudah terpental.
- **Tidak ada nyawa — yang dimainkan hanya ukuran.** Jebakan: petasan jatuh dari atas (menyala lalu meledak saat mendarat atau disentuh). Terkena ledakan = **mengecil**, **terpental**, dan **kehilangan 1 poin** (kebal 1 detik agar tidak kena beruntun). Tidak ada yang tersingkir; semua bermain sampai ada yang mencapai target.
- Loncat (2x), tabrakan antar pemain memantul — dorong lawan ke jebakan.
- Batas waktu cadangan 3 menit bila tak ada yang mencapai 10 (skor tertinggi menang); ubah dengan `MATCH_SECONDS=30 bun start` untuk uji cepat.
- **Bot sengaja dibuat tidak sempurna** (reaksi lambat, kadang salah pilih angpao atau melamun, sesekali lengah terhadap petasan — tapi umumnya menjauhi petasan yang jatuh atau menyala di dekatnya). Atur kemampuannya dengan `BOT_SKILL=0..1 bun start` (bawaan 0,3; 1 = jago).
- **Jebak lawan = poin.** Jika korban kena petasan ≤3 detik setelah kamu menabraknya, kamu dapat +1.
- **Kena petasan = angpao jatuh.** Poin yang hilang jatuh sebagai angpao yang bisa direbut siapa saja (korban sendiri baru boleh mengambilnya setelah 1,5 detik).
- Kemenangan dihitung selama sesi ("Juara malam ini"), dan di akhir match muncul penghargaan (Raja Jebakan, Raja Tabrakan, Kolektor Emas, Si Pelompat, Paling Sial).
- **Pemimpin skor 👑** (unggul ≥2 poin dan sudah ≥3) lebih sering jadi sasaran petasan (50% jatuh di dekatnya) supaya yang tertinggal bisa mengejar.

## Kontrol
HP (landscape): geser kiri = gerak (tarik ke bawah = turun dari platform), tap kanan = loncat. Setelah scan, ketuk "KETUK UNTUK MULAI" untuk layar penuh + kunci landscape (iOS Safari tidak mendukung kunci; putar HP manual).
**Host** (pemain pertama) punya bar tambahan di lobi / layar akhir: `− BOT` `🎯 target` (ganti 5→10→15) `👥` (daftar pemain + **Keluarkan**, untuk pemain AFK) `MULAI` `🏠 Lobi` `+ BOT`.
Layar: Spasi mulai · 1/2/3 target · B tambah bot · C hapus bot · R ke lobi · F fullscreen · M bisukan suara · N musik. Efek suara dan musik latar (pentatonik ala guzheng, makin cepat saat ada yang hampir menang) disintesis di browser; browser baru memutar audio setelah tombol/klik pertama di layar besar.

## Pengembangan & operasional
- `bun test` — tes logika game dan tes integrasi server (HTTP + WebSocket). `bun run check` — pemeriksaan tipe (tsc). GitHub Actions menjalankan keduanya di setiap push.
- **Docker:** `docker build -t mabar-game . && docker run -p 3000:3000 -e PUBLIC_URL=http://IP-HOST:3000/play mabar-game`. Kunci layar ada di `docker logs`; buka `http://IP-HOST:3000/?key=…`.
