const { sql, poolPromise } = require("../../../config/mssql");

const getTvDisplayData = async (req, res) => {
  try {
    const pool = await poolPromise;

    const query = `
            DECLARE @TanggalAwal DATE = CAST(GETDATE() AS DATE);

;WITH 
-- 1. CTE PPC Plan mengambil data plan khusus TANGGAL HARI BERJALAN dari SP baru
CTE_PPC_Plan AS (
    SELECT 
        p.xMark,
        p.rWork_ID,
        
        -- Mengambil name_work dari zt_working (Sesuai SP baru)
        ISNULL(w.xName, CAST(p.rWork_ID AS VARCHAR(50))) AS Pekerjaan,
        
        -- Penggabungan Nama Team berdasarkan tgl_plan hari berjalan (@TanggalAwal)
        NULLIF(STUFF((
            SELECT DISTINCT ', ' + t2.nama_team
            FROM dbo.planning_prod_tls_20260911 p2 WITH (NOLOCK)
            INNER JOIN dbo.planning_team_tls_20260911 t2 WITH (NOLOCK) 
                ON p2.team_id = t2.id
            WHERE p2.xMark = p.xMark 
              AND p2.rWork_ID = p.rWork_ID
              AND p2.tgl_plan = @TanggalAwal -- HARI INI SAJA
              AND t2.nama_team IS NOT NULL
              AND LTRIM(RTRIM(t2.nama_team)) <> ''
            FOR XML PATH(''), TYPE
        ).value('.', 'NVARCHAR(MAX)'), 1, 2, ''), '') AS nama_team_list,
        
        MAX(p.xTarget) AS xTarget,
        MAX(p.qty_plan_total) AS qty_plan_total
    FROM dbo.planning_prod_tls_20260911 p WITH (NOLOCK)
    LEFT JOIN dbo.zt_working w WITH (NOLOCK) 
        ON p.rWork_ID = w.sID
    WHERE p.tgl_plan = @TanggalAwal -- FILTER TANGGAL HARI BERJALAN
    GROUP BY 
        p.xMark, 
        p.rWork_ID,
        w.xName
),

-- 2. Data dasar penerimaan receive
CTE_Base AS (
    SELECT 
        CAST(n.xDate AS DATE) AS Tanggal,
        LEFT(
            COALESCE(NULLIF(LTRIM(RTRIM(p.xProdNote)), ''), p.xPO),
            CHARINDEX('-', COALESCE(NULLIF(LTRIM(RTRIM(p.xProdNote)), ''), p.xPO) + '-') - 1
        ) AS xMark,
        n.rWork_ID,
        CAST(n.sLastUpdate AS TIME) AS JamUpdate,
        n.xQty
    FROM lt_qty_receive n WITH (NOLOCK)
    INNER JOIN pt_prod p WITH (NOLOCK) ON n.rPO_ID = p.sID
    WHERE n.xDate = @TanggalAwal 
      AND n.rWork_ID IN (34100, 34097)
),

-- 3. Data Gedung terbaru per xMark
CTE_GedungTerbaru AS (
    SELECT 
        xMark,
        gedung,
        ROW_NUMBER() OVER(PARTITION BY xMark ORDER BY xDateTime DESC, sID DESC) AS rn
    FROM [ERPDB].[dbo].[pelengkappofinishing] WITH (NOLOCK)
)

-- Final Query Output
SELECT 
    b.Tanggal,
    b.xMark,
    ISNULL(g.gedung, '-') AS [Gedung],
    ISNULL(ppc.Pekerjaan, 
        CASE 
            WHEN b.rWork_ID = 34100 THEN 'QC LAMPU LB'
            WHEN b.rWork_ID = 34097 THEN 'SULAM BS'
            ELSE 'LAINNYA'
        END
    ) AS [Pekerjaan],
    ISNULL(ppc.nama_team_list, '') AS [Nama_Team],
    ISNULL(ppc.xTarget, 0)         AS [Target],
    ISNULL(ppc.qty_plan_total, 0)  AS [Qty_Plan_Total],
    
    -- Kumulatif berdasarkan interval jam
    SUM(CASE WHEN b.JamUpdate <= '07:59:59' THEN b.xQty ELSE 0 END) AS [Jam_07_59],
    SUM(CASE WHEN b.JamUpdate <= '10:59:59' THEN b.xQty ELSE 0 END) AS [Jam_10_59],
    SUM(CASE WHEN b.JamUpdate <= '13:59:59' THEN b.xQty ELSE 0 END) AS [Jam_13_59],
    SUM(CASE WHEN b.JamUpdate <= '15:59:59' THEN b.xQty ELSE 0 END) AS [Jam_15_59],
    SUM(CASE WHEN b.JamUpdate <= '18:59:59' THEN b.xQty ELSE 0 END) AS [Jam_18_59],
    SUM(CASE WHEN b.JamUpdate <= '23:59:59' THEN b.xQty ELSE 0 END) AS [Jam_22_30]
FROM CTE_Base b
LEFT JOIN CTE_GedungTerbaru g 
    ON b.xMark = g.xMark AND g.rn = 1
LEFT JOIN CTE_PPC_Plan ppc 
    ON b.xMark = ppc.xMark AND b.rWork_ID = ppc.rWork_ID
GROUP BY 
    b.Tanggal,
    b.xMark,
    g.gedung,
    b.rWork_ID,
    ppc.Pekerjaan,
    ppc.nama_team_list,
    ppc.xTarget,
    ppc.qty_plan_total
ORDER BY 
    b.xMark ASC, 
    b.rWork_ID DESC;
    `;

    const result = await pool.request().query(query);

    return res.status(200).json({
      status: true,
      message: "Data TV Display berhasil diambil",
      data: result.recordset,
    });
  } catch (error) {
    console.error("Error TV Display Query:", error);
    return res.status(500).json({
      status: false,
      message: "Terjadi kesalahan internal server",
      error: error.message,
    });
  }
};

module.exports = {
  getTvDisplayData,
};