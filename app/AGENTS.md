# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v55.0.0/ before writing any code.

# Audit wajib sebelum rilis (pelajaran crash 2026-11)

Crash "Cannot read property 'text' of null" di Bisnis Saya (2.4.7–2.5.1): `onEndEditing={(e) => setX((prev) => … e.nativeEvent.text)}` — data event native sudah dilepas saat updater setState berjalan. App tidak bisa diperbaiki lewat OTA, jadi bug seperti ini menempel sampai jemaat update.

Saat audit / sebelum build, periksa sampai level ini:
- `npm run audit:events` (scripts/audit-event-access.cjs) harus OK: `e.nativeEvent` / `e.target` / `e.currentTarget` hanya dibaca LANGSUNG di handler (simpan ke variabel dulu), tidak di dalam updater setState, setTimeout, `.then`, callback lain, atau setelah `await`.
- Nilai dari event bisa kosong di web (react-native-web) → pakai `?.` dan nilai cadangan (mis. `raw ?? prev[key] ?? ''`); fungsi perapi teks menerima `null/undefined`.
- `npm run typecheck` dan `npm run lint`.
