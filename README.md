# Odomet

Catatan BBM & perawatan kendaraan. PWA offline-first, tanpa akun, data tersimpan di perangkat.

## Fitur

- Multi-kendaraan (mobil, motor, truk, listrik) dengan warna dan satuan sendiri (km/L atau km/kWh)
- Efisiensi full-to-full: jarak antar pengisian penuh / jumlah BBM pengisian ini
- Statistik: odometer, tangki terakhir, rata-rata, terbaik, biaya per km, total biaya
- Grafik batang efisiensi per tangki (canvas murni, tanpa dependensi)
- Riwayat pengisian dengan hapus per baris
- Ekspor / impor JSON
- Service worker: jalan penuh offline setelah dibuka sekali
- Tema gelap/terang mengikuti sistem

## Cara pakai di iPhone

1. Buka https://blackfalseto.github.io/odomet/ di Safari
2. Share -> Add to Home Screen
3. Setelah terbuka sekali, aplikasi tetap jalan tanpa internet

## Menjalankan lokal

```sh
python3 -m http.server 8080
# buka http://localhost:8080
```

## Struktur

```
index.html      3 halaman (Garasi, Dasbor, Pengaturan) + 2 bottom sheet
style.css       tema gelap/terang, tabbar, safe-area iOS
app.js          logika, hitung efisiensi, chart canvas, localStorage
manifest.json   metadata PWA
sw.js           service worker cache-first
icons/          ikon 192 & 512
make_icons.py   generator ikon
```

## Data

Disimpan di `localStorage` kunci `bb_data_v1`. Tidak ada server, tidak ada pengiriman data keluar.
Gunakan Ekspor JSON di halaman Pengaturan untuk mencadangkan.
