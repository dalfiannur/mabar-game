# Rebut Angpao 🧧 (tema Tahun Baru Imlek)

Game multiplayer lokal: 1 PC + layar besar sebagai arena, HP tiap pemain sebagai kontroler.

## Jalankan
```
bun install
bun start            # PUBLIC_URL=http://IP:3000/play bun start jika QR salah IP
```
Buka `http://localhost:3000/` di PC (layar besar, tekan **F** untuk fullscreen).
Pemain scan QR di layar (HP & PC satu Wi-Fi) → langsung jadi kontroler.

## Aturan
- **Tujuan: lebih dulu mengumpulkan angpao sebanyak target** (pilihan **5 / 10 / 15**, bawaan 10). Pilih lewat tombol di layar besar (klik, atau tekan 1 / 2 / 3) sebelum mulai; terkunci saat match berjalan dan bertahan antar match. Angpao jatuh dari atas: merah +1, emas +3. Pemain pertama yang mencapai target langsung juara (kalau dua pemain mencapainya di saat yang sama, keduanya juara).
- **Karakter = 12 shio** (🐭🐮🐯🐰🐲🐍🐴🐐🐵🐔🐶🐷). Tiap pemain memilih shio sendiri di HP saat masuk (satu shio hanya untuk satu pemain), dan bisa menggantinya lewat tombol "Ganti shio" di lobi / layar akhir match.
- **Ukuran karakter menetap sepanjang match.** Ambil angpao → **membesar** (merah +0,1; emas +0,25; maks ×2). Kena petasan → **mengecil** (−0,3; min ×0,7). Karakter besar **bergerak dan melompat lebih lambat, tapi dorongannya lebih kuat** (massa ∝ luas; ukuran sangat berbeda memberi dorongan ekstra) dan lebih mudah terkena ledakan. Karakter kecil lincah tapi mudah terpental.
- Jebakan: petasan jatuh dari atas (menyala lalu meledak saat mendarat atau disentuh). Terkena ledakan = **-1 nyawa** (3 nyawa), muncul lagi kebal sebentar; nyawa habis = tersingkir. Ledakan juga mendorong pemain di sekitarnya.
- Loncat (2x), tabrakan antar pemain memantul — dorong lawan ke jebakan.
- Batas waktu cadangan 3 menit bila tak ada yang mencapai 10 (skor tertinggi menang); ubah dengan `MATCH_SECONDS=30 bun start` untuk uji cepat.
- **Bot sengaja dibuat tidak sempurna** (reaksi lambat, kadang salah pilih angpao atau melamun, jarang menghindari petasan). Atur kemampuannya dengan `BOT_SKILL=0..1 bun start` (bawaan 0,3; 1 = jago).
- **Jebak lawan = poin.** Jika korban kena petasan ≤3 detik setelah kamu menabraknya, kamu dapat +1.
- **Kehilangan nyawa = angpao jatuh.** Korban kehilangan 1 poin yang jatuh sebagai angpao bisa direbut siapa saja.
- Kemenangan dihitung selama sesi ("Juara malam ini"), dan di akhir match muncul penghargaan (Raja Jebakan, Raja Tabrakan, Kolektor Emas, Si Pelompat, Paling Sial).

## Kontrol
HP (landscape): geser kiri = gerak (tarik ke bawah = turun dari platform), tap kanan = loncat. Setelah scan, ketuk "KETUK UNTUK MULAI" untuk layar penuh + kunci landscape (iOS Safari tidak mendukung kunci; putar HP manual). Host (pemain pertama) menekan MULAI.
Layar: Spasi mulai · B tambah bot · C hapus bot · R ke lobi · F fullscreen · M bisukan suara. Efek suara (tabrakan, ambil angpao, ledakan petasan) disintesis di browser; browser baru memutar audio setelah tombol/klik pertama di layar besar.

`bun test` menjalankan tes logika game.
