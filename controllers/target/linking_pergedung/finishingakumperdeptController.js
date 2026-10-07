const cron = require("node-cron"); // Jika digunakan untuk keperluan lain
const { sql, poolPromise } = require("../../../config/mssql");

// 1. GET DATA: Mengambil data akum per dept berdasarkan tanggal (pDate)
const getPelengkapAkumPerDept = async (req, res) => {
  try {
    // Ambil pDate dari query params, jika kosong gunakan tanggal hari ini (waktu server lokal)
    const pDate = req.query.pDate || new Date().toISOString().split('T')[0];

    const pool = await poolPromise;
    const result = await pool.request()
      .input("pDate", sql.Date, pDate)
      .query(`
        SELECT * FROM pelengkappoakumperdept 
        WHERE CAST(xDateTime AS DATE) = @pDate
      `);
    
    res.json({
      success: true,
      data: result.recordset
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// 2. NEW GET DATA: Hasil Hari Ini (Dikelompokkan Berdasarkan deptdari & deptke, Kecuali Sulam & Steam)
const getPelengkapTurunLainLainHariIni = async (req, res) => {
  try {
    const pDate = req.query.pDate || new Date().toISOString().split('T')[0];
    const pool = await poolPromise;
    
    const result = await pool.request()
      .input("pDate", sql.Date, pDate)
      .query(`
        SELECT 
          gedung,
          deptdari,
          deptke,
          SUM(qty) as total_lainlain
        FROM pelengkappoturunfinishinglainlain
        WHERE CAST(xDateTime AS DATE) = @pDate
          AND deptdari NOT IN ('Sulam', 'Steam')
        GROUP BY gedung, deptdari, deptke
      `); // <--- xMark dihapus dari SELECT dan GROUP BY agar tidak error jika kolom tidak ada

    res.json({
      success: true,
      data: result.recordset
    });
  } catch (err) {
    console.error("Error Hari Ini:", err.message); // Menampilkan error asli di terminal backend
    res.status(500).json({ success: false, message: err.message });
  }
};

// 3. NEW GET DATA: Akumulasi Keseluruhan (Sampai dengan tanggal pDate)
const getPelengkapTurunLainLainAkum = async (req, res) => {
  try {
    const pDate = req.query.pDate || new Date().toISOString().split('T')[0];
    const pool = await poolPromise;
    
    const result = await pool.request()
      .input("pDate", sql.Date, pDate)
      .query(`
        SELECT 
          gedung,
          deptdari,
          deptke,
          SUM(qty) as akum_lainlain
        FROM pelengkappoturunfinishinglainlain
        WHERE CAST(xDateTime AS DATE) <= @pDate
          AND deptdari NOT IN ('Sulam', 'Steam')
        GROUP BY gedung, deptdari, deptke
      `); // <--- xMark dihapus dari SELECT dan GROUP BY agar tidak error jika kolom tidak ada

    res.json({
      success: true,
      data: result.recordset
    });
  } catch (err) {
    console.error("Error Akum:", err.message); // Menampilkan error asli di terminal backend
    res.status(500).json({ success: false, message: err.message });
  }
};

// 2. UPSERT DATA: Menggunakan HOLDLOCK untuk mencegah balapan data (race condition) akibat Mass-Looping dari Vue
const upsertPelengkapAkumPerDept = async (req, res) => {
    const { xDateTime, xMark, gedung, kategoridept, qty, xLevel } = req.body;

    try {
        const pool = await poolPromise;
        
        // Memastikan xDateTime di-convert menjadi Tanggal murni YYYY-MM-DD jika dari Vue dikirim ISO Date string
        // Ini sangat penting agar jam/menit tidak mengacaukan kondisi WHERE / MATCHED keesokan harinya
        const validDateTime = xDateTime && xDateTime !== "" ? xDateTime.split('T')[0] : new Date().toISOString().split('T')[0];

        // Konversi qty secara aman
        let parsedQty = 0;
        if (qty !== undefined && qty !== null && qty !== "") {
            parsedQty = parseInt(qty, 10);
        }

        const request = pool.request();
        request.input("xDateTime", sql.VarChar, validDateTime); // Kirim sebagai varchar/date agar aman
        request.input("xMark", sql.VarChar, xMark ? String(xMark).trim() : null);
        request.input("gedung", sql.VarChar, gedung ? String(gedung).trim() : null);
        request.input("kategoridept", sql.VarChar, kategoridept ? String(kategoridept).trim() : null);
        request.input("qty", sql.Int, parsedQty);
        request.input("xLevel", sql.VarChar, xLevel || null);

        /**
         * LOGIKA MERGE + HOLDLOCK:
         * Ditambahkan WITH (HOLDLOCK) pada target untuk memastikan jika ada 2 request masuk 
         * secara bersamaan (karena looping massal), salah satunya akan mengantre dan tidak membuat data ganda.
         */
        const query = `
            MERGE pelengkappoakumperdept WITH (HOLDLOCK) AS target
            USING (
                SELECT 
                    @xMark AS xMark, 
                    @kategoridept AS kategoridept, 
                    CAST(@xDateTime AS DATE) AS tgl
            ) AS source
            ON 
                ISNULL(target.xMark, '') = ISNULL(source.xMark, '') 
                AND ISNULL(target.kategoridept, '') = ISNULL(source.kategoridept, '')
                AND CAST(target.xDateTime AS DATE) = source.tgl
            WHEN MATCHED THEN
                UPDATE SET 
                    gedung = @gedung, 
                    qty = @qty, 
                    xLevel = @xLevel, 
                    xDateTime = CAST(@xDateTime AS DATETIME) -- dipastikan tersimpan tipe waktu dasar
            WHEN NOT MATCHED THEN
                INSERT (xDateTime, xMark, gedung, kategoridept, qty, xLevel)
                VALUES (CAST(@xDateTime AS DATETIME), @xMark, @gedung, @kategoridept, @qty, @xLevel);
        `;

        await request.query(query);
        res.json({ success: true, message: "Data Akum Per Dept berhasil di-upsert" });

    } catch (err) {
        console.error("SQL Error detail (Akum Per Dept):", err.message);
        res.status(500).json({ success: false, message: err.message });
    }
};

// 3. DELETE DATA
const deletePelengkapAkumPerDept = async (req, res) => {
  const { xDateTime, xMark, kategoridept } = req.body;

  if (!xMark || !xDateTime || !kategoridept) {
    return res.status(400).json({ success: false, message: "Parameter xMark, xDateTime, dan kategoridept wajib diisi" });
  }

  try {
    const pool = await poolPromise;
    const request = pool.request();
    
    // Ambil tanggal murni saja
    const cleanDate = xDateTime.split('T')[0];
    
    request.input("xDateTime", sql.VarChar, cleanDate);
    request.input("xMark", String(xMark).trim());
    request.input("kategoridept", String(kategoridept).trim());

    const result = await request.query(`
      DELETE FROM pelengkappoakumperdept 
      WHERE ISNULL(xMark, '') = ISNULL(@xMark, '') 
        AND ISNULL(kategoridept, '') = ISNULL(@kategoridept, '')
        AND CAST(xDateTime AS DATE) = CAST(@xDateTime AS DATE)
    `);

    res.json({ success: true, message: "Data Akum Per Dept berhasil dihapus" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};


const getPelengkapAkumTotalHistory = async (req, res) => {
  try {
    const pool = await poolPromise;
    
    // Solusi kompatibilitas SQL Server Lama: Ganti TRIM() menjadi RTRIM(LTRIM())
    const result = await pool.request()
      .query(`
        SELECT 
          ISNULL(RTRIM(LTRIM([xMark])), '') AS [xMark], 
          ISNULL(RTRIM(LTRIM([kategoridept])), '') AS [kategoridept], 
          SUM(ISNULL([qty], 0)) AS [total_akum]
        FROM [pelengkappoakumperdept]
        WHERE [xMark] IS NOT NULL AND [kategoridept] IS NOT NULL
        GROUP BY RTRIM(LTRIM([xMark])), RTRIM(LTRIM([kategoridept]))
      `);
    
    // Pembersihan ekstra di level JavaScript (opsional untuk akurasi data)
    const cleanData = result.recordset.map(row => ({
      xMark: row.xMark ? String(row.xMark).trim() : '',
      kategoridept: row.kategoridept ? String(row.kategoridept).trim() : '',
      total_akum: Number(row.total_akum) || 0
    }));
    
    res.json({
      success: true,
      data: cleanData
    });
  } catch (err) {
    console.error("=========================================");
    console.error("LOG ERROR DATABASE:");
    console.error(err.message);
    console.error("=========================================");
    
    res.status(500).json({ 
      success: false, 
      message: "Gagal memuat history akumulasi", 
      error: err.message 
    });
  }
};

// 7. GET DETAIL DATES: Mengambil riwayat tanggal & qty inputan per xMark (Kecuali Qty = 0)
const getPelengkapAkumDetailDates = async (req, res) => {
  try {
    const { xMark, kategoridept } = req.query;
    const pool = await poolPromise;
    const request = pool.request();

    let query = `
      SELECT 
        ISNULL(RTRIM(LTRIM([xMark])), '') AS [xMark], 
        ISNULL(RTRIM(LTRIM([kategoridept])), '') AS [kategoridept], 
        CAST([xDateTime] AS DATE) AS [tgl_input],
        [xDateTime],
        ISNULL([qty], 0) AS [qty],
        [gedung],
        [xLevel]
      FROM [pelengkappoakumperdept]
      WHERE ISNULL([qty], 0) <> 0
    `;

    // Filter opsional jika xMark dikirim dari Frontend
    if (xMark) {
      request.input("xMark", sql.VarChar, String(xMark).trim());
      query += ` AND ISNULL(RTRIM(LTRIM([xMark])), '') = @xMark`;
    }

    // Filter opsional jika kategoridept dikirim dari Frontend
    if (kategoridept) {
      request.input("kategoridept", sql.VarChar, String(kategoridept).trim());
      query += ` AND ISNULL(RTRIM(LTRIM([kategoridept])), '') = @kategoridept`;
    }

    query += ` ORDER BY [xMark], [kategoridept], [xDateTime] ASC`;

    const result = await request.query(query);

    res.json({
      success: true,
      total_data: result.recordset.length,
      data: result.recordset
    });
  } catch (err) {
    console.error("Error Detail Dates Akum:", err.message);
    res.status(500).json({ 
      success: false, 
      message: "Gagal memuat detail tanggal akumulasi", 
      error: err.message 
    });
  }
};

module.exports = {
  getPelengkapAkumPerDept,
  getPelengkapTurunLainLainHariIni,
  getPelengkapTurunLainLainAkum,
  upsertPelengkapAkumPerDept,
  deletePelengkapAkumPerDept,
  getPelengkapAkumTotalHistory,
  getPelengkapAkumDetailDates
};