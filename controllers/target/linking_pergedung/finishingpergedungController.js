const cron = require("node-cron");
const { sql, poolPromise } = require("../../../config/mssql");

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

// const getSummaryLine = async (req, res) => {
//   try {
//     // Ambil parameter pDate dari query string, default ke hari ini
//     const pDate = req.query.pDate || new Date().toISOString().split('T')[0];

//     const pool = await poolPromise;
//     const result = await pool.request()
//       .input('pDate', sql.Date, pDate) // Pastikan variabel pDate ada nilainya
//       .query(`EXEC [dbo].[tls_target_report_finishing_20260511] @pDate;`);

//     const filteredData = result.recordset.map(item => ({
//       xPOPrefix: item.xPOPrefix,
//       xMarkPrefix: item.xMarkPrefix,
//       xMark: item.xMark,
//       pl: item.pl, 
//       xDateTime: item.xDateTime,
//       total_linkingP: item.total_linkingP,
//       akum_linkingP: item.akum_linkingP,
//       total_lo: item.total_lo,
//       total_steam: item.total_steam,
//       total_soom: item.total_soom,
//       total_sewing: item.total_sewing,
//       total_sulam: item.total_sulam,
//       total_cbs: item.total_cbs,
//       total_cbshgs: item.total_cbshgs,
//       total_qclampu: item.total_qclampu,
//       total_stik: item.total_stik,
//       total_stkb: item.total_stkb,
//       total_sontexsoom: item.total_sontexsoom,
//       total_kirim: item.total_kirim,
//       akum_lo: item.akum_lo,
//       akum_steam: item.akum_steam,
//       akum_soom: item.akum_soom,
//       akum_sewing: item.akum_sewing,
//       akum_sulam: item.akum_sulam,
//       akum_cbs: item.akum_cbs,
//       akum_cbshgs: item.akum_cbshgs,
//       akum_qclampu: item.akum_qclampu,
//       akum_stik: item.akum_stik,
//       akum_stkb: item.akum_stkb,
//       akum_sontexsoom: item.akum_sontexsoom,
//       akum_kirim: item.akum_kirim
//     }));

//     res.json({ status: "success", data: filteredData });
//   } catch (err) {
//     res.status(500).json({ status: "error", message: err.message });
//   }
// };

// Ganti fungsi getLainLainData yang lama dengan ini:
const getLainLainData = async (req, res) => {
  try {
    // 1. Ambil pDate dari query string (sama seperti getSummaryLine)
    const pDate = req.query.pDate || new Date().toISOString().split('T')[0];

    // 2. Ambil pool koneksi mssql yang asli dari poolPromise
    const pool = await poolPromise;
    
    // 3. Jalankan request ke SQL Server
    const result = await pool.request()
      .input('pDate', sql.Date, pDate)
      .query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_LainLain_20260516] @pDate;`);
    
    // 4. Kembalikan data dalam bentuk JSON response ke frontend
    res.json({ 
      status: "success", 
      data: result.recordset 
    });

  } catch (err) {
    console.error("Error fetching LainLain data:", err);
    res.status(500).json({ 
      status: "error", 
      message: err.message 
    });
  }
};

// const getSummaryLine = async (req, res) => {
//   try {
//     // Ambil parameter pDate dari query string, default ke hari ini
//     const pDate = req.query.pDate || new Date().toISOString().split('T')[0];
//     const pool = await poolPromise;

//     // 1. Eksekusi keempat SP secara paralel untuk efisiensi performa
//     const [resUtama, resAkum, resTerima, resOrder, resLinking, resKirim, resSontex] = await Promise.all([
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_total_report_finishing_20260511] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_20260511] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_Terima_20260516] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_OrderQTY_20260516] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_Linking_20260516] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_Kirim_20260516] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_SONTEX_20260516] @pDate;`),
//     ]);

//     const dataUtama = resUtama.recordset;
//     const dataAkum = resAkum.recordset;
//     const dataTerima = resTerima.recordset;
//     const dataOrder = resOrder.recordset;
//     const dataLinking = resLinking.recordset;
//     const dataKirim = resKirim.recordset;
//     const dataSontex = resSontex.recordset;

//     // 2. Buat Map/Dictionary untuk data pendukung supaya proses pencarian (lookup) O(1)
//     const terimaMap = new Map();
//     dataTerima.forEach(item => {
//       const key = `${item.xPOPrefix}_${item.xMarkPrefix}`;
//       terimaMap.set(key, item);
//     });

//     const AkumMap = new Map();
//     dataAkum.forEach(item => {
//       const key = `${item.xPOPrefix}_${item.xMarkPrefix}`;
//       AkumMap.set(key, item);
//     });

//     const orderMap = new Map();
//     dataOrder.forEach(item => {
//       const key = `${item.xPOPrefix}_${item.xMarkPrefix}`;
//       orderMap.set(key, item);
//     });

//     const linkingMap = new Map();
//     dataLinking.forEach(item => {
//       const key = `${item.xPOPrefix}_${item.xMarkPrefix}`;
//       linkingMap.set(key, item);
//     });

//     const kirimMap = new Map();
//     dataKirim.forEach(item => {
//       const key = `${item.xPOPrefix}_${item.xMarkPrefix}`;
//       kirimMap.set(key, item);
//     });

//     const sontexMap = new Map();
//     dataSontex.forEach(item => {
//       const key = `${item.xPOPrefix}_${item.xMarkPrefix}`;
//       sontexMap.set(key, item);
//     });

//     // 3. Gabungkan (Merge) data tambahan ke dalam Array data Utama
//     const filteredData = dataUtama.map(item => {
//       const key = `${item.xPOPrefix}_${item.xMarkPrefix}`;
      
//       // Ambil data pendukung berdasarkan key jika ada
//       const matchAkum = AkumMap.get(key);
//       const matchTerima = terimaMap.get(key);
//       const matchOrder = orderMap.get(key);
//       const matchLinking = linkingMap.get(key);
//       const matchKirim = kirimMap.get(key);
//       const matchSontex = sontexMap.get(key);

//       return {
//         xPOPrefix: item.xPOPrefix,
//         xMarkPrefix: item.xMarkPrefix,
//         xMark: item.xMark,
//         xDateTime: item.xDateTime,
//         pl: item.pl,
        
//         // pls diambil dari SP Linking, jika tidak ada baru pakai dari SP Utama (atau default ke 0)
//         //pl: matchLinking ? matchLinking.pl : 0, 

//         // Data Tambahan dari SP Terima
//         total_terima: matchTerima ? matchTerima.total_terima : 0,
//         akum_terima: matchTerima ? matchTerima.akum_terima : 0,

//         // Data Tambahan dari SP Order QTY
//         order_qty: matchOrder ? matchOrder.order_qty : 0,

//         // Data yang sekarang diambil dari SP Linking (Sesuai Request)
//         total_linkingP: matchLinking ? matchLinking.total_linkingP : 0,
//         //total_linkingP: item.total_linkingP,
//         akum_linkingP: matchLinking ? matchLinking.akum_linkingP : 0,

//         // Sisa Data Asli dari SP Utama
//         total_lo: item.total_lo,
//         total_steam: item.total_steam,
//         total_soom: item.total_soom,
//         total_sewing: item.total_sewing,
//         total_sulam: item.total_sulam,
//         total_cbs: item.total_cbs,
//         total_cbshgs: item.total_cbshgs,
//         total_qclampu: item.total_qclampu,
//         //pecahan qc lampu
//         total_qclampubs: item.total_qclampubs,
//         total_qclampulb: item.total_qclampulb,
//         ///
//         total_stik: item.total_stik,
//         total_stkb: item.total_stkb,
//         total_sontexsoom: item.total_sontexsoom,
//         total_kirim: item.total_kirim,
//         total_lokea1: item.total_lokea1,
// 	      total_sontekkea1: item.total_sontekkea1,
// 	      total_linkingkea1: item.total_linkingkea1,
// 	      total_lampukea1: item.total_lampukea1,
// 	      total_sulamkea1: item.total_sulamkea1,
//         //total_kirim:  matchKirim ? matchKirim.total_kirim : 0,

//         akum_lo: matchAkum ? matchAkum.akum_lo : 0,
//         akum_steam: matchAkum ? matchAkum.akum_steam : 0,
//         akum_soom: matchAkum ? matchAkum.akum_soom : 0,
//         akum_sewing: matchAkum ? matchAkum.akum_sewing : 0,
//         akum_sulam: matchAkum ? matchAkum.akum_sulam : 0,
//         akum_cbs: matchAkum ? matchAkum.akum_cbs : 0,
//         akum_cbshgs: matchAkum ? matchAkum.akum_cbshgs : 0,
//         akum_qclampu: matchAkum ? matchAkum.akum_qclampu : 0,
//         // pecahan qc lampu untuk index
//         akum_qclampubs: matchAkum ? matchAkum.akum_qclampubs : 0,
//         akum_qclampulb: matchAkum ? matchAkum.akum_qclampulb : 0,
//         //
//         akum_stik: matchSontex ? matchSontex.akum_stik : 0,
//         akum_stkb: matchSontex ? matchSontex.akum_stkb : 0,
//         akum_sontexsoom: matchSontex ? matchSontex.akum_sontexsoom : 0,

//         // akum_lo: item.akum_lo,
//         // akum_steam: item.akum_steam,
//         // akum_soom: item.akum_soom,
//         // akum_sewing: item.akum_sewing,
//         // akum_sulam: item.akum_sulam,
//         // akum_cbs: item.akum_cbs,
//         // akum_cbshgs: item.akum_cbshgs,
//         // akum_qclampu: item.akum_qclampu,
//         // akum_stik: item.akum_stik,
//         // akum_stkb: item.akum_stkb,
//         // akum_sontexsoom: item.akum_sontexsoom,
//         //akum_kirim: item.akum_kirim

//         akum_kirim: matchKirim ? matchKirim.akum_kirim : 0,
//         akum_lokea1: matchKirim ? matchKirim.akum_lokea1 : 0,
// 	      akum_sontekkea1: matchKirim ? matchKirim.akum_sontekkea1 : 0,
// 	      akum_linkingkea1: matchKirim ? matchKirim.akum_linkingkea1 : 0,
// 	      akum_lampukea1: matchKirim ? matchKirim.akum_lampukea1 : 0,
// 	      akum_sulamkea1: matchKirim ? matchKirim.akum_sulamkea1 : 0,
//       };
//     });

//     // 4. Kembalikan response sukses beserta data yang sudah utuh ter-merge
//     res.json({ status: "success", data: filteredData });

//   } catch (err) {
//     res.status(500).json({ status: "error", message: err.message });
//   }
// };

// const getSummaryLine = async (req, res) => {
//   try {
//     // Ambil parameter pDate dari query string, default ke hari ini
//     const pDate = req.query.pDate || new Date().toISOString().split('T')[0];

//     const pool = await poolPromise;

//     // 1. Eksekusi ketiga SP secara paralel untuk efisiensi performa
//     const [resUtama, resTerima, resOrder, resLinking] = await Promise.all([
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_20260511] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_Terima_20260516] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_OrderQTY_20260516] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_Linking_20260516] @pDate;`),
//     ]);

//     const dataUtama = resUtama.recordset;
//     const dataTerima = resTerima.recordset;
//     const dataOrder = resOrder.recordset;
//     const dataLinking = resLinking.recordset;

//     // 2. Buat Map/Dictionary untuk data Terima dan Order supaya proses pencarian (lookup) O(1) alias super cepat
//     const terimaMap = new Map();
//     dataTerima.forEach(item => {
//       // Gunakan kombinasi xPOPrefix dan xMarkPrefix sebagai unique key string
//       const key = `${item.xPOPrefix}_${item.xMarkPrefix}`;
//       terimaMap.set(key, item);
//     });

//     const orderMap = new Map();
//     dataOrder.forEach(item => {
//       const key = `${item.xPOPrefix}_${item.xMarkPrefix}`;
//       orderMap.set(key, item);
//     });

//     const linkingMap = new Map();
//     dataLinking.forEach(item => {
//       const key = `${item.xPOPrefix}_${item.xMarkPrefix}`;
//       linkingMap.set(key, item);
//     });

//     // 3. Gabungkan (Merge) data Terima dan Order ke dalam Array data Utama
//     const filteredData = dataUtama.map(item => {
//       const key = `${item.xPOPrefix}_${item.xMarkPrefix}`;
      
//       // Ambil data pendukung berdasarkan key jika ada, kalau tidak ada default ke 0
//       const matchTerima = terimaMap.get(key);
//       const matchOrder = orderMap.get(key);
//       const matchLinking = linkingMap.get(key);

//       return {
//         xPOPrefix: item.xPOPrefix,
//         xMarkPrefix: item.xMarkPrefix,
//         xMark: item.xMark,
//         pls: item.pls, 
//         xDateTime: item.xDateTime,
//         // Data Tambahan dari SP Terima
//         total_terima: matchTerima ? matchTerima.total_terima : 0,
//         akum_terima: matchTerima ? matchTerima.akum_terima : 0,

//         // Data Tambahan dari SP Order QTY
//         order_qty: matchOrder ? matchOrder.order_qty : 0,

//         // Data Asli dari SP Utama
//         total_linking:  matchLinking ? matchLinking.total_linking,

//         //total_linking: item.total_linking,
//         //akum_linking: item.akum_linking,
//         total_lo: item.total_lo,
//         total_steam: item.total_steam,
//         total_soom: item.total_soom,
//         total_sewing: item.total_sewing,
//         total_sulam: item.total_sulam,
//         total_cbs: item.total_cbs,
//         total_cbshgs: item.total_cbshgs,
//         total_qclampu: item.total_qclampu,
//         total_stik: item.total_stik,
//         total_stkb: item.total_stkb,
//         total_sontexsoom: item.total_sontexsoom,
//         total_kirim: item.total_kirim,
//         akum_lo: item.akum_lo,
//         akum_steam: item.akum_steam,
//         akum_soom: item.akum_soom,
//         akum_sewing: item.akum_sewing,
//         akum_sulam: item.akum_sulam,
//         akum_cbs: item.akum_cbs,
//         akum_cbshgs: item.akum_cbshgs,
//         akum_qclampu: item.akum_qclampu,
//         akum_stik: item.akum_stik,
//         akum_stkb: item.akum_stkb,
//         akum_sontexsoom: item.akum_sontexsoom,
//         akum_kirim: item.akum_kirim
//       };
//     });

//     // 4. Kembalikan response sukses beserta data yang sudah utuh ter-merge
//     res.json({ status: "success", data: filteredData });

//   } catch (err) {
//     res.status(500).json({ status: "error", message: err.message });
//   }
// };

// const getSummaryLine = async (req, res) => {
//   try {
//     const pDate = req.query.pDate || new Date().toISOString().split('T')[0];
//     const pool = await poolPromise;

//     // 1. Eksekusi SP utama dan query pelengkap
//     const [resUtama, resAkum, resTerima, resOrder, resLinking, resKirim, resSontex, resPelengkapGedung, resTurunFinishing, resLinkingPPTP] = await Promise.all([
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_total_report_finishing_20260511] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_20260511] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_Terima_20260516] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_OrderQTY_20260516] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_Linking_20260516] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_Kirim_20260516] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_SONTEX_20260516] @pDate;`),
//       // Cukup ambil xMark, kategoridept, dan qty saja karena gedung diabaikan
//       pool.request().query(`SELECT xMark, kategoridept, qty FROM pelengkappoakumperdept`),
//       pool.request().input('pDate', sql.Date, pDate).query(`SELECT xMark, dept, SUM(qty) AS total_cbsandlo FROM pelengkappoturunfinishing WHERE CAST(xDateTime AS DATE) <= @pDate and dept = 'CBS' GROUP BY xMark, dept `),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_LinkingTPDANPP_20260516] @pDate`)
//     ]);

//     const dataUtama = resUtama.recordset;
//     const dataAkum = resAkum.recordset;
//     const dataTerima = resTerima.recordset;
//     const dataOrder = resOrder.recordset;
//     const dataLinking = resLinking.recordset;
//     const dataKirim = resKirim.recordset;
//     const dataSontex = resSontex.recordset;
//     const dataPelengkap = resPelengkapGedung.recordset;
//     const dataLinkingPPTP = resLinkingPPTP.recordset;

//     const dataTurunFinishing = resTurunFinishing.recordset;

//     const turunFinishingMap = new Map();

// dataTurunFinishing.forEach(item => {
//   if (item.xMark && item.dept) {
//     const key =
//       `${String(item.xMark).trim()}_${String(item.dept).trim().toUpperCase()}`;

//     turunFinishingMap.set(
//       key,
//       (turunFinishingMap.get(key) || 0) +
//       (Number(item.total_cbsandlo) || 0)
//     );
//   }
// });

//     // 2. Buat Map untuk lookup cepat O(1)
//     const terimaMap = new Map();
//     dataTerima.forEach(item => terimaMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

//     const AkumMap = new Map();
//     dataAkum.forEach(item => AkumMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

//     const orderMap = new Map();
//     dataOrder.forEach(item => orderMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

//     const linkingMap = new Map();
//     dataLinking.forEach(item => linkingMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

//     const kirimMap = new Map();
//     dataKirim.forEach(item => kirimMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

//     const sontexMap = new Map();
//     dataSontex.forEach(item => sontexMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

//     const LinkingPPMap =  new Map();
//     dataLinkingPPTP.forEach(item => LinkingPPMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

//     // --- PERBAIKAN DI SINI (HANYA BERDASARKAN xMark + KategoriDept) ---
//     const pelengkapQtyMap = new Map();
//     dataPelengkap.forEach(item => {
//       if (item.xMark && item.kategoridept) {
//         const styleKey = String(item.xMark).trim();
//         const deptKey = String(item.kategoridept).trim().toUpperCase(); // Di-uppercase agar seragam
        
//         // Key hanya kombinasi xMark dan departemen saja
//         const key = `${styleKey}_${deptKey}`;
//         pelengkapQtyMap.set(key, (pelengkapQtyMap.get(key) || 0) + (Number(item.qty) || 0));
//       }
//     });

//     // 3. Gabungkan (Merge) data
//     const filteredData = dataUtama.map(item => {
//       const key = `${item.xPOPrefix}_${item.xMarkPrefix}`;
//       const styleKey = String(item.xMark).trim();
      
//       const matchAkum = AkumMap.get(key);
//       const matchTerima = terimaMap.get(key);
//       const matchOrder = orderMap.get(key);
//       const matchLinking = linkingMap.get(key);
//       const matchKirim = kirimMap.get(key);
//       const matchSontex = sontexMap.get(key);
//       const matchLinkingPPTP = LinkingPPMap.get(key);

//       // Helper function untuk mengambil qty pelengkap murni berdasarkan xMark + deptName
//       const getPelengkapQty = (deptName) => {
//         const pelengkapKey = `${styleKey}_${deptName.toUpperCase()}`;
//         return pelengkapQtyMap.get(pelengkapKey) || 0;
//       };

//       const getTurunQty = (deptName) => {
//   const turunKey = `${styleKey}_${deptName.toUpperCase()}`;
//   return turunFinishingMap.get(turunKey) || 0;
// };

//       // Base nilai awal bawaan Store Procedure masing-masing
//       const baseAkumTerima   = matchTerima ? (matchTerima.akum_terima || 0) : 0;
//       const baseAkumLinking  = matchLinking ? (matchLinking.akum_linkingP || 0) : 0;
//       const baseAkumLo       = matchAkum ? (matchAkum.akum_lo || 0) : 0;
//       const baseAkumSteam    = matchAkum ? (matchAkum.akum_steam || 0) : 0;
//       const baseAkumCbs      = matchAkum ? (matchAkum.akum_cbs || 0) : 0;
//       const baseAkumCbshgs   = matchAkum ? (matchAkum.akum_cbshgs || 0) : 0;
//       const baseAkumStik     = matchSontex ? (matchSontex.akum_stik || 0) : 0;
//       const baseAkumSontex   = matchSontex ? (matchSontex.akum_sontexsoom || 0) : 0;
//       const baseAkumStkb     = matchSontex ? (matchSontex.akum_stkb || 0) : 0;
//       const baseAkumSewing   = matchAkum ? (matchAkum.akum_sewing || 0) : 0;
//       const baseAkumSoom     = matchAkum ? (matchAkum.akum_soom || 0) : 0;
//       const baseAkumQcBs     = matchAkum ? (matchAkum.akum_qclampubs || 0) : 0;
//       const baseAkumQcLb     = matchAkum ? (matchAkum.akum_qclampulb || 0) : 0;
//       const baseAkumSulam    = matchAkum ? (matchAkum.akum_sulam || 0) : 0;
//       const baseAkumKirim    = matchKirim ? (matchKirim.akum_kirim || 0) : 0;

//       const akumStik = baseAkumStik + getPelengkapQty("STIK");
//       const akumSontexsoom = baseAkumSontex + getPelengkapQty("SONTEXSOOM");
//       const akumStkb = baseAkumStkb + getPelengkapQty("STKB");
//       const akumSoom = baseAkumSoom + getPelengkapQty("SOOM");

//       const akumQcBs = baseAkumQcBs + getPelengkapQty("QC BS");
//       const akumQcLb = baseAkumQcLb + getPelengkapQty("QC LB");
//       const akumSulam = baseAkumSulam + getPelengkapQty("SULAM");
//       const sisaSulam = akumSulam - (akumQcBs + akumQcLb);
//       const akumCbs = baseAkumCbs + getPelengkapQty("CBS");
//       const akumCbshgs = baseAkumCbshgs + getPelengkapQty("CBSHGS");
//       const untukCbs = getTurunQty("CBS");

//       // Sisa SOOM
//       const sisaSoom =
//       akumSoom > 0
//        ? akumSoom - (akumStik + akumStkb + akumSontexsoom)
//       : 0;

// // Sisa Lampu
// const sisaLampu =
//   sisaSoom !== 0
//     ? (akumQcBs + akumQcLb) -
//       (akumStik + akumStkb + akumSontexsoom + sisaSoom)
//     : (akumQcBs + akumQcLb) -
//       (akumStik + akumStkb + akumSontexsoom);

//       const akumSewing = baseAkumSewing + getPelengkapQty("SEWING");
//       // Sisa Sontex
// const sisaSontex =
//   (akumStik + akumSontexsoom) -
//   akumSewing -
//   akumStkb;

//   // Sisa Sewing
// const sisaSewing =
//   akumSewing -
//   (akumCbs + akumCbshgs) +
//   akumStkb;

//   const sisaCbs =
//   akumCbs -
//   (baseAkumLo + getPelengkapQty("LO")) -
//   untukCbs;

//       return {
//         xPOPrefix: item.xPOPrefix,
//         xMarkPrefix: item.xMarkPrefix,
//         xMark: item.xMark,
//         xDateTime: item.xDateTime,
//         pl: item.pl,
        
//         total_terima: matchTerima ? matchTerima.total_terima : 0,
//         order_qty: matchOrder ? matchOrder.order_qty : 0,
//         total_linkingP: matchLinking ? matchLinking.total_linkingP : 0,
//         total_linkingPP: matchLinkingPPTP ? matchLinkingPPTP.total_linkingPP : 0,
//         total_linkingPTP: matchLinkingPPTP ? matchLinkingPPTP.total_linkingPTP : 0,

//         total_lo: item.total_lo,
//         total_steam: item.total_steam,
//         total_soom: item.total_soom,
//         total_sewing: item.total_sewing,
//         total_sulam: item.total_sulam,
//         total_cbs: item.total_cbs,
//         total_cbshgs: item.total_cbshgs,
//         total_qclampu: item.total_qclampu,
//         total_qclampubs: item.total_qclampubs,
//         total_qclampulb: item.total_qclampulb,
//         total_stik: item.total_stik,
//         total_stkb: item.total_stkb,
//         total_sontexsoom: item.total_sontexsoom,
//         total_kirim: item.total_kirim,
        
//         total_lokea1: item.total_lokea1,
//         total_sontekkea1: item.total_sontekkea1,
//         total_linkingkea1: item.total_linkingkea1,
//         total_lampukea1: item.total_lampukea1,
//         total_sulamkea1: item.total_sulamkea1,

//         // --- PROSES AKUMULASI OTOMATIS BERDASARKAN DEPARTEMEN ---
//         akum_terima: baseAkumTerima + getPelengkapQty("TERIMA"),
//         akum_linkingP: baseAkumLinking + getPelengkapQty("LINKING"),
//         akum_lo: baseAkumLo + getPelengkapQty("LO"), 
//         akum_steam: baseAkumSteam + getPelengkapQty("STEAM"),
//         akum_cbs: baseAkumCbs + getPelengkapQty("CBS"),
//         akum_cbshgs: baseAkumCbshgs + getPelengkapQty("CBSHGS"),
//         akum_stik: baseAkumStik + getPelengkapQty("STIK"),
//         akum_sontexsoom: baseAkumSontex + getPelengkapQty("SONTEXSOOM"),
//         akum_stkb: baseAkumStkb + getPelengkapQty("STKB"),
//         akum_sewing: baseAkumSewing + getPelengkapQty("SEWING"),
//         akum_soom: baseAkumSoom + getPelengkapQty("SOOM"),
//         //akum_qclampubs: baseAkumQcBs + getPelengkapQty("QC BS"),
//         //akum_qclampulb: baseAkumQcLb + getPelengkapQty("QC LB"),
//         akum_qclampubs: akumQcBs,
//         akum_qclampulb: akumQcLb,
//         akum_sulam: akumSulam,
//         //akum_sulam: baseAkumSulam + getPelengkapQty("SULAM"),
//         akum_kirim: baseAkumKirim + getPelengkapQty("KIRIM"),

//         // Kolom akumulasi sisa bawaan database utama
//         akum_qclampu: matchAkum ? matchAkum.akum_qclampu : 0,
//         akum_lokea1: matchKirim ? matchKirim.akum_lokea1 : 0,
//         akum_sontekkea1: matchKirim ? matchKirim.akum_sontekkea1 : 0,
//         akum_linkingkea1: matchKirim ? matchKirim.akum_linkingkea1 : 0,
//         akum_lampukea1: matchKirim ? matchKirim.akum_lampukea1 : 0,
//         akum_sulamkea1: matchKirim ? matchKirim.akum_sulamkea1 : 0,

//         sisa_soom: akumSoom > 0 ? akumSoom - (akumStik + akumStkb + akumSontexsoom) : 0,
//         sisa_lampu: sisaLampu,
//         sisa_sulam: sisaSulam,
//         sisa_sontex: sisaSontex,
//         sisa_sewing: sisaSewing,
//         //cbs tabel inputan manual
//         sisa_cbs: sisaCbs,
//         untuk_cbs: untukCbs,
//       };
//     });

//     res.json({ status: "success", data: filteredData });
//   } catch (err) {
//     res.status(500).json({ status: "error", message: err.message });
//   }
// };

// const getSummaryLine = async (req, res) => {
//   try {
//     const pDate = req.query.pDate || new Date().toISOString().split('T')[0];
//     const pool = await poolPromise;

//     // 1. Eksekusi SP utama dan query pelengkap
//     const [resUtama, resAkum, resTerima, resOrder, resLinking, resKirim, resSontex, resPelengkapGedung, resTurunFinishing, resLinkingPPTP] = await Promise.all([
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_total_report_finishing_20260511] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_20260511] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_Terima_20260516] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_OrderQTY_20260516] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_Linking_20260516] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_Kirim_20260516] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_SONTEX_20260516] @pDate;`),
//       // Cukup ambil xMark, kategoridept, dan qty saja karena gedung diabaikan
//       pool.request().query(`SELECT xMark, kategoridept, qty FROM pelengkappoakumperdept`),
//       pool.request().input('pDate', sql.Date, pDate).query(`SELECT xMark, dept, SUM(qty) AS total_cbsandlo FROM pelengkappoturunfinishing WHERE CAST(xDateTime AS DATE) <= @pDate and dept = 'CBS' GROUP BY xMark, dept `),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_LinkingTPDANPP_20260516] @pDate`)
//     ]);

//     const dataUtama = resUtama.recordset;
//     const dataAkum = resAkum.recordset;
//     const dataTerima = resTerima.recordset;
//     const dataOrder = resOrder.recordset;
//     const dataLinking = resLinking.recordset;
//     const dataKirim = resKirim.recordset;
//     const dataSontex = resSontex.recordset;
//     const dataPelengkap = resPelengkapGedung.recordset;
//     const dataLinkingPPTP = resLinkingPPTP.recordset;
//     const dataTurunFinishing = resTurunFinishing.recordset;

//     const turunFinishingMap = new Map();
//     dataTurunFinishing.forEach(item => {
//       if (item.xMark && item.dept) {
//         const key = `${String(item.xMark).trim()}_${String(item.dept).trim().toUpperCase()}`;
//         turunFinishingMap.set(
//           key,
//           (turunFinishingMap.get(key) || 0) + (Number(item.total_cbsandlo) || 0)
//         );
//       }
//     });

//     // 2. Buat Map untuk lookup cepat O(1)
//     const terimaMap = new Map();
//     dataTerima.forEach(item => terimaMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

//     const AkumMap = new Map();
//     dataAkum.forEach(item => AkumMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

//     const orderMap = new Map();
//     dataOrder.forEach(item => orderMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

//     const linkingMap = new Map();
//     dataLinking.forEach(item => linkingMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

//     const kirimMap = new Map();
//     dataKirim.forEach(item => kirimMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

//     const sontexMap = new Map();
//     dataSontex.forEach(item => sontexMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

//     const LinkingPPMap = new Map();
//     dataLinkingPPTP.forEach(item => LinkingPPMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

//     // --- PERBAIKAN DI SINI (HANYA BERDASARKAN xMark + KategoriDept) ---
//     const pelengkapQtyMap = new Map();
//     dataPelengkap.forEach(item => {
//       if (item.xMark && item.kategoridept) {
//         const styleKey = String(item.xMark).trim();
//         const deptKey = String(item.kategoridept).trim().toUpperCase(); // Di-uppercase agar seragam
        
//         // Key hanya kombinasi xMark dan departemen saja
//         const key = `${styleKey}_${deptKey}`;
//         pelengkapQtyMap.set(key, (pelengkapQtyMap.get(key) || 0) + (Number(item.qty) || 0));
//       }
//     });

//     // 3. Gabungkan (Merge) data
//     const filteredData = dataUtama.map(item => {
//       const key = `${item.xPOPrefix}_${item.xMarkPrefix}`;
//       const styleKey = String(item.xMark).trim();
      
//       const matchAkum = AkumMap.get(key);
//       const matchTerima = terimaMap.get(key);
//       const matchOrder = orderMap.get(key);
//       const matchLinking = linkingMap.get(key);
//       const matchKirim = kirimMap.get(key);
//       const matchSontex = sontexMap.get(key);
//       const matchLinkingPPTP = LinkingPPMap.get(key);

//       // Helper function untuk mengambil qty pelengkap murni berdasarkan xMark + deptName
//       const getPelengkapQty = (deptName) => {
//         const pelengkapKey = `${styleKey}_${deptName.toUpperCase()}`;
//         return pelengkapQtyMap.get(pelengkapKey) || 0;
//       };

//       const getTurunQty = (deptName) => {
//         const turunKey = `${styleKey}_${deptName.toUpperCase()}`;
//         return turunFinishingMap.get(turunKey) || 0;
//       };

//       // Base nilai awal bawaan Store Procedure masing-masing
//       const baseAkumTerima   = matchTerima ? (matchTerima.akum_terima || 0) : 0;
//       const baseAkumLinking  = matchLinking ? (matchLinking.akum_linkingP || 0) : 0;
//       const baseAkumLo       = matchAkum ? (matchAkum.akum_lo || 0) : 0;
//       const baseAkumSteam    = matchAkum ? (matchAkum.akum_steam || 0) : 0;
//       const baseAkumCbs      = matchAkum ? (matchAkum.akum_cbs || 0) : 0;
//       const baseAkumCbshgs   = matchAkum ? (matchAkum.akum_cbshgs || 0) : 0;
//       const baseAkumStik     = matchSontex ? (matchSontex.akum_stik || 0) : 0;
//       const baseAkumSontex   = matchSontex ? (matchSontex.akum_sontexsoom || 0) : 0;
//       const baseAkumStkb     = matchSontex ? (matchSontex.akum_stkb || 0) : 0;
//       const baseAkumSewing   = matchAkum ? (matchAkum.akum_sewing || 0) : 0;
//       const baseAkumSoom     = matchAkum ? (matchAkum.akum_soom || 0) : 0;
//       const baseAkumQcBs     = matchAkum ? (matchAkum.akum_qclampubs || 0) : 0;
//       const baseAkumQcLb     = matchAkum ? (matchAkum.akum_qclampulb || 0) : 0;
//       const baseAkumSulam    = matchAkum ? (matchAkum.akum_sulam || 0) : 0;
//       const baseAkumKirim    = matchKirim ? (matchKirim.akum_kirim || 0) : 0;

//       // Nilai akumulasi + pelengkap
//       const akumStik = baseAkumStik + getPelengkapQty("STIK");
//       const akumSontexsoom = baseAkumSontex + getPelengkapQty("SONTEXSOOM");
//       const akumStkb = baseAkumStkb + getPelengkapQty("STKB");
//       const akumSoom = baseAkumSoom + getPelengkapQty("SOOM");

//       const akumQcBs = baseAkumQcBs + getPelengkapQty("QC BS");
//       const akumQcLb = baseAkumQcLb + getPelengkapQty("QC LB");
//       const akumSulam = baseAkumSulam + getPelengkapQty("SULAM");
//       const sisaSulam = akumSulam - (akumQcBs + akumQcLb);
//       const akumCbs = baseAkumCbs + getPelengkapQty("CBS");
//       const akumCbshgs = baseAkumCbshgs + getPelengkapQty("CBSHGS");
//       const untukCbs = getTurunQty("CBS");

//       // Sisa SOOM
//       const sisaSoom = akumSoom > 0 ? akumSoom - (akumStik + akumStkb + akumSontexsoom) : 0;

//       // Sisa Lampu
//       const sisaLampu = sisaSoom !== 0
//         ? (akumQcBs + akumQcLb) - (akumStik + akumStkb + akumSontexsoom + sisaSoom)
//         : (akumQcBs + akumQcLb) - (akumStik + akumStkb + akumSontexsoom);

//       const akumSewing = baseAkumSewing + getPelengkapQty("SEWING");
      
//       // Sisa Sontex
//       const sisaSontex = (akumStik + akumSontexsoom) - akumSewing - akumStkb;

//       // Sisa Sewing
//       const sisaSewing = akumSewing - (akumCbs + akumCbshgs) + akumStkb;

//       // Sisa CBS
//       const sisaCbs = akumCbs - (baseAkumLo + getPelengkapQty("LO")) - untukCbs;

//       // --- PERHITUNGAN BARU: SISA LO ---
//       const akumLo = baseAkumLo + getPelengkapQty("LO");
//       const akumLinkingP = baseAkumLinking + getPelengkapQty("LINKING"); // Ambil Akum Linking P
//       const totalLinkingPP = matchLinkingPPTP ? (matchLinkingPPTP.total_linkingPP || 0) : 0;
//       const totalLinkingPTP = matchLinkingPPTP ? (matchLinkingPPTP.total_linkingPTP || 0) : 0;
//       const akumLokea1 = matchKirim ? (matchKirim.akum_lokea1 || 0) : 0;
      
//       // Rumus baru yang disesuaikan agar pas dengan deskripsi logika kamu:
//       const sisaLo = akumLo - akumLinkingP + (totalLinkingPP + totalLinkingPTP) + akumLokea1;

//       return {
//         xPOPrefix: item.xPOPrefix,
//         xMarkPrefix: item.xMarkPrefix,
//         xMark: item.xMark,
//         xDateTime: item.xDateTime,
//         pl: item.pl,
        
//         total_terima: matchTerima ? matchTerima.total_terima : 0,
//         order_qty: matchOrder ? matchOrder.order_qty : 0,
//         total_linkingP: matchLinking ? matchLinking.total_linkingP : 0,
//         total_linkingPP: totalLinkingPP,
//         total_linkingPTP: totalLinkingPTP,

//         total_lo: item.total_lo,
//         total_steam: item.total_steam,
//         total_soom: item.total_soom,
//         total_sewing: item.total_sewing,
//         total_sulam: item.total_sulam,
//         total_cbs: item.total_cbs,
//         total_cbshgs: item.total_cbshgs,
//         total_qclampu: item.total_qclampu,
//         total_qclampubs: item.total_qclampubs,
//         total_qclampulb: item.total_qclampulb,
//         total_stik: item.total_stik,
//         total_stkb: item.total_stkb,
//         total_sontexsoom: item.total_sontexsoom,
//         total_kirim: item.total_kirim,
        
//         total_lokea1: item.total_lokea1,
//         total_sontekkea1: item.total_sontekkea1,
//         total_linkingkea1: item.total_linkingkea1,
//         total_lampukea1: item.total_lampukea1,
//         total_sulamkea1: item.total_sulamkea1,

//         // --- PROSES AKUMULASI OTOMATIS BERDASARKAN DEPARTEMEN ---
//         akum_terima: baseAkumTerima + getPelengkapQty("TERIMA"),
//         akum_linkingP: baseAkumLinking + getPelengkapQty("LINKING"),
//         akum_lo: akumLo, 
//         akum_steam: baseAkumSteam + getPelengkapQty("STEAM"),
//         akum_cbs: akumCbs,
//         akum_cbshgs: akumCbshgs,
//         akum_stik: akumStik,
//         akum_sontexsoom: akumSontexsoom,
//         akum_stkb: akumStkb,
//         akum_sewing: akumSewing,
//         akum_soom: akumSoom,
//         akum_qclampubs: akumQcBs,
//         akum_qclampulb: akumQcLb,
//         akum_sulam: akumSulam,
//         akum_kirim: baseAkumKirim + getPelengkapQty("KIRIM"),

//         // Kolom akumulasi sisa bawaan database utama
//         akum_qclampu: matchAkum ? matchAkum.akum_qclampu : 0,
//         akum_lokea1: akumLokea1,
//         akum_sontekkea1: matchKirim ? matchKirim.akum_sontekkea1 : 0,
//         akum_linkingkea1: matchKirim ? matchKirim.akum_linkingkea1 : 0,
//         akum_lampukea1: matchKirim ? matchKirim.akum_lampukea1 : 0,
//         akum_sulamkea1: matchKirim ? matchKirim.akum_sulamkea1 : 0,

//         sisa_soom: sisaSoom,
//         sisa_lampu: sisaLampu,
//         sisa_sulam: sisaSulam,
//         sisa_sontex: sisaSontex,
//         sisa_sewing: sisaSewing,
//         sisa_cbs: sisaCbs,
//         sisa_lo: sisaLo, // <-- Return Data Baru ke JSON API
//         untuk_cbs: untukCbs,
//       };
//     });

//     res.json({ status: "success", data: filteredData });
//   } catch (err) {
//     res.status(500).json({ status: "error", message: err.message });
//   }
// };

const getPrefixAndMarkData = async (pool) => {
  const query = `
    SELECT 
        LEFT(p.xPO, CHARINDEX('-', p.xPO + '-') - 1) AS xPOPrefix, 
        LEFT(et.xOKUser, CHARINDEX('-', et.xOKUser + '-') - 1) AS xMarkPrefix,
        MAX(
            CASE 
                WHEN NULLIF(LEFT(et.xOKUser, CHARINDEX('-', et.xOKUser + '-') - 1), '') IS NOT NULL 
                THEN LEFT(et.xOKUser, CHARINDEX('-', et.xOKUser + '-') - 1)
                ELSE LEFT(p.xPO, CHARINDEX('-', p.xPO + '-') - 1)
            END
        ) AS xMark
    FROM pt_prod AS p 
    INNER JOIN et_shipment AS et ON p.rShip_ID = et.sID
    WHERE p.sStatus = 6 AND p.xIsDone = 0 
    AND NOT (
      LEFT(p.xPO, CHARINDEX('-', p.xPO + '-') - 1) = '521252'
      AND RIGHT(p.xPO, 1) = 'B' )
    GROUP BY 
        LEFT(p.xPO, CHARINDEX('-', p.xPO + '-') - 1), 
        LEFT(et.xOKUser, CHARINDEX('-', et.xOKUser + '-') - 1);
  `;
  const result = await pool.request().query(query);
  return result.recordset;
};

// const getSummaryLine = async (req, res) => {
//   try {
//     const pDate = req.query.pDate || new Date().toISOString().split('T')[0];
//     const pool = await poolPromise;

//     // 1. Eksekusi Kueri Baru beserta SP utama dan query pelengkap secara paralel
//     const [
//       resUtama, 
//       resAkum, 
//       resTerima, 
//       resOrder, 
//       resLinking, 
//       resKirim, 
//       resSontex, 
//       resPelengkapGedung, 
//       resTurunFinishing, 
//       resLinkingPPTP,
//       dataMasterPrefix // <-- Panggilan fungsi baru kita masukkan di sini
//     ] = await Promise.all([
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_total_report_finishing_20260511] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_20260511] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_Terima_20260516] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_OrderQTY_20260516] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_Linking_20260516] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_Kirim_20260516] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_SONTEX_20260516] @pDate;`),
//       pool.request().query(`SELECT xMark, kategoridept, qty FROM pelengkappoakumperdept`),
//       pool.request().input('pDate', sql.Date, pDate).query(`SELECT xMark, dept, SUM(qty) AS total_cbsandlo FROM pelengkappoturunfinishing WHERE CAST(xDateTime AS DATE) <= @pDate and dept = 'CBS' GROUP BY xMark, dept `),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_LinkingTPDANPP_20260516] @pDate`),
//       getPrefixAndMarkData(pool) // <-- Menjalankan fungsi helper kueri xMark
//     ]);

//     const dataUtama = resUtama.recordset;
//     const dataAkum = resAkum.recordset;
//     const dataTerima = resTerima.recordset;
//     const dataOrder = resOrder.recordset;
//     const dataLinking = resLinking.recordset;
//     const dataKirim = resKirim.recordset;
//     const dataSontex = resSontex.recordset;
//     const dataPelengkap = resPelengkapGedung.recordset;
//     const dataLinkingPPTP = resLinkingPPTP.recordset;
//     const dataTurunFinishing = resTurunFinishing.recordset;

//     // 2. Buat Map untuk lookup cepat O(1)
    
//     // Simpan dataUtama (SP Total Report) ke dalam Map agar bisa dicari berdasarkan Prefix
//     const utamaMap = new Map();
//     dataUtama.forEach(item => utamaMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

//     const terimaMap = new Map();
//     dataTerima.forEach(item => terimaMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

//     const AkumMap = new Map();
//     dataAkum.forEach(item => AkumMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

//     const orderMap = new Map();
//     dataOrder.forEach(item => orderMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

//     const linkingMap = new Map();
//     dataLinking.forEach(item => linkingMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

//     const kirimMap = new Map();
//     dataKirim.forEach(item => kirimMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

//     const sontexMap = new Map();
//     dataSontex.forEach(item => sontexMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

//     const LinkingPPMap = new Map();
//     dataLinkingPPTP.forEach(item => LinkingPPMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

//     const turunFinishingMap = new Map();
//     dataTurunFinishing.forEach(item => {
//       if (item.xMark && item.dept) {
//         const key = `${String(item.xMark).trim()}_${String(item.dept).trim().toUpperCase()}`;
//         turunFinishingMap.set(
//           key,
//           (turunFinishingMap.get(key) || 0) + (Number(item.total_cbsandlo) || 0)
//         );
//       }
//     });

//     const pelengkapQtyMap = new Map();
//     dataPelengkap.forEach(item => {
//       if (item.xMark && item.kategoridept) {
//         const styleKey = String(item.xMark).trim();
//         const deptKey = String(item.kategoridept).trim().toUpperCase();
//         const key = `${styleKey}_${deptKey}`;
//         pelengkapQtyMap.set(key, (pelengkapQtyMap.get(key) || 0) + (Number(item.qty) || 0));
//       }
//     });

//     // 3. Gabungkan (Merge) data berpatokan pada dataMasterPrefix kueri baru Anda
//     const filteredData = dataMasterPrefix.map(masterItem => {
//       const key = `${masterItem.xPOPrefix}_${masterItem.xMarkPrefix}`;
//       const styleKey = String(masterItem.xMark).trim();
      
//       // Ambil kecocokan data dari masing-masing hasil query/SP
//       const matchUtama = utamaMap.get(key); // Sekarang data utama dicocokkan ke sini
//       const matchAkum = AkumMap.get(key);
//       const matchTerima = terimaMap.get(key);
//       const matchOrder = orderMap.get(key);
//       const matchLinking = linkingMap.get(key);
//       const matchKirim = kirimMap.get(key);
//       const matchSontex = sontexMap.get(key);
//       const matchLinkingPPTP = LinkingPPMap.get(key);

//       // Helper function untuk mengambil qty pelengkap murni berdasarkan xMark + deptName
//       const getPelengkapQty = (deptName) => {
//         const pelengkapKey = `${styleKey}_${deptName.toUpperCase()}`;
//         return pelengkapQtyMap.get(pelengkapKey) || 0;
//       };

//       // Helper function untuk mengambil qty turun finishing
//       const getTurunQty = (deptName) => {
//         const turunKey = `${styleKey}_${deptName.toUpperCase()}`;
//         return turunFinishingMap.get(turunKey) || 0;
//       };

//       // Base nilai awal bawaan Store Procedure masing-masing
//       const baseAkumTerima   = matchTerima ? (matchTerima.akum_terima || 0) : 0;
//       const baseAkumLinking  = matchLinking ? (matchLinking.akum_linkingP || 0) : 0;
//       const baseAkumLo       = matchAkum ? (matchAkum.akum_lo || 0) : 0;
//       const baseAkumSteam    = matchAkum ? (matchAkum.akum_steam || 0) : 0;
//       const baseAkumCbs      = matchAkum ? (matchAkum.akum_cbs || 0) : 0;
//       const baseAkumCbshgs   = matchAkum ? (matchAkum.akum_cbshgs || 0) : 0;
//       const baseAkumStik     = matchSontex ? (matchSontex.akum_stik || 0) : 0;
//       const baseAkumSontex   = matchSontex ? (matchSontex.akum_sontexsoom || 0) : 0;
//       const baseAkumStkb     = matchSontex ? (matchSontex.akum_stkb || 0) : 0;
//       const baseAkumSewing   = matchAkum ? (matchAkum.akum_sewing || 0) : 0;
//       const baseAkumSoom     = matchAkum ? (matchAkum.akum_soom || 0) : 0;
//       const baseAkumQcBs     = matchAkum ? (matchAkum.akum_qclampubs || 0) : 0;
//       const baseAkumQcLb     = matchAkum ? (matchAkum.akum_qclampulb || 0) : 0;
//       const baseAkumSulam    = matchAkum ? (matchAkum.akum_sulam || 0) : 0;
//       const baseAkumSulamlb  = matchAkum ? (matchAkum.akum_sulamlb || 0) : 0;
//       const baseAkumKirim    = matchKirim ? (matchKirim.akum_kirim || 0) : 0;

//       // Ambil nilai akumulasi kea1 dari database kirim
//       const akumLokea1       = matchKirim ? (matchKirim.akum_lokea1 || 0) : 0;
//       const akum_sontekkea1  = matchKirim ? (matchKirim.akum_sontekkea1 || 0) : 0;

//       // Nilai akumulasi + pelengkap
//       const akumTerima = baseAkumTerima + getPelengkapQty("TERIMA");
//       const akumKirim = baseAkumKirim + getPelengkapQty("KIRIM");
//       const akumStik = baseAkumStik + getPelengkapQty("STIK");
//       const akumSontexsoom = baseAkumSontex + getPelengkapQty("SONTEXSOOM");
//       const akumStkb = baseAkumStkb + getPelengkapQty("STKB");
//       const akumSoom = baseAkumSoom + getPelengkapQty("SOOM");

//       const akumQcBs = baseAkumQcBs + getPelengkapQty("QC BS");
//       const akumQcLb = baseAkumQcLb + getPelengkapQty("QC LB");
//       const akumSulam = baseAkumSulam + getPelengkapQty("SULAM");
//       const sisaSulam = akumSulam - (akumQcBs);
//       const akumCbs = baseAkumCbs + getPelengkapQty("CBS");
//       const akumCbshgs = baseAkumCbshgs + getPelengkapQty("CBSHGS");
//       const untukCbs = getTurunQty("CBS");
//       const akumLo = baseAkumLo + getPelengkapQty("LO");
//       const akumLinkingP = baseAkumLinking + getPelengkapQty("LINKING"); 
//       const akumSewing = baseAkumSewing + getPelengkapQty("SEWING");

//       // Sisa SOOM
//       const sisaSoom = akumSoom > 0 ? akumSoom - (akumStik + akumStkb) : 0;

//       // Sisa Lampu
//       // const sisaLampu = sisaSoom !== 0
//       //   ? (akumQcBs + akumQcLb) - (akumStik + akumStkb + akumSontexsoom)
//       //   : (akumQcBs + akumQcLb) - (akumStik + akumStkb + akumSontexsoom);
      
//       const sisaLampu = (akumQcBs + akumQcLb) - (akumStik + akumStkb + akumSontexsoom );

//       // Sisa Sontex
//       const sisaSontex = (akumStik + akumSontexsoom ) - akumSewing  + akum_sontekkea1;

//       // Sisa Sewing
//       const sisaSewing = akumSewing - (akumCbs + akumCbshgs) + akumStkb;

//       // --- PERHITUNGAN SISA LO ---
//       const baseLinkingPP = matchLinkingPPTP ? (matchLinkingPPTP.total_linkingPP || 0) : 0;
//       const baseLinkingPTP = matchLinkingPPTP ? (matchLinkingPPTP.total_linkingPTP || 0) : 0;

//       const totalLinkingPP = baseLinkingPP + getPelengkapQty("LP");
//       const totalLinkingPTP = baseLinkingPTP + getPelengkapQty("TP");

//       const sisaCbs = akumLo === 0
//       ? (akumCbs + akumCbshgs - akumLinkingP)
//       : (akumCbs + akumCbshgs - akumLo - totalLinkingPP - totalLinkingPTP);

//       const sisaLo = akumLo === 0 
//         ? 0 
//         : akumLo - akumLinkingP + (totalLinkingPP + totalLinkingPTP) + akumLokea1;

//       // --- PERHITUNGAN REKUES BARU (SISA LINKING DAN SISA KIRIM) ---
//       const sisaLinking = akumLinkingP - akumTerima;
//       const sisaKirim = akumKirim - akumTerima;

//       // Ambil base total_terima awal
//       const baseTotalTerima = matchTerima ? (matchTerima.total_terima || 0) : 0;

//       return {
//         // Data Prefix murni dari masterItem kueri baru Anda
//         xPOPrefix: masterItem.xPOPrefix,
//         xMarkPrefix: masterItem.xMarkPrefix,
//         xMark: masterItem.xMark,
        
//         // Data dari SP Utama jika ditemukan kecocokannya
//         xDateTime: matchUtama ? matchUtama.xDateTime : null,
//         pl: matchUtama ? matchUtama.pl : null,

//         // Menambahkan total_terima dari SP dengan qty pelengkap berdepartemen "TERIMA"
//         //total_terima: baseTotalTerima + getPelengkapQty("TERIMA"),
//         total_terima: matchUtama ? matchUtama.total_terima : 0 ,

//         order_qty: matchOrder ? matchOrder.order_qty : 0,
//         total_linkingP: matchUtama ? matchUtama.total_linkingP : 0,
//         total_linkingPP: totalLinkingPP,
//         total_linkingPTP: totalLinkingPTP,

//         // Properti langsung dibaca Vue Mass Auto-Fill mode
//         total_lp: getPelengkapQty("LP"),
//         total_tp: getPelengkapQty("TP"),

//         total_lo: matchUtama ? matchUtama.total_lo : 0,
//         total_steam: matchUtama ? matchUtama.total_steam : 0,
//         total_soom: matchUtama ? matchUtama.total_soom : 0,
//         total_sewing: matchUtama ? matchUtama.total_sewing : 0,
//         total_sulam: matchUtama ? matchUtama.total_sulam : 0,
//         total_sulamlb: matchUtama ? matchUtama.total_sulamlb : 0,
//         total_cbs: matchUtama ? matchUtama.total_cbs : 0,
//         total_cbshgs: matchUtama ? matchUtama.total_cbshgs : 0,
//         total_qclampu: matchUtama ? matchUtama.total_qclampu : 0,
//         total_qclampubs: matchUtama ? matchUtama.total_qclampubs : 0,
//         total_qclampulb: matchUtama ? matchUtama.total_qclampulb : 0,
//         total_stik: matchUtama ? matchUtama.total_stik : 0,
//         total_stkb: matchUtama ? matchUtama.total_stkb : 0,
//         total_sontexsoom: matchUtama ? matchUtama.total_sontexsoom : 0,
//         total_kirim: matchUtama ? matchUtama.total_kirim : 0,

//         total_lokea1: matchUtama ? matchUtama.total_lokea1 : 0,
//         total_sontekkea1: matchUtama ? matchUtama.total_sontekkea1 : 0,
//         total_linkingkea1: matchUtama ? matchUtama.total_linkingkea1 : 0,
//         total_lampukea1: matchUtama ? matchUtama.total_lampukea1 : 0,
//         total_sulamkea1: matchUtama ? matchUtama.total_sulamkea1 : 0,

//         // --- PROSES AKUMULASI OTOMATIS BERDASARKAN DEPARTEMEN ---
//         akum_terima: akumTerima,
//         akum_linkingP: akumLinkingP,
//         akum_lo: akumLo, 
//         akum_steam: baseAkumSteam + getPelengkapQty("STEAM"),
//         akum_cbs: akumCbs,
//         akum_cbshgs: akumCbshgs,
//         akum_stik: akumStik,
//         akum_sontexsoom: akumSontexsoom,
//         akum_stkb: akumStkb,
//         akum_sewing: akumSewing,
//         akum_soom: akumSoom,
//         akum_qclampubs: akumQcBs,
//         akum_qclampulb: akumQcLb,
//         akum_sulam: akumSulam,
//         akum_sulamlb: baseAkumSulamlb,
//         akum_kirim: akumKirim,

//         // Menyimpan nilai akumulasi LP & TP tersendiri
//         akum_lp: getPelengkapQty("LP"),
//         akum_tp: getPelengkapQty("TP"),

//         // Kolom sisa akumulasi
//         akum_qclampu: matchAkum ? matchAkum.akum_qclampu : 0,
//         akum_lokea1: akumLokea1,
//         akum_sontekkea1: akum_sontekkea1,
//         akum_linkingkea1: matchKirim ? matchKirim.akum_linkingkea1 : 0,
//         akum_lampukea1: matchKirim ? matchKirim.akum_lampukea1 : 0,
//         akum_sulamkea1: matchKirim ? matchKirim.akum_sulamkea1 : 0,

//         sisa_soom: sisaSoom,
//         sisa_lampu: sisaLampu,
//         sisa_sulam: sisaSulam,
//         sisa_sontex: sisaSontex,
//         sisa_sewing: sisaSewing,
//         sisa_cbs: sisaCbs,
//         sisa_lo: sisaLo, 
//         untuk_cbs: untukCbs,
//         sisa_linking: sisaLinking,
//         sisa_kirim: sisaKirim
//       };
//     });

//     res.json({ status: "success", data: filteredData });
//   } catch (err) {
//     res.status(500).json({ status: "error", message: err.message });
//   }
// };

// const getSummaryLine = async (req, res) => {
//   try {
//     const pDate = req.query.pDate || new Date().toISOString().split('T')[0];
//     const pool = await poolPromise;

//     // 1. Eksekusi SP utama dan query pelengkap
//     const [resUtama, resAkum, resTerima, resOrder, resLinking, resKirim, resSontex, resPelengkapGedung, resTurunFinishing, resLinkingPPTP] = await Promise.all([
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_total_report_finishing_20260511] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_20260511] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_Terima_20260516] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_OrderQTY_20260516] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_Linking_20260516] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_Kirim_20260516] @pDate;`),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_SONTEX_20260516] @pDate;`),
//       // Cukup ambil xMark, kategoridept, dan qty saja karena gedung diabaikan
//       pool.request().query(`SELECT xMark, kategoridept, qty FROM pelengkappoakumperdept`),
//       pool.request().input('pDate', sql.Date, pDate).query(`SELECT xMark, dept, SUM(qty) AS total_cbsandlo FROM pelengkappoturunfinishing WHERE CAST(xDateTime AS DATE) <= @pDate and dept = 'CBS' GROUP BY xMark, dept `),
//       pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_LinkingTPDANPP_20260516] @pDate`)
//     ]);

//     const dataUtama = resUtama.recordset;
//     const dataAkum = resAkum.recordset;
//     const dataTerima = resTerima.recordset;
//     const dataOrder = resOrder.recordset;
//     const dataLinking = resLinking.recordset;
//     const dataKirim = resKirim.recordset;
//     const dataSontex = resSontex.recordset;
//     const dataPelengkap = resPelengkapGedung.recordset;
//     const dataLinkingPPTP = resLinkingPPTP.recordset;
//     const dataTurunFinishing = resTurunFinishing.recordset;

//     const turunFinishingMap = new Map();
//     dataTurunFinishing.forEach(item => {
//       if (item.xMark && item.dept) {
//         const key = `${String(item.xMark).trim()}_${String(item.dept).trim().toUpperCase()}`;
//         turunFinishingMap.set(
//           key,
//           (turunFinishingMap.get(key) || 0) + (Number(item.total_cbsandlo) || 0)
//         );
//       }
//     });

//     // 2. Buat Map untuk lookup cepat O(1)
//     const terimaMap = new Map();
//     dataTerima.forEach(item => terimaMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

//     const AkumMap = new Map();
//     dataAkum.forEach(item => AkumMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

//     const orderMap = new Map();
//     dataOrder.forEach(item => orderMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

//     const linkingMap = new Map();
//     dataLinking.forEach(item => linkingMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

//     const kirimMap = new Map();
//     dataKirim.forEach(item => kirimMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

//     const sontexMap = new Map();
//     dataSontex.forEach(item => sontexMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

//     const LinkingPPMap = new Map();
//     dataLinkingPPTP.forEach(item => LinkingPPMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

//     // --- PERBAIKAN DI SINI (HANYA BERDASARKAN xMark + KategoriDept) ---
//     const pelengkapQtyMap = new Map();
//     dataPelengkap.forEach(item => {
//       if (item.xMark && item.kategoridept) {
//         const styleKey = String(item.xMark).trim();
//         const deptKey = String(item.kategoridept).trim().toUpperCase(); // Di-uppercase agar seragam
        
//         // Key hanya kombinasi xMark dan departemen saja
//         const key = `${styleKey}_${deptKey}`;
//         pelengkapQtyMap.set(key, (pelengkapQtyMap.get(key) || 0) + (Number(item.qty) || 0));
//       }
//     });

//     // 3. Gabungkan (Merge) data
//     const filteredData = dataUtama.map(item => {
//       const key = `${item.xPOPrefix}_${item.xMarkPrefix}`;
//       const styleKey = String(item.xMark).trim();
      
//       const matchAkum = AkumMap.get(key);
//       const matchTerima = terimaMap.get(key);
//       const matchOrder = orderMap.get(key);
//       const matchLinking = linkingMap.get(key);
//       const matchKirim = kirimMap.get(key);
//       const matchSontex = sontexMap.get(key);
//       const matchLinkingPPTP = LinkingPPMap.get(key);

//       // Helper function untuk mengambil qty pelengkap murni berdasarkan xMark + deptName
//       const getPelengkapQty = (deptName) => {
//         const pelengkapKey = `${styleKey}_${deptName.toUpperCase()}`;
//         return pelengkapQtyMap.get(pelengkapKey) || 0;
//       };

//       // Helper function untuk mengambil qty turun finishing
//       const getTurunQty = (deptName) => {
//         const turunKey = `${styleKey}_${deptName.toUpperCase()}`;
//         return turunFinishingMap.get(turunKey) || 0;
//       };

//       // Base nilai awal bawaan Store Procedure masing-masing
//       const baseAkumTerima   = matchTerima ? (matchTerima.akum_terima || 0) : 0;
//       const baseAkumLinking  = matchLinking ? (matchLinking.akum_linkingP || 0) : 0;
//       const baseAkumLo       = matchAkum ? (matchAkum.akum_lo || 0) : 0;
//       const baseAkumSteam    = matchAkum ? (matchAkum.akum_steam || 0) : 0;
//       const baseAkumCbs      = matchAkum ? (matchAkum.akum_cbs || 0) : 0;
//       const baseAkumCbshgs   = matchAkum ? (matchAkum.akum_cbshgs || 0) : 0;
//       const baseAkumStik     = matchSontex ? (matchSontex.akum_stik || 0) : 0;
//       const baseAkumSontex   = matchSontex ? (matchSontex.akum_sontexsoom || 0) : 0;
//       const baseAkumStkb     = matchSontex ? (matchSontex.akum_stkb || 0) : 0;
//       const baseAkumSewing   = matchAkum ? (matchAkum.akum_sewing || 0) : 0;
//       const baseAkumSoom     = matchAkum ? (matchAkum.akum_soom || 0) : 0;
//       const baseAkumQcBs     = matchAkum ? (matchAkum.akum_qclampubs || 0) : 0;
//       const baseAkumQcLb     = matchAkum ? (matchAkum.akum_qclampulb || 0) : 0;
//       const baseAkumSulam    = matchAkum ? (matchAkum.akum_sulam || 0) : 0;
//       const baseAkumSulamlb  = matchAkum ? (matchAkum.akum_sulamlb || 0) : 0;
//       const baseAkumKirim    = matchKirim ? (matchKirim.akum_kirim || 0) : 0;

//       // Ambil nilai akumulasi kea1 dari database kirim
//       const akumLokea1       = matchKirim ? (matchKirim.akum_lokea1 || 0) : 0;
//       const akum_sontekkea1  = matchKirim ? (matchKirim.akum_sontekkea1 || 0) : 0;

//       // Nilai akumulasi + pelengkap
//       const akumTerima = baseAkumTerima + getPelengkapQty("TERIMA");
//       const akumKirim = baseAkumKirim + getPelengkapQty("KIRIM");
//       const akumStik = baseAkumStik + getPelengkapQty("STIK");
//       const akumSontexsoom = baseAkumSontex + getPelengkapQty("SONTEXSOOM");
//       const akumStkb = baseAkumStkb + getPelengkapQty("STKB");
//       const akumSoom = baseAkumSoom + getPelengkapQty("SOOM");

//       const akumQcBs = baseAkumQcBs + getPelengkapQty("QC BS");
//       const akumQcLb = baseAkumQcLb + getPelengkapQty("QC LB");
//       const akumSulam = baseAkumSulam + getPelengkapQty("SULAM");
//       const sisaSulam = akumSulam - (akumQcBs);
//       const akumCbs = baseAkumCbs + getPelengkapQty("CBS");
//       const akumCbshgs = baseAkumCbshgs + getPelengkapQty("CBSHGS");
//       const untukCbs = getTurunQty("CBS");
//       const akumLo = baseAkumLo + getPelengkapQty("LO");
//       const akumLinkingP = baseAkumLinking + getPelengkapQty("LINKING"); 
//       const akumSewing = baseAkumSewing + getPelengkapQty("SEWING");
//       //const untukCbs = baseAkumLinking + getPelengkapQty("LINKING");

//       // Sisa SOOM
//       const sisaSoom = akumSoom > 0 ? akumSoom - (akumStik + akumStkb - akumSontexsoom) : 0;

//       // Sisa Lampu
//       const sisaLampu = sisaSoom !== 0
//         ? (akumQcBs + akumQcLb) - (akumStik + akumStkb + akumSontexsoom + sisaSoom)
//         : (akumQcBs + akumQcLb) - (akumStik + akumStkb + akumSontexsoom);

//       // const akumSewing = baseAkumSewing + getPelengkapQty("SEWING");
      
//       // Sisa Sontex (RUMUS TERBARU: Ditambahkan dengan akum_sontekkea1)
//       const sisaSontex = (akumStik + akumSontexsoom + akumStkb) - akumSewing - akumStkb + akum_sontekkea1;
//       // const sisaSontex = akumSewing === 0
//       //   ? (akumStik + akumSontexsoom + akumStkb) - (akumCbs + akumCbshgs)
//       //   : (akumStik + akumSontexsoom + akumStkb) - akumSewing - akumStkb + akum_sontekkea1;

//       // Sisa Sewing
//       const sisaSewing = akumSewing - (akumCbs + akumCbshgs) + akumStkb;

//       // const sisaCbs = akumLo === 0
//       // ? (akumCbs + akumCbshgs - akumLinkingP)
//       // : (akumCbs + akumCbshgs - akumLo - untukCbs);

//       // Sisa CBS
//       //const sisaCbs = akumCbs + akumCbshgs - (baseAkumLo + getPelengkapQty("LO")) - untukCbs;

//       // --- PERHITUNGAN SISA LO ---
//       const baseLinkingPP = matchLinkingPPTP ? (matchLinkingPPTP.total_linkingPP || 0) : 0;
//       const baseLinkingPTP = matchLinkingPPTP ? (matchLinkingPPTP.total_linkingPTP || 0) : 0;

//       // --- INTEGRASI TAMBAHAN LP DAN TP PADA TOTAL LINKING ---
//       const totalLinkingPP = baseLinkingPP + getPelengkapQty("LP");
//       const totalLinkingPTP = baseLinkingPTP + getPelengkapQty("TP");

//       const sisaCbs = akumLo === 0
//       ? (akumCbs + akumCbshgs - akumLinkingP)
//       : (akumCbs + akumCbshgs - akumLo - untukCbs - totalLinkingPP - totalLinkingPTP);

//       //const sisaLo = akumLo - akumLinkingP + (totalLinkingPP + totalLinkingPTP) + akumLokea1;
//       const sisaLo = akumLo === 0 
//         ? 0 
//         : akumLo - akumLinkingP + (totalLinkingPP + totalLinkingPTP) + akumLokea1;

//       // --- PERHITUNGAN REKUES BARU (SISA LINKING DAN SISA KIRIM) ---
//       const sisaLinking = akumLinkingP - akumTerima;
//       const sisaKirim = akumKirim - akumTerima;

//       // Ambil base total_terima awal
//       const baseTotalTerima = matchTerima ? (matchTerima.total_terima || 0) : 0;

//       return {
//         xPOPrefix: item.xPOPrefix,
//         xMarkPrefix: item.xMarkPrefix,
//         xMark: item.xMark,
//         xDateTime: item.xDateTime,
//         pl: item.pl,

//         // Menambahkan total_terima dari SP dengan qty pelengkap berdepartemen "TERIMA"
//         total_terima: baseTotalTerima + getPelengkapQty("TERIMA"),

//         order_qty: matchOrder ? matchOrder.order_qty : 0,
//         total_linkingP: matchLinking ? matchLinking.total_linkingP : 0,
//         total_linkingPP: totalLinkingPP,
//         total_linkingPTP: totalLinkingPTP,

//         // Properti langsung dibaca Vue Mass Auto-Fill mode
//         total_lp: getPelengkapQty("LP"),
//         total_tp: getPelengkapQty("TP"),

//         total_lo: item.total_lo,
//         total_steam: item.total_steam,
//         total_soom: item.total_soom,
//         total_sewing: item.total_sewing,
//         total_sulam: item.total_sulam,
//         total_sulamlb: item.total_sulamlb,
//         total_cbs: item.total_cbs,
//         total_cbshgs: item.total_cbshgs,
//         total_qclampu: item.total_qclampu,
//         total_qclampubs: item.total_qclampubs,
//         total_qclampulb: item.total_qclampulb,
//         total_stik: item.total_stik,
//         total_stkb: item.total_stkb,
//         total_sontexsoom: item.total_sontexsoom,
//         total_kirim: item.total_kirim,

//         total_lokea1: item.total_lokea1,
//         total_sontekkea1: item.total_sontekkea1,
//         total_linkingkea1: item.total_linkingkea1,
//         total_lampukea1: item.total_lampukea1,
//         total_sulamkea1: item.total_sulamkea1,

//         // --- PROSES AKUMULASI OTOMATIS BERDASARKAN DEPARTEMEN ---
//         akum_terima: akumTerima,
//         akum_linkingP: akumLinkingP,
//         akum_lo: akumLo, 
//         akum_steam: baseAkumSteam + getPelengkapQty("STEAM"),
//         akum_cbs: akumCbs,
//         akum_cbshgs: akumCbshgs,
//         akum_stik: akumStik,
//         akum_sontexsoom: akumSontexsoom,
//         akum_stkb: akumStkb,
//         akum_sewing: akumSewing,
//         akum_soom: akumSoom,
//         akum_qclampubs: akumQcBs,
//         akum_qclampulb: akumQcLb,
//         akum_sulam: akumSulam,
//         akum_sulamlb: baseAkumSulamlb,
//         akum_kirim: akumKirim,

//         // Menyimpan nilai akumulasi LP & TP tersendiri
//         akum_lp: getPelengkapQty("LP"),
//         akum_tp: getPelengkapQty("TP"),

//         // Kolom akumulasi sisa bawaan database utama
//         akum_qclampu: matchAkum ? matchAkum.akum_qclampu : 0,
//         akum_lokea1: akumLokea1,
//         akum_sontekkea1: akum_sontekkea1,
//         akum_linkingkea1: matchKirim ? matchKirim.akum_linkingkea1 : 0,
//         akum_lampukea1: matchKirim ? matchKirim.akum_lampukea1 : 0,
//         akum_sulamkea1: matchKirim ? matchKirim.akum_sulamkea1 : 0,

//         sisa_soom: sisaSoom,
//         sisa_lampu: sisaLampu,
//         sisa_sulam: sisaSulam,
//         sisa_sontex: sisaSontex,
//         sisa_sewing: sisaSewing,
//         sisa_cbs: sisaCbs,
//         sisa_lo: sisaLo, 
//         untuk_cbs: untukCbs,
//         sisa_linking: sisaLinking,
//         sisa_kirim: sisaKirim
//       };
//     });

//     res.json({ status: "success", data: filteredData });
//   } catch (err) {
//     res.status(500).json({ status: "error", message: err.message });
//   }
// };


const getSummaryLine = async (req, res) => {
  try {
    const pDate = req.query.pDate || new Date().toISOString().split('T')[0];
    const pool = await poolPromise;

    // 1. Eksekusi Kueri Baru beserta SP utama dan query pelengkap secara paralel
    const [
      resUtama, 
      resAkum, 
      resPodate,
      resTerima, 
      resOrder, 
      resLinking, 
      resKirim, 
      resSontex, 
      resPelengkapGedung, // <-- Sekarang query ini dikunci menggunakan @pDate
      resTurunFinishing, 
      resLinkingPPTP,
      dataMasterPrefix 
    ] = await Promise.all([
      pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_total_report_finishing_20260511] @pDate;`),
      pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_20260511] @pDate;`),
      pool.request().input('pBeginDate', sql.Date, pDate).input('pEndDate', sql.Date, pDate)
       .query(`EXEC [dbo].[tls_target_report_finishing_podate_20260511] @pBeginDate = @pBeginDate, @pEndDate = @pEndDate;`),

      pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_Terima_20260516] @pDate;`),
      pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_OrderQTY_20260516] @pDate;`),
      pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_Linking_20260516] @pDate;`),
      pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_Kirim_20260516] @pDate;`),
      pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_SONTEX_20260516] @pDate;`),
      
      // PERBAIKAN: Menambahkan filter tanggal agar data pelengkap tidak melompat (Asumsi nama kolom: xDateTime)
      pool.request().input('pDate', sql.Date, pDate).query(`SELECT xMark, kategoridept, qty FROM pelengkappoakumperdept WHERE CAST(xDateTime AS DATE) <= @pDate`),
      
      pool.request().input('pDate', sql.Date, pDate).query(`SELECT xMark, dept, SUM(qty) AS total_cbsandlo FROM pelengkappoturunfinishing WHERE CAST(xDateTime AS DATE) <= @pDate and dept = 'CBS' GROUP BY xMark, dept `),
      pool.request().input('pDate', sql.Date, pDate).query(`EXEC [dbo].[tls_target_report_finishing_pelengkap_LinkingTPDANPP_20260516] @pDate`),
      getPrefixAndMarkData(pool) 
    ]);

    const dataUtama = resUtama.recordset;
    const dataAkum = resAkum.recordset;
    const dataPodate = resPodate.recordset;
    const dataTerima = resTerima.recordset;
    const dataOrder = resOrder.recordset;
    const dataLinking = resLinking.recordset;
    const dataKirim = resKirim.recordset;
    const dataSontex = resSontex.recordset;
    const dataPelengkap = resPelengkapGedung.recordset;
    const dataLinkingPPTP = resLinkingPPTP.recordset;
    const dataTurunFinishing = resTurunFinishing.recordset;
    

    // 2. Buat Map untuk lookup cepat O(1)

    const podateMap = new Map();
    dataPodate.forEach(item => {
      if (item.xMark) {
        podateMap.set(String(item.xMark).trim(), item);
      }
    });
    
    // Simpan dataUtama (SP Total Report) ke dalam Map agar bisa dicari berdasarkan Prefix
    const utamaMap = new Map();
    dataUtama.forEach(item => utamaMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

    const terimaMap = new Map();
    dataTerima.forEach(item => terimaMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

    const AkumMap = new Map();
    dataAkum.forEach(item => AkumMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

    const orderMap = new Map();
    dataOrder.forEach(item => orderMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

    const linkingMap = new Map();
    dataLinking.forEach(item => linkingMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

    const kirimMap = new Map();
    dataKirim.forEach(item => kirimMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

    const sontexMap = new Map();
    dataSontex.forEach(item => sontexMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

    const LinkingPPMap = new Map();
    dataLinkingPPTP.forEach(item => LinkingPPMap.set(`${item.xPOPrefix}_${item.xMarkPrefix}`, item));

    

    const turunFinishingMap = new Map();
    dataTurunFinishing.forEach(item => {
      if (item.xMark && item.dept) {
        const key = `${String(item.xMark).trim()}_${String(item.dept).trim().toUpperCase()}`;
        turunFinishingMap.set(
          key,
          (turunFinishingMap.get(key) || 0) + (Number(item.total_cbsandlo) || 0)
        );
      }
    });

    const pelengkapQtyMap = new Map();
    dataPelengkap.forEach(item => {
      if (item.xMark && item.kategoridept) {
        const styleKey = String(item.xMark).trim();
        const deptKey = String(item.kategoridept).trim().toUpperCase();
        const key = `${styleKey}_${deptKey}`;
        pelengkapQtyMap.set(key, (pelengkapQtyMap.get(key) || 0) + (Number(item.qty) || 0));
      }
    });

    // 3. Gabungkan (Merge) data berpatokan pada dataMasterPrefix kueri baru Anda
    const filteredData = dataMasterPrefix.map(masterItem => {
      const key = `${masterItem.xPOPrefix}_${masterItem.xMarkPrefix}`;
      const styleKey = String(masterItem.xMark).trim();
      
      // Ambil kecocokan data dari masing-masing hasil query/SP
      const matchUtama = utamaMap.get(key); 
      const matchAkum = AkumMap.get(key);
      const matchTerima = terimaMap.get(key);
      const matchOrder = orderMap.get(key);
      const matchLinking = linkingMap.get(key);
      const matchKirim = kirimMap.get(key);
      const matchSontex = sontexMap.get(key);
      const matchLinkingPPTP = LinkingPPMap.get(key);

      const matchPodate = podateMap.get(styleKey);

      // Helper function untuk mengambil qty pelengkap murni berdasarkan xMark + deptName
      const getPelengkapQty = (deptName) => {
        const pelengkapKey = `${styleKey}_${deptName.toUpperCase()}`;
        return pelengkapQtyMap.get(pelengkapKey) || 0;
      };

      // Helper function untuk mengambil qty turun finishing
      const getTurunQty = (deptName) => {
        const turunKey = `${styleKey}_${deptName.toUpperCase()}`;
        return turunFinishingMap.get(turunKey) || 0;
      };

      // Base nilai awal bawaan Store Procedure masing-masing
      const baseAkumTerima   = matchTerima ? (matchTerima.akum_terima || 0) : 0;
      const baseAkumLinking  = matchLinking ? (matchLinking.akum_linkingP || 0) : 0;
      const baseAkumLkBody   = matchLinkingPPTP ? (matchLinkingPPTP.akum_lkbody || 0) : 0;
      const baseAkumLo       = matchAkum ? (matchAkum.akum_lo || 0) : 0;
      const baseAkumSteam    = matchAkum ? (matchAkum.akum_steam || 0) : 0;
      const baseAkumCbs      = matchAkum ? (matchAkum.akum_cbs || 0) : 0;
      const baseAkumCbshgs   = matchAkum ? (matchAkum.akum_cbshgs || 0) : 0;
      const baseAkumStik     = matchSontex ? (matchSontex.akum_stik || 0) : 0;
      const baseAkumSontex   = matchSontex ? (matchSontex.akum_sontexsoom || 0) : 0;
      const baseAkumStkb     = matchSontex ? (matchSontex.akum_stkb || 0) : 0;
      const baseAkumSewing   = matchAkum ? (matchAkum.akum_sewing || 0) : 0;
      const baseAkumSoom     = matchAkum ? (matchAkum.akum_soom || 0) : 0;
      const baseAkumQcBs     = matchAkum ? (matchAkum.akum_qclampubs || 0) : 0;
      const baseAkumQcLb     = matchAkum ? (matchAkum.akum_qclampulb || 0) : 0;
      const baseAkumSulam    = matchAkum ? (matchAkum.akum_sulam || 0) : 0;
      const baseAkumSulamlb  = matchAkum ? (matchAkum.akum_sulamlb || 0) : 0;
      const baseAkumKirim    = matchKirim ? (matchKirim.akum_kirim || 0) : 0;
      //const baseAkumSteam    = matchAkum ? (matchAkum.akum_steam || 0) : 0;

      // Ambil nilai akumulasi kea1 dari database kirim
      const akumLokea1       = matchKirim ? (matchKirim.akum_lokea1 || 0) : 0;
      const akum_sontekkea1  = matchKirim ? (matchKirim.akum_sontekkea1 || 0) : 0;
      const akumLinkingkea1 = matchKirim ? (matchKirim.akum_linkingkea1 || 0) : 0;
      const akumLampukea1  = matchKirim ? (matchKirim.akum_lampukea1 || 0) : 0;
      const akumSulamkea1  = matchKirim ? (matchKirim.akum_sulamkea1 || 0) : 0;
      const akumSulambelumsoomkea1  = matchKirim ? (matchKirim.akum_sulambelumsoomkea1 || 0) : 0;
      const akumSamplekea1  = matchKirim ? (matchKirim.akum_samplekea1 || 0) : 0;

      // Nilai akumulasi + pelengkap
      const akumTerima = baseAkumTerima + getPelengkapQty("TERIMA");
      const akumKirim = baseAkumKirim + getPelengkapQty("KIRIM");
      const akumStik = baseAkumStik + getPelengkapQty("STIK");
      const akumSontexsoom = baseAkumSontex + getPelengkapQty("SONTEXSOOM");
      const akumStkb = baseAkumStkb + getPelengkapQty("STKB");
      const akumSoom = baseAkumSoom + getPelengkapQty("SOOM");
      const akumSteam = baseAkumSteam + getPelengkapQty("STEAM");

      const akumQcBs = baseAkumQcBs + getPelengkapQty("QC BS");
      const akumQcLb = baseAkumQcLb + getPelengkapQty("QC LB");
      const akumSulam = baseAkumSulam + getPelengkapQty("SULAM");
      const sisaSulam = akumSulam - (akumQcBs);
      const akumCbs = baseAkumCbs + getPelengkapQty("CBS");
      const akumCbshgs = baseAkumCbshgs + getPelengkapQty("CBSHGS");
      const untukCbs = getTurunQty("CBS");
      const akumLo = baseAkumLo + getPelengkapQty("LO");
      const akumLinkingP = baseAkumLinking + getPelengkapQty("LINKING"); 
      const akumSewing = baseAkumSewing + getPelengkapQty("SEWING");

      // Sisa SOOM
      const sisaSoom = akumSoom > 0 ? akumSoom - (akumStik + akumStkb) + akumSulambelumsoomkea1 : 0;
      
      // Sisa Lampu
      //const sisaLampu = (akumQcBs + akumQcLb) - (akumStik + akumStkb + akumSontexsoom );
      const sisaLampu = akumSoom && akumSoom > 0 
        ? (akumQcBs + akumQcLb) - (akumSontexsoom) -  akumSoom - akumSulambelumsoomkea1
        : (akumQcBs + akumQcLb) - (akumStik + akumStkb + akumSontexsoom);

      // Sisa Sontex
      const sisaSontex = (akumStik + akumSontexsoom ) - akumSewing  + akum_sontekkea1;

      // Sisa Sewing
      const sisaSewing = akumSewing - (akumCbs + akumCbshgs) + akumStkb;

      // --- PERHITUNGAN SISA LO ---
      const baseLinkingPP = matchLinkingPPTP ? (matchLinkingPPTP.total_linkingPP || 0) : 0;
      const baseLinkingPTP = matchLinkingPPTP ? (matchLinkingPPTP.total_linkingPTP || 0) : 0;

      const totalLinkingPP = baseLinkingPP + getPelengkapQty("LP");
      const totalLinkingPTP = baseLinkingPTP + getPelengkapQty("TP");

      const sisaCbs =
        akumSteam === 0
        ? (
        akumLo === 0
          ? (akumCbs + akumCbshgs - akumLinkingP)
          : (akumCbs + akumCbshgs - akumLo - totalLinkingPP - totalLinkingPTP)
        ) 
       :  (akumCbs + akumCbshgs - akumSteam);

      // Sisa SOOM
      //const sisaSteam = akumSteam - akumLo;
      const sisaSteam = (akumSteam || 0) === 0
      ? 0
      : (akumLo || 0) === 0
      ? (akumSteam - akumLinkingP )
      : (akumSteam - akumLo - (totalLinkingPP + totalLinkingPTP + baseAkumLkBody));

      const sisaLo = akumLo === 0 
        ? 0 
        : akumLo - akumLinkingP + (baseAkumLkBody + totalLinkingPP + totalLinkingPTP) + akumLokea1;

      // --- PERHITUNGAN SISA LINKING DAN SISA KIRIM ---
      const sisaLinking = akumLinkingP - akumTerima;
      //const sisaKirim = akumKirim - akumLinkingP;
      const sisaKirim =
        ( akumLinkingkea1 + akumLokea1 + akum_sontekkea1 + akumLampukea1 + akumSulamkea1 + akumSulambelumsoomkea1 + akumSamplekea1  ) - akumLinkingP;

      return {
        // xPOPrefix: masterItem.xPOPrefix,
        // xMarkPrefix: masterItem.xMarkPrefix,
        xMark: masterItem.xMark,

        xTimes: matchPodate ? matchPodate.xTimes : null,
        xminDate: matchPodate ? matchPodate.xminDate : null,
        
        xDateTime: matchUtama ? matchUtama.xDateTime : null,
        pl: matchUtama ? matchUtama.pl : null,
        total_terima: matchUtama ? matchUtama.total_terima : 0 ,

        order_qty: matchOrder ? matchOrder.order_qty : 0,
        total_linkingP: matchUtama ? matchUtama.total_linkingP : 0,
        total_linkingPP: totalLinkingPP,
        total_linkingPTP: totalLinkingPTP,
        total_lkbody: matchUtama ? matchUtama.total_lkbody : 0,

        total_lp: getPelengkapQty("LP"),
        total_tp: getPelengkapQty("TP"),

        total_lo: matchUtama ? matchUtama.total_lo : 0,
        total_steam: matchUtama ? matchUtama.total_steam : 0,
        total_soom: matchUtama ? matchUtama.total_soom : 0,
        total_sewing: matchUtama ? matchUtama.total_sewing : 0,
        total_sulam: matchUtama ? matchUtama.total_sulam : 0,
        total_sulamlb: matchUtama ? matchUtama.total_sulamlb : 0,
        total_cbs: matchUtama ? matchUtama.total_cbs : 0,
        total_cbshgs: matchUtama ? matchUtama.total_cbshgs : 0,
        total_qclampu: matchUtama ? matchUtama.total_qclampu : 0,
        total_qclampubs: matchUtama ? matchUtama.total_qclampubs : 0,
        total_qclampulb: matchUtama ? matchUtama.total_qclampulb : 0,
        total_stik: matchUtama ? matchUtama.total_stik : 0,
        total_stkb: matchUtama ? matchUtama.total_stkb : 0,
        total_sontexsoom: matchUtama ? matchUtama.total_sontexsoom : 0,
        total_kirim: matchUtama ? matchUtama.total_kirim : 0,

        total_lokea1: matchUtama ? matchUtama.total_lokea1 : 0,
        total_sontekkea1: matchUtama ? matchUtama.total_sontekkea1 : 0,
        total_linkingkea1: matchUtama ? matchUtama.total_linkingkea1 : 0,
        total_lampukea1: matchUtama ? matchUtama.total_lampukea1 : 0,
        total_sulamkea1: matchUtama ? matchUtama.total_sulamkea1 : 0,
        total_sulambelumsoomkea1: matchUtama ? matchUtama.total_sulambelumsoomkea1 : 0,
        total_samplekea1: matchUtama ? matchUtama.total_samplekea1 : 0,

        // --- PROSES AKUMULASI OTOMATIS BERDASARKAN DEPARTEMEN ---
        akum_terima: akumTerima,
        akum_linkingP: akumLinkingP,
        akum_lkbody: baseAkumLkBody,
        akum_lo: akumLo, 
        //akum_steam: baseAkumSteam + getPelengkapQty("STEAM"),
        akum_steam: akumSteam,
        akum_cbs: akumCbs,
        akum_cbshgs: akumCbshgs,
        akum_stik: akumStik,
        akum_sontexsoom: akumSontexsoom,
        akum_stkb: akumStkb,
        akum_sewing: akumSewing,
        akum_soom: akumSoom,
        akum_qclampubs: akumQcBs,
        akum_qclampulb: akumQcLb,
        akum_sulam: akumSulam,
        akum_sulamlb: baseAkumSulamlb,
        akum_kirim: akumKirim,

        akum_lp: getPelengkapQty("LP"),
        akum_tp: getPelengkapQty("TP"),

        akum_qclampu: matchAkum ? matchAkum.akum_qclampu : 0,
        akum_lokea1: akumLokea1,
        akum_sontekkea1: akum_sontekkea1,
        akum_linkingkea1: matchKirim ? matchKirim.akum_linkingkea1 : 0,
        akum_lampukea1: matchKirim ? matchKirim.akum_lampukea1 : 0,
        akum_sulamkea1: matchKirim ? matchKirim.akum_sulamkea1 : 0,
        akum_sulambelumsoomkea1: matchKirim ? matchKirim.akum_sulambelumsoomkea1 : 0,
        akum_samplekea1: matchKirim ? matchKirim.akum_samplekea1 : 0,

        sisa_soom: sisaSoom,
        sisa_lampu: sisaLampu,
        sisa_sulam: sisaSulam,
        sisa_sontex: sisaSontex,
        sisa_sewing: sisaSewing,
        sisa_cbs: sisaCbs,
        sisa_lo: sisaLo, 
        untuk_cbs: untukCbs,
        sisa_linking: sisaLinking,
        sisa_kirim: sisaKirim,
        sisa_steam: sisaSteam,
      };
    });

    filteredData.sort((a, b) => {
      const markA = (a.xMark || '').toString().trim();
      const markB = (b.xMark || '').toString().trim();

      // Menggunakan localeCompare dengan opsi numeric: true 
      return markA.localeCompare(markB, undefined, { numeric: true, sensitivity: 'base' });
    });
    res.json({ status: "success", data: filteredData });
  } catch (err) {
    res.status(500).json({ status: "error", message: err.message });
  }
};

const getPelengkap = async (req, res) => {
  try {
    // Ambil pDate dari query params (seperti getSummaryLine)
    const pDate = req.query.pDate || new Date().toISOString().split('T')[0];

    const pool = await poolPromise;
    const result = await pool.request()
      .input("pDate", sql.Date, pDate)
      .query(`
        SELECT * FROM pelengkappofinishing 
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

const upsertPelengkap = async (req, res) => {
    const { xMark, gedung, kebutuhan, xDateTime, po, tgl_po } = req.body;

    try {
        const pool = await poolPromise;
        
        // Pastikan tgl_po tidak string kosong agar tidak error di SQL
        const validTglPo = tgl_po && tgl_po !== "" ? tgl_po : null;
        const validDateTime = xDateTime && xDateTime !== "" ? xDateTime : new Date();

        const request = pool.request();
        request.input("xMark", sql.VarChar, xMark);
        request.input("gedung", sql.VarChar, gedung);
        request.input("kebutuhan", sql.Int, parseInt(kebutuhan) || 0);
        request.input("xDateTime", sql.DateTime, validDateTime);
        request.input("po", sql.VarChar, po || "");
        request.input("tgl_po", sql.Date, validTglPo);

        // Gunakan MERGE (Upsert versi SQL Server) agar lebih ringkas dan efisien
        const query = `
            MERGE pelengkappofinishing AS target
            USING (SELECT @xMark AS xMark, CAST(@xDateTime AS DATE) AS tgl) AS source
            ON target.xMark = source.xMark AND CAST(target.xDateTime AS DATE) = source.tgl
            WHEN MATCHED THEN
                UPDATE SET gedung = @gedung, kebutuhan = @kebutuhan, po = @po, tgl_po = @tgl_po, xDateTime = @xDateTime
            WHEN NOT MATCHED THEN
                INSERT (xMark, gedung, kebutuhan, xDateTime, po, tgl_po)
                VALUES (@xMark, @gedung, @kebutuhan, @xDateTime, @po, @tgl_po);
        `;

        await request.query(query);
        res.json({ success: true, message: "Data berhasil di-upsert" });

    } catch (err) {
        console.error("SQL Error detail:", err.message); // Lihat di terminal VSCode/CMD Backend
        res.status(500).json({ success: false, message: err.message });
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
        DELETE FROM pelengkappofinishing 
        WHERE xMark = @xMark AND CAST(xDateTime AS DATE) = @pDate
      `);

    res.json({ success: true, message: "Data berhasil dihapus" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const upsertPelengkapMassal = async (req, res) => {
    // Ekspektasi body: { items: [ { xMark, gedung, kebutuhan, xDateTime, po, tgl_po }, ... ] }
    const { items } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ success: false, message: "Data items harus berupa array dan tidak boleh kosong" });
    }

    const pool = await poolPromise;
    // Membuat instance transaksi baru
    const transaction = new sql.Transaction(pool);

    try {
        // Mulai transaksi
        await transaction.begin();

        // Query MERGE yang sama dengan single upsert
        const query = `
            MERGE pelengkappofinishing AS target
            USING (SELECT @xMark AS xMark, CAST(@xDateTime AS DATE) AS tgl) AS source
            ON target.xMark = source.xMark AND CAST(target.xDateTime AS DATE) = source.tgl
            WHEN MATCHED THEN
                UPDATE SET gedung = @gedung, kebutuhan = @kebutuhan, po = @po, tgl_po = @tgl_po, xDateTime = @xDateTime
            WHEN NOT MATCHED THEN
                INSERT (xMark, gedung, kebutuhan, xDateTime, po, tgl_po)
                VALUES (@xMark, @gedung, @kebutuhan, @xDateTime, @po, @tgl_po);
        `;

        // Iterasi setiap item di dalam array
        for (const item of items) {
            const { xMark, gedung, kebutuhan, xDateTime, po, tgl_po } = item;

            const validTglPo = tgl_po && tgl_po !== "" ? tgl_po : null;
            const validDateTime = xDateTime && xDateTime !== "" ? xDateTime : new Date();

            // Penting: Request harus diikat ke objek 'transaction', bukan 'pool'
            const request = new sql.Request(transaction);
            
            request.input("xMark", sql.VarChar, xMark);
            request.input("gedung", sql.VarChar, gedung);
            request.input("kebutuhan", sql.Int, parseInt(kebutuhan) || 0);
            request.input("xDateTime", sql.DateTime, validDateTime);
            request.input("po", sql.VarChar, po || "");
            request.input("tgl_po", sql.Date, validTglPo);

            // Eksekusi query untuk item saat ini
            await request.query(query);
        }

        // Jika semua item sukses tanpa error, commit transaksi ke database
        await transaction.commit();
        res.json({ success: true, message: `${items.length} data berhasil di-upsert secara massal` });

    } catch (err) {
        // Jika ada salah satu item yang error, batalkan semua perubahan
        if (transaction.rowsAffected) { // Cek jika transaksi sempat berjalan
            await transaction.rollback();
        }
        console.error("SQL Bulk Error detail:", err.message);
        res.status(500).json({ success: false, message: "Gagal memproses data massal: " + err.message });
    }
};

const getGedungReferensi = async (req, res) => {
  try {
    const { pDate } = req.query;

    if (!pDate) {
      return res.status(400).json({
        success: false,
        message: "Parameter pDate (Tanggal) wajib diisi."
      });
    }

    // 1. Ambil instance koneksi database mssql pool
    const pool = await poolPromise;

    // 2. Gunakan penulisan parameter asli SQL Server (@pDate)
    const query = `
      SELECT 
        s.xPOPrefix, 
        s.xMarkPrefix, 
        COALESCE(NULLIF(s.xMarkPrefix, ''), s.xPOPrefix) AS xMark, 
        s.gedung
      FROM (
        SELECT 
          LEFT(p.xPO, CHARINDEX('-', p.xPO + '-') - 1) AS xPOPrefix, 
          MAX(LEFT(et.xOKUser, CHARINDEX('-', et.xOKUser + '-') - 1)) AS xMarkPrefix, 
          MAX(CASE
              WHEN e.xGroup LIKE '%Line %' AND PATINDEX('%Line [A-Z]%', e.xGroup) > 0
              THEN SUBSTRING(e.xGroup, PATINDEX('%Line [A-Z]%', e.xGroup) + 5, 1)
              ELSE NULL
          END) AS gedung
        FROM lt_sum_receive69(nolock) AS m
        INNER JOIN lt_sum_receive69_card(nolock) AS n ON m.sId=n.mId
        LEFT JOIN zt_dept(nolock) AS d ON m.rDept_ID=d.sId
        LEFT JOIN pt_prod(nolock) AS p ON m.rPO_ID=p.sId
        LEFT JOIN et_shipment AS et ON p.rShip_ID = et.sID
        LEFT JOIN et_style(nolock) AS s ON p.rStyle_ID = s.sId
        LEFT JOIN zt_empl(nolock) AS e ON n.rEmpl_ID=e.sId
        LEFT JOIN zt_redo(nolock) AS r ON n.rRedo_ID = r.sId
        LEFT JOIN zt_working(nolock) AS w ON n.rWork_ID=w.sId
        LEFT JOIN zt_machine(nolock) AS me ON n.rMach_ID = me.sId
        LEFT JOIN pt_card(nolock) AS c ON n.rCard_ID=c.xCard
        LEFT JOIN pt_cardK(nolock) AS k ON c.rCardK_ID=k.sId
        LEFT JOIN et_style_mcolor(nolock) AS mc ON k.rMColor_ID = mc.sId
        LEFT JOIN pt_prod_working(nolock) AS pw ON m.rPO_Id=pw.mId AND n.rWork_Id=pw.rWork_Id
        WHERE n.xDate = @pDate 
        GROUP BY LEFT(p.xPO, CHARINDEX('-', p.xPO + '-') - 1)
        HAVING MAX(CASE
                  WHEN e.xGroup LIKE '%Line %' AND PATINDEX('%Line [A-Z]%', e.xGroup) > 0
                  THEN SUBSTRING(e.xGroup, PATINDEX('%Line [A-Z]%', e.xGroup) + 5, 1)
                  ELSE NULL
             END) IS NOT NULL 
         AND MAX(CASE
                  WHEN e.xGroup LIKE '%Line %' AND PATINDEX('%Line [A-Z]%', e.xGroup) > 0
                  THEN SUBSTRING(e.xGroup, PATINDEX('%Line [A-Z]%', e.xGroup) + 5, 1)
                  ELSE NULL
             END) <> ''
      ) AS s
      GROUP BY 
        s.xPOPrefix, 
        s.xMarkPrefix,
        s.gedung;
    `;

    // 3. Eksekusi request dengan mem-binding input parameter secara aman
    const result = await pool.request()
      .input("pDate", sql.VarChar, pDate) // Bisa ganti sql.Date jika tipe data kolom xDate di DB adalah Date asli
      .query(query);

    return res.status(200).json({
      success: true,
      message: "Data gedung referensi berhasil ditarik.",
      data: result.recordset // Di driver 'mssql', hasil array datanya ada di properti .recordset
    });

  } catch (error) {
    console.error("Error getGedungReferensi:", error);
    return res.status(500).json({
      success: false,
      message: "Terjadi kesalahan internal server.",
      error: error.message
    });
  }
};

const getGedungHistoris = async (req, res) => {
  try {
    const { pDate } = req.query;

    if (!pDate) {
      return res.status(400).json({ success: false, message: "Parameter pDate wajib diisi." });
    }

    const pool = await poolPromise;

    // Nama tabel diseragamkan menjadi 'pelengkappofinishing'
    // Menggunakan CAST AS DATE agar pencarian hari ke belakang akurat melompati hari libur
    const query = `
      WITH Terakhir AS (
        SELECT MAX(CAST(xDateTime AS DATE)) AS TglTerakhir 
        FROM pelengkappofinishing
        WHERE CAST(xDateTime AS DATE) < @pDate
      )
      SELECT xMark, gedung, kebutuhan, po, tgl_po
      FROM pelengkappofinishing
      WHERE CAST(xDateTime AS DATE) = (SELECT TglTerakhir FROM Terakhir);
    `;

    const result = await pool.request()
      .input("pDate", sql.Date, pDate) // Menggunakan sql.Date agar sinkron dengan format YYYY-MM-DD
      .query(query);

    return res.status(200).json({
      success: true,
      message: "Data historis terakhir berhasil diambil.",
      data: result.recordset
    });
  } catch (error) {
    console.error("Error getGedungHistoris:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

////////////////// LO&CBS PELENGKAP////////////
//////////////////////////////////////////////
const getPelengkapTurun = async (req, res) => {
  try {
    // Tetap bisa filter pakai pDate jika ingin melihat data per tanggal tertentu
    const pDate = req.query.pDate || new Date().toISOString().split('T')[0];

    const pool = await poolPromise;
    const result = await pool.request()
      .input("pDate", sql.Date, pDate)
      .query(`
        SELECT id, xDateTime, xMark, dept, qty, gedung 
        FROM pelengkappoturunfinishing 
        WHERE CAST(xDateTime AS DATE) = @pDate
        ORDER BY id DESC
      `);
    
    res.json({
      success: true,
      data: result.recordset
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const getPelengkapTurunAkumulasi = async (req, res) => {
  try {
    // Tetap bisa filter pakai pDate jika ingin melihat data per tanggal tertentu
    const pDate = req.query.pDate || new Date().toISOString().split('T')[0];

    const pool = await poolPromise;
    const result = await pool.request()
      .input("pDate", sql.Date, pDate)
      .query(`
        SELECT id, xDateTime, xMark, dept, sum(qty) as total_cbsandlo, gedung 
        FROM pelengkappoturunfinishing 
        WHERE CAST(xDateTime AS DATE) <= @pDate
		    group by id, xDateTime, xMark, dept, gedung
      `);
    
    res.json({
      success: true,
      data: result.recordset
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const upsertPelengkapTurun = async (req, res) => {
    // Kita tangkap 'id' dari req.body untuk penentu Update atau Insert
    const { id, xMark, dept, qty, gedung, xDateTime } = req.body;

    try {
        const pool = await poolPromise;
        const validDateTime = xDateTime && xDateTime !== "" ? xDateTime : new Date();

        const request = pool.request();
        request.input("id", sql.Int, parseInt(id) || 0); // Jika tidak ada id, set 0
        request.input("xMark", sql.VarChar, xMark);
        request.input("dept", sql.VarChar, dept || null); // Aman dari error karena kolom DB sudah NULL
        request.input("qty", sql.Int, parseInt(qty) || 0);
        request.input("gedung", sql.VarChar, gedung || null);
        request.input("xDateTime", sql.DateTime, validDateTime);

        // Menggunakan MERGE berbasis 'id' ditambah klausa OUTPUT untuk mendapatkan ID terbaru
        const query = `
            MERGE pelengkappoturunfinishing AS target
            USING (SELECT @id AS id) AS source
            ON target.id = source.id
            WHEN MATCHED THEN
                UPDATE SET 
                    xMark = @xMark, 
                    dept = @dept, 
                    qty = @qty, 
                    gedung = @gedung, 
                    xDateTime = @xDateTime
            WHEN NOT MATCHED THEN
                INSERT (xDateTime, xMark, dept, qty, gedung)
                VALUES (@xDateTime, @xMark, @dept, @qty, @gedung)
            OUTPUT inserted.id; -- Mengambil ID hasil dari INSERT atau UPDATE
        `;

        const result = await request.query(query);
        
        // Ambil id yang baru di-generate/di-update, jika tidak ada pakai id lama dari req.body
        const savedId = result.recordset[0]?.id || parseInt(id) || null;

        res.json({ 
            success: true, 
            message: "Data berhasil disimpan (upsert)",
            data: {
                id: savedId
            }
        });

    } catch (err) {
        console.error("SQL Error detail:", err.message);
        res.status(500).json({ success: false, message: err.message });
    }
};

const deletePelengkapTurun = async (req, res) => {
  // Karena sudah pakai id, hapus data tinggal tangkap id-nya saja dari parameter URL
  // Contoh route: /api/pelengkap-turun/:id
  const { id } = req.params;

  try {
    const pool = await poolPromise;
    await pool.request()
      .input("id", sql.Int, id)
      .query(`
        DELETE FROM pelengkappoturunfinishing 
        WHERE id = @id
      `);

    res.json({ success: true, message: "Data berhasil dihapus" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const syncPelengkapRange = async (req, res) => {
  console.log("--- Menjalankan Auto-Sync Range SOOM (Dinamis & Jam Murni 00:00:00) ---");
  
  const pool = await poolPromise;

  try {
    let now = new Date();
    const targetEndStr = now.toISOString().split('T')[0]; // Batas akhir tetap hari ini

    // =========================================================================
    // PERBAIKAN 1: Cari Tanggal Valid Terakhir LANGSUNG dari Query Database (Anti-Mundur Manual)
    // =========================================================================
    const checkLastDateQuery = `
      SELECT TOP 1 CAST(xDateTime AS DATE) AS LastDate
      FROM pelengkappoturunfinishing
      WHERE dept IS NOT NULL AND dept <> ''
      ORDER BY xDateTime DESC
    `;
    const lastDateResult = await pool.request().query(checkLastDateQuery);

    if (lastDateResult.recordset.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Tidak ditemukan data acuan terakhir sama sekali di dalam database."
      });
    }

    // Ambil tanggal terakhir yang nyata dari database
    const lastValidDate = new Date(lastDateResult.recordset[0].LastDate);
    
    // Format menjadi string YYYY-MM-DD lokal demi keamanan timezone
    const sourceStr = `${lastValidDate.getFullYear()}-${String(lastValidDate.getMonth() + 1).padStart(2, '0')}-${String(lastValidDate.getDate()).padStart(2, '0')}`;

    // Ambil data dari master tanggal acuan tersebut
    const sourceRequest = pool.request();
    sourceRequest.input("sourceDate", sql.VarChar, sourceStr);
    const sourceResult = await sourceRequest.query(`
      SELECT xMark, dept, gedung 
      FROM pelengkappoturunfinishing 
      WHERE CAST(xDateTime AS DATE) = CAST(@sourceDate AS DATE)
        AND dept IS NOT NULL AND dept <> ''
    `);

    const sourceData = sourceResult.recordset;
    console.log(`[PROCESS] Data acuan otomatis ditemukan pada tanggal: ${sourceStr} (${sourceData.length} baris).`);

    // =========================================================================
    // 2. GENERATE DAFTAR TANGGAL TARGET YANG KOSONG
    // =========================================================================
    let targetDates = [];
    let runDate = new Date(lastValidDate);
    runDate.setDate(runDate.getDate() + 1); // Mulai dari H+1 setelah tanggal acuan terakhir

    while (runDate.toISOString().split('T')[0] <= targetEndStr) {
      targetDates.push(runDate.toISOString().split('T')[0]);
      runDate.setDate(runDate.getDate() + 1);
    }

    // Jika database sudah up-to-date sampai hari ini
    if (targetDates.length === 0) {
      return res.status(200).json({
        success: true,
        message: `Data target sudah paling baru. Acuan terakhir ada di tanggal ${sourceStr}.`
      });
    }

    console.log(`[PROCESS] Mengisi kekosongan tanggal untuk target:`, targetDates);

    // =========================================================================
    // 3. MULAI TRANSAKSI DB (Gunakan Isolasi Fungsi Terbuka & Jam Murni 00:00:00)
    // =========================================================================
    const transaction = new sql.Transaction(pool);
    await transaction.begin();

    try {
      for (const targetDate of targetDates) {
        for (const item of sourceData) {
          
          // Membungkus ke fungsi terisolasi agar parameter loop tidak tabrakan
          await (async (currentItem, currentTargetDate) => {
            const request = new sql.Request(transaction);
            
            request.input("xMark", sql.VarChar, currentItem.xMark);
            request.input("dept", sql.VarChar, currentItem.dept || null);
            request.input("gedung", sql.VarChar, currentItem.gedung || null);
            request.input("targetDate", sql.VarChar, currentTargetDate); // Kirim berupa string YYYY-MM-DD

            // PERBAIKAN 2: Jam dipaksa murni CAST AS DATETIME agar menghasilkan nilai 00:00:00.000
            const query = `
              MERGE pelengkappoturunfinishing WITH (HOLDLOCK) AS target
              USING (SELECT @xMark AS xMark, CAST(@targetDate AS DATETIME) AS xDate) AS source
              ON target.xMark = source.xMark AND target.xDateTime = source.xDate
              
              WHEN NOT MATCHED THEN
                  INSERT (xDateTime, xMark, dept, qty, gedung)
                  VALUES (
                    source.xDate, -- Menggunakan jam murni 00:00:00.000 dari hasil CAST
                    @xMark, 
                    @dept, 
                    0, 
                    @gedung
                  );
            `;
            
            await request.query(query);
          })(item, targetDate);

        }
      }

      await transaction.commit();

      res.json({ 
        success: true, 
        message: `Sinkronisasi Sukses! Berhasil menyalin data baru dari acuan terakhir tanggal ${sourceStr} menuju target kosong: ${targetDates.join(', ')}.` 
      });

    } catch (innerErr) {
      await transaction.rollback();
      throw innerErr;
    }

  } catch (err) {
    console.error("Sync Range Error:", err.message);
    res.status(500).json({ success: false, message: "Gagal memproses sinkronisasi: " + err.message });
  }
};

const upsertPelengkapTurunBulk = async (req, res) => {
    const { items } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ success: false, message: "Tidak ada data yang dikirim." });
    }

    try {
        const pool = await poolPromise;
        let skippedCount = 0;
        let successCount = 0;

        for (const item of items) {
    if (!item.gedung || item.gedung === "") {
        skippedCount++;
        continue; 
    }

    // Normalisasi Tanggal ke String YYYY-MM-DD
    const dateObj = item.xDateTime ? new Date(item.xDateTime) : new Date();
    const year = dateObj.getFullYear();
    const month = String(dateObj.getMonth() + 1).padStart(2, '0');
    const day = String(dateObj.getDate()).padStart(2, '0');
    const dateStringOnly = `${year}-${month}-${day}`; 

    // BUNGKUS PROSES QUERY KE DALAM FUNGSI TERISOLASI
    // Ini menjamin parameter tiap item TIDAK AKAN TERCAMPUR/TERTUKAR
    await (async (currentItem, currentTargetDate) => {
        const request = pool.request(); // Request baru yang benar-benar segar
        
        request.input("xMark", sql.VarChar, currentItem.xMark);
        request.input("dept", sql.VarChar, currentItem.dept || null);
        request.input("qty", sql.Int, parseInt(currentItem.qty) || 0);
        request.input("gedung", sql.VarChar, currentItem.gedung);
        request.input("xDateTime", sql.VarChar, currentTargetDate); 

        const query = `
            MERGE pelengkappoturunfinishing AS target
            USING (SELECT @xMark AS xMark, CAST(@xDateTime AS DATETIME) AS xDateTime) AS source
            ON target.xMark = source.xMark AND target.xDateTime = source.xDateTime
            WHEN MATCHED THEN
                UPDATE SET 
                    dept = @dept, 
                    qty = @qty, 
                    gedung = @gedung
            WHEN NOT MATCHED THEN
                INSERT (xDateTime, xMark, dept, qty, gedung)
                VALUES (source.xDateTime, @xMark, @dept, @qty, @gedung);
        `;

        await request.query(query);
        successCount++;
    })(item, dateStringOnly); // Masukkan data item saat ini ke dalam scope aman
}

        res.json({ success: true, message: `Berhasil diproses: ${successCount}` });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

// const upsertPelengkapTurunBulk = async (req, res) => {
//     const { items } = req.body; 

//     if (!items || !Array.isArray(items) || items.length === 0) {
//         return res.status(400).json({ success: false, message: "Data items kosong atau tidak valid." });
//     }

//     const pool = await poolPromise;
//     const transaction = new sql.Transaction(pool);

//     try {
//         await transaction.begin();

//         for (const item of items) {
//             const validDateTime = item.xDateTime && item.xDateTime !== "" ? item.xDateTime : new Date();
//             const request = new sql.Request(transaction);

//             // Kita parsing tanggalnya saja (YYYY-MM-DD) agar pencocokan MERGE akurat per hari
//             const targetDateStr = new Date(validDateTime).toISOString().split('T')[0];

//             request.input("id", sql.Int, parseInt(item.id) || 0);
//             request.input("xMark", sql.VarChar, item.xMark);
//             request.input("dept", sql.VarChar, item.dept);
//             request.input("qty", sql.Int, parseInt(item.qty) || 0);
//             request.input("gedung", sql.VarChar, item.gedung || null);
//             request.input("targetDate", sql.Date, targetDateStr);
//             request.input("xDateTime", sql.DateTime, validDateTime);

//             /**
//              * PERBAIKAN LOGIKA MERGE:
//              * Kita kunci berdasarkan Id ATAU (Kombinasi xMark + Dept + Tanggal yang sama)
//              */
//             const query = `
//                 MERGE pelengkappoturunfinishing WITH (HOLDLOCK) AS target
//                 USING (
//                     SELECT @id AS id, @xMark AS xMark, @dept AS dept, @targetDate AS xDate
//                 ) AS source
//                 ON target.id = source.id 
//                    OR (target.xMark = source.xMark 
//                        AND target.dept = source.dept 
//                        AND CAST(target.xDateTime AS DATE) = source.xDate)
                
//                 WHEN MATCHED THEN
//                     UPDATE SET 
//                         target.qty = @qty, 
//                         target.gedung = @gedung, 
//                         target.xDateTime = @xDateTime -- update timestamp jika diperlukan
                
//                 WHEN NOT MATCHED THEN
//                     INSERT (xDateTime, xMark, dept, qty, gedung)
//                     VALUES (@xDateTime, @xMark, @dept, @qty, @gedung);
//             `;

//             await request.query(query);
//         }

//         await transaction.commit();
//         res.json({ success: true, message: `Berhasil menyimpan ${items.length} data secara massal.` });

//     } catch (err) {
//         await transaction.rollback();
//         console.error("SQL Bulk Error detail:", err.message);
//         res.status(500).json({ success: false, message: "Gagal menyimpan massal: " + err.message });
//     }
// };



//////// PELENGKAP SOOM ////////////////////
////////////////////////////////////////////
const getPelengkapTurunSoom = async (req, res) => {
  try {
    // Tetap bisa filter pakai pDate jika ingin melihat data per tanggal tertentu
    const pDate = req.query.pDate || new Date().toISOString().split('T')[0];

    const pool = await poolPromise;
    const result = await pool.request()
      .input("pDate", sql.Date, pDate)
      .query(`
        SELECT id, xDateTime, xMark, dept, qty, gedung 
        FROM pelengkappoturunfinishinguntuksoom 
        WHERE CAST(xDateTime AS DATE) = @pDate
        ORDER BY id DESC
      `);
    
    res.json({
      success: true,
      data: result.recordset
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const getPelengkapTurunSoomAkumulasi = async (req, res) => {
  try {
    // Tetap bisa filter pakai pDate jika ingin melihat data per tanggal tertentu
    const pDate = req.query.pDate || new Date().toISOString().split('T')[0];

    const pool = await poolPromise;
    const result = await pool.request()
      .input("pDate", sql.Date, pDate)
      .query(`
        SELECT id, xDateTime, xMark, dept, sum(qty) as total_untuksoom, gedung 
        FROM pelengkappoturunfinishinguntuksoom 
        WHERE CAST(xDateTime AS DATE) <= @pDate
        group by id, xDateTime, xMark, dept, gedung
      `);
    
    res.json({
      success: true,
      data: result.recordset
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const upsertPelengkapTurunSoom = async (req, res) => {
    // Kita tangkap 'id' dari req.body untuk penentu Update atau Insert
    const { id, xMark, dept, qty, gedung, xDateTime } = req.body;

    try {
        const pool = await poolPromise;
        const validDateTime = xDateTime && xDateTime !== "" ? xDateTime : new Date();

        const request = pool.request();
        request.input("id", sql.Int, parseInt(id) || 0); // Jika tidak ada id, set 0
        request.input("xMark", sql.VarChar, xMark);
        request.input("dept", sql.VarChar, dept);
        request.input("qty", sql.Int, parseInt(qty) || 0);
        request.input("gedung", sql.VarChar, gedung || null);
        request.input("xDateTime", sql.DateTime, validDateTime);

        // Menggunakan MERGE berbasis 'id' jauh lebih akurat dan super cepat
        const query = `
            MERGE pelengkappoturunfinishinguntuksoom AS target
            USING (SELECT @id AS id) AS source
            ON target.id = source.id
            WHEN MATCHED THEN
                UPDATE SET 
                    xMark = @xMark, 
                    dept = @dept, 
                    qty = @qty, 
                    gedung = @gedung, 
                    xDateTime = @xDateTime
            WHEN NOT MATCHED THEN
                INSERT (xDateTime, xMark, dept, qty, gedung)
                VALUES (@xDateTime, @xMark, @dept, @qty, @gedung);
        `;

        await request.query(query);
        res.json({ success: true, message: "Data berhasil disimpan (upsert)" });

    } catch (err) {
        console.error("SQL Error detail:", err.message);
        res.status(500).json({ success: false, message: err.message });
    }
};

const deletePelengkapTurunSoom = async (req, res) => {
  // Karena sudah pakai id, hapus data tinggal tangkap id-nya saja dari parameter URL
  // Contoh route: /api/pelengkap-turun/:id
  const { id } = req.params;

  try {
    const pool = await poolPromise;
    await pool.request()
      .input("id", sql.Int, id)
      .query(`
        DELETE FROM pelengkappoturunfinishinguntuksoom 
        WHERE id = @id
      `);

    res.json({ success: true, message: "Data berhasil dihapus" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const syncPelengkapRangeSoom = async (req, res) => {
    try {
        console.log("--- Menjalankan Auto-Sync SOOM (Cari Data Acuan Terakhir Sebelum Libur) ---");
        const pool = await poolPromise;

        // 1. Setup Tanggal Target Akhir (Hari Ini)
        let now = new Date();
        const targetEndStr = now.toISOString().split('T')[0]; 

        // 2. Cari tanggal sumber data terakhir (Mundur dari H-1)
        //    Loop mundur hari demi hari sampai ketemu tanggal yang datanya benar-benar
        //    terisi (dept & qty valid). Ini otomatis "melompati" hari libur panjang
        //    yang datanya kosong, dan berhenti persis di hari terakhir data diinput.
        let sourceDate = new Date(now);
        sourceDate.setDate(now.getDate() - 1); 
        
        let dataToInsert = [];
        let sourceStr = "";
        const maxSearchDays = 90; // Diperbesar agar aman untuk libur panjang (>2 minggu)
        let attempts = 0;

        while (dataToInsert.length === 0 && attempts < maxSearchDays) {
            sourceStr = sourceDate.toISOString().split('T')[0];
            
            const sourceRequest = pool.request();
            sourceRequest.input("sourceDate", sql.Date, sourceStr);
            
            const sourceResult = await sourceRequest.query(`
                SELECT DISTINCT xMark, dept, gedung 
                FROM pelengkappoturunfinishinguntuksoom 
                WHERE CAST(xDateTime AS DATE) = @sourceDate
                  AND dept IS NOT NULL AND dept <> ''
                  AND qty > 0 -- Ambil master data yang valid/pernah diisi
            `);

            dataToInsert = sourceResult.recordset;

            if (dataToInsert.length === 0) {
                sourceDate.setDate(sourceDate.getDate() - 1);
                attempts++;
            }
        }

        if (dataToInsert.length === 0) {
            return res.status(404).json({
                success: false,
                status: "idle",
                message: `Tidak ditemukan data acuan SOOM dalam ${maxSearchDays} hari ke belakang.`
            });
        }

        console.log(`[PROCESS] Data acuan valid dari tanggal: ${sourceStr} (${dataToInsert.length} baris master).`);

        // 3. GENERATE RENTANG TANGGAL TARGET (Menggunakan perbandingan Teks String biar TIDAK INFINITE LOOP)
        let datesToProcess = [];
        let runDate = new Date(sourceDate);
        runDate.setDate(runDate.getDate() + 1); // Besoknya dari tanggal sumber

        let runDateStr = runDate.toISOString().split('T')[0];

        // Loop berjalan selama Tanggal Running <= Tanggal Hari Ini
        while (runDateStr <= targetEndStr) {
            datesToProcess.push(runDateStr);
            
            // Naikkan 1 hari
            runDate.setDate(runDate.getDate() + 1);
            runDateStr = runDate.toISOString().split('T')[0];
        }

        if (datesToProcess.length === 0) {
            return res.status(200).json({
                success: true,
                message: `Data SOOM sudah up-to-date dengan tanggal acuan ${sourceStr}.`
            });
        }

        console.log(`[PROCESS] Mengisi data target untuk rentang tanggal:`, datesToProcess);

        // 4. PROSES MERGE KE DATABASE
        let totalUpserted = 0;
        const transaction = new sql.Transaction(pool);
        await transaction.begin();

        try {
            for (const targetStr of datesToProcess) {
                for (const row of dataToInsert) {
                    const upsertRequest = new sql.Request(transaction);
                    
                    // Jam dipatok ke 00:00:00.000, TIDAK mengikuti jam saat proses sync dijalankan.
                    // Ini konsisten dengan controller turun bulk (savemasal).
                    const formatDateTimeISO = `${targetStr}T00:00:00.000Z`;

                    upsertRequest.input("xMark", sql.VarChar, row.xMark);
                    upsertRequest.input("dept", sql.VarChar, row.dept);
                    upsertRequest.input("gedung", sql.VarChar, row.gedung || null);
                    upsertRequest.input("targetDateTime", sql.DateTime, new Date(formatDateTimeISO));
                    upsertRequest.input("targetDateOnly", sql.Date, targetStr);

                    // MERGE: kunci pencocokan disamakan dengan controller turun bulk (xMark + dept + tanggal),
                    // supaya baris yang sama tidak pernah dianggap "belum ada" oleh salah satu proses,
                    // sehingga tidak terjadi duplikat baik lewat sync ini maupun lewat simpan massal.
                    const query = `
                        MERGE pelengkappoturunfinishinguntuksoom WITH (HOLDLOCK) AS target
                        USING (SELECT @xMark AS xMark, @dept AS dept, @targetDateOnly AS xDate) AS source
                        ON target.xMark = source.xMark 
                           AND target.dept = source.dept 
                           AND CAST(target.xDateTime AS DATE) = source.xDate
                        
                        WHEN NOT MATCHED THEN
                            INSERT (xDateTime, xMark, dept, qty, gedung)
                            VALUES (@targetDateTime, @xMark, @dept, 0, @gedung);
                    `;

                    await upsertRequest.query(query);
                    totalUpserted++;
                }
            }

            await transaction.commit();
            console.log(`[SUCCESS] Sinkronisasi Selesai.`);
            
            return res.status(200).json({
                success: true,
                message: `Berhasil sinkronisasi otomatis mengisi rentang target: ${datesToProcess.join(', ')}.`,
                total_records_processed: totalUpserted
            });

        } catch (innerErr) {
            await transaction.rollback();
            throw innerErr;
        }

    } catch (err) {
        console.error("[CRITICAL ERROR] Gagal:", err.message);
        return res.status(500).json({ success: false, message: err.message });
    }
};

const upsertPelengkapTurunSoomBulk = async (req, res) => {
    const { items } = req.body; 

    if (!items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ success: false, message: "Data items kosong atau tidak valid." });
    }

    const pool = await poolPromise;
    const transaction = new sql.Transaction(pool);

    try {
        await transaction.begin();
        let processCount = 0;

        for (const item of items) {
            // Skip item jika salah satu data wajib belum lengkap: dept, gedung, atau qty.
            // Ini memastikan simpan massal HANYA memproses baris yang lengkap,
            // baris yang tidak lengkap dilewati tanpa membatalkan proses baris lain.
            const hasDept = item.dept && item.dept.trim() !== "";
            const hasGedung = item.gedung && String(item.gedung).trim() !== "";
            const qtyValue = parseInt(item.qty) || 0;

            if (!hasDept || !hasGedung || qtyValue <= 0) {
                continue;
            }

            const validDateTime = item.xDateTime && item.xDateTime !== "" ? item.xDateTime : new Date();
            const request = new sql.Request(transaction);
            const targetDateStr = new Date(validDateTime).toISOString().split('T')[0];

            // Patok jam ke 00:00:00.000 - TIDAK mengikuti jam/menit saat proses upsert dijalankan.
            const normalizedDateTime = new Date(`${targetDateStr}T00:00:00.000Z`);

            request.input("id", sql.Int, parseInt(item.id) || 0);
            request.input("xMark", sql.VarChar, item.xMark);
            request.input("dept", sql.VarChar, item.dept);
            request.input("qty", sql.Int, qtyValue);
            request.input("gedung", sql.VarChar, item.gedung || null);
            request.input("targetDate", sql.Date, targetDateStr);
            request.input("xDateTime", sql.DateTime, normalizedDateTime);

            const query = `
                MERGE pelengkappoturunfinishinguntuksoom WITH (HOLDLOCK) AS target
                USING (
                    SELECT @id AS id, @xMark AS xMark, @dept AS dept, @targetDate AS xDate
                ) AS source
                ON target.id = source.id 
                   OR (target.xMark = source.xMark 
                       AND target.dept = source.dept 
                       AND CAST(target.xDateTime AS DATE) = source.xDate)
                
                WHEN MATCHED THEN
                    UPDATE SET 
                        target.qty = @qty, 
                        target.gedung = @gedung, 
                        target.xDateTime = @xDateTime
                
                WHEN NOT MATCHED THEN
                    INSERT (xDateTime, xMark, dept, qty, gedung)
                    VALUES (@xDateTime, @xMark, @dept, @qty, @gedung);
            `;

            await request.query(query);
            processCount++;
        }

        await transaction.commit();
        res.json({ success: true, message: `Berhasil memproses mass-upsert untuk ${processCount} data target.` });

    } catch (err) {
        await transaction.rollback();
        console.error("SQL Bulk Error detail:", err.message);
        res.status(500).json({ success: false, message: "Gagal menyimpan massal: " + err.message });
    }
};

// dept LAIN LAIN/////////////////
////////////////////////////////
const getPelengkapTurunLainLain = async (req, res) => {
  try {
    // Tetap bisa filter pakai pDate jika ingin melihat data per tanggal tertentu
    const pDate = req.query.pDate || new Date().toISOString().split('T')[0];

    const pool = await poolPromise;
    const result = await pool.request()
      .input("pDate", sql.Date, pDate)
      .query(`
        SELECT id, xDateTime, xMark, deptdari, deptke, qty, gedung 
        FROM pelengkappoturunfinishinglainlain 
        WHERE CAST(xDateTime AS DATE) = @pDate
        ORDER BY id DESC
      `);
    
    res.json({
      success: true,
      data: result.recordset
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const upsertPelengkapTurunLainLain = async (req, res) => {
    // Kita tangkap 'id' dari req.body untuk penentu Update atau Insert
    const { id, xMark, deptdari, deptke, qty, gedung, xDateTime } = req.body;

    try {
        const pool = await poolPromise;
        const validDateTime = xDateTime && xDateTime !== "" ? xDateTime : new Date();

        const request = pool.request();
        request.input("id", sql.Int, parseInt(id) || 0); // Jika tidak ada id, set 0
        request.input("xMark", sql.VarChar, xMark);
        request.input("deptdari", sql.VarChar, deptdari);
        request.input("deptke", sql.VarChar, deptke);
        request.input("qty", sql.Int, parseInt(qty) || 0);
        request.input("gedung", sql.VarChar, gedung || null);
        request.input("xDateTime", sql.DateTime, validDateTime);

        // Menggunakan MERGE berbasis 'id' jauh lebih akurat dan super cepat
        const query = `
            MERGE pelengkappoturunfinishinglainlain AS target
            USING (SELECT @id AS id) AS source
            ON target.id = source.id
            WHEN MATCHED THEN
                UPDATE SET 
                    xMark = @xMark, 
                    deptdari = @deptdari,
                    deptke = @deptke, 
                    qty = @qty, 
                    gedung = @gedung, 
                    xDateTime = @xDateTime
            WHEN NOT MATCHED THEN
                INSERT (xDateTime, xMark, deptdari, deptke, qty, gedung)
                VALUES (@xDateTime, @xMark, @deptdari, @deptke, @qty, @gedung);
        `;

        await request.query(query);
        res.json({ success: true, message: "Data berhasil disimpan (upsert)" });

    } catch (err) {
        console.error("SQL Error detail:", err.message);
        res.status(500).json({ success: false, message: err.message });
    }
};

const deletePelengkapTurunLainLain = async (req, res) => {
  // Karena sudah pakai id, hapus data tinggal tangkap id-nya saja dari parameter URL
  // Contoh route: /api/pelengkap-turun/:id
  const { id } = req.params;

  try {
    const pool = await poolPromise;
    await pool.request()
      .input("id", sql.Int, id)
      .query(`
        DELETE FROM pelengkappoturunfinishinglainlain 
        WHERE id = @id
      `);

    res.json({ success: true, message: "Data berhasil dihapus" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// const autoUpsertPelengkap = async () => {
//     try {
//         console.log("--- Menjalankan Auto-Upsert Jam 06:00 ---");
//         const pool = await poolPromise;

//         // 1. Setup Tanggal
//         // Menggunakan offset menit manual agar objek Date tetap di waktu lokal saat ditarik stringnya
//         let now = new Date();
        
//         let targetDate = new Date(now);
//         targetDate.setDate(now.getDate() - 1); // H-1
//         const targetStr = targetDate.toISOString().split('T')[0];

//         let sourceDate = new Date(now);
//         sourceDate.setDate(now.getDate() - 2); // H-2
//         const sourceStr = sourceDate.toISOString().split('T')[0];

//         // 2. AMBIL DATA SUMBER (H-2)
//         const sourceRequest = pool.request();
//         sourceRequest.input("sourceDate", sql.VarChar, sourceStr);
//         const sourceResult = await sourceRequest.query(`
//             SELECT xMark, gedung, po, tgl_po 
//             FROM pelengkappofinishing 
//             WHERE CAST(xDateTime AS DATE) = CAST(@sourceDate AS DATE)
//         `);

//         const dataToInsert = sourceResult.recordset;

//         if (dataToInsert.length === 0) {
//             console.log(`[IDLE] Tidak ada data di tgl ${sourceStr}. Tidak ada yang di-copy.`);
//             return;
//         }

//         console.log(`[PROCESS] Menemukan ${dataToInsert.length} data dari tgl ${sourceStr}.`);

//         // 3. PROSES UPSERT SATU-SATU
//         for (const row of dataToInsert) {
//             const upsertRequest = pool.request();
            
//             // Parameter data
//             upsertRequest.input("xMark", sql.VarChar, row.xMark);
//             upsertRequest.input("gedung", sql.VarChar, row.gedung);
//             upsertRequest.input("po", sql.VarChar, row.po);
//             upsertRequest.input("tgl_po", sql.Date, row.tgl_po);
            
//             // Parameter Tanggal (Gunakan VarChar agar SQL tidak otak-atik timezone)
//             const targetFullTime = `${targetStr} 06:00:00`;
//             upsertRequest.input("targetDateTimeStr", sql.VarChar, targetFullTime);
//             upsertRequest.input("targetDateOnly", sql.VarChar, targetStr);

//             await upsertRequest.query(`
//                 -- A. BERSIHKAN DUPLIKAT TERLEBIH DAHULU
//                 -- Hapus data yang punya xMark sama di tanggal yang sama tapi jamnya BUKAN 06:00
//                 DELETE FROM pelengkappofinishing 
//                 WHERE xMark = @xMark 
//                 AND CAST(xDateTime AS DATE) = CAST(@targetDateOnly AS DATE)
//                 AND xDateTime <> @targetDateTimeStr;

//                 -- B. LOGIKA UPSERT (IF EXISTS)
//                 IF EXISTS (
//                     SELECT 1 FROM pelengkappofinishing 
//                     WHERE xMark = @xMark 
//                     AND CAST(xDateTime AS DATE) = CAST(@targetDateOnly AS DATE)
//                 )
//                 BEGIN
//                     -- Update jika sudah ada (pastikan jam tetap 06:00)
//                     UPDATE pelengkappofinishing 
//                     SET gedung = @gedung, 
//                         po = @po, 
//                         tgl_po = @tgl_po,
//                         xDateTime = @targetDateTimeStr
//                     WHERE xMark = @xMark 
//                     AND CAST(xDateTime AS DATE) = CAST(@targetDateOnly AS DATE)
//                 END
//                 ELSE
//                 BEGIN
//                     -- Insert baru jika belum ada
//                     INSERT INTO pelengkappofinishing (xMark, gedung, kebutuhan, xDateTime, po, tgl_po)
//                     VALUES (@xMark, @gedung, 0, @targetDateTimeStr, @po, @tgl_po)
//                 END
//             `);
//         }

//         console.log(`[SUCCESS] Selesai sinkronisasi ke tanggal ${targetStr} (Jam 06:00).`);

//     } catch (err) {
//         console.error("[CRITICAL ERROR] Auto-Upsert Gagal:", err.message);
//     }
// };

// // Jadwal: Setiap jam 06:00 pagi
// cron.schedule(
//     "0 6 * * *",
//     () => {
//         autoUpsertPelengkap();
//     },
//     {
//         timezone: "Asia/Jakarta"
//     }
// );

const manualUpsertPelengkap = async (req, res) => {
    try {
        console.log("--- Menjalankan Manual-Upsert via Tombol ---");
        const pool = await poolPromise;

        // 1. Setup Tanggal Target Akhir (H-1 dari hari ini)
        let now = new Date();
        let targetEndDate = new Date(now);
        targetEndDate.setDate(now.getDate() - 1); // H-1
        const targetEndStr = targetEndDate.toISOString().split('T')[0];

        // 2. Cari tanggal sumber data terakhir yang TERSEDIA (Mundur dari H-2 ke belakang)
        let sourceDate = new Date(now);
        sourceDate.setDate(now.getDate() - 2); // Mulai check dari H-2
        
        let dataToInsert = [];
        let sourceStr = "";
        const maxSearchDays = 10; // Batasi pencarian ke belakang agar tidak looping selamanya jika DB kosong
        let attempts = 0;

        while (dataToInsert.length === 0 && attempts < maxSearchDays) {
            sourceStr = sourceDate.toISOString().split('T')[0];
            
            const sourceRequest = pool.request();
            sourceRequest.input("sourceDate", sql.VarChar, sourceStr);
            const sourceResult = await sourceRequest.query(`
                SELECT xMark, gedung, po, tgl_po 
                FROM pelengkappofinishing 
                WHERE CAST(xDateTime AS DATE) = CAST(@sourceDate AS DATE)
            `);

            dataToInsert = sourceResult.recordset;

            if (dataToInsert.length === 0) {
                // Jika kosong, berarti hari itu libur/tidak ada data, mundur 1 hari lagi ke belakang
                sourceDate.setDate(sourceDate.getDate() - 1);
                attempts++;
            }
        }

        // Jika setelah mundur x hari tetap tidak ada data sama sekali di DB
        if (dataToInsert.length === 0) {
            return res.status(404).json({
                status: "idle",
                message: `Tidak ditemukan data sumber dalam ${maxSearchDays} hari ke belakang.`
            });
        }

        console.log(`[PROCESS] Menggunakan data sumber dari tanggal: ${sourceStr} (Ditemukan ${dataToInsert.length} baris).`);

        // 3. GENERATE DAFTAR TANGGAL YANG HARUS DI-FILL (Dari besoknya tanggal sumber sampai H-1)
        let datesToProcess = [];
        let runDate = new Date(sourceDate);
        runDate.setDate(runDate.getDate() + 1); // Mulai dari seharinya tanggal sumber

        // Lakukan looping maju sampai mencapai H-1
        while (runDate <= targetEndDate) {
            datesToProcess.push(runDate.toISOString().split('T')[0]);
            runDate.setDate(runDate.getDate() + 1);
        }

        if (datesToProcess.length === 0) {
            return res.status(200).json({
                status: "success",
                message: `Data untuk tanggal target sudah up-to-date dengan data tanggal ${sourceStr}.`
            });
        }

        console.log(`[PROCESS] Mengisi data secara berurutan untuk tanggal:`, datesToProcess);

        // 4. PROSES UPSERT UNTUK SETIAP TANGGAL KOSONG / TARGET
        let totalUpserted = 0;
        for (const targetStr of datesToProcess) {
            for (const row of dataToInsert) {
                const upsertRequest = pool.request();
                
                // Parameter data pembawa
                upsertRequest.input("xMark", sql.VarChar, row.xMark);
                upsertRequest.input("gedung", sql.VarChar, row.gedung);
                upsertRequest.input("po", sql.VarChar, row.po);
                upsertRequest.input("tgl_po", sql.Date, row.tgl_po);
                
                // Parameter Tanggal Target saat ini dalam loop
                const targetFullTime = `${targetStr} 06:00:00`;
                upsertRequest.input("targetDateTimeStr", sql.VarChar, targetFullTime);
                upsertRequest.input("targetDateOnly", sql.VarChar, targetStr);

                await upsertRequest.query(`
                    -- A. BERSIHKAN DUPLIKAT TERLEBIH DAHULU
                    DELETE FROM pelengkappofinishing 
                    WHERE xMark = @xMark 
                    AND CAST(xDateTime AS DATE) = CAST(@targetDateOnly AS DATE)
                    AND xDateTime <> @targetDateTimeStr;

                    -- B. LOGIKA UPSERT (IF EXISTS)
                    IF EXISTS (
                        SELECT 1 FROM pelengkappofinishing 
                        WHERE xMark = @xMark 
                        AND CAST(xDateTime AS DATE) = CAST(@targetDateOnly AS DATE)
                    )
                    BEGIN
                        UPDATE pelengkappofinishing 
                        SET gedung = @gedung, 
                            po = @po, 
                            tgl_po = @tgl_po,
                            xDateTime = @targetDateTimeStr
                        WHERE xMark = @xMark 
                        AND CAST(xDateTime AS DATE) = CAST(@targetDateOnly AS DATE)
                    END
                    ELSE
                    BEGIN
                        INSERT INTO pelengkappofinishing (xMark, gedung, kebutuhan, xDateTime, po, tgl_po)
                        VALUES (@xMark, @gedung, 0, @targetDateTimeStr, @po, @tgl_po)
                    END
                `);
                totalUpserted++;
            }
        }

        console.log(`[SUCCESS] Selesai menyalin data dari ${sourceStr} ke tanggal berurutan hingga ${targetEndStr}.`);
        
        return res.status(200).json({
            status: "success",
            message: `Berhasil memproses data dari tanggal ${sourceStr} untuk mengisi tanggal ${datesToProcess.join(', ')}.`,
            total_records_processed: totalUpserted
        });

    } catch (err) {
        console.error("[CRITICAL ERROR] Manual-Upsert Gagal:", err.message);
        return res.status(500).json({
            status: "error",
            message: "Internal Server Error saat menjalankan sinkronisasi data.",
            error: err.message
        });
    }
};

//// inputan bantuan
const getAkumulasiPerGedungDept = async (req, res) => {
  try {
    const pool = await poolPromise;
    const result = await pool.request()
      .query(`
        SELECT 
          [gedung],
          [kategoridept],
          [xMark],
          SUM(ISNULL([qty], 0)) AS akum_qty_gedung
        FROM [dbo].[pelengkappoakumperdept]
        WHERE [gedung] IS NOT NULL 
          AND [kategoridept] IS NOT NULL 
          AND [xMark] IS NOT NULL
        GROUP BY [gedung], [kategoridept], [xMark]
      `);
    
    res.json({
      success: true,
      data: result.recordset
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// autoUpsertPelengkap();

module.exports = { getReceiveData, getSummaryLine, getPelengkap, upsertPelengkap, deletePelengkap, 
  getPelengkapTurun, upsertPelengkapTurun, deletePelengkapTurun, manualUpsertPelengkap, getPelengkapTurunSoom, upsertPelengkapTurunSoom, deletePelengkapTurunSoom,
  getLainLainData, getPelengkapTurunLainLain, upsertPelengkapTurunLainLain, deletePelengkapTurunLainLain,
  getPelengkapTurunAkumulasi, getPelengkapTurunSoomAkumulasi, syncPelengkapRange, syncPelengkapRangeSoom, upsertPelengkapTurunBulk, upsertPelengkapTurunSoomBulk,
  getAkumulasiPerGedungDept, upsertPelengkapMassal, getGedungReferensi, getGedungHistoris };
