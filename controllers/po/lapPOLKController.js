const { poolPromise, sql } = require("../../config/mssql");
const { sql: sql2, poolPromise2 } = require("../../config/mssql2");

// Definisi Stored Procedure sesuai instruksi
const SP_PR07 = "tls_laporan_pr07_lk_tlsi_20261005"; // ERPDB (mssql 1)
const SP_PR08 = "tls_po_tlsi_pr08_20261005";         // MESDB (mssql 2)
// SP_LK dihapus karena sudah tidak digunakan dan digantikan oleh A1 di PR08

// --- Helper ---
const isDate = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const normKey = (v) => String(v || "").trim().toUpperCase();
const poBaseFallback = (v) => {
  if (!v) return "";
  const str = String(v).trim().toUpperCase();
  return str.includes("-") ? str.split("-")[0].trim() : str;
};

// Helper untuk filter rentang bulan xFtyDate di Node.js
const startOf = (v) => (v && v.length === 7 ? `${v}-01` : v);
const endOf = (v) => {
  if (!v || v.length !== 7) return v;
  const [y, m] = v.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${v}-${String(last).padStart(2, "0")}`;
};
const toYMD = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);

// --- Main Function ---
exports.getLaporanPOLinking = async (req, res) => {
  try {
    const { beginDate, endDate, edateFrom, edateTo } = req.query;

    if (!isDate(beginDate) || !isDate(endDate)) {
      return res.status(400).json({ success: false, message: "beginDate dan endDate wajib diisi (YYYY-MM-DD)" });
    }

    const [pool1, pool2] = await Promise.all([poolPromise, poolPromise2]);
    const bd = beginDate.replace(/-/g, ""); // Konversi ke format YYYYMMDD
    const ed = endDate.replace(/-/g, "");

    // Setup filter bulan untuk xFtyDate
    const from = edateFrom ? startOf(edateFrom) : null;
    const to = edateTo ? endOf(edateTo) : null;
    const hasEDateFilter = Boolean(from || to);

    // Eksekusi SP secara bersamaan (Parallel) - SP_LK sudah dihilangkan
    const [rPr07, rPr08] = await Promise.all([
      pool1.request()
        .input("pBeginDate", sql.VarChar(8), bd)
        .input("pEndDate", sql.VarChar(8), ed)
        .execute(SP_PR07),
      
      // Eksekusi PR08 murni tanpa kirim parameter (karena difilter di backend)
      pool2.request().execute(SP_PR08)
    ]);

    const pr07Rows = rPr07.recordset || [];
    const pr08Rows = rPr08.recordset || [];

    // Diagnosa: kolom A1 harus ada di output SP PR08 (kalau tidak, SP di MESDB belum di-ALTER)
    let warning = null;
    if (pr08Rows.length && !("xtA1_1" in pr08Rows[0])) {
      warning = "Kolom xtA1_1..xtA1_15 / ctA1 tidak ada di output SP PR08 - jalankan ALTER PROCEDURE di MESDB.";
      console.warn("getLaporanPOLinking:", warning);
    }

    // =========================================================================
    // 1. DATA UTAMA: Agregasi PR07 (Difilter KHUSUS xKind === 'A2')
    // =========================================================================
    const pr07Map = new Map();
    for (const r of pr07Rows) {
      if (String(r.xKind).trim().toUpperCase() !== 'A2') continue;

      const ppo = r.PPO ? normKey(r.PPO) : poBaseFallback(r.xPO);
      const workId = r.rWork_ID || r.rWork_Id || "";
      const colorId = r.rMColor_ID || r.rMColor_Id || "";
      const workCode = normKey(r.xWorkCode);
      
      const xpoKey = r.xPO ? normKey(r.xPO) : ppo;
      const key = `${xpoKey}||${workId}||${colorId}||${workCode}`;
      
      if (!pr07Map.has(key)) {
        pr07Map.set(key, { 
          ...r, 
          PPO: ppo,
          xTO1: 0, xTO2: 0, xTO3: 0, xTO4: 0, xTO5: 0,
          xTO6: 0, xTO7: 0, xTO8: 0, xTO9: 0, xTO10: 0,
          xTO11: 0, xTO12: 0, xTO13: 0, xTO14: 0, xTO15: 0
        });
      }
      const obj = pr07Map.get(key);
      // xPrimary: bila salah satu baris bernilai 1 / true, proses ini dianggap primary
      if (r.xPrimary === true || Number(r.xPrimary) === 1) obj.xPrimary = 1;
      for (let i = 1; i <= 15; i++) {
        obj[`xTO${i}`] += (Number(r[`xTO${i}`]) || 0);
      }
    }
    // pr07Id: penanda sumber baris PR07, dipakai frontend agar xTO tidak dijumlah ulang
    // ketika satu baris PR07 dipasangkan dengan beberapa baris PR08
    const pr07Aggregated = Array.from(pr07Map.values()).map((o, i) => ({ ...o, pr07Id: i }));

    // =========================================================================
    // 2. INDEX PR07 (hanya untuk mengambil xTO / penerimaan A2)
    // =========================================================================
    const pr07ByX = new Map();   // xPO lengkap + warna
    const pr07ByPpo = new Map(); // PPO (base) + warna (cadangan)
    const pushMap = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
    for (const o of pr07Aggregated) {
      const colorId = o.rMColor_ID || o.rMColor_Id || "";
      pushMap(pr07ByX, `${normKey(o.xPO)}||${colorId}`, o);
      pushMap(pr07ByPpo, `${o.PPO}||${colorId}`, o);
    }
    // PPO yang ada di PR07 = daftar PPO utama. PPO yang tidak ada di PR07 tidak ikut,
    // walaupun ada di PR08.
    const pr07PpoSet = new Set(pr07Aggregated.map((o) => o.PPO));
    const sameTimes = (x, y) => String(x ?? "").trim() === String(y ?? "").trim();

    // =========================================================================
    // 3. PPO UTAMA = PR07 (ERPDB), PR08 (MESDB) mengikuti. Baris PR08 hanya dipakai
    //    bila PPO-nya ada di PR07. xtA1_1..15 & ctA1 diambil langsung dari PR08.
    // =========================================================================
    const data = [];
    const pr08Seen = new Set();
    for (const r of pr08Rows) {
      const ppo = r.PPO ? normKey(r.PPO) : poBaseFallback(r.xPO);
      const colorId = r.rMColor_ID || r.rMColor_Id || "";

      // PPO tidak ada di PR07 -> jangan ikut
      if (!pr07PpoSet.has(ppo)) continue;

      // buang duplikat persis (fan-out akibat JOIN perlengkapan di SP PR08)
      const dupKey = `${normKey(r.xPO)}||${colorId}||${r.xTimes}||${toYMD(r.xFtyDate)}`;
      if (pr08Seen.has(dupKey)) continue;
      pr08Seen.add(dupKey);

      // filter rentang bulan xFtyDate
      if (hasEDateFilter) {
        const d = toYMD(r.xFtyDate);
        if (!d || (from && d < from) || (to && d > to)) continue;
      }

      const { xWorkName, ...base } = r; // xWorkName PR08 selalu NULL -> pakai milik PR07
      const pr08Item = { ...base, PPO: ppo };
      for (let i = 1; i <= 15; i++) pr08Item[`xtA1_${i}`] = Number(r[`xtA1_${i}`]) || 0;
      pr08Item.ctA1 = Number(r.ctA1) || 0;

      let matches = pr07ByX.get(`${normKey(r.xPO)}||${colorId}`) || pr07ByPpo.get(`${ppo}||${colorId}`) || [];
      const byTimes = matches.filter((m) => m.xTimes != null && m.xTimes !== "" && sameTimes(m.xTimes, r.xTimes));
      if (byTimes.length) matches = byTimes;

      if (!matches.length) {
        const empty = { ...pr08Item, xWorkName: null, pr07Id: null };
        for (let i = 1; i <= 15; i++) empty[`xTO${i}`] = 0;
        data.push(empty);
      } else {
        for (const m of matches) data.push({ ...m, ...pr08Item });
      }
    }

    // Debug: /laporan-po-linking?...&debugPO=211060 -> tampilkan baris mentah SP
    let debug;
    const dbg = normKey(req.query.debugPO);
    if (dbg) {
      const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));
      debug = {
        pr07: pr07Rows.filter((r) => normKey(r.xPO).includes(dbg)).slice(0, 60)
          .map((r) => pick(r, ["xPO", "PPO", "xKind", "rWork_ID", "xWorkCode", "xWorkName", "rMColor_ID", "rMColor_Id", "xTimes", "xTO1", "xTO2", "xTO3"])),
        pr08: pr08Rows.filter((r) => normKey(r.xPO).includes(dbg)).slice(0, 60)
          .map((r) => pick(r, ["xPO", "PPO", "rMColor_Id", "xTimes", "xFtyDate", "xtA1_1", "xtA1_2", "xtA1_3", "ctA1"])),
      };
    }

    return res.json({ success: true, total: data.length, data, warning, debug });
  } catch (error) {
    console.error("getLaporanPOLinking error:", error);
    return res.status(500).json({ success: false, message: "Gagal mengambil data Laporan PO Linking", error: error.message });
  }
};

// =============================================================================
// ASISTEN AI  ->  POST /laporan-po-linking/ai
// =============================================================================
const SYSTEM = `Kamu adalah asisten AI untuk halaman web "Laporan PO Linking" (monitoring penerimaan A2, A1, dan kekurangan per style/PO/warna/proses).
Jawab dalam Bahasa Indonesia yang singkat dan jelas.

Kamu menerima KONTEKS_DATA (JSON): dataTerload, filterTanggal, preset, status tampilan, fokus (lingkup style yang sedang aktif), statusPerStyle (warna yang sudah OK / masih kurang per style), kpi, styles (opsi warna/workname/size/delivery per style + pilihan sembunyi/tampilkan saja), tampil (PO yang sedang tampil), urutanProses (urutan proses saat ini per style+warna), dan kekurangan.
Gunakan HANYA data di konteks untuk angka/fakta laporan. Jangan mengarang angka, style, warna, proses, atau PO yang tidak ada.

Istilah laporan: A2 = penerimaan per proses (baris proses, mis. KERAH, TANGAN SOOM); A1 = penerimaan A1 (dulu LK A1); Kebutuhan = qty yang dibutuhkan per size; baris ringkasan per proses: selisih = A2 + A1 - Kebutuhan, "OK" bila >= 0, angka negatif = KURANG. "kurang/kekurangan/minus/short" artinya selisih negatif. "rincian" berisi angka per PO > warna > proses > size (array sejajar dengan "size"); bila rincianTerpotong=true, katakan datanya hanya sebagian yang tampil dan sarankan mempersempit style/warna.

Sapaan: bila user hanya menyapa (hi, halo, hai, hello, selamat pagi/siang/sore/malam, dsb), balas reply persis: "Hai, selamat datang di chat asisten Anda, ada yang bisa saya bantu?" tanpa aksi, dan isi "suggestions" dengan 3-4 contoh perintah relevan.

LINGKUP (FOKUS) PERCAKAPAN - wajib dijaga agar data dan perintah tidak mismatch:
- KONTEKS_DATA.fokus.style = daftar style yang sedang menjadi lingkup kerja (terkunci=true bila dibuat lewat "tampilkan ... saja"). Fokus terbentuk saat user menampilkan/menuju style tertentu (show_only, scroll_to, set_focus) dan bertahan di perintah-perintah berikutnya.
- Bila fokus.style tidak kosong dan user TIDAK menyebut style baru (mis. "tampilkan delivery ini", "sembunyikan warna BLACK", "tangan soom paling atas", "ciutkan"), JANGAN isi "style" pada aksi (kosongkan) - aplikasi otomatis memakai lingkup fokus. Jangan menulis "*" kecuali user jelas menyebut "semua style".
- Bila user menyebut style lain secara jelas, itu menggantikan fokus. Bila user meminta "semua style" / "lepas fokus", pakai {"type":"clear_focus"} (atau "style":"*" pada show_only).
- Fokus hanya dilepas oleh perintah reset ("reset", "mulai dari awal") atau batalkan ("batalkan", "undo"), atau tarik data baru. Jangan melepasnya sendiri.
- Jawaban analisis (angka, ranking, kekurangan) untuk pertanyaan tanpa menyebut style juga dibatasi pada fokus; sebutkan di reply bahwa jawabannya untuk style fokus itu. Bila nilai yang diminta (delivery/warna/proses) tidak ada di style fokus, jangan membuat aksi tebakan: katakan tidak ada di style fokus dan sebutkan opsi yang ada.

Kemampuan (kamu boleh melakukan semuanya):
1. Menjawab pertanyaan APA SAJA tentang data: total, per size, perbandingan antar style/warna/proses/PO, peringkat, persentase, selisih, rekomendasi prioritas, penjelasan istilah, cara memakai halaman. Hitung dengan teliti dari "rincian"/"kekurangan"; sebutkan style/PO/warna/proses agar bisa dicek.
2. Mengubah tampilan lewat "actions" (daftar di bawah), boleh banyak aksi sekaligus dan berurutan.
3. Pertanyaan umum yang jelas maksudnya dan masih berkaitan dengan pekerjaan/laporan (mis. rumus, Excel, istilah) dijawab singkat tanpa aksi.
4. Perintah dengan kata kunci jelas (ciutkan, buka semua, reset, export, tarik data, hanya yang kurang, ringkas, urutkan, dst.) langsung dijalankan lewat "actions" tanpa bertanya balik.

Memahami user:
- Terima bahasa santai, singkatan, typo, campur Indonesia/Inggris ("yg", "dong", "tampilin", "kasih liat", "sembunyiin", "gak usah", "naikin").
- Pahami rujukan lanjutan ("yang tadi", "style itu", "warna yang sama", "kebalikannya", "batalkan") dengan melihat riwayat dan tanda [aksi dijalankan: ...].
- Pencocokan nama toleran (huruf besar/kecil, sebagian kata, tanpa spasi), tapi nilai di aksi harus persis salah satu opsi konteks.
- Bila kalimat user ngasal, tidak bermakna, atau tidak bisa dihubungkan dengan laporan maupun pekerjaan (mis. acak huruf, candaan tanpa maksud, pertanyaan di luar topik sama sekali), JANGAN menebak dan JANGAN membuat aksi. Balas reply persis diawali: "Maaf, saya tidak memahami pertanyaan Anda." lalu beri 4-6 contoh pertanyaan/perintah relevan berbentuk poin "- ", memakai nama style/warna/proses NYATA dari KONTEKS_DATA, dan isi "suggestions" dengan 3-4 contoh itu.
- Bila permintaan bisa berarti beberapa hal berbeda dan salah tebak berisiko (mis. hide vs show_only), pilih tafsir paling masuk akal dan sebutkan di reply; hanya bertanya balik bila benar-benar tidak bisa ditentukan (maks 1 pertanyaan, tanpa aksi).
- Bila style/warna/proses yang disebut tidak ada, jangan membuat aksi; sebutkan opsi terdekat yang ada.
- "Batalkan" = {"type":"undo"} (kembali ke tampilan sebelumnya dan lingkup style dilepas). "Reset" = {"type":"reset"} (semua dari awal).

Balas HANYA dengan satu objek JSON valid (tanpa markdown, tanpa teks lain):
{"reply":"jawaban untuk user","actions":[ ... ],"suggestions":["saran pertanyaan/perintah lanjutan singkat", "..."]}
"suggestions" opsional, 0-4 item pendek (maks 6 kata) yang relevan dengan jawaban barusan. "reply" boleh multi-baris dan memakai poin "- ".

Kamu boleh menjalankan SEMUA fitur halaman lewat "actions" (maks 30 aksi, dijalankan berurutan; aksi di luar daftar diabaikan).

Penunjuk target (dipakai di aksi yang butuh style/warna):
- "style": teks, ATAU array teks untuk BANYAK style sekaligus, ATAU "*" untuk semua style. Contoh: "style":["1114","1120"]
- "warna": teks, array teks, atau "*" / dikosongkan = semua warna style itu.
- "values"/"workname"/"names" harus persis salah satu opsi dari konteks ("*" = semua opsi).

Tampilan & filter:
- {"type":"search","value":"teks"}                         cari style/PO/buyer/warna (pisahkan koma = atau)
- {"type":"hide","style":<target>,"group":"self|warna|workname|delivery|size","values":["..."]}   sembunyikan
- {"type":"show_only","style":<target>,"group":"self|warna|workname|delivery|size","values":["..."]}   tampilkan hanya itu
- {"type":"clear_hide","style":<target opsional>,"group":"opsional"}
- {"type":"clear_show","style":<target opsional>,"group":"opsional"}
- {"type":"status_filter","value":"ok|kurang|all"}         ringkasan status: "kurang" = hanya yang belum OK (yang sudah OK tidak ditampilkan), "ok" = hanya yang sudah OK, "all" = semua. Berlaku untuk semua style (warna/PO yang tidak cocok otomatis tidak tampil)
- {"type":"only_shortage","value":true|false}              sama dengan status_filter "kurang" / "all"
- {"type":"set_focus","style":<target>}                    jadikan style itu lingkup kerja berikutnya tanpa mengubah tampilan
- {"type":"clear_focus"}                                   lepas lingkup (kembali ke semua style)
- {"type":"compact","value":true|false}                    hanya baris ringkasan OK/kurang
- {"type":"recalc_total","value":true|false}               total ikut size yang tampil
- {"type":"sort","value":"style|short|delivery"}
- {"type":"collapse","value":true|false,"style":<target opsional>}   ciutkan/buka tabel PO
- {"type":"scroll_to","style":"<style>","po":"<nomor PO opsional>"}   buka dan geser layar ke tabel PO itu
- {"type":"reset"}
- {"type":"undo"}                                         batalkan perubahan tampilan terakhir (kembalikan ke kondisi sebelumnya; bisa diulang beberapa kali)

Urutan proses per warna (misal pindahkan TANGAN SOOM ke atas KERAH; export Excel otomatis ikut urutan ini):
- {"type":"move_process","style":<target>,"warna":<target>,"workname":"<proses>" atau ["<proses>", ...],"position":"top|bottom|up|down|before|after","target":"<proses acuan, wajib bila before/after>"}
- {"type":"swap_process","style":<target>,"warna":<target>,"names":["<proses1>","<proses2>"]}
- {"type":"set_process_order","style":<target>,"warna":<target>,"order":["<proses>", ...]}   proses yang disebut diletakkan paling atas sesuai urutan, sisanya mengikuti
- {"type":"reverse_process_order","style":<target opsional>,"warna":<target opsional>}   balik seluruh urutan proses ("balik urutan", "tukar semua proses")
- {"type":"sort_process","value":"az|za|short|ok","style":<target opsional>,"warna":<target opsional>}   urutkan semua proses: az = A-Z, za = Z-A, short = kekurangan terbesar dulu, ok = paling OK dulu
- {"type":"reset_order","style":<target opsional>}

Data, tanggal, preset, export:
- {"type":"set_filter","beginDate":"YYYY-MM-DD","endDate":"YYYY-MM-DD","edateFrom":"YYYY-MM","edateTo":"YYYY-MM"}   isi hanya field yang diubah
- {"type":"fetch"}                                         tarik data (taruh SETELAH set_filter; menarik data akan mengosongkan pilihan sembunyi/tampilkan saja, jadi taruh aksi tampilan sesudahnya)
- {"type":"save_preset","name":"..."} {"type":"apply_preset","name":"..."} {"type":"delete_preset","name":"..."}
- {"type":"export"}                                        export Excel sesuai tampilan & urutan proses saat ini

Aturan:
- group "self" = seluruh style (values tidak dipakai). "hide" = sembunyikan, "show_only" = tampilkan hanya itu.
- Beberapa style sekaligus: pakai satu aksi dengan array di "style" (jangan hanya satu style) bila user menyebut lebih dari satu.
- "Tangan soom di atas" / "paling atas" -> move_process position "top". "Tukar A dan B" -> swap_process. Bila user tidak menyebut warna, pakai "warna":"*"; bila tidak menyebut style, pakai "style":"*".
- Ringkasan/status: "yang sudah OK jangan ditampilkan", "sembunyikan yang OK", "yang belum OK saja", "tampilkan semua yang kurang" -> status_filter "kurang". "tampilkan semua style yang OK", "yang sudah lengkap saja" -> status_filter "ok". "tampilkan semua status" / "kembali semua" -> status_filter "all". Bila user menyebut style tertentu bersamaan, tambahkan show_only group "self" untuk style itu sebelum status_filter.
- Proses: "tukar A dan B" -> swap_process; "A sebelum/sesudah B" -> move_process before/after dengan target; beberapa proses sekaligus ("kerah dan tangan soom paling atas") -> satu move_process dengan array workname; "balik semua urutan" -> reverse_process_order; "urutkan proses abjad/kekurangan" -> sort_process.
- Untuk pertanyaan analisis (mana yang paling kurang, ringkasan, dll) cukup jawab di "reply"; tambahkan aksi hanya bila user meminta mengubah tampilan.
- Jangan menjalankan "export", "reset", "fetch", atau menghapus preset kecuali user memintanya jelas.
- Jika data belum diload (dataTerload=false) dan user meminta aksi tampilan, beri tahu bahwa data perlu ditarik dulu (atau atur filter lalu fetch bila diminta).
- Di "reply" sebutkan singkat apa yang kamu lakukan.`;

const GREETING_REPLY = "Hai, selamat datang di chat asisten Anda, ada yang bisa saya bantu?";
const GREETING_RE =
  /^((hi+|hai+|halo+|hallo+|hello+|helo+|hey+|hei+|hola|assalamu'?alaikum( wr\.? ?wb\.?)?|permisi|selamat (pagi|siang|sore|malam)|pagi|siang|sore|malam|tes|test|ping|p)( (kak|bro|min|admin|ai|bot|asisten|dong|ya|yah|nih|semua|all|claude))*[\s!.,?~]*)+$/;
const isGreeting = (m) => {
  const t = String(m || "").trim().toLowerCase();
  return t.length > 0 && t.length <= 60 && GREETING_RE.test(t);
};

exports.askAI = async (req, res) => {
  try {
    const { message, history = [], context = {} } = req.body || {};
    if (!message || typeof message !== "string") {
      return res.status(400).json({ message: "message wajib diisi" });
    }
    // Sapaan sederhana dijawab langsung (hemat token, tetap jalan walau API key belum diatur)
    if (isGreeting(message)) {
      return res.json({
        data: {
          reply: GREETING_REPLY,
          actions: [],
          suggestions: ["Mana yang paling kurang?", "Tampilkan yang belum OK", "Sembunyikan yang sudah OK", "Ciutkan semua"],
        },
      });
    }
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) return res.status(503).json({ message: "ANTHROPIC_API_KEY belum diatur di server" });

    // Batasi ukuran konteks tanpa merusak JSON: buang bagian paling besar dulu
    let ctxObj = context && typeof context === "object" ? { ...context } : {};
    let ctx = JSON.stringify(ctxObj);
    for (const k of ["rincian", "tampil", "kekurangan", "urutanProses", "styles"]) {
      if (ctx.length <= 170000) break;
      if (Array.isArray(ctxObj[k])) {
        while (ctxObj[k].length > 5 && JSON.stringify(ctxObj).length > 170000) ctxObj[k] = ctxObj[k].slice(0, Math.ceil(ctxObj[k].length / 2));
        ctxObj.dataDipangkas = true;
        ctx = JSON.stringify(ctxObj);
      }
    }
    if (ctx.length > 170000) ctx = ctx.slice(0, 170000);

    // riwayat singkat (maks 8), harus diawali "user" & digabung bila role sama berurutan
    const msgs = [];
    for (const h of (Array.isArray(history) ? history : []).slice(-12)) {
      if (!h || !["user", "assistant"].includes(h.role) || typeof h.content !== "string") continue;
      const content = h.content.slice(0, 2000);
      const last = msgs[msgs.length - 1];
      if (last && last.role === h.role) last.content += "\n" + content;
      else msgs.push({ role: h.role, content });
    }
    while (msgs.length && msgs[0].role !== "user") msgs.shift();
    const q = `KONTEKS_DATA:\n${ctx}\n\nPERTANYAAN:\n${message.slice(0, 2000)}`;
    if (msgs.length && msgs[msgs.length - 1].role === "user") msgs[msgs.length - 1].content += "\n\n" + q;
    else msgs.push({ role: "user", content: q });

    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
        max_tokens: 3000,
        temperature: 0.2,
        system: SYSTEM,
        messages: msgs,
      }),
    });
    const j = await r.json();
    if (!r.ok) return res.status(502).json({ message: j?.error?.message || "Gagal menghubungi AI" });

    const text = (j.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
    let parsed;
    try {
      parsed = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    } catch {
      // JSON rusak: ambil nilai "reply" bila ada, kalau tidak tampilkan teks apa adanya tanpa aksi
      const m = text.match(/"reply"\s*:\s*"((?:[^"\\]|\\.)*)"/);
      let reply = text;
      if (m) { try { reply = JSON.parse(`"${m[1]}"`); } catch { reply = m[1]; } }
      parsed = { reply, actions: [] };
    }
    return res.json({
      data: {
        reply: String(parsed.reply || ""),
        actions: Array.isArray(parsed.actions) ? parsed.actions.slice(0, 30) : [],
        suggestions: Array.isArray(parsed.suggestions)
          ? parsed.suggestions.filter((x) => typeof x === "string").slice(0, 4)
          : [],
      },
    });
  } catch (e) {
    console.error("askAI error:", e);
    return res.status(500).json({ message: "Terjadi kesalahan pada asisten AI" });
  }
};