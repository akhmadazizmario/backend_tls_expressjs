const cron = require("node-cron");
const { sql, poolPromise } = require("../../../config/mssql");

// get receive gak dipake yah
const getReceiveData = async (req, res) => {
  try {
    const startDate = req.query.start || new Date().toISOString().split("T")[0];
    const endDate = req.query.end || new Date().toISOString().split("T")[0];

    const pool = await poolPromise;

    // =========================================================
    // 🔹 1. QUERY DETAIL (DITAMBAH rStyle_ID, xTagStr, xProcess)
    // =========================================================
    const detailResult = await pool.request()
      .input("pSysBeginDate", sql.DateTime, `${startDate} 00:00:00`)
      .input("pSysEndDate", sql.DateTime, `${endDate} 23:59:59`)
      .input("pDeptID", sql.Int, 10161)
      .input("pDataType", sql.Int, 1)
      .query(`
        SELECT 
            m.sId, m.sNumber, m.xDateTime,
            n.xDate, n.xQty,

            p.xPO,
            t.rStyle_ID,
            t.xTagStr,
            w.xName AS xProcess,

            s.xStyleNo,
            e.xGroup AS xRedoCode,
            c.xCardNo,
            mc.xMColor,
            k.xSize

        FROM lt_sum_receive63 m (NOLOCK)
        INNER JOIN lt_sum_receive63_card n (NOLOCK) ON m.sId = n.mId
        LEFT JOIN pt_prod p (NOLOCK) ON m.rPO_ID = p.sId
        LEFT JOIN ltx_idp_group t (NOLOCK) ON m.rPO_ID = t.rPO_ID   -- 🔥 penting
        LEFT JOIN zt_working w (NOLOCK) ON n.rWork_ID = w.sID
        LEFT JOIN et_style s (NOLOCK) ON p.rStyle_ID = s.sId
        LEFT JOIN zt_empl e (NOLOCK) ON n.rEmpl_ID = e.sId
        LEFT JOIN pt_card c (NOLOCK) ON n.rCard_ID = c.xCard
        LEFT JOIN pt_cardK k (NOLOCK) ON c.rCardK_ID = k.sId
        LEFT JOIN et_style_mcolor mc (NOLOCK) ON k.rMColor_ID = mc.sId

        WHERE 
            n.xDate BETWEEN @pSysBeginDate AND @pSysEndDate
            AND m.rDept_ID = @pDeptID
            AND m.xDataType = @pDataType

        ORDER BY m.xDateTime DESC
      `);

    // =========================================================
    // 🔹 2. QUERY TOTAL (SUDAH SINKRON PROCESS)
    // =========================================================
    const totalResult = await pool.request()
      .input("pSysBeginDate", sql.DateTime, `${startDate} 00:00:00`)
      .input("pSysEndDate", sql.DateTime, `${endDate} 23:59:59`)
      .query(`
        SELECT 
            src.xPO,
            src.rStyle_ID,
            src.xTagStr,
            src.xProcess,
            MAX(src.xMark) AS xMark,
            SUM(src.xTLS_Qty) AS xTLS_Qty,
            SUM(src.tTLS_Qty) AS tTLS_Qty
        FROM (
            -- ===============================
            -- 1. SUM RECEIVE 63
            -- ===============================
            SELECT 
                p.xPO,
                t.rStyle_ID,
                t.xTagStr,
                w.xName AS xProcess,
                CASE 
                    WHEN LEN(i.xOKUser) > 1 THEN i.xOKUser 
                    ELSE i.xPO 
                END AS xMark,
                SUM(CASE 
                    WHEN n.xDate BETWEEN @pSysBeginDate AND @pSysEndDate THEN n.xQty 
                    ELSE 0 
                END) AS xTLS_Qty,
                SUM(n.xQty) AS tTLS_Qty
            FROM lt_sum_receive63 m (NOLOCK)
            INNER JOIN lt_sum_receive63_item n (NOLOCK) ON m.sID = n.mID
            INNER JOIN ltx_idp_group t (NOLOCK) ON m.rPO_ID = t.rPO_ID
            INNER JOIN pt_prod p (NOLOCK) ON m.rPO_ID = p.sID
            INNER JOIN et_shipment i (NOLOCK) ON p.rShip_ID = i.sID
            INNER JOIN zt_working w (NOLOCK) ON n.rWork_ID = w.sID
            WHERE n.xDate <= @pSysEndDate
            GROUP BY 
                p.xPO, t.rStyle_ID, t.xTagStr, w.xName,
                CASE 
                    WHEN LEN(i.xOKUser) > 1 THEN i.xOKUser 
                    ELSE i.xPO 
                END

            UNION ALL

            -- ===============================
            -- 2. QTY RECEIVE
            -- ===============================
            SELECT 
                p.xPO,
                k.rStyle_ID,
                k.xTagStr,
                w.xName AS xProcess,
                CASE 
                    WHEN LEN(i.xOKUser) > 1 THEN i.xOKUser 
                    ELSE i.xPO 
                END AS xMark,
                FLOOR(SUM(CASE 
                    WHEN m.xDate BETWEEN @pSysBeginDate AND @pSysEndDate THEN m.xQty 
                    ELSE 0 
                END)),
                FLOOR(SUM(m.xQty))
            FROM lt_qty_receive m (NOLOCK)
            INNER JOIN (
                SELECT 
                    k.rPO_ID,
                    k.xSize,
                    MAX(p.rStyle_ID) AS rStyle_ID,
                    MAX(p.xTagStr) AS xTagStr
                FROM pt_cardk k
                INNER JOIN ltx_idp_group p ON k.rPO_ID = p.rPO_ID
                GROUP BY k.rPO_ID, k.xSize
            ) k ON m.rPO_ID = k.rPO_ID AND m.xSize = k.xSize
            INNER JOIN pt_prod p (NOLOCK) ON m.rPO_ID = p.sID
            INNER JOIN et_shipment i (NOLOCK) ON p.rShip_ID = i.sID
            INNER JOIN zt_working w (NOLOCK) ON m.rWork_ID = w.sID
            WHERE 
                m.sStatus >= 5 
                AND m.rDept_ID = 10161 
                AND m.xDate <= @pSysEndDate
            GROUP BY 
                p.xPO, k.rStyle_ID, k.xTagStr, w.xName,
                CASE 
                    WHEN LEN(i.xOKUser) > 1 THEN i.xOKUser 
                    ELSE i.xPO 
                END
        ) src
        GROUP BY 
            src.xPO,
            src.rStyle_ID,
            src.xTagStr,
            src.xProcess
      `);

    // =========================================================
    // 🔥 3. MAP (COMPOSITE KEY)
    // =========================================================
    const totalMap = new Map();
    totalResult.recordset.forEach(item => {
      const key = `${item.xPO}|${item.rStyle_ID}|${item.xTagStr}|${item.xProcess}`;
      totalMap.set(key, item);
    });

    // =========================================================
    // 🔥 4. JOIN DATA (SINKRON)
    // =========================================================
    const finalData = detailResult.recordset.map(row => {
      const key = `${row.xPO}|${row.rStyle_ID}|${row.xTagStr}|${row.xProcess}`;
      const total = totalMap.get(key) || {};

      return {
        ...row,
        xMark: total.xMark || "-",
        xProcess: total.xProcess || "-",
        xTLS_Qty: total.xTLS_Qty || 0,
        tTLS_Qty: total.tTLS_Qty || 0,
      };
    });

    // =========================================================
    // 🔥 5. RESPONSE
    // =========================================================
    res.json({
      status: "success",
      total: finalData.length,
      data: finalData
    });

  } catch (err) {
    console.error("ERROR:", err);
    res.status(500).json({
      status: "error",
      message: err.message
    });
  }
};
////////////

// const getSummaryLine = async (req, res) => {
//   try {
//     // Ambil parameter tanggal dari query string, default ke hari ini
//     const startDate = req.query.start || new Date().toISOString().split('T')[0];
//     const endDate = req.query.end || new Date().toISOString().split('T')[0];

//     const pool = await poolPromise;
//     const result = await pool.request()
//       // Sesuaikan nama parameter input dengan yang ada di SP PROD 004A
//       .input('pBeginDate', sql.DateTime, startDate)
//       .input('pEndDate', sql.DateTime, endDate)
//       .query(`
//         -- Jalankan Stored Procedure
//         EXEC [dbo].[ltx_Sp_PROD_004A] @pBeginDate, @pEndDate;
//       `);

//     // Karena SP tersebut mengembalikan banyak kolom (m.*), 
//     const filteredData = result.recordset.map(item => ({
//       xMark: item.xMark,
//       xIdpGroup: item.xIdpGroup,
//       xProcess: item.xProcess,
//       xPrimary: item.xPrimary,
//       xBody: item.xBody,
//       xOrdQty: item.xOrdQty,
//       xLTX_TLS: item.xLTX_TLS, 
//       tLTX_TLS: item.tLTX_TLS,
//       xTLS_Qty: item.xTLS_Qty,
//       tTLS_Qty: item.tTLS_Qty,
//       xTimes: item.xTimes,
//       xminDate: item.xminDate,
//       xmaxDate: item.xmaxDate
//     }));

//     res.json({ 
//       status: "success", 
//       data: filteredData 
//     });

//   } catch (err) {
//     console.error("Error executing PROD_004A:", err.message);
//     res.status(500).json({ 
//       status: "error", 
//       message: err.message 
//     });
//   }
// };

const getSummaryLine = async (req, res) => {
  try {
    // 1. Ambil parameter tanggal dari query string
    const startDate = req.query.start || new Date().toISOString().split('T')[0];
    const endDate = req.query.end || new Date().toISOString().split('T')[0];

    const pool = await poolPromise;

    // 2. Jalankan kedua Stored Procedure secara paralel
    const [resultProd04, resultPenerimaan] = await Promise.all([
      pool.request()
        .input('pBeginDate', sql.DateTime, startDate)
        .input('pEndDate', sql.DateTime, endDate)
        .query(`EXEC [dbo].[ltx_Sp_PROD_004A] @pBeginDate, @pEndDate;`),
      
      pool.request()
        .input('pBeginDate', sql.DateTime, startDate)
        .input('pEndDate', sql.DateTime, endDate)
        .query(`EXEC [dbo].[tls_Sp_penerimaan_barang_prod_01302026] @pBeginDate, @pEndDate;`)
    ]);

    const dataProd04 = resultProd04.recordset;
    const dataPenerimaan = resultPenerimaan.recordset;

    // 3. Hitung total Kebutuhan (SUM Order Qty) berdasarkan PO Number & Ship_Time
    const kebutuhanMap = {};
    dataPenerimaan.forEach(item => {
      const poNumber = item['PO Number'];
      const shipTime = item['Ship_Time'];
      const orderQty = item['Order Qty'] || 0;

      const key = `${poNumber}_${shipTime}`;
      if (!kebutuhanMap[key]) {
        kebutuhanMap[key] = 0;
      }
      kebutuhanMap[key] += orderQty;
    });

    // 4. Buat mapping tanggal terkecil (xminDate) khusus dari xPrimary === 1 berdasarkan xIdpGroup
    const primaryMinDateMap = {};
    dataProd04.forEach(item => {
      if (item.xPrimary === 1) {
        // Jika grup ini belum ada atau nemu xminDate yang lebih lama, simpan/update
        if (!primaryMinDateMap[item.xIdpGroup] || new Date(item.xminDate) < new Date(primaryMinDateMap[item.xIdpGroup])) {
          primaryMinDateMap[item.xIdpGroup] = item.xminDate;
        }
      }
    });

    // 5. PERBAIKAN: Petakan semua data terlebih dahulu, lalu filter baris yang prosesnya kosong
    const filteredData = dataProd04
      .map(item => {
        const matchKey = `${item.xIdpGroup}_${item.xTimes}`;
        const totalKebutuhan = kebutuhanMap[matchKey] || 0;

        // Ambil xminDate dari baris xPrimary = 1 milik grup ini, jika tidak ada fallback ke xminDate bawaan
        const finalMinDate = primaryMinDateMap[item.xIdpGroup] || item.xminDate;

        return {
          xMark: item.xMark,
          xIdpGroup: item.xIdpGroup,
          xProcess: item.xProcess,
          xPrimary: item.xPrimary,
          xBody: item.xBody,
          xOrdQty: item.xOrdQty,
          xLTX_TLS: item.xLTX_TLS, 
          tLTX_TLS: item.tLTX_TLS,
          xTLS_Qty: item.xTLS_Qty,
          tTLS_Qty: item.tTLS_Qty,
          xTimes: item.xTimes,
          xminDate: finalMinDate, // Tanggal terlama dari xPrimary = 1
          xmaxDate: item.xmaxDate,
          totalkebutuhan: totalKebutuhan
        };
      })
      .filter(item => {
        // FILTER BARU: Jika xProcess tidak ada, null, kosong "", atau hanya spasi, buang dari list.
        if (!item.xProcess || String(item.xProcess).trim() === "") {
          return false; // Jangan ditampilkan
        }
        return true; // Tetap tampilkan (termasuk yang xBody=0 & xPrimary=0 selama ada nama prosesnya)
      });

    // 6. Urutkan (Sorting) secara ASCENDING berdasarkan xminDate agar tanggal terlama muncul paling atas
    filteredData.sort((a, b) => {
      if (!a.xminDate || a.xminDate === '-') return 1;
      if (!b.xminDate || b.xminDate === '-') return -1;
      return new Date(a.xminDate) - new Date(b.xminDate);
    });

    // 7. Kembalikan response sukses
    res.json({ 
      status: "success", 
      data: filteredData 
    });

  } catch (err) {
    console.error("Error executing join in controller:", err.message);
    res.status(500).json({ 
      status: "error", 
      message: err.message 
    });
  }
};

// const getSummaryLine = async (req, res) => {
//   try {
//     // 1. Ambil parameter tanggal dari query string
//     const startDate = req.query.start || new Date().toISOString().split('T')[0];
//     const endDate = req.query.end || new Date().toISOString().split('T')[0];

//     const pool = await poolPromise;

//     // 2. Jalankan kedua Stored Procedure secara paralel
//     const [resultProd04, resultPenerimaan] = await Promise.all([
//       pool.request()
//         .input('pBeginDate', sql.DateTime, startDate)
//         .input('pEndDate', sql.DateTime, endDate)
//         .query(`EXEC [dbo].[ltx_Sp_PROD_004A] @pBeginDate, @pEndDate;`),
      
//       pool.request()
//         .input('pBeginDate', sql.DateTime, startDate)
//         .input('pEndDate', sql.DateTime, endDate)
//         .query(`EXEC [dbo].[tls_Sp_penerimaan_barang_prod_01302026] @pBeginDate, @pEndDate;`)
//     ]);

//     const dataProd04 = resultProd04.recordset;
//     const dataPenerimaan = resultPenerimaan.recordset;

//     // 3. Hitung total Kebutuhan (SUM Order Qty) berdasarkan PO Number & Ship_Time
//     const kebutuhanMap = {};
//     dataPenerimaan.forEach(item => {
//       const poNumber = item['PO Number'];
//       const shipTime = item['Ship_Time'];
//       const orderQty = item['Order Qty'] || 0;

//       const key = `${poNumber}_${shipTime}`;
//       if (!kebutuhanMap[key]) {
//         kebutuhanMap[key] = 0;
//       }
//       kebutuhanMap[key] += orderQty;
//     });

//     // 4. Buat mapping tanggal terkecil (xminDate) khusus dari xPrimary === 1 berdasarkan xIdpGroup
//     const primaryMinDateMap = {};
//     dataProd04.forEach(item => {
//       if (item.xPrimary === 1) {
//         // Jika grup ini belum ada atau nemu xminDate yang lebih lama, simpan/update
//         if (!primaryMinDateMap[item.xIdpGroup] || new Date(item.xminDate) < new Date(primaryMinDateMap[item.xIdpGroup])) {
//           primaryMinDateMap[item.xIdpGroup] = item.xminDate;
//         }
//       }
//     });

//     // 5. Filter & Map Gabungkan hasilnya ke format filteredData PROD 04
//     const filteredData = dataProd04
//       .filter(item => item.xPrimary === 1 || item.xBody === 1) // Filter hanya proses yang primary / body bernilai 1
//       .map(item => {
//         const matchKey = `${item.xIdpGroup}_${item.xTimes}`;
//         const totalKebutuhan = kebutuhanMap[matchKey] || 0;

//         // Ambil xminDate dari baris xPrimary = 1 milik grup ini, jika tidak ada fallback ke xminDate bawaan
//         const finalMinDate = primaryMinDateMap[item.xIdpGroup] || item.xminDate;

//         return {
//           xMark: item.xMark,
//           xIdpGroup: item.xIdpGroup,
//           xProcess: item.xProcess,
//           xPrimary: item.xPrimary,
//           xBody: item.xBody,
//           xOrdQty: item.xOrdQty,
//           xLTX_TLS: item.xLTX_TLS, 
//           tLTX_TLS: item.tLTX_TLS,
//           xTLS_Qty: item.xTLS_Qty,
//           tTLS_Qty: item.tTLS_Qty,
//           xTimes: item.xTimes,
//           xminDate: finalMinDate, // Tanggal terlama dari xPrimary = 1
//           xmaxDate: item.xmaxDate,
//           totalkebutuhan: totalKebutuhan
//         };
//       });

//     // 6. Urutkan (Sorting) secara ASCENDING berdasarkan xminDate agar tanggal terlama muncul paling atas
//     filteredData.sort((a, b) => new Date(a.xminDate) - new Date(b.xminDate));

//     // 7. Kembalikan response sukses
//     res.json({ 
//       status: "success", 
//       data: filteredData 
//     });

//   } catch (err) {
//     console.error("Error executing join in controller:", err.message);
//     res.status(500).json({ 
//       status: "error", 
//       message: err.message 
//     });
//   }
// };

const getPelengkap = async (req, res) => {
  try {
    const pool = await poolPromise;

    const result = await pool.request().query(`
      ;WITH LastData AS
      (
          SELECT *,
                 ROW_NUMBER() OVER
                 (
                     PARTITION BY xMark
                     ORDER BY xDateTime DESC
                 ) AS rn
          FROM pelengkappolinking
      )
      SELECT
          xMark,
          gedung,
          kebutuhan,
          po,
          xDateTime
      FROM LastData
      WHERE rn = 1
    `);

    res.json({
      success: true,
      data: result.recordset
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
};

// const getPelengkap = async (req, res) => {
//   try {
//     // Ambil pDate dari query params (seperti getSummaryLine)
//     const pDate = req.query.pDate || new Date().toISOString().split('T')[0];

//     const pool = await poolPromise;
//     const result = await pool.request()
//       .input("pDate", sql.Date, pDate)
//       .query(`
//         SELECT * FROM pelengkappolinking 
//         WHERE CAST(xDateTime AS DATE) = @pDate
//       `);
    
//     res.json({
//       success: true,
//       data: result.recordset
//     });
//   } catch (err) {
//     res.status(500).json({ success: false, message: err.message });
//   }
// };

const getPelengkapview = async (req, res) => {
  try {
    // Ambil parameter start dan end (seperti getSummaryLine)
    const startDate = req.query.start || new Date().toISOString().split('T')[0];
    const endDate = req.query.end || new Date().toISOString().split('T')[0];

    const pool = await poolPromise;
    const result = await pool.request()
      .input("start", sql.Date, startDate)
      .input("end", sql.Date, endDate)
      .query(`
        SELECT * FROM pelengkappolinking 
        WHERE CAST(xDateTime AS DATE) BETWEEN @start AND @end
      `);
    
    res.json({
      success: true,
      data: result.recordset
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};


// // 2. Upsert (Jika xMark ada maka Update, jika tidak ada maka Insert)
// const upsertPelengkap = async (req, res) => {
//     const { xMark, gedung, kebutuhan, xDateTime } = req.body;

//     if (!xMark || !gedung) {
//         return res.status(400).json({ 
//             success: false, 
//             message: "Gagal: Kolom Style (xMark) and Gedung tidak boleh kosong!" 
//         });
//     }

//     try {
//         const pool = await poolPromise;
//         const targetDate = xDateTime ? new Date(xDateTime) : new Date();

//         // 1. Cek apakah xMark sudah ada PADA TANGGAL YANG SAMA
//         // Kita gunakan CAST(xDateTime AS DATE) agar jam/menit/detik diabaikan dalam pengecekan
//         const checkExist = await pool.request()
//             .input("xMark", sql.VarChar, xMark)
//             .input("targetDate", sql.Date, targetDate) // Gunakan sql.Date agar presisi ke tanggal
//             .query(`
//                 SELECT xMark 
//                 FROM pelengkappolinking 
//                 WHERE xMark = @xMark 
//                 AND CAST(xDateTime AS DATE) = CAST(@targetDate AS DATE)
//             `);

//         const request = pool.request();
//         request.input("xMark", sql.VarChar, xMark);
//         request.input("gedung", sql.VarChar, gedung);
//         request.input("kebutuhan", sql.Int, parseInt(kebutuhan) || 0);
//         request.input("xDateTime", sql.DateTime, targetDate);

//         if (checkExist.recordset.length > 0) {
//             // --- PROSES UPDATE ---
//             // Update data jika Style + Tanggal sama sudah ada
//             await request.query(`
//                 UPDATE pelengkappolinking 
//                 SET gedung = @gedung, 
//                     kebutuhan = @kebutuhan, 
//                     xDateTime = @xDateTime
//                 WHERE xMark = @xMark 
//                 AND CAST(xDateTime AS DATE) = CAST(@xDateTime AS DATE)
//             `);
            
//             res.json({ 
//                 success: true, 
//                 message: "Data diperbarui untuk tanggal tersebut",
//                 type: "update" 
//             });
//         } else {
//             // --- PROSES INSERT ---
//             // Buat record baru karena belum ada xMark di tanggal tersebut
//             await request.query(`
//                 INSERT INTO pelengkappolinking (xMark, gedung, kebutuhan, xDateTime)
//                 VALUES (@xMark, @gedung, @kebutuhan, @xDateTime)
//             `);
            
//             res.json({ 
//                 success: true, 
//                 message: "Data baru berhasil dibuat",
//                 type: "insert" 
//             });
//         }

//     } catch (err) {
//         console.error("Error SQL Upsert:", err.message);
//         res.status(500).json({ 
//             success: false, 
//             message: "Database Error: " + err.message 
//         });
//     }
// };

const upsertPelengkap = async (req, res) => {
    // Kita hanya mengambil field yang ada di tabel Anda: xMark, gedung, kebutuhan, po, xDateTime
    const { xMark, gedung, kebutuhan, xDateTime, po } = req.body;

    if (!xMark || !gedung) {
        return res.status(400).json({ 
            success: false, 
            message: "Gagal: Kolom Style (xMark) dan Gedung tidak boleh kosong!" 
        });
    }

    try {
        const pool = await poolPromise;
        
        // Gunakan xDateTime dari body, jika kosong pakai waktu sekarang
        const validDateTime = xDateTime && xDateTime !== "" ? xDateTime : new Date();

        const request = pool.request();
        request.input("xMark", sql.VarChar, xMark);
        request.input("gedung", sql.VarChar, gedung);
        request.input("kebutuhan", sql.Int, parseInt(kebutuhan) || 0);
        request.input("xDateTime", sql.DateTime, validDateTime);
        request.input("po", sql.VarChar, po || "");

        // Query MERGE disesuaikan dengan kolom: xDateTime, xMark, gedung, kebutuhan, po
        const query = `
            MERGE pelengkappolinking AS target
            USING (SELECT @xMark AS xMark, CAST(@xDateTime AS DATE) AS tgl) AS source
            ON target.xMark = source.xMark AND CAST(target.xDateTime AS DATE) = source.tgl
            WHEN MATCHED THEN
                UPDATE SET 
                    gedung = @gedung, 
                    kebutuhan = @kebutuhan, 
                    po = @po, 
                    xDateTime = @xDateTime
            WHEN NOT MATCHED THEN
                INSERT (xDateTime, xMark, gedung, kebutuhan, po)
                VALUES (@xDateTime, @xMark, @gedung, @kebutuhan, @po);
        `;

        await request.query(query);
        res.json({ 
            success: true, 
            message: "Data linking berhasil di-upsert!" 
        });

    } catch (err) {
        console.error("SQL Error detail:", err.message);
        res.status(500).json({ success: false, message: "Database Error: " + err.message });
    }
};

const upsertPelengkapMassal = async (req, res) => {
    const data = req.body;

    if (!Array.isArray(data) || data.length === 0) {
        return res.status(400).json({
            success: false,
            message: "Data harus berupa array."
        });
    }

    const pool = await poolPromise;
    const transaction = new sql.Transaction(pool);

    try {
        await transaction.begin();
        
        let upsertedCount = 0; // Counter untuk mencatat berapa data yang sukses di-upsert

        for (const item of data) {
            // LOGIKA BARU: Jika xMark tidak ada ATAU gedung kosong/tidak dipilih, maka SKIP.
            if (!item.xMark || !item.gedung) {
                continue; 
            }

            const request = new sql.Request(transaction);

            request.input("xMark", sql.VarChar, item.xMark);
            request.input("gedung", sql.VarChar, item.gedung);
            request.input("kebutuhan", sql.Int, parseInt(item.kebutuhan) || 0);
            request.input("po", sql.VarChar, item.po || "");
            request.input(
                "xDateTime",
                sql.DateTime,
                item.xDateTime || new Date()
            );

            await request.query(`
                MERGE pelengkappolinking AS target
                USING (
                    SELECT
                        @xMark AS xMark,
                        CAST(@xDateTime AS DATE) AS tgl
                ) AS source
                ON target.xMark = source.xMark
                AND CAST(target.xDateTime AS DATE) = source.tgl

                WHEN MATCHED THEN
                    UPDATE SET
                        gedung = @gedung,
                        kebutuhan = @kebutuhan,
                        po = @po,
                        xDateTime = @xDateTime

                WHEN NOT MATCHED THEN
                    INSERT
                    (
                        xDateTime,
                        xMark,
                        gedung,
                        kebutuhan,
                        po
                    )
                    VALUES
                    (
                        @xDateTime,
                        @xMark,
                        @gedung,
                        @kebutuhan,
                        @po
                    );
            `);
            
            upsertedCount++;
        }

        await transaction.commit();

        res.json({
            success: true,
            message: `${upsertedCount} data berhasil disimpan (data tanpa gedung otomatis dilewati).`
        });

    } catch (err) {
        await transaction.rollback();
        console.error(err);
        res.status(500).json({
            success: false,
            message: err.message
        });
    }
};

const deletePelengkap = async (req, res) => {
  const { xMark } = req.params;
  // Ambil tanggal dari query params ?pDate=...
  const pDate = req.query.pDate || new Date().toISOString().split('T')[0];

  try {
    const pool = await poolPromise;
    await pool.request()
      .input("xMark", sql.VarChar, xMark)
      .input("pDate", sql.Date, pDate)
      .query(`
        DELETE FROM pelengkappolinking 
        WHERE xMark = @xMark AND CAST(xDateTime AS DATE) = @pDate
      `);

    res.json({ success: true, message: "Data berhasil dihapus" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const getTampilGedungLinking = async (req, res) => {
  try {
    const pool = await poolPromise;

    const result = await pool.request().query(`
      ;WITH DataTerbaru AS
(
    SELECT
        xMark = LEFT(xMark, CHARINDEX('-', xMark + '-') - 1),
        gedung,
        xDateTime,
        ROW_NUMBER() OVER
        (
            PARTITION BY LEFT(xMark, CHARINDEX('-', xMark + '-') - 1), gedung
            ORDER BY xDateTime DESC
        ) AS rn
    FROM pelengkappolinking
)
SELECT
    xMark,
    gedung
FROM DataTerbaru
WHERE rn = 1
ORDER BY xMark, gedung;
    `);

    res.json({
      success: true,
      data: result.recordset
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
};

// --- 1. LOGIKA AUTO COPY JAM 06:00 (DENGAN PENGAMAN ANTI-RESET) ---
const autoUpsertPelengkap = async () => {
    try {
        console.log("--- Menjalankan Auto-Copy Data Jam 06:00 ---");
        const pool = await poolPromise;

        // Ambil tanggal hari ini berdasarkan zona waktu Asia/Jakarta (WIB)
        const sekarang = new Date();
        const opsiTanggal = { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" };
        const formatter = new Intl.DateTimeFormat("fr-CA", opsiTanggal); // Menghasilkan format 'YYYY-MM-DD'
        
        const targetStr = formatter.format(sekarang); 
        const targetFullTime = `${targetStr} 06:00:00`;

        console.log(`[PROCESS] Tanggal Target (WIB): ${targetStr}`);

        const request = pool.request();
        request.input("targetDate", sql.VarChar, targetStr);
        request.input("targetDateTimeStr", sql.VarChar, targetFullTime);

        // Eksekusi query dengan proteksi bypass jika data hari ini sudah ada
        const result = await request.query(`
            DECLARE @LastActiveDate DATE;
            DECLARE @AlreadyHasData INT;

            -- STEP 1: Cek apakah hari ini sudah ada data (baik hasil cron tadi pagi atau hasil edit manual)
            SELECT @AlreadyHasData = COUNT(*) 
            FROM pelengkappolinking 
            WHERE CAST(xDateTime AS DATE) = CAST(@targetDate AS DATE);

            -- JIKA SUDAH ADA DATA, STOP! JANGAN LAKUKAN APAPAUN DEMI KEAMANAN DATA MANUAL
            IF @AlreadyHasData > 0
            BEGIN
                SELECT 'BYPASS' AS Status, 'Data hari ini sudah ada. Proses diskipped untuk mengamankan data manual/perpindahan gedung.' AS Message;
                RETURN;
            END

            -- STEP 2: Cari tanggal terakhir sebelum hari ini yang memiliki data asli
            SELECT @LastActiveDate = CAST(MAX(xDateTime) AS DATE)
            FROM pelengkappolinking
            WHERE CAST(xDateTime AS DATE) < CAST(@targetDate AS DATE);

            -- Jika database benar-benar kosong semenjak awal dunia
            IF @LastActiveDate IS NULL
            BEGIN
                SELECT 'EMPTY' AS Status, 'Tidak ada data masa lalu yang bisa dicopy.' AS Message;
                RETURN;
            END

            -- STEP 3: Lakukan Copy-paste data dari hari kerja terakhir ke hari ini pukul 06:00
            INSERT INTO pelengkappolinking (xMark, gedung, kebutuhan, xDateTime, po)
            SELECT 
                xMark, 
                gedung, 
                0 AS kebutuhan,                  -- Set kebutuhan awal 0 agar diisi manual / kueri lain
                @targetDateTimeStr AS xDateTime, -- Set ke jam 6 pagi hari ini
                po
            FROM pelengkappolinking
            WHERE CAST(xDateTime AS DATE) = @LastActiveDate;
            
            SELECT 'SUCCESS' AS Status, 'Sukses menyalin data dari tanggal kerja: ' + CAST(@LastActiveDate AS VARCHAR(10)) AS Message;
        `);

        // Log output dari SQL Server ke console Node.js untuk monitoring
        if (result.recordset && result.recordset[0]) {
            const info = result.recordset[0];
            console.log(`[SQL INFO] [${info.Status}] ${info.Message}`);
        }

    } catch (err) {
        console.error("[CRITICAL ERROR] Auto-Copy Gagal:", err.message);
    }
};

// --- 2. FUNGSI SCHEDULER CRON JOB (WIB TIMEZONE) ---
const startCronPelengkap = () => {
    // Terpicu tepat setiap jam 06:00 Pagi WIB
    cron.schedule(
        "0 6 * * *",
        async () => {
            console.log(
                "[CRON PELENGKAP] Terpicu pada jam lokal:",
                new Date().toLocaleString("id-ID")
            );
            await autoUpsertPelengkap();
        },
        {
            scheduled: true,
            timezone: "Asia/Jakarta" // Memaksa cron mengikuti zona waktu WIB
        }
    );

    console.log("Cron Job Auto-Copy Pelengkap Linking Aktif [06:00 AM WIB]");
};

// --- 3. HANDLER MANUAL TRIGGER (POST) ---
const manualTriggerPelengkap = async (req, res) => {
    try {
        await autoUpsertPelengkap();
        res.status(200).json({ 
            status: "Success", 
            message: "Proses pengecekan/auto-copy data selesai dieksekusi." 
        });
    } catch (error) {
        res.status(500).json({ 
            status: "Error", 
            message: error.message 
        });
    }
};

module.exports = { getReceiveData, getSummaryLine, getPelengkap, upsertPelengkap, deletePelengkap, getPelengkapview, startCronPelengkap, autoUpsertPelengkap, manualTriggerPelengkap, upsertPelengkapMassal };