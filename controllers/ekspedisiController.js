const { sql, poolPromise } = require("../config/mssql");

exports.getReport = async (req, res) => {
  try {
    const { selected_date, xOwner, xPC } = req.query;
    console.log("Query Params:", { selected_date, xOwner, xPC });

    const pool = await poolPromise;
    const result = await pool.request()
      .input("pTableIndex", sql.Int, 68)
      .input("pSelectedDate", sql.DateTime, selected_date ? new Date(selected_date) : null)
      .input("pOwner", sql.VarChar, xOwner || "")
      .input("pPC", sql.VarChar, xPC || "")
      .execute("dbo.repor_scan_ekspedisi");

    res.json({
      success: true,
      data: result.recordset
    });
  } catch (err) {
    console.error("❌ Error getReport:", err);
    res.status(500).json({ success: false, error: err.message });
  }
};

exports.getDailyOutputTotal = async (req, res) => {
  try {
    // 1. Ambil parameter tanggal dari query request (misal: /api/report?startDate=2026-07-01&endDate=2026-07-23)
    const { startDate, endDate } = req.query;
    console.log("Query Params Filter Tanggal:", { startDate, endDate });

    // Validasi input tanggal
    if (!startDate || !endDate) {
      return res.status(400).json({
        success: false,
        message: "TanggalAwal (startDate) dan TanggalAkhir (endDate) wajib diisi!"
      });
    }

    // 2. Ambil instance koneksi database
    const pool = await poolPromise;

    // 3. Eksekusi Stored Procedure dengan memasukkan parameter Tanggal
    const result = await pool
      .request()
      .input("TanggalAwal", sql.Date, startDate)
      .input("TanggalAkhir", sql.Date, endDate)
      .execute("dbo.tls_daily_output_total_20260724");

    // 4. Kirimkan output JSON ke frontend
    res.json({
      success: true,
      total_data: result.recordset.length,
      data: result.recordset
    });

  } catch (err) {
    console.error("❌ Error getDailyOutputTotal:", err);
    res.status(500).json({ 
      success: false, 
      message: "Terjadi kesalahan pada server",
      error: err.message 
    });
  }
};

exports.getWeeklyOutputSummary = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    if (!startDate || !endDate) {
      return res.status(400).json({
        success: false,
        message: "startDate dan endDate wajib diisi!"
      });
    }

    const query = `
      DECLARE @StartDt DATETIME = CAST(@TanggalAwal AS DATETIME);
      DECLARE @EndDt DATETIME = DATEADD(SECOND, -1, DATEADD(DAY, 1, CAST(@TanggalAkhir AS DATETIME)));

      WITH 
      CTE_Terima_Base AS (
          SELECT 
              LEFT(
                  COALESCE(NULLIF(LTRIM(RTRIM(p.xProdNote)), ''), p.xPO),
                  CHARINDEX('-', COALESCE(NULLIF(LTRIM(RTRIM(p.xProdNote)), ''), p.xPO) + '-') - 1
              ) AS xMark,
              n.xQty,
              n.xStdQty
          FROM lt_sum_remove70 m WITH (NOLOCK)
          INNER JOIN lt_sum_remove70_card n WITH (NOLOCK) ON m.sId = n.mId
          LEFT JOIN pt_prod_working pw WITH (NOLOCK) ON m.rPO_ID = pw.mId AND n.rWork_ID = pw.rWork_ID
          INNER JOIN pt_prod p WITH (NOLOCK) ON m.rPO_ID = p.sID
          WHERE n.xDate BETWEEN @StartDt AND @EndDt
      ),
      CTE_Terima AS (
          SELECT
              xMark,
              SUM(xQty) AS TotalQtyTerima,
              SUM(xStdQty) AS TotalStdQtyTerima
          FROM CTE_Terima_Base
          GROUP BY xMark
      ),

      CTE_TerimaTLS_Base AS (
          SELECT 
              LEFT(
                  COALESCE(NULLIF(LTRIM(RTRIM(p.xProdNote)), ''), p.xPO),
                  CHARINDEX('-', COALESCE(NULLIF(LTRIM(RTRIM(p.xProdNote)), ''), p.xPO) + '-') - 1
              ) AS xMark,
              n.xQty,
              n.xStdQty
          FROM lt_sum_receive63 m WITH (NOLOCK)
          INNER JOIN lt_sum_receive63_card n WITH (NOLOCK) ON m.sId = n.mId
          LEFT JOIN pt_prod_working pw WITH (NOLOCK) ON m.rPO_ID = pw.mId AND n.rWork_ID = pw.rWork_ID
          INNER JOIN pt_prod p WITH (NOLOCK) ON m.rPO_ID = p.sID
          WHERE n.xDate BETWEEN @StartDt AND @EndDt
            AND pw.xLevel <= 2000
      ),
      CTE_TerimaTLS AS (
          SELECT
              xMark,
              SUM(xQty) AS TotalQtyLinkingTLS,
              SUM(xStdQty) AS TotalStdQtyLinkingTLS
          FROM CTE_TerimaTLS_Base
          GROUP BY xMark
      ),

      CTE_ProcessReceive_Base AS (
          SELECT 
              LEFT(
                  COALESCE(NULLIF(LTRIM(RTRIM(p.xProdNote)), ''), p.xPO),
                  CHARINDEX('-', COALESCE(NULLIF(LTRIM(RTRIM(p.xProdNote)), ''), p.xPO) + '-') - 1
              ) AS xMark,
              n.rWork_ID,
              n.xQty
          FROM lt_qty_receive n WITH (NOLOCK)
          LEFT JOIN pt_prod_working pw WITH (NOLOCK) ON n.rPO_ID = pw.mId AND n.rWork_ID = pw.rWork_ID
          INNER JOIN pt_prod p WITH (NOLOCK) ON n.rPO_ID = p.sID
          WHERE n.xDate BETWEEN @StartDt AND @EndDt
      ),
      CTE_ProcessReceive AS (
          SELECT
              xMark,
              SUM(CASE WHEN rWork_ID IN (32622, 32793, 32149) THEN xQty ELSE 0 END) AS Total_LinkingObras,
              SUM(CASE WHEN rWork_ID = 32844 THEN xQty ELSE 0 END) AS Total_Steam,
              SUM(CASE WHEN rWork_ID = 32190 THEN xQty ELSE 0 END) AS Total_CBS,
              SUM(CASE WHEN rWork_ID = 32885 THEN xQty ELSE 0 END) AS Total_CBS_HGSK,
              SUM(CASE WHEN rWork_ID IN (34105, 34106) THEN xQty ELSE 0 END) AS Total_Sewing,
              SUM(CASE WHEN rWork_ID = 30753 THEN xQty ELSE 0 END) AS Total_Soom,
              SUM(CASE WHEN rWork_ID = 33467 THEN xQty ELSE 0 END) AS Total_Sontex,
              SUM(CASE WHEN rWork_ID = 34098 THEN xQty ELSE 0 END) AS Total_Soomsontex,
              SUM(CASE WHEN rWork_ID = 32139 THEN xQty ELSE 0 END) AS Total_Sontexkomplit,
              SUM(CASE WHEN rWork_ID = 34100 THEN xQty ELSE 0 END) AS Total_QCL_LB,
              SUM(CASE WHEN rWork_ID = 34099 THEN xQty ELSE 0 END) AS Total_QCL_BS,
              SUM(CASE WHEN rWork_ID = 34097 THEN xQty ELSE 0 END) AS Total_Sulam,
              SUM(xQty) AS Total_Keseluruhan_Process
          FROM CTE_ProcessReceive_Base
          GROUP BY xMark
      ),

      CTE_Kirim_Base AS (
          SELECT 
              LEFT(
                  COALESCE(NULLIF(LTRIM(RTRIM(p.xProdNote)), ''), p.xPO),
                  CHARINDEX('-', COALESCE(NULLIF(LTRIM(RTRIM(p.xProdNote)), ''), p.xPO) + '-') - 1
              ) AS xMark,
              n.xQty,
              n.xStdQty
          FROM lt_sum_remove71 m WITH (NOLOCK)
          INNER JOIN lt_sum_remove71_card n WITH (NOLOCK) ON m.sId = n.mId
          LEFT JOIN pt_prod_working pw WITH (NOLOCK) ON m.rPO_ID = pw.mId AND n.rWork_ID = pw.rWork_ID
          INNER JOIN pt_prod p WITH (NOLOCK) ON m.rPO_ID = p.sID
          WHERE n.xDate BETWEEN @StartDt AND @EndDt
      ),
      CTE_Kirim AS (
          SELECT
              xMark,
              SUM(xQty) AS TotalQtyKirim,
              SUM(xStdQty) AS TotalStdQtyKirim
          FROM CTE_Kirim_Base
          GROUP BY xMark
      ),

      CTE_AllMarks AS (
          SELECT xMark FROM CTE_Terima
          UNION
          SELECT xMark FROM CTE_TerimaTLS
          UNION
          SELECT xMark FROM CTE_ProcessReceive
          UNION
          SELECT xMark FROM CTE_Kirim
      ),

      CTE_GedungTerbaru AS (
          SELECT 
              xMark,
              gedung,
              ROW_NUMBER() OVER(PARTITION BY xMark ORDER BY xDateTime DESC, id DESC) AS rn
          FROM [ERPDB].[dbo].[pelengkappofinishinggedung] WITH (NOLOCK)
      )

      SELECT
          d.xMark AS [xMark],
          ISNULL(g.gedung, '-') AS [Gedung],

          ISNULL(a.TotalQtyTerima, 0) AS [Terima_qtyTLS],
          ISNULL(a.TotalStdQtyTerima, 0) AS [Terima_StdQtyTLS],
          
          ISNULL(t.TotalQtyLinkingTLS, 0)      AS [Terima_LinkingQtyTLS],
          ISNULL(t.TotalStdQtyLinkingTLS, 0)   AS [Terima_LinkingStdQtyTLS],
          
          ISNULL(p.Total_LinkingObras, 0)          AS [Linking_Obras],
          ISNULL(p.Total_Steam, 0)              AS [Steam],
          ISNULL(p.Total_CBS, 0)                AS [CBS],
          ISNULL(p.Total_CBS_HGSK, 0)           AS [CBS_HGSK],
          ISNULL(p.Total_Sewing, 0)             AS [Sewing],
          ISNULL(p.Total_Soom, 0)               AS [Soom],
          ISNULL(p.Total_Sontex, 0)             AS [Sontex],
          ISNULL(p.Total_Soomsontex, 0)         AS [Soomsontex],
          ISNULL(p.Total_Sontexkomplit, 0)      AS [Sontexkomplit],
          ISNULL(p.Total_QCL_LB, 0)             AS [QCL_LB],
          ISNULL(p.Total_QCL_BS, 0)             AS [QCL_BS],
          ISNULL(p.Total_Sulam, 0)              AS [Sulam],
          ISNULL(p.Total_Keseluruhan_Process, 0) AS [Total_Process],
          
          ISNULL(k.TotalQtyKirim, 0)            AS [Kirim_Qty],
          ISNULL(k.TotalStdQtyKirim, 0)         AS [Kirim_StdQty]

      FROM CTE_AllMarks d
      LEFT JOIN CTE_Terima a ON d.xMark = a.xMark
      LEFT JOIN CTE_TerimaTLS t ON d.xMark = t.xMark
      LEFT JOIN CTE_ProcessReceive p ON d.xMark = p.xMark
      LEFT JOIN CTE_Kirim k ON d.xMark = k.xMark
      LEFT JOIN CTE_GedungTerbaru g ON d.xMark = g.xMark AND g.rn = 1
      ORDER BY d.xMark ASC;
    `;

    const pool = await poolPromise;
    const result = await pool
      .request()
      .input("TanggalAwal", sql.Date, startDate)
      .input("TanggalAkhir", sql.Date, endDate)
      .query(query);

    res.json({
      success: true,
      total_data: result.recordset.length,
      data: result.recordset
    });
  } catch (err) {
    console.error("❌ Error getWeeklyOutputSummary:", err);
    res.status(500).json({
      success: false,
      message: "Terjadi kesalahan pada server",
      error: err.message
    });
  }
};