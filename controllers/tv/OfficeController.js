const { SummaryReceive } = require("../../models");
const { sql, poolPromise } = require("../../config/mssql");         // DB utama
const { sql: sql2, poolPromise2 } = require("../../config/mssql2"); // DB MESDB


exports.laporanOffice = async (req, res) => {
  try {
    // ============================
    // 1️⃣ DB UTAMA – HASIL TV
    // ============================
    const pool = await poolPromise;
    const result1 = await pool.request().query(`
      EXEC [dbo].[test_hasil_harian_tv_tls]
    `);
    const query1 = result1.recordset;

    // ============================
    // 1️⃣b DB UTAMA – QTY NO BARCODE
    // ============================
    const resultQtyNoBarcode = await pool.request().query(`
      SELECT
        CAST(m.xDateTime AS date) AS xDate,
        SUM(m.xQty) AS qty
      FROM dbo.lt_qty_remove AS m WITH (NOLOCK)
      WHERE
        m.xDateTime >= DATEADD(DAY, -8, CAST(GETDATE() AS date))
        AND m.xDateTime <  DATEADD(DAY, 1, CAST(GETDATE() AS date))
      GROUP BY
        CAST(m.xDateTime AS date)
    `);

    // mapping: { '2026-01-17': 12345 }
    const qty_no_barcode = {};
    resultQtyNoBarcode.recordset.forEach(row => {
      const tgl = row.xDate.toISOString().split("T")[0];
      qty_no_barcode[tgl] = Number(row.qty) || 0;
    });

    // ============================
    // 2️⃣ MYSQL – HASIL LINKING
    // ============================
    const summaries = await SummaryReceive.findAll({
      attributes: ["x_date", "total"],
      order: [["x_date", "DESC"]],
      limit: 8,
      raw: true
    });

    const linking = {};
    summaries.forEach(row => {
      linking[row.x_date] = Number(row.total) || 0;
    });

    // ============================
    // 3️⃣ DB MESDB – ABSEN
    // ============================
    const pool2 = await poolPromise2;
    const result3 = await pool2.request().query(`
      SELECT 
        e.xDate,
        SUM(CASE WHEN e.rDept_ID = '10161' THEN e.xQty ELSE 0 END) AS absen_linking_tls,
        SUM(CASE WHEN e.rDept_ID = '10114' THEN e.xQty ELSE 0 END) AS absen_sontex_tls
      FROM ltx_rp_prod_person AS e
      WHERE 
        e.xDate BETWEEN DATEADD(DAY, -8, CAST(GETDATE() AS DATE)) 
        AND CAST(GETDATE() AS DATE)
      GROUP BY e.xDate
    `);

    const absen_linking_tls = {};
    const absen_sontex_tls = {};

    result3.recordset.forEach(row => {
      const tgl = row.xDate.toISOString().split("T")[0];
      absen_linking_tls[tgl] = row.absen_linking_tls || 0;
      absen_sontex_tls[tgl] = row.absen_sontex_tls || 0;
    });

    // ============================
    // 4️⃣ GABUNG HASIL TV + NO BARCODE
    // ============================
    const queryFinal = query1.map(row => {
      const tgl = row.xDate
        ? new Date(row.xDate).toISOString().split("T")[0]
        : null;

      const qtyNoBarcode = tgl ? (qty_no_barcode[tgl] || 0) : 0;

      return {
        ...row,
        qty_no_barcode: qtyNoBarcode,
        Total_Hasil_Kirim:
          (Number(row.Total_Hasil_Kirim) || 0) + qtyNoBarcode
      };
    });

    // ============================
    // 5️⃣ TARGET PLANNING
    // ============================
    const today = new Date().toISOString().split("T")[0];

    const resultTarget = await pool.request()
      .input("tgl", sql.Date, today)
      .query(`
        SELECT planning 
        FROM PlanningOfficeTls 
        WHERE xDate = @tgl
      `);

    const target = resultTarget.recordset.length
      ? resultTarget.recordset[0].planning
      : 0;

    // ============================
    // 6️⃣ RESPONSE
    // ============================
    res.json({
      status: "success",
      judul: "Laporan Hasil Produksi PT. TRI LESTARI SANDANG INDUSTRI",
      query: queryFinal,
      linking,
      absen_linking_tls,
      absen_sontex_tls,
      qty_no_barcode,
      target
    });

  } catch (err) {
    console.error("Error laporanOffice:", err);
    res.status(500).json({ error: "Terjadi kesalahan server" });
  }
};


exports.getIdpLiningOffice = async (req, res) => {
  try {
    const pool = await poolPromise;

    const result = await pool.request().query(`
      SELECT
    n.xDate,
    SUM(n.xQty) AS total
FROM pt_prod p
INNER JOIN et_shipment i ON p.rShip_ID = i.sID
INNER JOIN et_style s ON s.sID = i.mID
INNER JOIN lt_sum_remove71 m ON p.sID = m.rPO_ID
INNER JOIN lt_sum_remove71_item n ON m.sID = n.mID
WHERE
    s.xSecKind = 'Unite into one'
    AND m.rSDept_ID = 10121
    AND m.xDataType <> 4
    AND m.xCardType = 1
    AND n.rWork_ID <> '31865'
    AND s.xSetCode IN ('521154', '521164')
    AND n.xDate BETWEEN DATEADD(DAY, -8, CAST(GETDATE() AS DATE))
                     AND CAST(GETDATE() AS DATE)
GROUP BY n.xDate
ORDER BY n.xDate DESC;
    `);

    res.json({
      status: "success",
      data: result.recordset
    });

  } catch (err) {
    console.error("Error getIdpLiningOffice:", err);
    res.status(500).json({ error: "Terjadi kesalahan server" });
  }
};


// exports.laporanOffice = async (req, res) => {
//   try {
//     // ============================
//     // 1️⃣ DB UTAMA – HASIL TV
//     // ============================
//     const pool = await poolPromise;
//     const result1 = await pool.request().query(`
//       EXEC [dbo].[test_hasil_harian_tv_tls]
//     `);
//     const query1 = result1.recordset;

//     // ============================
//     // 2️⃣ MYSQL – HASIL LINKING (SUMMARY_RECEIVE)
//     // ============================
//     const summaries = await SummaryReceive.findAll({
//       attributes: ["x_date", "total"],
//       order: [["x_date", "DESC"]],
//       limit: 8,           // mengikuti logic SP (± 5–8 hari)
//       raw: true
//     });

//     // mapping: { '2025-12-29': 34567 }
//     let linking = {};
//     summaries.forEach(row => {
//       linking[row.x_date] = Number(row.total) || 0;
//     });

//     // ============================
//     // 3️⃣ DB MESDB – ABSEN LINKING & SONTEX
//     // ============================
//     const pool2 = await poolPromise2;
//     const result3 = await pool2.request().query(`
//       SELECT 
//         e.xDate,
//         SUM(CASE WHEN e.rDept_ID = '10161' THEN e.xQty ELSE 0 END) AS absen_linking_tls,
//         SUM(CASE WHEN e.rDept_ID = '10114' THEN e.xQty ELSE 0 END) AS absen_sontex_tls
//       FROM ltx_rp_prod_person AS e
//       WHERE 
//         e.xDate BETWEEN DATEADD(DAY, -8, CAST(GETDATE() AS DATE)) 
//         AND CAST(GETDATE() AS DATE)
//       GROUP BY e.xDate
//     `);

//     const query3 = result3.recordset;

//     let absen_linking_tls = {};
//     let absen_sontex_tls = {};

//     query3.forEach(row => {
//       const tgl = row.xDate.toISOString().split("T")[0];
//       absen_linking_tls[tgl] = row.absen_linking_tls || 0;
//       absen_sontex_tls[tgl] = row.absen_sontex_tls || 0;
//     });

//     // ============================
//     // 4️⃣ TARGET PLANNING HARI INI
//     // ============================
//     const today = new Date().toISOString().split("T")[0];

//     const resultTarget = await pool.request()
//       .input("tgl", sql.Date, today)
//       .query(`
//         SELECT planning 
//         FROM PlanningOfficeTls 
//         WHERE xDate = @tgl
//       `);

//     const target = resultTarget.recordset.length
//       ? resultTarget.recordset[0].planning
//       : 0;

//     // ============================
//     // 5️⃣ RESPONSE
//     // ============================
//     res.json({
//       status: "success",
//       judul: "Laporan Hasil Produksi PT. TRI LESTARI SANDANG INDUSTRI",
//       query: query1,                 // TV
//       linking,                       // 🔥 dari MySQL
//       absen_linking_tls,
//       absen_sontex_tls,
//       target
//     });

//   } catch (err) {
//     console.error("Error laporanOffice:", err);
//     res.status(500).json({ error: "Terjadi kesalahan server" });
//   }
// };
