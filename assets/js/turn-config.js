// ============================================================
//  PENGATURAN SERVER TURN (Metered) — opsional, tetapi sangat
//  disarankan untuk wifi sekolah/kantor/publik yang ketat.
//
//  1. Daftar gratis di https://dashboard.metered.ca/signup?tool=stunturn
//  2. Dashboard → TURN Server → Credentials → "Create Credential"
//  3. Isi dua nilai di bawah:
//     - appName : nama aplikasi Metered Anda, yaitu bagian depan
//                 alamat  https://NAMA-APP.metered.live
//     - apiKey  : "apiKey" milik credential tersebut (BUKAN Secret Key!)
//  Biarkan kosong ("") jika belum punya; game tetap jalan tanpa TURN.
// ============================================================
window.TURN_CONFIG = {
  appName: "ahmadgoahead1",
  apiKey: "b908b81df1830d3eae621742f168faa5e2fc"
};
