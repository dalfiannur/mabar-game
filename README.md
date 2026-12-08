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
- Angpao jatuh dari atas: merah +1, emas +3. Ambil angpao → **power dorong** 4 dtk (emas 6 dtk).
- **Karakter = 12 shio** (🐭🐮🐯🐰🐲🐍🐴🐐🐵🐔🐶🐷). Tiap pemain memilih shio sendiri di HP saat masuk (satu shio hanya untuk satu pemain), dan bisa menggantinya lewat tombol "Ganti shio" di lobi / layar akhir match.
- **Karakter membesar** (×1,45; emas ×1,7) selama power dorong aktif, lalu mengecil lagi. Badan besar lebih sulit didorong dan lebih mudah menyambar angpao, tapi juga lebih mudah menabrak lawan.
- Jebakan: petasan jatuh dari atas (menyala lalu meledak saat mendarat atau disentuh). Terkena ledakan = **-1 nyawa** (3 nyawa), muncul lagi kebal sebentar; nyawa habis = tersingkir. Ledakan juga mendorong pemain di sekitarnya.
- Loncat (2x), tabrakan antar pemain memantul — dorong lawan ke jebakan.
- Match 75 detik (`MATCH_SECONDS=20 bun start` untuk uji cepat); skor tertinggi menang.
- **Jebak lawan = poin.** Jika korban kena petasan ≤3 detik setelah kamu menabraknya, kamu dapat +1.
- **Kehilangan nyawa = angpao jatuh.** Korban kehilangan 1 poin yang jatuh sebagai angpao bisa direbut siapa saja.
- Kemenangan dihitung selama sesi ("Juara malam ini"), dan di akhir match muncul penghargaan (Raja Jebakan, Raja Tabrakan, Kolektor Emas, Si Pelompat, Paling Sial).

## Kontrol
HP (landscape): geser kiri = gerak (tarik ke bawah = turun dari platform), tap kanan = loncat. Setelah scan, ketuk "KETUK UNTUK MULAI" untuk layar penuh + kunci landscape (iOS Safari tidak mendukung kunci; putar HP manual). Host (pemain pertama) menekan MULAI.
Layar: Spasi mulai · B tambah bot · C hapus bot · R ke lobi · F fullscreen · M bisukan suara. Efek suara (tabrakan, ambil angpao, ledakan petasan) disintesis di browser; browser baru memutar audio setelah tombol/klik pertama di layar besar.

`bun test` menjalankan tes logika game.
