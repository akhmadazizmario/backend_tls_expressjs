const { sql, hrPoolPromise } = require("../../config/mssql3");
const transporter = require("../../config/email"); // Digunakan jika ingin kirim email notifikasi/link ttd
const fs = require("fs");
const path = require("path");
const archiver = require("archiver"); // npm install archiver -> dipakai untuk fitur download ZIP semua dokumen TTD
const puppeteer = require("puppeteer"); // atau gunakan pdfkit/html-pdf

const getEmployees = async (req, res) => {
    try {
        const { status } = req.query;
        const pool = await hrPoolPromise;

        let whereClause = "";

        // Logika Filter
        if (status === "inactive") {
            whereClause = "WHERE xDimis <> 1 AND xIsDef <> 1";
        } else if (status === "all") {
            whereClause = ""; // Tampilkan semua
        } else {
            // Default: Karyawan Aktif
            whereClause = "WHERE xDimis = 1 AND xIsDef = 1";
        }

        const query = `
            SELECT
                id_ttd,
                sID,
                xDimis,
                xIsDef,
                xNO,
                xIDNo,
                xName,
                xJoinDate,
                xIDAddr,
                xNative,
                xBirth,
                xKind,
                xPact,
                xEDate,
                job,
                dept,
                hari,
                tanggal,
                xDateTime,
                email,
                ttd,
                link_hasil_dokumen,
                tgl_kontrak_baru,
                tgl_kontrak_akhir,
                gaji_perjanjiankontrak,
                nomor_suratpkwt
            FROM dbo.tls_hrttdkontrak20260803
            ${whereClause}
            ORDER BY xName ASC;
        `;

        const result = await pool.request().query(query);

        // link_hasil_dokumen di DB tersimpan sebagai path relatif (mis. "/uploads/pkwthrd/NAMA_..../file.pdf").
        // Itu sebabnya kolom "File" di tabel tidak bisa dibuka: <a :href="..."> mengarah ke domain FRONTEND,
        // bukan ke backend tempat file statis ini benar-benar di-serve. Di sini kita ubah jadi URL absolut
        // ke backend (BACKEND_PUBLIC_URL kalau ada di .env, fallback ke origin request saat ini).
        const backendOrigin =
            process.env.BACKEND_PUBLIC_URL || `${req.protocol}://${req.get("host")}`;

        const data = result.recordset.map((row) => ({
            ...row,
            link_hasil_dokumen: row.link_hasil_dokumen
                ? (row.link_hasil_dokumen.startsWith("http")
                    ? row.link_hasil_dokumen
                    : `${backendOrigin}${row.link_hasil_dokumen}`)
                : row.link_hasil_dokumen
        }));

        return res.status(200).json({
            success: true,
            total: data.length,
            filter: status || "active",
            data
        });

    } catch (error) {
        console.error("Error pada getEmployees:", error);
        return res.status(500).json({
            success: false,
            message: "Gagal mengambil data karyawan.",
            error: error.message
        });
    }
};

/**
 * Sync / Upsert Karyawan Aktif & Update Status Karyawan Non-Aktif
 * Kunci pencocokan: sID (Target.sID = Source.sID) -> tidak akan duplikat.
 *
 * OUTPUT clause dipakai untuk mendeteksi & melaporkan:
 * - data baru (INSERT)
 * - data yang berubah (UPDATE), termasuk secara spesifik perubahan xDimis / xIsDef
 *   (indikasi karyawan resign/kabur/berubah status kontrak)
 */
const syncEmployees = async (req, res) => {
    try {
        const pool = await hrPoolPromise;

        const syncQuery = `
    DECLARE @SyncLog TABLE (
        action          NVARCHAR(10),
        sID             INT,
        xNO             NVARCHAR(50),
        xName           NVARCHAR(200),
        old_xDimis      INT,
        new_xDimis      INT,
        old_xIsDef      INT,
        new_xIsDef      INT
    );

    -- Diwajibkan menggunakan titik koma (;) sebelum WITH
    ;WITH LatestEmployeePact AS (
        SELECT
            a.xDimis,
            a.sID,
            a.xNO,
            a.xName,
            a.xJoinDate,
            a.xIDAddr,
            a.xNative,
            b.xKind,
            a.xPact,
            b.xEDate,
            d.xName AS job,
            c.xName AS dept,
            a.xBirth,
            b.xIsDef,
            a.xSex,
            a.xIDNo, -- Tambahkan xIDNo dari ht_empl
            -- Mengurutkan status aktif dulu, lalu tanggal kontrak paling baru
            ROW_NUMBER() OVER (
                PARTITION BY a.sID 
                ORDER BY 
                    ISNULL(b.xIsDef, 0) DESC, 
                    b.xEDate DESC
            ) AS rn
        FROM ht_empl AS a
        INNER JOIN ht_empl_pact AS b ON a.sID = b.mID
        LEFT JOIN ht_dept AS c ON a.rDept_ID = c.sID
        LEFT JOIN ht_job AS d ON a.rJob_ID = d.sID
    )
    MERGE dbo.tls_hrttdkontrak20260803 AS Target
    USING (
        SELECT 
            xDimis, sID, xNO, xName, xJoinDate, xIDAddr, xNative,
            xKind, xPact, xEDate, job, dept, xBirth, xIsDef, xSex, xIDNo
        FROM LatestEmployeePact
        WHERE rn = 1
    ) AS Source
    ON Target.sID = Source.sID

    WHEN MATCHED AND (
            ISNULL(Target.xDimis, -999)     <> ISNULL(Source.xDimis, -999)
         OR ISNULL(Target.xNO, '')          <> ISNULL(Source.xNO, '')
         OR ISNULL(Target.xName, '')        <> ISNULL(Source.xName, '')
         OR ISNULL(Target.xJoinDate, 0)     <> ISNULL(Source.xJoinDate, 0)
         OR ISNULL(Target.xIDAddr, '')      <> ISNULL(Source.xIDAddr, '')
         OR ISNULL(Target.xNative, '')      <> ISNULL(Source.xNative, '')
         OR ISNULL(Target.xKind, '')        <> ISNULL(Source.xKind, '')
         OR ISNULL(Target.xPact, '')        <> ISNULL(Source.xPact, '')
         OR ISNULL(Target.xEDate, 0)        <> ISNULL(Source.xEDate, 0)
         OR ISNULL(Target.job, '')          <> ISNULL(Source.job, '')
         OR ISNULL(Target.dept, '')         <> ISNULL(Source.dept, '')
         OR ISNULL(Target.xBirth, 0)        <> ISNULL(Source.xBirth, 0)
         OR ISNULL(Target.xIsDef, -999)     <> ISNULL(Source.xIsDef, -999)
         OR ISNULL(Target.xSex, 0)          <> ISNULL(Source.xSex, 0)       -- Penyesuaian tipe bit (0 / 1)
         OR ISNULL(Target.xIDNo, '')         <> ISNULL(Source.xIDNo, '')     -- Penyesuaian tipe varchar
    ) THEN
        UPDATE SET
            Target.xDimis    = Source.xDimis,
            Target.xNO       = Source.xNO,
            Target.xName     = Source.xName,
            Target.xJoinDate = Source.xJoinDate,
            Target.xIDAddr   = Source.xIDAddr,
            Target.xNative   = Source.xNative,
            Target.xKind     = Source.xKind,
            Target.xPact     = Source.xPact,
            Target.xEDate    = Source.xEDate,
            Target.job       = Source.job,
            Target.dept      = Source.dept,
            Target.xBirth    = Source.xBirth,
            Target.xIsDef    = Source.xIsDef,
            Target.xSex      = Source.xSex,
            Target.xIDNo     = Source.xIDNo

    WHEN NOT MATCHED BY TARGET THEN
        INSERT (
            xDimis, sID, xNO, xName, xJoinDate, xIDAddr, xNative,
            xKind, xPact, xEDate, job, dept, xBirth, xIsDef, xSex, xIDNo
        )
        VALUES (
            Source.xDimis, Source.sID, Source.xNO, Source.xName, Source.xJoinDate,
            Source.xIDAddr, Source.xNative, Source.xKind, Source.xPact, Source.xEDate,
            Source.job, Source.dept, Source.xBirth, Source.xIsDef, Source.xSex, Source.xIDNo
        )

    OUTPUT
        $action                     AS action,
        inserted.sID                AS sID,
        inserted.xNO                AS xNO,
        inserted.xName              AS xName,
        deleted.xDimis               AS old_xDimis,
        inserted.xDimis              AS new_xDimis,
        deleted.xIsDef               AS old_xIsDef,
        inserted.xIsDef              AS new_xIsDef
    INTO @SyncLog (action, sID, xNO, xName, old_xDimis, new_xDimis, old_xIsDef, new_xIsDef);

    -- Ringkasan jumlah per jenis aksi
    SELECT action, COUNT(*) AS total
    FROM @SyncLog
    GROUP BY action;

    -- Detail karyawan baru
    SELECT sID, xNO, xName
    FROM @SyncLog
    WHERE action = 'INSERT';

    -- Detail karyawan yang status xDimis / xIsDef-nya berubah
    SELECT sID, xNO, xName, old_xDimis, new_xDimis, old_xIsDef, new_xIsDef
    FROM @SyncLog
    WHERE action = 'UPDATE'
      AND (ISNULL(old_xDimis, -999) <> ISNULL(new_xDimis, -999)
        OR ISNULL(old_xIsDef, -999) <> ISNULL(new_xIsDef, -999));
`;

        const result = await pool.request().query(syncQuery);

        const summaryRows = result.recordsets[0] || [];
        const newEmployees = result.recordsets[1] || [];
        const statusChanged = result.recordsets[2] || [];

        const insertedCount = summaryRows.find(r => r.action === "INSERT")?.total || 0;
        const updatedCount = summaryRows.find(r => r.action === "UPDATE")?.total || 0;

        return res.status(200).json({
            success: true,
            message: "Sinkronisasi data HRD berhasil.",
            summary: {
                data_baru: insertedCount,
                data_terupdate: updatedCount,
                status_berubah: statusChanged.length
            },
            karyawan_baru: newEmployees,
            karyawan_status_berubah: statusChanged
        });

    } catch (error) {
        // Log pesan error spesifik di terminal Node.js
        console.error("Error pada syncEmployees:", error);

        return res.status(500).json({
            success: false,
            message: "Gagal melakukan sinkronisasi data HRD.",
            error: error.message
        });
    }
};

/**
 * Update Tanggal Kontrak Baru oleh HRD
 */
const updateContractDates = async (req, res) => {
    try {
        const {
            sID,
            tgl_kontrak_baru,
            tgl_kontrak_akhir,
            gaji_perjanjiankontrak, // opsional
            nomor_suratpkwt // opsional
        } = req.body;

        if (!sID || !tgl_kontrak_baru || !tgl_kontrak_akhir) {
            return res.status(400).json({
                success: false,
                message: "sID, tgl_kontrak_baru, dan tgl_kontrak_akhir wajib diisi."
            });
        }

        const pool = await hrPoolPromise;

        // gaji & nomor surat opsional -> kalau tidak dikirim/string kosong, disimpan sebagai NULL
        const gajiValue = (gaji_perjanjiankontrak === undefined || gaji_perjanjiankontrak === "")
            ? null
            : gaji_perjanjiankontrak;
        const nomorSuratValue = (nomor_suratpkwt === undefined || nomor_suratpkwt === "")
            ? null
            : nomor_suratpkwt;

        const query = `
            UPDATE dbo.tls_hrttdkontrak20260803
            SET 
                tgl_kontrak_baru = @tgl_kontrak_baru,
                tgl_kontrak_akhir = @tgl_kontrak_akhir,
                gaji_perjanjiankontrak = @gaji_perjanjiankontrak,
                nomor_suratpkwt = @nomor_suratpkwt
            WHERE sID = @sID;
        `;

        const result = await pool.request()
            .input("sID", sql.Int, sID)
            .input("tgl_kontrak_baru", sql.DateTime, tgl_kontrak_baru)
            .input("tgl_kontrak_akhir", sql.DateTime, tgl_kontrak_akhir)
            .input("gaji_perjanjiankontrak", sql.Decimal(18, 2), gajiValue)
            .input("nomor_suratpkwt", sql.VarChar(100), nomorSuratValue)
            .query(query);

        if (result.rowsAffected[0] === 0) {
            return res.status(404).json({
                success: false,
                message: "Data karyawan tidak ditemukan."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Tanggal kontrak baru berhasil diperbarui."
        });

    } catch (error) {
        console.error("Error pada updateContractDates:", error);
        return res.status(500).json({
            success: false,
            message: "Gagal memperbarui tanggal kontrak.",
            error: error.message
        });
    }
};

/**
 * GET /pkwthrd/karyawan/:xNO
 * Cari data 1 karyawan berdasarkan xNO (dipakai sisi karyawan utk cek kontrak sendiri)
 */
const getEmployeeByNO = async (req, res) => {
    try {
        const { xNO } = req.params;

        if (!xNO) {
            return res.status(400).json({
                success: false,
                message: "xNO wajib diisi."
            });
        }

        const pool = await hrPoolPromise;

        const query = `
            SELECT
                id_ttd,
                sID,
                xDimis,
                xIsDef,
                xNO,
                xIDNo,
                xName,
                xJoinDate,
                xIDAddr,
                xNative,
                xBirth,
                xKind,
                xPact,
                xEDate,
                job,
                dept,
                hari,
                tanggal,
                xDateTime,
                email,
                ttd,
                link_hasil_dokumen,
                tgl_kontrak_baru,
                tgl_kontrak_akhir,
                gaji_perjanjiankontrak,
                nomor_suratpkwt
            FROM dbo.tls_hrttdkontrak20260803
            WHERE xNO = @xNO;
        `;

        const result = await pool.request()
            .input("xNO", sql.VarChar, xNO)
            .query(query);

        if (result.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Data karyawan dengan xNO tersebut tidak ditemukan."
            });
        }

        return res.status(200).json({
            success: true,
            data: result.recordset[0]
        });

    } catch (error) {
        console.error("Error pada getEmployeeByNO:", error);
        return res.status(500).json({
            success: false,
            message: "Gagal mengambil data karyawan.",
            error: error.message
        });
    }
};

/**
 * PUT /pkwthrd/karyawan/:xNO/ttd
 * Update email, ttd (base64/text), dan link_hasil_dokumen setelah karyawan tanda tangan
 */
const updateEmployeeSignature = async (req, res) => {
    try {
        const { xNO } = req.params;
        const { email, ttd, link_hasil_dokumen } = req.body;

        if (!xNO) {
            return res.status(400).json({
                success: false,
                message: "xNO wajib diisi."
            });
        }

        if (!ttd) {
            return res.status(400).json({
                success: false,
                message: "Data tanda tangan (ttd) wajib diisi."
            });
        }

        const pool = await hrPoolPromise;

        const emailValue = (email === undefined || email === "") ? null : email;
        const linkValue = (link_hasil_dokumen === undefined || link_hasil_dokumen === "") ? null : link_hasil_dokumen;

        const query = `
            UPDATE dbo.tls_hrttdkontrak20260803
            SET
                email = COALESCE(@email, email),
                ttd = @ttd,
                link_hasil_dokumen = COALESCE(@link_hasil_dokumen, link_hasil_dokumen),
                xDateTime = @xDateTime
            WHERE xNO = @xNO;
        `;

        const result = await pool.request()
            .input("xNO", sql.VarChar, xNO)
            .input("email", sql.VarChar, emailValue)
            .input("ttd", sql.NVarChar(sql.MAX), ttd)
            .input("link_hasil_dokumen", sql.VarChar, linkValue)
            .input("xDateTime", sql.DateTime, new Date())
            .query(query);

        if (result.rowsAffected[0] === 0) {
            return res.status(404).json({
                success: false,
                message: "Data karyawan dengan xNO tersebut tidak ditemukan."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Tanda tangan & dokumen karyawan berhasil disimpan."
        });

    } catch (error) {
        console.error("Error pada updateEmployeeSignature:", error);
        return res.status(500).json({
            success: false,
            message: "Gagal menyimpan tanda tangan karyawan.",
            error: error.message
        });
    }
};

// --- Helper Functions ---
const formatSex = (xSex) => { if (xSex === true || xSex === 1 || xSex === "1") { return "L"; } if (xSex === false || xSex === 0 || xSex === "0") { return "P"; } return "-"; };
const formatDateID = (dateStr) => {
    if (!dateStr) return "-";
    const d = new Date(dateStr);
    return d.toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });
};
const formatRupiah = (val) => {
    if (!val) return "Rp 0";
    return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(val);
};

const BULAN_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const formatDayName = (dateStr) => {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    return HARI_ID[d.getDay()];
};

// Memecah tanggal jadi { tgl, bulan, tahun } untuk disisipkan ke kalimat template PKWT/PKWTT
const formatTglBulanTahun = (dateStr) => {
    if (!dateStr) return { tgl: '……..', bulan: '…………………', tahun: '……….' };
    const d = new Date(dateStr);
    return {
        tgl: String(d.getDate()).padStart(2, '0'),
        bulan: BULAN_ID[d.getMonth()],
        tahun: String(d.getFullYear())
    };
};

// Menghitung lama kontrak dalam bulan (dibulatkan ke atas / inklusif) untuk teks "( selama .... bulan )"
const hitungLamaBulan = (mulai, akhir) => {
    if (!mulai || !akhir) return '……………..';
    const start = new Date(mulai);
    const end = new Date(akhir);
    let months = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
    if (end.getDate() >= start.getDate()) months += 1;
    return months > 0 ? months : '……………..';
};

/**
 * Auto-generate nomor_suratpkwt jika kosong di database.
 *
 * Format mengikuti PERSIS template Word asli tiap jenis surat:
 * - PKWT_Kontrak_BULANAN.doc          -> 00123/PKWT/HRD-TLSI/B/0708/2026  (ADA segmen huruf "B")
 * - PKWT_Kontrak_Harian.docx          -> 00123/PKWT/HRD-TLSI/0708/2026    (TANPA huruf tambahan)
 * - PKWTT_Tetap_BULANAN/Harian.doc    -> 00123/PKWTT/HRD-TLSI/0708/2026   (TANPA huruf tambahan)
 *
 * Nomor urut dimulai dari 123 dan naik berdasarkan nomor terakhir yang sudah dipakai
 * untuk jenis surat (PKWT/PKWTT) & tahun yang sama.
 *
 * Angka "PKWT KE - ..." di judul dokumen PKWT memakai NOMOR URUT YANG SAMA
 * dengan nomor_suratpkwt ini (bukan hitungan terpisah per karyawan), makanya
 * fungsi ini juga mengembalikan nomorUrut mentahnya untuk dipakai di judul.
 */
const generateNomorSurat = async (pool, jenisSurat, isBulananPKWT = false) => {
    const d = new Date();
    const currentYear = d.getFullYear();
    const tanggalBulan = `${String(d.getDate()).padStart(2, '0')}${String(d.getMonth() + 1).padStart(2, '0')}`;

    let nextNumber = 123;
    try {
        // "%" di awal & akhir supaya pattern tetap cocok baik ada segmen "/B/" ataupun tidak
        const likePattern = `%/${jenisSurat}/HRD-TLSI/%${currentYear}`;
        const result = await pool.request()
            .input("likePattern", sql.VarChar, likePattern)
            .query(`
                SELECT TOP 1 nomor_suratpkwt
                FROM dbo.tls_hrttdkontrak20260803
                WHERE nomor_suratpkwt LIKE @likePattern
                ORDER BY TRY_CAST(LEFT(nomor_suratpkwt, CHARINDEX('/', nomor_suratpkwt) - 1) AS INT) DESC;
            `);
        if (result.recordset.length > 0) {
            const lastNomor = result.recordset[0].nomor_suratpkwt || '';
            const lastSeq = parseInt(lastNomor.split('/')[0], 10);
            if (!isNaN(lastSeq) && lastSeq >= 123) {
                nextNumber = lastSeq + 1;
            }
        }
    } catch (err) {
        console.error("Gagal mengambil nomor urut terakhir, pakai default 00123:", err.message);
    }

    const paddedNumber = String(nextNumber).padStart(5, '0');
    const bSegment = isBulananPKWT ? '/B' : '';
    return {
        nomorSurat: `${paddedNumber}/${jenisSurat}/HRD-TLSI${bSegment}/${tanggalBulan}/${currentYear}`,
        nomorUrut: paddedNumber
    };
};

/**
 * Ambil nomor urut mentah (misal "00123") dari string nomor_suratpkwt yang sudah
 * tersimpan di DB, dipakai untuk mengisi angka "PKWT KE - ..." di judul supaya
 * SELALU sama dengan nomor urut di nomor suratnya, baik nomor itu baru
 * di-generate maupun sudah ada sebelumnya di database.
 */
const ambilNomorUrutDariSurat = (nomorSuratStr) => {
    if (!nomorSuratStr) return '…';
    const bagian = String(nomorSuratStr).split('/')[0].trim();
    return bagian || '…';
};

/**
 * Jeda sederhana (dipakai untuk retry saat file lagi di-lock, misal oleh
 * Windows Defender yang sesaat scan file yang baru ditulis).
 */
const tunggu = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Coba jalankan sebuah operasi file (fs.unlinkSync, fs.renameSync, dst) beberapa
 * kali dengan jeda, khusus untuk menangani error EBUSY / EPERM / EACCES yang
 * SERING terjadi sesaat di Windows karena file baru saja ditulis lalu langsung
 * di-scan oleh Antivirus/Windows Defender, atau ada proses Chrome/Puppeteer dari
 * request sebelumnya yang belum benar-benar melepas handle-nya. Error ini
 * biasanya cuma sesaat (transient), jadi cukup diulang beberapa kali.
 */
const retryFileOp = async (fn, { attempts = 5, delayMs = 400, label = "operasi file" } = {}) => {
    let lastErr;
    for (let i = 1; i <= attempts; i++) {
        try {
            return fn();
        } catch (err) {
            lastErr = err;
            const isLockError = err && (err.code === "EBUSY" || err.code === "EPERM" || err.code === "EACCES");
            if (!isLockError || i === attempts) throw err;
            console.warn(`[WARN] ${label} gagal (percobaan ${i}/${attempts}, ${err.code}), coba lagi dalam ${delayMs}ms...`);
            await tunggu(delayMs);
        }
    }
    throw lastErr;
};

/**
 * LANGKAH 1 - 4: Preview Kontrak
 * GET /pkwthrd/karyawan/:xNO/preview
 */
const getContractPreview = async (req, res) => {
    try {
        const { xNO } = req.params;
        const pool = await hrPoolPromise;

        const query = `SELECT * FROM dbo.tls_hrttdkontrak20260803 WHERE xNO = @xNO;`;
        const result = await pool.request().input("xNO", sql.VarChar, xNO).query(query);

        if (result.recordset.length === 0) {
            return res.status(404).json({ success: false, message: "Karyawan tidak ditemukan." });
        }

        const emp = result.recordset[0];
        const sexStr = formatSex(emp.xSex); // ditampilkan di samping Nama, bukan di Tempat/Tgl Lahir
        const ttlPekerja = `${emp.xNative || ''}, ${formatDateID(emp.xBirth)}`;

        // xKind mengandung "kontrak" -> PKWT (waktu tertentu), mengandung "tetap" -> PKWTT (waktu tidak tertentu)
        const kindLower = (emp.xKind || "").toLowerCase();
        const jenisSurat = kindLower.includes("tetap") ? "PKWTT" : "PKWT";
        // Segmen "/B/" pada nomor surat hanya berlaku utk PKWT Bulanan (sesuai template asli PKWT_Tetap_BULANAN.doc)
        const isBulananPKWT = jenisSurat === "PKWT" && !kindLower.includes("harian");

        let generatedNomorSurat = emp.nomor_suratpkwt;
        if (!generatedNomorSurat) {
            const generated = await generateNomorSurat(pool, jenisSurat, isBulananPKWT);
            generatedNomorSurat = generated.nomorSurat;
        }
        const nomorUrutPkwtKe = ambilNomorUrutDariSurat(generatedNomorSurat);

        const templateType = (emp.xKind || "").toUpperCase();

        return res.status(200).json({
            success: true,
            templateType,
            data: {
                nomorSurat: generatedNomorSurat,
                nomorUrutPkwtKe,
                namaPekerja: emp.xName,
                sexPekerja: sexStr,
                ttlPekerja: ttlPekerja,
                alamatPekerja: emp.xIDAddr,
                nikKtp: emp.xIDNo,
                tanggalMulaiFormatted: formatDateID(emp.xJoinDate),
                tanggalAkhirFormatted: formatDateID(emp.tgl_kontrak_akhir),
                bagian: emp.dept,
                jabatan: emp.job,
                gajiPokokFormatted: formatRupiah(emp.gaji_perjanjiankontrak),
                email: emp.email,
                jenisKontrak: emp.xKind
            }
        });
    } catch (error) {
        console.error("Error getContractPreview:", error);
        return res.status(500).json({ success: false, message: "Gagal memuat preview kontrak.", error: error.message });
    }
};

/**
 * LANGKAH 10 - 16: Submit Tanda Tangan, Generate PDF, & Email
 * POST /pkwthrd/karyawan/:xNO/submit
 */

const submitSignedContract = async (req, res) => {
    try {
        const { xNO } = req.params;
        const { ttdBase64, email, scrolledToBottom, agreed } = req.body;

        if (!scrolledToBottom || !agreed) {
            return res.status(400).json({ success: false, message: "Syarat scroll dan persetujuan belum dipenuhi." });
        }
        if (!ttdBase64) {
            return res.status(400).json({ success: false, message: "Tanda tangan digital wajib diisi." });
        }

        const pool = await hrPoolPromise;
        const empQuery = `SELECT * FROM dbo.tls_hrttdkontrak20260803 WHERE xNO = @xNO;`;
        const empResult = await pool.request().input("xNO", sql.VarChar, xNO).query(empQuery);

        if (empResult.recordset.length === 0) {
            return res.status(404).json({ success: false, message: "Data karyawan tidak ditemukan." });
        }

        const emp = empResult.recordset[0];

        // Konfigurasi Tanggal Dinamis untuk Teks PDF
        const d = new Date();
        const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
        const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
        
        const currentDayName = days[d.getDay()];
        const currentDateOnly = String(d.getDate()).padStart(2, '0');
        const currentMonthName = months[d.getMonth()];
        const currentYear = d.getFullYear();
        const currentMonthNum = String(d.getMonth() + 1).padStart(2, '0');
        const tglSekarang = `${currentDateOnly}${currentMonthNum}${currentYear}`;

        // Format Nama Folder (per KARYAWAN, dibuat sekali & dipakai terus) & Nama File (per HARI submit)
        const cleanName = (emp.xName || "Karyawan").replace(/[^a-zA-Z0-9]/g, "_");
        const cleanIDNo = String(emp.xIDNo || "-").replace(/[^a-zA-Z0-9]/g, "_");
        const folderNamaXId = `${cleanName}_${cleanIDNo}`; // folder: Nama_xIDNo -> stabil, tidak berubah tiap submit
        const fileBaseName = `${cleanName}_${emp.xNO}_${emp.xIDNo}_${tglSekarang}`; // file per tanggal: nama_xno_xidno_tglbulantahun
        let pdfFileName = `${fileBaseName}.pdf`;
        // Catatan: karena nama file sudah mengandung tanggal (tanpa jam), submit ulang di HARI YANG SAMA
        // otomatis MENIMPA file yang sama (tidak duplikat). Submit di hari lain -> file baru dengan tanggal baru.
        // (pdfFileName pakai "let" karena bisa berubah ke nama fallback ber-sufiks jam kalau
        // nama file final ternyata masih terkunci terus oleh proses lain -- lihat bagian rename PDF di bawah.)

        // 1. PATH FOLDER LOKAL SERVER
        const targetDir = path.join(__dirname, "../../uploads/pkwthrd", folderNamaXId);
        if (!fs.existsSync(targetDir)) {
            fs.mkdirSync(targetDir, { recursive: true });
        }
        let fullPdfPath = path.join(targetDir, pdfFileName);
        let publicLink = `/uploads/pkwthrd/${folderNamaXId}/${pdfFileName}`;

        // 2. PATH FOLDER NETWORK SHARE
        // PENTING: JANGAN pakai path.join() untuk gabungkan networkBaseDir!
        // path.join() di Node.js (terutama saat server jalan di Linux) akan
        // "merapikan" 2 garis miring di depan UNC path (//192.168.7.11/...)
        // menjadi cuma 1 garis miring (/192.168.7.11/...), yang membuatnya jadi
        // path lokal biasa (BUKAN alamat network share lagi) sehingga
        // fs.existsSync/mkdirSync/copyFileSync ke network share gagal total
        // secara diam-diam (ke-tangkep di try-catch, cuma ke-log di console
        // server, tidak ada notifikasi ke user) -- walau folder upload lokal
        // tetap normal ke-timpa karena pathnya beda (dibuat dari __dirname,
        // bukan dari UNC path). Makanya di sini SENGAJA pakai concatenation
        // string biasa supaya garis miring ganda di depan tetap utuh.
        const networkBaseDir = '//192.168.7.11/HR_Scan/TTDKONTRAK_WEB';
        const targetNetworkDir = `${networkBaseDir}/${folderNamaXId}`;


        // Menentukan Jenis Surat Berdasarkan xKind
        // CATATAN: "kontrak" pada xKind = PKWT (Waktu Tertentu), "tetap" pada xKind = PKWTT (Waktu Tidak Tertentu)
        // -- sesuai template asli HRD yang benar (PKWT_Kontrak_*.doc vs PKWTT_Tetap_*.doc).
        const kind = (emp.xKind || "").toLowerCase();
        let jenisKey = "tetapBulanan";
        if (kind.includes("tetap") && kind.includes("harian")) {
            jenisKey = "tetapHarian";
        } else if (kind.includes("tetap")) {
            jenisKey = "tetapBulanan";
        } else if (kind.includes("kontrak") && kind.includes("harian")) {
            jenisKey = "kontrakHarian";
        } else if (kind.includes("kontrak")) {
            jenisKey = "kontrakBulanan";
        }
        const isPKWTT = jenisKey.startsWith("tetap");
        const jenisSurat = isPKWTT ? "PKWTT" : "PKWT";

        // Nomor surat: pakai punya DB, kalau kosong auto-generate 00123/PKWT(T)/HRD-TLSI/(B/)tglbulan/tahun
        // "isBulananPKWT" hanya true utk jenisKey === "kontrakBulanan" (sesuai template asli PKWT_Kontrak_BULANAN.doc
        // yang punya segmen "/B/", sedangkan kontrakHarian & kedua PKWTT tidak punya).
        const isBulananPKWT = jenisKey === "kontrakBulanan";
        let nomorSuratFinal = emp.nomor_suratpkwt;
        if (!nomorSuratFinal) {
            const generated = await generateNomorSurat(pool, jenisSurat, isBulananPKWT);
            nomorSuratFinal = generated.nomorSurat;
        }
        // Angka "PKWT KE - ..." di judul PKWT SELALU sama dengan nomor urut di nomor suratnya
        const nomorUrutPkwtKe = ambilNomorUrutDariSurat(nomorSuratFinal);

        // xSex ditampilkan di samping Nama Pekerja (bukan di baris Tempat/Tgl Lahir)
        const sexStr = formatSex(emp.xSex);

        // Nama & jabatan Asisten HRD (otomatis terisi, sesuai template)
        const namaAsisten = "Istiqomah, S.Pd";
        const jabatanAsisten = "Asst. Manager HRD";

        // TTD Asst Manager HRD diambil dari file scan di Network Share (bukan input manual)
        const asstSignaturePath = '//192.168.7.11/HR_Scan/ttd_ast.jpeg';
        let asstTtdBase64 = "";
        try {
            const asstImgBuffer = fs.readFileSync(asstSignaturePath);
            asstTtdBase64 = `data:image/jpeg;base64,${asstImgBuffer.toString("base64")}`;
        } catch (asstErr) {
            // Jika file TTD di network share tidak terbaca, PDF tetap dibuat tanpa gambar TTD (fallback nama+jabatan saja)
            console.error("[WARN] Gagal membaca TTD Asst Manager HRD dari network share:", asstErr.message);
        }

        // Jangka waktu kontrak: xJoinDate = tanggal mulai, tgl_kontrak_akhir = tanggal akhir
        const mulaiParts = formatTglBulanTahun(emp.xJoinDate);
        const akhirParts = formatTglBulanTahun(emp.tgl_kontrak_akhir);
        const lamaBulan = hitungLamaBulan(emp.xJoinDate, emp.tgl_kontrak_akhir);

        let titleTemplate = "";
        let jangkaWaktuHtml = "";
        if (jenisKey === "kontrakBulanan") {
            titleTemplate = `PERJANJIAN KERJA WAKTU TERTENTU (PKWT KE - ${nomorUrutPkwtKe})`;
            jangkaWaktuHtml = `PKWT ini dibuat untuk jangka waktu terhitung sejak tanggal <strong>${formatDateID(emp.xJoinDate)}</strong> s/d <strong>${formatDateID(emp.tgl_kontrak_akhir)}</strong>.`;
        } else if (jenisKey === "kontrakHarian") {
            titleTemplate = `PERJANJIAN KERJA WAKTU TERTENTU (PKWT KE - ${nomorUrutPkwtKe})`;
            jangkaWaktuHtml = `PKWT ini dibuat untuk jangka waktu terhitung sejak tanggal <strong>${mulaiParts.tgl}</strong> bulan <strong>${mulaiParts.bulan}</strong> tahun <strong>${mulaiParts.tahun}</strong> s.d tanggal <strong>${akhirParts.tgl}</strong> bulan <strong>${akhirParts.bulan}</strong> tahun <strong>${akhirParts.tahun}</strong> ( selama <strong>${lamaBulan}</strong> bulan )`;
        } else {
            titleTemplate = "PERJANJIAN KERJA WAKTU TIDAK TERTENTU (PKWTT)";
            jangkaWaktuHtml = `PERUSAHAAN dengan ini sepakat untuk mempekerjakan PEKERJA dan PEKERJA dengan ini sepakat untuk bekerja bagi PERUSAHAAN berdasarkan Perjanjian Kerja Untuk Waktu Tidak Tertentu (selanjutnya disebut &ldquo;Perjanjian Kerja&rdquo;) terhitung sejak tanggal <strong>${mulaiParts.tgl}</strong> bulan <strong>${mulaiParts.bulan}</strong> tahun <strong>${mulaiParts.tahun}</strong>.`;
        }

        // CSS bersama untuk keempat jenis surat
        const sharedStyle = `
                    @page { size: A4; margin: 14mm 18mm 16mm 18mm; }

                    * { box-sizing: border-box; }

                    body {
                        font-family: 'Times New Roman', Times, serif;
                        line-height: 1.6;
                        color: #000;
                        font-size: 13px;
                        margin: 0;
                        padding: 0;
                        orphans: 3;
                        widows: 3;
                    }

                    .pt-header {
                        text-align: center;
                        border-bottom: 2px solid #000;
                        margin: 0 0 20px 0;
                        padding-bottom: 10px;
                        page-break-after: avoid;
                    }
                    .pt-header h3 { margin: 0; font-size: 16px; }
                    .pt-header p { margin: 5px 0 0 0; font-size: 11px; }

                    .doc-title { text-align: center; margin-bottom: 22px; page-break-after: avoid; page-break-inside: avoid; }
                    .title-text { text-decoration: underline; font-size: 14px; margin: 0; font-weight: bold; }
                    .doc-number { margin-top: 5px; }

                    /* Judul pasal tidak boleh jadi baris terakhir sendirian di bawah halaman */
                    .section-title {
                        margin-top: 24px;
                        margin-bottom: 10px;
                        font-size: 13px;
                        text-align: center;
                        font-weight: bold;
                        page-break-after: avoid;
                        page-break-inside: avoid;
                    }

                    .justify-text { text-align: justify; margin: 8px 0; }

                    .party-table { width: 100%; margin: 10px 0; border-collapse: collapse; page-break-inside: avoid; }
                    .party-table td { padding: 4px 3px; vertical-align: top; line-height: 1.6; }
                    .no-margin { margin: 6px 0; }

                    ol.legal, ul.legal { margin: 10px 0; padding-left: 24px; text-align: justify; }
                    ol.legal.alpha { list-style-type: lower-alpha; }
                    ol.legal > li, ul.legal > li {
                        margin-bottom: 10px;
                        page-break-inside: avoid;
                        break-inside: avoid;
                    }
                    ol.legal > li:last-child, ul.legal > li:last-child { margin-bottom: 0; }

                    /* Blok "Pasal" (judul + isi) dijaga tetap satu kelompok, mencegah judul nempel di bawah halaman lalu isi loncat ke halaman berikutnya */
                    .pasal-block { page-break-inside: avoid; break-inside: avoid; margin-top: 24px; }
                    .pasal-block .section-title { margin-top: 0; }

                    .signature-section { margin-top: 45px; page-break-inside: avoid; }
                    .date-location { text-align: right; margin-bottom: 22px; padding-right: 50px; }
                    .sig-table { width: 100%; text-align: center; }
                    .sig-table td { padding: 6px; }
                    .sig-img { max-height: 80px; max-width: 150px; border-bottom: 1px solid #000; }
                    .ack-section {
                        margin-top: 0;
                        page-break-before: always;   /* selalu mulai di halaman baru, terpisah dari blok TTD Pihak I & II */
                        page-break-inside: avoid;
                        text-align: center;
                        padding-top: 60px;
                    }
                    .ack-sig { margin: 20px auto 0 auto; text-align: center; }
        `;

        // Header PT (sama untuk semua jenis)
        const ptHeaderHtml = `
                <div class="pt-header">
                  <h3>PT. TRI LESTARI SANDANG INDUSTRI</h3>
                  <p>Jl. Balamoa RT 03/RW 02 No. 45, Desa Karangjati, Kecamatan Tarub, Kabupaten Tegal – Jawa Tengah</p>
                </div>`;

        // Blok tanda tangan utama (Pihak I & Pihak II) + blok "Telah dibaca dan diterima" dengan TTD kedua karyawan
        const signatureBlockHtml = `
                <div class="signature-section">
                  <div class="date-location">
                    Tegal, ${formatDateID(new Date())}
                  </div>
                  <table class="sig-table">
                    <tr>
                      <td width="50%">Pihak II (Pekerja)</td>
                      <td width="50%">Pihak I (Pemberi Kerja)</td>
                    </tr>
                    <tr>
                      <td style="height: 110px; vertical-align: bottom;">
                        <img src="${ttdBase64}" class="sig-img" /><br/>
                        <strong>( ${emp.xName} )</strong>
                      </td>
                      <td style="height: 110px; vertical-align: bottom;">
                        ${asstTtdBase64 ? `<img src="${asstTtdBase64}" class="sig-img" /><br/>` : ""}
                        <strong>${namaAsisten}</strong><br/>
                        ${jabatanAsisten}
                      </td>
                    </tr>
                  </table>
                </div>

                <div class="ack-section">
                  <p>Telah dibaca dan diterima salinan ${jenisSurat} ini,</p>
                  <div class="ack-sig">
                    <img src="${ttdBase64}" class="sig-img" /><br/>
                    ( <strong>${emp.xName}</strong> )
                  </div>
                </div>`;

        let bodyHtml = "";

        if (jenisKey === "kontrakBulanan") {
            bodyHtml = `
                <div class="doc-title">
                  <h2 class="title-text">${titleTemplate}</h2>
                  <p class="doc-number">Nomor : ${nomorSuratFinal}</p>
                </div>
                <div class="content">
                    <p class="justify-text">Perjanjian Kerja Waktu Tertentu (PKWT) ini dibuat dan ditanda tangani pada hari <strong>${formatDayName(new Date())}</strong> tanggal <strong>${formatDateID(new Date())}</strong> oleh dan antara :</p>

                    <table class="party-table">
                      <tr><td width="3%">-</td><td width="20%">Nama</td><td width="2%">:</td><td><strong>${namaAsisten}</strong></td></tr>
                      <tr><td></td><td>Jabatan</td><td>:</td><td>${jabatanAsisten}</td></tr>
                    </table>
                    <p class="justify-text">Bertindak untuk dan atas nama PT. TRI LESTARI SANDANG INDUSTRI yang berkedudukan di Jalan Balamoa No. 45 Rt. 03 / Rw. 02, Kec. Tarub Kab. Tegal Propinsi Jawa Tengah dan selanjutnya disebut sebagai <strong>Pihak I (Pemberi Kerja).</strong></p>

                    <table class="party-table">
                      <tr><td width="3%">-</td><td width="20%">Nama</td><td width="2%">:</td><td><strong>${emp.xName}</strong> ( ${sexStr} )</td></tr>
                      <tr><td></td><td>Tempat / Tgl Lahir</td><td>:</td><td>${emp.xNative || '-'}, ${formatDateID(emp.xBirth)}</td></tr>
                      <tr><td></td><td>Status</td><td>:</td><td>Karyawan Kontrak ( PKWT )</td></tr>
                      <tr><td></td><td>Alamat</td><td>:</td><td>${emp.xIDAddr || '-'}</td></tr>
                    </table>
                    <p class="justify-text">Bertindak untuk dan atas nama diri sendiri dan selanjutnya disebut sebagai <strong>Pihak II (Pekerja).</strong></p>

                    <div class="section-title">Pasal 1<br/>KETENTUAN UMUM</div>
                    <ol class="legal">
                      <li>Kedua belah pihak sepakat untuk mengikatkan diri atas kemauan dan kesadaran masing-masing untuk menjalin hubungan kerja yang dinamis dan harmonis.</li>
                      <li>Pihak I memberikan pekerjaan kepada pihak II dengan persyaratan yang telah ditentukan oleh Perusahaan.</li>
                      <li>Pihak II bersedia menerima pekerjaan dari pihak I dan akan dilaksanakan dengan sungguh-sungguh sesuai dengan masa berlakunya Perjanjian Kerja Waktu Tertentu.</li>
                      <li>Kedua belah pihak akan melaksanakan hak dan kewajiban sesuai dengan yang diperjanjikan dengan ketentuan yang terdapat pada pasal-pasal selanjutnya.</li>
                    </ol>

                    <div class="section-title">Pasal 2<br/>JANGKA WAKTU</div>
                    <ol class="legal">
                      <li class="justify-text">${jangkaWaktuHtml}</li>
                      <li class="justify-text">Apabila jangka waktu Perjanjian Waktu Tertentu pada pasal 2 ayat 1 berakhir, dan tanpa diikuti dengan surat perjanjian lainnya yang berhubungan dengan kepegawaian setelah melebihi masa tenggang waktu 30 (tiga puluh) hari sejak berakhirnya Perjanjian dengan sendirinya hubungan kerja putus demi hukum.</li>
                    </ol>

                    <div class="section-title">Pasal 3<br/>PENEMPATAN TUGAS DAN TANGGUNG JAWAB</div>
                    <ol class="legal">
                      <li>Pihak I akan memperkerjakan Pihak II pada:
                        <table class="party-table no-margin">
                          <tr><td width="5%">a.</td><td width="15%">Bagian</td><td width="2%">:</td><td><strong>${emp.dept || '-'}</strong></td></tr>
                          <tr><td>b.</td><td>Jabatan</td><td>:</td><td><strong>${emp.job || '-'}</strong></td></tr>
                        </table>
                      </li>
                      <li>Pihak II harus melaksanakan pekerjaan dengan sebaik-baiknya dengan bertanggung jawab sesuai dengan perintah dan petunjuk dari atasan masing-masing bagian.</li>
                      <li>Bila di pandang perlu, pihak I dapat memindahkan pihak II pada tugas-tugas pekerjaan yang sesuai dengan kemampuan pekerja atau diperbantukan ke bagian lain tanpa dianggap perlu.</li>
                    </ol>

                    <div class="section-title">Pasal 4<br/>HARI DAN JAM KERJA</div>
                    <ol class="legal">
                      <li>Pihak II menyetujui bahwa waktu kerja di PT. TLSI adalah satu minggu 6 (enam) hari kerja yaitu Senin – Sabtu dan Minggu Libur.</li>
                      <li>Pihak II menyetujui bahwa karena tugas dan tanggung jawabnya, jam kerjanya disesuaikan dengan kebutuhan saat melaksanakan tugas dan tanggung jawabnya secara profesional sampai tugas selesai.</li>
                    </ol>

                    <div class="section-title">Pasal 5<br/>IMBALAN GAJI</div>
                    <ol class="legal">
                      <li>Pihak I akan memberikan gaji secara tetap setiap tanggal 7 (tujuh) setiap bulannya selama Perjanjian Kerja Waktu Tertentu ini berlaku.</li>
                      <li>Fasilitas lain tidak ada, kecuali selama menjalani PKWT ini Pihak II akan diikutsertakan dalam program Badan Penyelenggara Jaminan Sosial (BPJS) Ketenagakerjaan yang terdiri dari Jaminan Hari Tua (JHT), Jaminan Pensiun (JP), Jaminan Kecelakaan Kerja (JKK) & Jaminan Kematian (JK), dan BPJS Kesehatan berupa pelayanan kesehatan untuk karyawan & keluarga intinya.</li>
                      <li>Untuk program JHT dimana total preminya adalah 5,7%; 3,7% dibayarkan oleh Pihak I dan 2% dibayarkan oleh Pihak II. Untuk program JP total premi 3%; 2% dibayarkan oleh Pihak I dan 1% dibayarkan oleh Pihak II. Sedangkan untuk program BPJS Kesehatan dimana total preminya adalah 5%, 4% dibayarkan oleh Pihak I dan 1% dibayarkan oleh Pihak II.</li>
                      <li>Tidak masuk kerja tanpa alasan yang syah (Mangkir) upah tidak dibayar.</li>
                    </ol>

                    <div class="section-title">Pasal 6<br/>KEWAJIBAN PIHAK I (PEMBERI KERJA)</div>
                    <p class="justify-text">Pihak I bersedia memberikan pekerjaan dan hak-haknya kepada Pihak II sesuai dengan perjanjian yang telah disetujui oleh kedua belah pihak.</p>

                    <div class="section-title">Pasal 7<br/>KEWAJIBAN PIHAK II (PEKERJA)</div>
                    <ol class="legal">
                      <li>Apabila Pihak II tidak masuk kerja tanpa alasan yang sah akan diberikan sanksi sesuai dengan UU Ketenagakerjaan nomor 13 tahun 2003 dan PKB Pasal 55.</li>
                      <li>Pihak II setuju untuk selalu taat dan patuh serta tunduk terhadap tata tertib kerja dan peraturan yang belaku di PT. TRI LESTARI SANDANG INDUSTRI.</li>
                      <li>Pihak II setuju dan menerima sistem pengupahan yang berlaku di PT. TRI LESTARI SANDANG INDUSTRI dengan tanpa adanya tuntutan dikemudian hari.</li>
                    </ol>

                    <div class="section-title">Pasal 8<br/>BERAKHIRNYA PERJANJIAN KERJA WAKTU TERTENTU</div>
                    <p class="justify-text">Pihak I dan Pihak II menyadari bahwa hubungan kerja menjadi berakhir ( putus ) apabila :</p>
                    <ol class="legal alpha">
                      <li>Pihak II meninggal dunia.</li>
                      <li>Habis waktu (perjanjian kontrak).</li>
                      <li>Pihak II mengundurkan diri, dengan persetujuan pihak pertama.</li>
                      <li>Pihak II melakukan kesalahan berat.</li>
                    </ol>
                    <p class="justify-text">Pemutusan hubungan kerja tersebut pasal 8 ayat 1 butir a s.d d dapat dilaksanakan Pihak I sesuai UU No. 13 tahun 2003.</p>
                    <p class="justify-text">Pihak I dapat memutuskan hubungan kerja apabila Pihak II:</p>
                    <ol class="legal alpha">
                      <li>Pada saat Perjanjian Kerja diadakan, memberikan keterangan Palsu / dipalsukan;</li>
                      <li>Mabuk, Madat memakai obat bius / Narkoba ditempat kerja;</li>
                      <li>Mencuri, Menggelapkan, Menipu / melakukan kejahatan lainnya;</li>
                      <li>Menganiaya, menghina secara kasar, atau mengancam Pengusaha, keluarga Pengusaha atau teman sekerja;</li>
                      <li>Melakukan sesuatu yang bertentangan dengan hukum atau kesusilaan di tempat kerja;</li>
                      <li>Dengan sengaja atau kecerobohannya merusak atau membiarkan dalam keadaan bahaya milik Perusahaan;</li>
                      <li>Dengan sengaja walaupun sudah diperingatkan membiarkan dirinya atau teman dalam keadaan bahaya;</li>
                      <li>Membongkar rahasia Perusahaan yang seharusnya dirahasiakan;</li>
                      <li>Menolak perintah penugasan yang layak diberikan kepadanya oleh perusahaan;</li>
                      <li>Apabila dikemudian hari pekerja tidak melaksanakan pekerjaannya sesuai dengan ketentuan yang sudah dijanjikan;</li>
                      <li>Melanggar ketentuan yang telah ditetapkan dalam kesepakatan kerja sedangkan dirinya sudah diberikan peringatan.</li>
                    </ol>

                    <div class="section-title">Pasal 9<br/>SANKSI – SANKSI</div>
                    <p class="justify-text">Dalam hal Pihak II tidak mentaati kewajiban atau melanggar perjanjian ini, maka Pihak I dapat memberikan sanksi sebagai berikut:</p>
                    <ol class="legal">
                      <li>Peringatan lisan.</li>
                      <li>Peringatan Tertulis.</li>
                      <li>Pemberhentian sementara ( skorsing ).</li>
                      <li>Pihak kedua membayar ganti rugi.</li>
                    </ol>
                    <p class="justify-text">Penerapan sanksi tersebut tidak mesti berjenjang tapi bisa dinilai dari bobot kesalahan yang diperbuat.</p>

                    <div class="section-title">Pasal 10<br/>PENUTUP</div>
                    <ol class="legal">
                      <li>Segala hal yang belum diatur dalam PKWT ini akan ditentukan kemudian oleh Para Pihak dengan mengindahkan ketentuan peraturan perundangan yang berlaku.</li>
                      <li>Perjanjian ini dibuat dan ditandatangani oleh Para Pihak dalam keadaan sehat jasmani dan rohani serta tanpa paksaan atau dipengaruhi pihak lain.</li>
                      <li>PKWT ini dibuat rangkap 2 (dua) yang mempunyai kekuatan hukum yang sama.</li>
                    </ol>
                </div>`;
        } else if (jenisKey === "kontrakHarian") {
            bodyHtml = `
                <div class="doc-title">
                  <h2 class="title-text">${titleTemplate}</h2>
                  <p class="doc-number">Nomor : ${nomorSuratFinal}</p>
                </div>
                <div class="content">
                    <p class="justify-text">Perjanjian Kerja Waktu Tertentu (PKWT) ini dibuat dan ditanda tangani pada hari <strong>${formatDayName(new Date())}</strong> tanggal <strong>${formatDateID(new Date())}</strong> oleh dan antara :</p>

                    <table class="party-table">
                      <tr><td width="3%">1.</td><td width="20%">Nama</td><td width="2%">:</td><td><strong>${namaAsisten}</strong></td></tr>
                      <tr><td></td><td>Jabatan</td><td>:</td><td>${jabatanAsisten}</td></tr>
                      <tr><td></td><td colspan="3" class="justify-text">Bertindak untuk dan atas nama PT. Tri Lestari Sandang Industri yang berkedudukan di Jl. Balamoa RT 03/ RW 02 Ds. Karangjati, Kec. Tarub Kab. Tegal dan selanjutnya disebut sebagai <strong>Pihak I (Pemberi Kerja).</strong></td></tr>
                    </table>

                    <table class="party-table">
                      <tr><td width="3%">2.</td><td width="20%">Nama</td><td width="2%">:</td><td><strong>${emp.xName}</strong> ( ${sexStr} )</td></tr>
                      <tr><td></td><td>Tempat / Tgl Lahir</td><td>:</td><td>${emp.xNative || '-'}, ${formatDateID(emp.xBirth)}</td></tr>
                      <tr><td></td><td>Status</td><td>:</td><td>Karyawan Kontrak (PKWT)</td></tr>
                      <tr><td></td><td>Alamat</td><td>:</td><td>${emp.xIDAddr || '-'}</td></tr>
                      <tr><td></td><td>Nomor KTP</td><td>:</td><td>${emp.xIDNo || '-'}</td></tr>
                      <tr><td></td><td colspan="3" class="justify-text">Bertindak untuk dan atas nama diri sendiri dan selanjutnya disebut sebagai <strong>Pihak II (Pekerja).</strong></td></tr>
                    </table>

                    <div class="section-title">KETENTUAN UMUM</div>
                    <p class="justify-text">Kedua belah pihak sepakat untuk mengikatkan diri atas kemauan dan kesadaran masing-masing untuk menjalin hubungan kerja yang dinamis dan harmonis dengan menandatangani PKWT ini berdasarkan syarat-syarat dan ketentuan berikut:</p>

                    <div class="section-title">Pasal 1<br/>JANGKA WAKTU</div>
                    <p class="justify-text">${jangkaWaktuHtml}</p>

                    <div class="section-title">Pasal 2<br/>PERSYARATAN KERJA</div>
                    <p class="justify-text">Bahwa sebelum diterima bekerja di PT. Tri Lestari Sandang Industri, Pihak II bersedia dan setuju melampirkan Salinan dari dokumen asli sebagai persyaratan kerja dalam berkas lamarannya sebagai berikut:</p>
                    <ul class="legal">
                      <li>Fotocopy Kartu Tanda Penduduk (KTP)</li>
                      <li>Fotocopy Kartu Keluarga (KK)</li>
                      <li>Fotocopy Surat Keterangan Catatan Kepolisian (SKCK)</li>
                      <li>Fotocopy Surat Keterangan Sehat dari Dokter</li>
                      <li>Fotocopy Ijazah terakhir</li>
                      <li>Pasfoto Ukuran 3x4 (2 lembar)</li>
                      <li>Surat Izin Bekerja dari Orang Tua / Wali / Suami</li>
                    </ul>

                    <div class="section-title">Pasal 3<br/>PENEMPATAN, TUGAS, DAN TANGGUNG JAWAB</div>
                    <ol class="legal">
                      <li>Pihak I akan memperkerjakan Pihak II pada:
                        <table class="party-table no-margin">
                          <tr><td width="5%">a.</td><td width="15%">Bagian</td><td width="2%">:</td><td><strong>${emp.dept || '-'}</strong></td></tr>
                          <tr><td>b.</td><td>Jabatan</td><td>:</td><td><strong>${emp.job || '-'}</strong></td></tr>
                        </table>
                      </li>
                      <li>Pihak II bersedia bekerja di bagian seperti tersebut pada Pasal 3 ayat 1 yang telah ditetapkan oleh Pihak I.</li>
                      <li>Pihak II bersedia menerima pekerjaan yang ditentukan oleh Pihak I dan akan melaksanakan setiap tugas dan kewajiban yang diberikan oleh atasannya masing-masing dengan sungguh-sungguh dan penuh tanggung jawab sesuai masa berlakunya PKWT ini.</li>
                    </ol>

                    <div class="section-title">Pasal 4<br/>HARI DAN JAM KERJA</div>
                    <ol class="legal">
                      <li>Pihak II menyetujui bahwa waktu kerja di PT. Tri Lestari Sandang Industri dalam satu minggu adalah 6 (enam) hari kerja, 7 (tujuh) jam dalam 1 (satu) hari dan 40 (empat puluh) jam dalam 1 (satu) minggu.</li>
                      <li>Pihak II menyetujui untuk kerja lembur / over time dan kerja shift bilamana diperlukan oleh perusahaan atas perintah atasan masing-masing bagian (atas persetujuan kedua belah pihak dan tanpa adanya paksaan).</li>
                      <li>Upah kerja lembur dihitung sesuai dengan ketentuan Peraturan Perundang-Undangan yang berlaku.</li>
                    </ol>

                    <div class="section-title">Pasal 5<br/>IMBALAN / PENGUPAHAN</div>
                    <ol class="legal">
                      <li>Pihak I akan memberikan upah kepada Pihak II sesuai dengan Upah Minimum selama PKWT ini berlaku yaitu <strong>${formatRupiah(emp.gaji_perjanjiankontrak)}</strong> per bulan yang dibayarkan 2 (dua) kali dalam 1 (satu) bulan secara tunai atau melalui transfer rekening bank, yaitu: periode kerja tanggal 1 s.d 15 dibayarkan tanggal 22, dan periode kerja tanggal 16 s.d akhir bulan dibayarkan tanggal 7 bulan berikutnya.</li>
                      <li>Fasilitas lain tidak ada, kecuali selama menjalani PKWT ini Pihak II akan diikutsertakan dalam program Badan Penyelenggara Jaminan Sosial (BPJS) Ketenagakerjaan yang terdiri dari Jaminan Hari Tua (JHT), Jaminan Kecelakaan Kerja (JKK), Jaminan Kematian (JK) & Jaminan Pensiun (JP), dan BPJS Kesehatan berupa pelayanan kesehatan untuk karyawan & keluarga intinya.</li>
                      <li>Untuk program JHT dimana total preminya adalah 5,7%; 3,7% dibayarkan oleh Pihak I dan 2% dibayarkan oleh Pihak II, program JP dimana total preminya adalah 3%; 2% dibayarkan oleh Pihak I dan 1% dibayarkan oleh Pihak II, program JKK dan JK premi ditanggung oleh perusahaan. Sedangkan untuk program BPJS Kesehatan dimana total preminya adalah 5%; 4% dibayarkan oleh Pihak I dan 1% dibayarkan oleh Pihak II.</li>
                      <li>PPh Pasal 21 dikenakan kepada Pihak II dihitung sesuai dengan ketentuan Peraturan Perundang-Undangan yang berlaku.</li>
                      <li>Pihak I akan memberikan Bonus Produksi bagi Pihak II yang melampaui target di bagian tertentu, dan target dihitung sesuai ketentuan yang telah ditentukan perusahaan.</li>
                      <li>Apabila Pihak II telah bekerja 12 (dua belas) bulan berturut-turut, maka akan diberikan hak cuti tahunan sesuai ketentuan yang diatur dalam Perjanjian Kerja Bersama.</li>
                      <li>Cuti Tahunan, Cuti Haid, dan Cuti Melahirkan diatur dalam Peraturan Perusahaan.</li>
                      <li>Tidak masuk kerja (mangkir) upah tidak dibayar, kecuali ada izin atau surat keterangan sesuai dengan Perjanjian Kerja Bersama.</li>
                    </ol>

                    <div class="section-title">Pasal 6<br/>KEWAJIBAN PIHAK I (PEMBERI KERJA)</div>
                    <p class="justify-text">Pihak I bersedia memberikan pekerjaan dan hak-hak dari Pihak II sesuai dengan perjanjian yang telah disetujui oleh kedua belah pihak.</p>

                    <div class="section-title">Pasal 7<br/>KEWAJIBAN PIHAK II (PEKERJA)</div>
                    <ol class="legal">
                      <li>Apabila Pihak II tidak masuk kerja tanpa alasan yang sah akan diberikan sanksi sesuai dengan Peraturan Perundang-Undangan dan Perjanjian Kerja Bersama (PKB) yang berlaku.</li>
                      <li>Pihak II setuju untuk selalu taat dan patuh serta tunduk terhadap tata tertib kerja dan peraturan yang belaku di PT. Tri Lestari Sandang Industri.</li>
                      <li>Pihak II setuju dan menerima sistem pengupahan yang berlaku di PT. Tri Lestari Sandang Industri dengan tanpa adanya tuntutan di kemudian hari.</li>
                    </ol>

                    <div class="section-title">Pasal 8<br/>BERAKHIRNYA PERJANJIAN KERJA WAKTU TERTENTU</div>
                    <p class="justify-text">Pihak I dan Pihak II menyadari bahwa hubungan kerja menjadi berakhir ( putus ) apabila: Pihak II meninggal dunia; habis jangka waktu berlakunya PKWT ini; Pihak II mengundurkan diri; atau Pihak II melakukan kesalahan berat yang mengakibatkan kerugian bagi perusahaan. Pemutusan hubungan kerja tersebut dapat dilaksanakan Pihak I sesuai dengan Peraturan Perundang-Undangan dan Perjanjian Kerja Bersama (PKB) yang berlaku. Bahwa dengan berakhirnya hubungan kerja tersebut di atas, maka Pihak II tidak akan menuntut berupa apapun baik perdata, pidana, maupun lainnya kepada Pihak I dan sebaliknya Pihak I tidak berkewajiban untuk memberikan berupa apapun kepada Pihak II kecuali diperjanjikan secara tertulis.</p>

                    <div class="section-title">Pasal 9<br/>SANKSI – SANKSI</div>
                    <p class="justify-text">Dalam hal Pihak II tidak mentaati kewajiban atau melanggar perjanjian PKWT ini, Pihak I dapat memberikan sanksi berupa peringatan lisan, peringatan tertulis 1 (satu) sampai dengan 3 (tiga) kali, pemberhentian sementara (skorsing), atau Pemutusan Hubungan Kerja (PHK). Penerapan sanksi tersebut tidak mesti berjenjang tapi bisa dinilai dari bobot kesalahan yang diperbuat Pihak II.</p>

                    <div class="section-title">Pasal 10<br/>PENUTUP</div>
                    <ol class="legal">
                      <li>Segala hal yang belum diatur dalam PKWT ini akan ditentukan kemudian oleh Para Pihak dengan mengindahkan ketentuan Peraturan Perundangan yang berlaku.</li>
                      <li>Perjanjian ini dibuat dan ditandatangani oleh Para Pihak dalam keadaan sehat jasmani dan rohani serta tanpa paksaan atau dipengaruhi pihak lain.</li>
                      <li>Dengan berakhirnya jangka waktu PKWT ini, maka berakhir pula semua hubungan kerja antara Pihak I dan Pihak II. Namun demikian perjanjian tersebut dapat diperpanjang atau diperbarui apabila terdapat kesepakatan kedua belah pihak dengan tetap mengindahkan ketentuan yang berlaku.</li>
                      <li>PKWT ini dibuat rangkap 2 (dua) yang mempunyai kekuatan hukum yang sama.</li>
                    </ol>
                </div>`;
        } else {
            // tetapBulanan & tetapHarian (PKWTT) — sama, kecuali Pasal 7 (pengupahan) dan field NIK KTP untuk Harian
            const isHarian = jenisKey === "tetapHarian";
            const pasal7Html = isHarian
                ? `<ol class="legal">
                      <li>PERUSAHAAN akan memberikan upah kepada PEKERJA sesuai ketentuan selama Perjanjian Kerja ini berlaku yaitu <strong>${formatRupiah(emp.gaji_perjanjiankontrak)}</strong> per bulan yang dibayarkan dua kali dalam satu bulan secara tunai atau melalui transfer rekening bank, yaitu: periode kerja tanggal 1 s.d 15 dibayarkan tanggal 22 di bulan yang sama, dan periode kerja tanggal 16 s.d akhir bulan dibayarkan tanggal 7 bulan berikutnya.</li>
                      <li>Apabila tanggal tersebut jatuh pada hari libur, maka akan dibayarkan pada hari kerja berikutnya.</li>
                      <li>Tidak masuk kerja tanpa alasan yang sah (mangkir) upah tidak dibayar.</li>
                      <li>Pajak Penghasilan (PPh) akan dikenakan kepada PEKERJA sesuai dengan ketentuan peraturan perundang-undangan yang berlaku.</li>
                      <li>Besarnya Gaji Pokok, dan tunjangan dinas luar kota dapat berubah sewaktu-waktu berdasarkan Keputusan Perusahaan dan Perjanjian Kerja Bersama (PKB).</li>
                   </ol>`
                : `<ol class="legal">
                      <li>PERUSAHAAN akan memberikan upah secara tetap kepada PEKERJA pada tanggal 7 (tujuh) setiap bulannya selama PKWTT ini berlaku, secara tunai atau melalui transfer rekening bank.</li>
                      <li>Apabila tanggal tersebut jatuh pada hari libur, maka akan dibayarkan pada hari kerja berikutnya.</li>
                      <li>Tidak masuk kerja tanpa alasan yang sah (mangkir) upah tidak dibayar.</li>
                      <li>Pajak Penghasilan (PPh) akan dikenakan kepada PEKERJA sesuai dengan ketentuan peraturan perundang-undangan yang berlaku.</li>
                      <li>Besarnya Gaji Pokok, dan tunjangan dinas luar kota dapat berubah sewaktu-waktu berdasarkan Keputusan Perusahaan dan Perjanjian Kerja Bersama (PKB).</li>
                   </ol>`;

            bodyHtml = `
                <div class="doc-title">
                  <h2 class="title-text">${titleTemplate}</h2>
                  <p class="doc-number">Nomor : ${nomorSuratFinal}</p>
                </div>
                <div class="content">
                    <p class="justify-text">Perjanjian Kerja Waktu Tidak Tertentu (PKWTT) ini dibuat dan ditanda tangani pada hari <strong>${formatDayName(new Date())}</strong> tanggal <strong>${formatDateID(new Date())}</strong>, oleh dan antara :</p>

                    <table class="party-table">
                      <tr><td width="3%">-</td><td width="20%">Nama</td><td width="2%">:</td><td><strong>${namaAsisten}</strong> ( P )</td></tr>
                      <tr><td></td><td>Tempat/Tgl. Lahir</td><td>:</td><td>Tegal, 26 November 1991</td></tr>
                      <tr><td></td><td>Alamat</td><td>:</td><td>Desa Kalijambe RT 05 RW 03, Kec. Tarub Kab. Tegal</td></tr>
                      <tr><td></td><td>Pekerjaan/Jabatan</td><td>:</td><td>${jabatanAsisten}</td></tr>
                    </table>
                    <p class="justify-text">Bertindak untuk dan atas nama PT. Tri Lestari Sandang Industri, yaitu perusahaan yang bergerak dalam bidang Industri Pakaian Jadi dari Sweater yang berkedudukan di Jalan Raya Balamoa No. 45, RT 03 RW 02 Kelurahan Karangjati Kecamatan Tarub Kabupaten Tegal dan selanjutnya disebut sebagai <strong>PIHAK PERTAMA (Perusahaan)</strong></p>

                    <table class="party-table">
                      <tr><td width="3%">-</td><td width="20%">Nama</td><td width="2%">:</td><td><strong>${emp.xName}</strong> ( ${sexStr} )</td></tr>
                      <tr><td></td><td>Tempat/Tgl. Lahir</td><td>:</td><td>${emp.xNative || '-'}, ${formatDateID(emp.xBirth)}</td></tr>
                      <tr><td></td><td>Alamat</td><td>:</td><td>${emp.xIDAddr || '-'}</td></tr>
                      ${isHarian ? `<tr><td></td><td>NIK KTP</td><td>:</td><td>${emp.xIDNo || '-'}</td></tr>` : ``}
                    </table>
                    <p class="justify-text">Bertindak untuk dan atas nama diri sendiri dan selanjutnya disebut <strong>PIHAK KEDUA (Pekerja).</strong></p>

                    <p class="justify-text">PERUSAHAAN dan PEKERJA secara bersama-sama selanjutnya disebut PARA PIHAK. PARA PIHAK terlebih dahulu menerangkan hal-hal sebagai berikut: bahwa PERUSAHAAN adalah sebuah perusahaan Perseroan Terbatas yang ruang lingkup kegiatan usahanya bergerak dibidang Industri Pakaian Jadi dari Sweater; bahwa untuk menjalankan ruang lingkup kegiatan usahanya tersebut, PERUSAHAAN membutuhkan sumber daya manusia untuk bekerja bagi PERUSAHAAN; bahwa PERUSAHAAN dalam rangka menjalankan kegiatan usahanya tersebut bermaksud untuk mempekerjakan PEKERJA berdasarkan <strong>Perjanjian Kerja Untuk Waktu Tidak Tertentu (PKWTT)</strong> sebagaimana yang akan diatur dalam perjanjian ini, dan PEKERJA telah sepakat untuk bekerja berdasarkan Perjanjian Kerja Waktu Tidak Tertentu tersebut bagi PERUSAHAAN.</p>
                    <p class="justify-text">Selanjutnya, untuk maksud seperti yang telah diuraikan diatas, PARA PIHAK sepakat untuk membuat PERJANJIAN KERJA ini dengan ketentuan dan syarat-syarat sebagai berikut:</p>

                    <div class="section-title">Pasal 1<br/>DEFINISI</div>
                    <p class="justify-text">Dalam perjanjian ini yang dimaksud dengan:</p>
                    <ol class="legal">
                      <li>&ldquo;Perjanjian Kerja&rdquo; berarti Perjanjian Kerja Untuk Waktu Tidak Tertentu.</li>
                      <li>&ldquo;Perjanjian Kerja Bersama (PKB)&rdquo; berarti Peraturan Perusahaan PT. Tri Lestari Sandang Industri sebagaimana yang telah mendapat pengesahan dari Kepala Dinas Perindustrian dan Tenaga Kerja Kabupaten Tegal.</li>
                      <li>&ldquo;Keputusan Perusahaan&rdquo; berarti keputusan yang dibuat oleh PERUSAHAAN secara tertulis sebagai pelaksanaan dari Perjanjian Kerja ini dan pelaksanaan dari Perjanjian Kerja Bersama (PKB).</li>
                    </ol>

                    <div class="section-title">Pasal 2<br/>PERJANJIAN KERJA UNTUK WAKTU TIDAK TERTENTU</div>
                    <p class="justify-text">${jangkaWaktuHtml}</p>

                    <div class="section-title">Pasal 3<br/>HAK DAN KEWAJIBAN PERUSAHAAN</div>
                    <p class="justify-text"><strong>(1) Hak PERUSAHAAN</strong></p>
                    <ol class="legal alpha">
                      <li>PERUSAHAAN berhak untuk menerima hasil pelaksanaan pekerjaan dari PEKERJA dengan Penempatan, Tugas dan tanggung jawab Pekerjaan sebagaimana diatur dalam pasal 5 Perjanjian Kerja ini;</li>
                      <li>PERUSAHAAN berhak untuk membuat Keputusan Perusahaan dalam rangka melaksanakan Perjanjian Kerja Bersama (PKB) dan Perjanjian Kerja ini;</li>
                      <li>PERUSAHAAN berhak untuk melakukan penempatan, pemindahan dan evaluasi PEKERJA dengan ketentuan sebagaimana diatur dalam Perjanjian Kerja Bersama (PKB);</li>
                      <li>PERUSAHAAN berhak untuk memberikan Peringatan Lisan, Peringatan Tertulis dan Sanksi kepada PEKERJA dengan ketentuan sebagaimana diatur dalam Perjanjian Kerja Bersama (PKB);</li>
                      <li>PERUSAHAAN berhak untuk melakukan Pemutusan Hubungan Kerja dengan PEKERJA dengan ketentuan sebagaimana diatur dalam Perjanjian Kerja Bersama (PKB).</li>
                    </ol>
                    <p class="justify-text"><strong>(2) Kewajiban PERUSAHAAN</strong></p>
                    <ol class="legal alpha">
                      <li>PERUSAHAAN berkewajiban untuk memberikan Gaji kepada PEKERJA dengan ketentuan sebagaimana diatur dalam pasal 7 Perjanjian Kerja ini;</li>
                      <li>PERUSAHAAN berkewajiban untuk mengikutsertakan PEKERJA dalam program BPJS Kesehatan dan BPJS Ketenagakerjaan dengan ketentuan sebagaimana diatur dalam Perjanjian Kerja Bersama (PKB);</li>
                      <li>PERUSAHAAN berkewajiban untuk memberikan Tunjangan Hari Raya Keagamaan kepada PEKERJA dengan ketentuan sebagaimana diatur dalam Peraturan Pemerintah dan Perjanjian Kerja Bersama (PKB).</li>
                    </ol>

                    <div class="section-title">Pasal 4<br/>HAK DAN KEWAJIBAN PEKERJA</div>
                    <p class="justify-text"><strong>(1) Hak PEKERJA</strong></p>
                    <ol class="legal alpha">
                      <li>PEKERJA berhak untuk menerima Gaji dari PERUSAHAAN dengan ketentuan sebagaimana diatur dalam pasal 7 Perjanjian Kerja ini;</li>
                      <li>PEKERJA berhak untuk memperoleh Waktu Istirahat Kerja, Waktu Libur Kerja, Waktu Cuti Kerja, Izin Meninggalkan Jadwal Kerja dari PERUSAHAAN dengan ketentuan sebagaimana diatur dalam Perjanjian Kerja Bersama (PKB);</li>
                      <li>PEKERJA berhak untuk memperoleh Fasilitas Kesejahteraan berupa diikutsertakan dalam program BPJS Kesehatan dan BPJS Ketenagakerjaan (JHT, JKK, JKM, JP, JKP) serta Tunjangan Hari Raya Keagamaan dari PERUSAHAAN dengan ketentuan pembagian premi dan lainnya sebagaimana diatur dalam Perjanjian Kerja Bersama (PKB);</li>
                      <li>PEKERJA berhak untuk mengajukan Pengunduran Diri kepada PERUSAHAAN dengan ketentuan sebagaimana diatur dalam Perjanjian Kerja Bersama (PKB);</li>
                      <li>PEKERJA berhak untuk memperoleh Uang Pesangon dan Uang Penghargaan Masa Kerja dari PERUSAHAAN dengan ketentuan sebagaimana diatur dalam Peraturan Perundang-undangan dan Perjanjian Kerja Bersama (PKB).</li>
                    </ol>
                    <p class="justify-text"><strong>(2) Kewajiban PEKERJA</strong></p>
                    <ol class="legal alpha">
                      <li>PEKERJA berkewajiban untuk melaksanakan Penempatan, Tugas dan tanggung jawab pekerjaan sebagaimana diatur dalam pasal 5 Perjanjian Kerja ini;</li>
                      <li>PEKERJA berkewajiban untuk mematuhi Kewajiban dan Larangan yang berlaku bagi PEKERJA sebagaimana diatur dalam Perjanjian Kerja Bersama (PKB);</li>
                      <li>PEKERJA berkewajiban untuk melaksanakan Jadwal Waktu Kerja sebagaimana diatur oleh Bagian atau Departement masing-masing dan Perjanjian Kerja Bersama (PKB).</li>
                    </ol>

                    <div class="section-title">Pasal 5<br/>PENEMPATAN, TUGAS DAN TANGGUNG JAWAB</div>
                    <ol class="legal">
                      <li>Pihak Pertama akan mempekerjakan Pihak Kedua pada:
                        <table class="party-table no-margin">
                          <tr><td width="5%">a.</td><td width="15%">Bagian</td><td width="2%">:</td><td><strong>${emp.dept || '-'}</strong></td></tr>
                          <tr><td>b.</td><td>Jabatan</td><td>:</td><td><strong>${emp.job || '-'}</strong></td></tr>
                        </table>
                      </li>
                      <li>Pihak Kedua bersedia menerima pekerjaan seperti tersebut pada pasal 2 diatas dan bersedia melaksanakan setiap tugas dan kewajiban yang diberikan oleh atasannya dengan sungguh-sungguh dan penuh tanggung jawab;</li>
                      <li>Apabila diperlukan, Pihak Kedua bersedia dan menyetujui tanpa menuntut apapun kepada Pihak Pertama untuk dimutasi ke Bagian/Departemen/Divisi lain sesuai dengan kebutuhan Perusahaan;</li>
                      <li>Selain melakukan pekerjaan berdasarkan Penempatan, Tugas dan tanggung jawab tersebut, PEKERJA juga sepakat untuk melaksanakan pekerjaan tambahan diluar tugas tersebut yang ditugaskan oleh PERUSAHAAN sepanjang untuk kepentingan Penempatan, Tugas dan tanggung jawab pekerjaan tersebut dengan menyesuaikan kemampuan PEKERJA.</li>
                    </ol>

                    <div class="section-title">Pasal 6<br/>HARI DAN JAM KERJA</div>
                    <ol class="legal">
                      <li>Jangka waktu pelaksanaan Penempatan, Tugas dan tanggung jawab Pekerjaan sebagaimana dimaksud pasal 5 Perjanjian Kerja ini adalah untuk selama waktu tidak tertentu, dimana PEKERJA menyetujui bahwa waktu kerja di PT. Tri Lestari Sandang Industri adalah 6 (enam) hari kerja dan 1 (satu) hari istirahat dalam satu minggu. Jadwal kerja PEKERJA diatur dan ditentukan oleh PERUSAHAAN sesuai dengan aturan dan ketentuan perundang-undangan yang berlaku, dan dapat disesuaikan dengan kebutuhan Perusahaan. Apabila diperlukan dan sesuai dengan tanggung jawabnya, PEKERJA bersedia/setuju untuk bekerja lembur atau kerja shift tanpa tuntutan apapun kepada perusahaan.</li>
                      <li>PEKERJA berhak memperoleh Waktu Cuti Kerja: jika PEKERJA telah bekerja selama lebih dari 12 (dua belas) bulan maka PEKERJA berhak memperoleh Waktu Cuti Kerja selama 12 (dua belas) hari dalam setahun.</li>
                      <li>PEKERJA berhak memperoleh Izin Meninggalkan Jadwal Waktu Kerja dengan ketentuan sebagaimana diatur dalam Perjanjian Kerja Bersama (PKB).</li>
                    </ol>

                    <div class="section-title">Pasal 7<br/>IMBALAN / PENGUPAHAN</div>
                    ${pasal7Html}

                    <div class="section-title">Pasal 8<br/>CUTI, IJIN-IJIN, DAN SAKIT</div>
                    <p class="justify-text">PERUSAHAAN akan memberikan cuti tahunan 12 (dua belas) hari setelah PEKERJA bekerja 12 (dua belas) bulan berturut-turut dengan mengajukan permohonan tertulis selambat-lambatnya 1 (satu) minggu sebelum cuti. Hak cuti tahunan gugur/kadaluarsa jika dalam waktu 6 (enam) bulan tidak dipergunakan, bukan karena alasan yang diberikan PERUSAHAAN, dan atas pertimbangan PERUSAHAAN dapat diundurkan paling lama 6 (enam) bulan. Semua cuti (Cuti Tahunan, Cuti Haid dan Cuti Melahirkan) sesuai Perjanjian Kerja Bersama (PKB). PEKERJA berhak atas ijin meninggalkan pekerjaan dengan upah dibayar untuk: Perkawinan (Pekerja lajang 3 hari, Anak Pekerja 2 hari), Khitanan/Baptis Anak Sendiri (2 hari), Kematian (Istri/Suami/Anak Pekerja 2 hari, Orang Tua/Mertua 2 hari, Saudara dalam satu rumah 1 hari), Istri/Pihak Kedua melahirkan/keguguran (2 hari), dan Sakit (selama ditentukan oleh dokter yang ditunjuk BPJS Kesehatan dan telah diverifikasi). Permohonan izin butir a dan b diajukan 6 (enam) hari sebelumnya, kecuali butir c dan d menyesuaikan waktu kejadian; permohonan sakit wajib melampirkan Surat Keterangan Sakit dari dokter yang telah diverifikasi. Tidak masuk kerja selain Cuti, Sakit dan Ijin Yang Dibayar maka upah tidak dibayar.</p>

                    <div class="section-title">Pasal 9<br/>PEMUTUSAN HUBUNGAN KERJA</div>
                    <ol class="legal">
                      <li>PERUSAHAAN dan PEKERJA sepakat untuk selalu mengupayakan agar tidak terjadi Pemutusan Hubungan Kerja, namun dalam hal tidak dapat dihindarkan, maka akan dirundingkan oleh PERUSAHAAN dan PEKERJA;</li>
                      <li>Dalam hal perundingan tidak menghasilkan kesepakatan, PERUSAHAAN berhak melakukan Pemutusan Hubungan Kerja dan PEKERJA berhak melakukan Pengunduran Diri.</li>
                    </ol>

                    <div class="section-title">Pasal 10<br/>PENYELESAIAN PERSELISIHAN HUBUNGAN KERJA</div>
                    <ol class="legal">
                      <li>Segala perselisihan yang berkaitan dengan hubungan kerja antara PERUSAHAAN dan PEKERJA wajib diselesaikan secara musyawarah untuk mufakat;</li>
                      <li>Dalam hal musyawarah tidak tercapai, PERUSAHAAN dan PEKERJA dapat menyelesaikan perselisihan tersebut melalui prosedur peraturan perundang-undangan yang berlaku.</li>
                    </ol>

                    <div class="section-title">Pasal 11<br/>BERAKHIRNYA PERJANJIAN KERJA WAKTU TIDAK TERTENTU</div>
                    <p class="justify-text">Para Pihak menyadari bahwa hubungan kerja menjadi berakhir (putus) apabila: PEKERJA meninggal dunia; PEKERJA mengundurkan diri dengan persetujuan PERUSAHAAN; PEKERJA memasuki usia pensiun sesuai ketentuan yang berlaku; atau PEKERJA melakukan pelanggaran berat atau dapat mengakibatkan kerugian bagi perusahaan.</p>

                    <div class="section-title">Pasal 12<br/>SANKSI – SANKSI</div>
                    <p class="justify-text">PERUSAHAAN berhak memberikan Peringatan dan Sanksi kepada PEKERJA yang melakukan pelanggaran terhadap Kewajiban dan Larangan PEKERJA berupa: peringatan lisan, peringatan tertulis, pemberhentian sementara (skorsing), atau pemutusan hubungan kerja. Penerapan sanksi tersebut tidak harus berjenjang, dapat dinilai dari bobot kesalahan yang diperbuat.</p>

                    <div class="section-title">Pasal 13<br/>PENUTUP</div>
                    <ol class="legal">
                      <li>Segala hal yang belum diatur dalam Perjanjian Kerja Waktu Tidak Tertentu (PKWTT) ini, akan ditentukan kemudian oleh Para Pihak dengan mengindahkan ketentuan peraturan perundangan yang berlaku.</li>
                      <li>Perjanjian ini dibuat dan ditandatangani oleh Para Pihak dalam keadaan sadar, sehat jasmani dan rohani serta tanpa adanya paksaan dan atau tekanan dari siapapun atau pihak manapun juga.</li>
                      <li>Perjanjian Kerja Waktu Tidak Tertentu (PKWTT) ini dibuat rangkap 2 (dua) yang mempunyai kekuatan hukum yang sama.</li>
                    </ol>
                </div>`;
        }

        // HTML Content untuk PDF
        const htmlContent = `
            <!DOCTYPE html>
            <html>
            <head>
                <style>${sharedStyle}</style>
            </head>
            <body>
                ${ptHeaderHtml}
                ${bodyHtml}
                ${signatureBlockHtml}
            </body>
            </html>
        `;

        // Generate PDF ke Folder Lokal
        // STRATEGI: tulis dulu ke file SEMENTARA (nama unik per-request), baru
        // "pindahkan" (rename) ke nama file final di akhir. Ini menghindari
        // masalah EBUSY yang sering muncul di Windows kalau kita coba hapus/timpa
        // langsung file lama yang sesaat masih di-lock (misal oleh Windows
        // Defender yang baru saja scan file itu, atau proses Chrome/Puppeteer
        // dari request sebelumnya yang belum benar-benar release handle-nya).
        // fs.renameSync ke nama yang sudah ada otomatis menimpa file lama di
        // Windows/Linux -- dan kita bungkus dengan retry karena rename pun
        // kadang masih bisa kena EBUSY sesaat.
        const tempPdfPath = path.join(targetDir, `.tmp_${Date.now()}_${pdfFileName}`);

        const browser = await puppeteer.launch({ headless: "new", args: ['--no-sandbox', '--disable-setuid-sandbox'] });
        const page = await browser.newPage();
        await page.setContent(htmlContent, { waitUntil: "networkidle0" });
        await page.pdf({
            path: tempPdfPath,
            format: "A4",
            printBackground: true,
            // preferCSSPageSize sengaja TIDAK dipakai bareng margin di sini -> kalau dipakai bareng,
            // Chrome bisa menghitung margin dobel (dari @page CSS + opsi ini) sehingga header/isi
            // ke-geser/terpotong seperti yang terjadi sebelumnya. Margin di bawah ini yang jadi acuan utama.
            margin: { top: "14mm", right: "18mm", bottom: "16mm", left: "18mm" }
        });
        await browser.close();

        try {
            await retryFileOp(() => fs.renameSync(tempPdfPath, fullPdfPath), {
                label: `Pindahkan PDF sementara ke ${fullPdfPath}`
            });
        } catch (renameErr) {
            // Fallback ke-1: rename gagal terus (file final masih di-lock permanen) ->
            // coba salin isi file sementara ke path final (kadang copyFileSync lebih
            // "ramah" dibanding rename pada beberapa kasus lock di Windows).
            console.warn(`[WARN] Rename PDF gagal terus (${renameErr.code}), coba fallback copyFileSync: ${renameErr.message}`);
            try {
                await retryFileOp(() => fs.copyFileSync(tempPdfPath, fullPdfPath), {
                    label: `Fallback copy PDF ke ${fullPdfPath}`
                });
                try { fs.unlinkSync(tempPdfPath); } catch (cleanupErr) {
                    console.warn(`[WARN] Gagal hapus file sementara ${tempPdfPath} (tidak fatal): ${cleanupErr.message}`);
                }
            } catch (copyErr) {
                // Fallback ke-2 (terakhir): nama file final MASIH terkunci terus-menerus
                // (bukan lagi lock sesaat -- kemungkinan ada proses lain yang benar-benar
                // memegang file itu terbuka, mis. sedang di-preview/dibuka user, atau
                // diblokir Windows Defender Controlled Folder Access). Daripada bikin
                // seluruh proses TTD kontrak gagal total (DB tidak ke-update, email tidak
                // terkirim), pakai nama file ALTERNATIF ber-sufiks jam supaya proses tetap
                // bisa lanjut. File lama yang macet itu perlu dihapus manual oleh HRD nanti.
                console.error(`[ERROR] PDF final tetap terkunci terus (${copyErr.code}), pakai nama file alternatif sebagai fallback terakhir: ${copyErr.message}`);
                const jamSekarang = `${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}${String(d.getSeconds()).padStart(2, '0')}`;
                pdfFileName = `${fileBaseName}_${jamSekarang}.pdf`;
                fullPdfPath = path.join(targetDir, pdfFileName);
                publicLink = `/uploads/pkwthrd/${folderNamaXId}/${pdfFileName}`;
                await retryFileOp(() => fs.renameSync(tempPdfPath, fullPdfPath), {
                    label: `Pindahkan PDF sementara ke nama alternatif ${fullPdfPath}`
                });
                console.warn(`[WARN] PDF disimpan dengan nama alternatif karena nama file utama masih terkunci: ${fullPdfPath}. Tolong hapus manual file lama yang macet di folder ${targetDir}.`);
            }
        }

        // -------------------------------------------------------------
        // PROSES COPY FILE KE NETWORK SHARE
        // -------------------------------------------------------------
        // Catatan ttd ulang di hari yang sama: pdfFileName sudah mengandung tanggal
        // (tanpa jam) -> nama file di network share PERSIS SAMA setiap kali karyawan
        // ttd ulang di hari itu. Supaya file lama benar-benar "diganti" (bukan cuma
        // "ketimpa" diam-diam, yang rawan gagal kalau file lama sedang di-lock/read-only
        // di sisi Windows share), kita hapus dulu file lama secara eksplisit sebelum
        // menyalin file baru.
        try {
            // Buat folder di Network Share jika belum ada
            if (!fs.existsSync(targetNetworkDir)) {
                fs.mkdirSync(targetNetworkDir, { recursive: true });
            }

            const fullNetworkPdfPath = `${targetNetworkDir}/${pdfFileName}`;

            // Hapus dulu file lama (kalau ada) sebelum salin yang baru -> memastikan
            // file di share benar-benar diganti, bukan cuma ditimpa diam-diam.
            if (fs.existsSync(fullNetworkPdfPath)) {
                try {
                    await retryFileOp(() => fs.unlinkSync(fullNetworkPdfPath), {
                        label: `Hapus file lama di network share ${fullNetworkPdfPath}`
                    });
                    console.log(`[LOG] File ttd lama di network share dihapus, akan diganti: ${fullNetworkPdfPath}`);
                } catch (unlinkErr) {
                    // Kalau gagal dihapus (mis. sedang dibuka user lain), tetap lanjut coba copyFileSync
                    // di bawah -- pada banyak kasus itu tetap berhasil menimpa isinya.
                    console.warn(`[WARN] Gagal hapus file lama di network share (lanjut coba timpa): ${unlinkErr.message}`);
                }
            }

            // Salin file PDF terbaru dari lokal ke Network Share
            await retryFileOp(() => fs.copyFileSync(fullPdfPath, fullNetworkPdfPath), {
                label: `Salin PDF ke network share ${fullNetworkPdfPath}`
            });
            console.log(`[LOG] Berhasil menyalin PDF ke network share (menggantikan versi lama jika ada): ${fullNetworkPdfPath}`);
        } catch (netErr) {
            // Dibuat try-catch terpisah agar kegagalan network share tidak membatalkan proses DB & Email
            console.error("[ERROR] Gagal menyalin file ke Network Share:", netErr.message);
        }
        // -------------------------------------------------------------

        // Update Database
        const targetEmail = email || emp.email;
        const updateQuery = `
            UPDATE dbo.tls_hrttdkontrak20260803
            SET 
                ttd = @ttd,
                link_hasil_dokumen = @link_hasil_dokumen,
                email = @email,
                xDateTime = @xDateTime
            WHERE xNO = @xNO;
        `;

        await pool.request()
            .input("xNO", sql.VarChar, xNO)
            .input("ttd", sql.NVarChar(sql.MAX), ttdBase64)
            .input("link_hasil_dokumen", sql.VarChar, publicLink)
            .input("email", sql.VarChar, targetEmail)
            .input("xDateTime", sql.DateTime, new Date())
            .query(updateQuery);

        console.log(`[LOG] Kontrak ${emp.xKind} ttd oleh ${emp.xName} (${emp.xNO})`);

        // Kirim PDF ke email karyawan
        if (targetEmail) {
            const mailOptions = {
                from: '"PT. TRI LESTARI SANDANG INDUSTRI" <reminder@tlsi.co.id>',
                to: targetEmail,
                subject: `Dokumen Perjanjian Kerja - ${emp.xName}`,
                text: `Halo ${emp.xName},\n\nTerima kasih telah menandatangani dokumen perjanjian kerja. Lampiran file PDF kontrak (${titleTemplate}) Anda telah kami lampirkan di email ini sebagai salinan Anda.\n\nSalam,\nHRD`,
                attachments: [
                    {
                        filename: pdfFileName,
                        path: fullPdfPath
                    }
                ]
            };
            
            try {
                await transporter.sendMail(mailOptions);
            } catch (mailError) {
                console.error("Gagal mengirim email, tetapi data berhasil disimpan: ", mailError);
            }
        }

        return res.status(200).json({
            success: true,
            message: "Kontrak berhasil disetujui, PDF dibuat di lokal & network share, serta email telah dikirim.",
            downloadUrl: publicLink
        });

    } catch (error) {
        console.error("Error submitSignedContract:", error);
        return res.status(500).json({ success: false, message: "Gagal memproses tanda tangan kontrak.", error: error.message });
    }
};

/**
 * GET /pkwthrd/download-all
 * Kumpulkan SEMUA folder hasil TTD kontrak (uploads/pkwthrd/*) jadi satu file ZIP
 * dan stream langsung ke client (tidak ditulis ke disk server, tidak makan RAM besar).
 */
const downloadAllContracts = async (req, res) => {
    try {
        const sourceDir = path.join(__dirname, "../../uploads/pkwthrd");

        if (!fs.existsSync(sourceDir)) {
            return res.status(404).json({
                success: false,
                message: "Belum ada folder dokumen hasil TTD kontrak."
            });
        }

        const zipFileName = `Dokumen_TTD_Kontrak_${new Date().toISOString().slice(0, 10)}.zip`;

        res.setHeader("Content-Type", "application/zip");
        res.setHeader("Content-Disposition", `attachment; filename="${zipFileName}"`);

        const archive = archiver("zip", { zlib: { level: 9 } });

        archive.on("warning", (err) => {
            console.warn("Peringatan saat membuat ZIP:", err.message);
        });

        archive.on("error", (err) => {
            console.error("Error saat membuat ZIP:", err);
            // Kalau header belum terkirim, masih bisa balas JSON error.
            if (!res.headersSent) {
                res.status(500).json({ success: false, message: "Gagal membuat file ZIP.", error: err.message });
            } else {
                res.end();
            }
        });

        // Setiap folder karyawan (Nama_xIDNo) ikut sebagai folder di dalam ZIP, bukan digabung rata.
        archive.directory(sourceDir, false);

        archive.pipe(res);
        await archive.finalize();

    } catch (error) {
        console.error("Error downloadAllContracts:", error);
        if (!res.headersSent) {
            return res.status(500).json({ success: false, message: "Gagal mengunduh dokumen.", error: error.message });
        }
        res.end();
    }
};

module.exports = {
    syncEmployees,
    updateContractDates,
    getEmployees,
    getEmployeeByNO,
    updateEmployeeSignature,
    getContractPreview,
    submitSignedContract,
    downloadAllContracts
};