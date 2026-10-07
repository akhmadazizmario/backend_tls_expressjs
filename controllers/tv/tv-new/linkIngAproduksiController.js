const { SummaryReceive, JmlKaryawanLinking, JmlKaryawanSontex, sequelize } = require("../../../models");
const { sql, poolPromise } = require("../../../config/mssql");      // DB utama
const { sql: sql2, poolPromise2 } = require("../../../config/mssql2");

// exports.getTargetLinkingDay = async (req, res) => {
//   try {
//     const pool = await poolPromise; 
    
//     const sDate = new Date().toISOString().slice(0, 10); 

//     const result = await pool.request()
//       .input("sDate", sql.VarChar(10), sDate)
//       .query(`
//         DECLARE @currentDate DATETIME = CAST(@sDate AS DATE); 

//         WITH StyleInfo AS (
//             SELECT
//                 p.sID AS rPO_ID,
//                 i.mID AS rStyle_ID,
//                 i.xTagStr,
//                 MAX(i.xPOPrefix + i.xPOMark) +
//                 '(' +
//                 STUFF((
//                     SELECT '/' + i2.xPOMark
//                     FROM et_shipment i2 (NOLOCK)
//                     WHERE i2.mID = i.mID
//                       AND i2.xTagStr = i.xTagStr
//                     FOR XML PATH(''), TYPE
//                 ).value('.', 'varchar(max)'), 1, 1, '') +
//                 ')' AS xPOCombined,
//                 MAX(
//                     CASE
//                         WHEN LEN(i.xOKUser) > 1 THEN i.xOKUser
//                         ELSE i.xPOPrefix + i.xPOMark
//                     END
//                 ) AS xMark
//             FROM et_shipment i (NOLOCK)
//             INNER JOIN pt_prod p (NOLOCK) ON p.rShip_ID = i.sID
//             WHERE i.xStatus = 1
//             GROUP BY p.sID, i.mID, i.xTagStr
//         ),

//         GroupSource AS (
//             SELECT
//                 rStyle_ID,
//                 xTagStr,
//                 MAX(IdpGroup) AS IdpGroup
//             FROM ltx_idp_shipment (NOLOCK)
//             GROUP BY rStyle_ID, xTagStr
//         ),

//         HourlyOutput AS (
//             -- DATA DARI DEPT 10161 (LINKING)
//             SELECT 
//                 h.rDept_ID,
//                 h.rPO_ID, 
//                 CAST(h.sCreateDate AS DATE) as xDate,
//                 CAST(h.rPO_ID AS VARCHAR(50)) as xPOS, 
//                 h.sNumber as xStyleNo, 
//                 d.rEmpl_ID,
//                 d.rWork_ID,
//                 h.sCreateDate,
//                 d.xQty
//             FROM lt_sum_receive63 h (NOLOCK)
//             INNER JOIN lt_sum_receive63_card d (NOLOCK) ON h.sID = d.mID
//             WHERE CAST(h.sCreateDate AS DATE) = @currentDate 
//               AND h.rDept_ID = 10161

//             UNION ALL

//             -- DATA DARI DEPT 10221 (SONTEX)
//             SELECT 
//                 h.rDept_ID,
//                 h.rPO_ID, 
//                 CAST(h.sCreateDate AS DATE) as xDate,
//                 CAST(h.rPO_ID AS VARCHAR(50)) as xPOS, 
//                 h.sNumber as xStyleNo, 
//                 d.rEmpl_ID,
//                 d.rWork_ID,
//                 h.sCreateDate,
//                 d.xQty
//             FROM lt_sum_receive69 h (NOLOCK)
//             INNER JOIN lt_sum_receive69_card d (NOLOCK) ON h.sID = d.mID
//             WHERE CAST(h.sCreateDate AS DATE) = @currentDate 
//               AND h.rDept_ID = 10221
//         )

//         SELECT 
//             SI.xPOCombined AS xPO,
//             SI.xMark,
//             ISNULL(GS.IdpGroup, '') AS xIdpGroup,
//             o.xPOS,
//             o.xStyleNO,
//             dept.xName AS xDeptName,
//             w.xName AS xWorkName,
//             o.sCreateDate AS xDateTime,
//             dbo.lxfn_join_month(e.xJoinDate, @currentDate) AS xJoinMonth,
//             v.xTRealRate,
//             ROUND((v.xTRealRate / NULLIF(e.xInRate, 0)) * 100, 2) AS xConvertRate,
//             CAST(CASE 
//                 WHEN e.xGroup LIKE '%LINKING LINE A%' THEN 'LINE A' 
//                 WHEN e.xGroup LIKE '%LINKING LINE B%' THEN 'LINE B' 
//                 WHEN e.xGroup LIKE '%LINKING LINE C%' THEN 'LINE C'
//                 WHEN dept.xName LIKE '%SONTEX%' THEN 'SONTEX' -- Tambahan label jika perlu
//                 ELSE 'NONE' 
//             END AS VARCHAR(20)) AS xLine,					
//             CAST(e.xEmplCode AS VARCHAR(30)) AS xEmplCode,
//             e.xEmplName,
//             e.xGroup,
//             e.xJoinDate,
//             o.xQty AS xQty,
//             ROUND(o.xQty * ISNULL(t.xPrice, 0), 3) AS xMoney,
//             ROUND(ISNULL(t.xPrice, 0), 3) AS xPrice,
//             e.xInRate,
//             CAST(CASE WHEN e.xInRate >= 80 THEN
//                 CASE WHEN v.xTRealRate >= 80 THEN 'OK(>=80)'
//                      WHEN v.xTRealRate >= 60 THEN 'No Warning(60-79)'
//                      ELSE 'Warning(<60)'
//                 END					
//                 ELSE '***'
//             END AS VARCHAR(18)) AS xInfo,
//             ROUND(CASE WHEN ISNULL(t.xTarget, 0) <> 0 
//                        THEN o.xQty / (t.xTarget * ISNULL(NULLIF(h.xHour, 0), 7)) * 100 
//                        ELSE 0 END, 3) AS xRealRate,
//             ROUND(t.xTarget, 2) AS xTarget

//         FROM HourlyOutput o
//         LEFT JOIN StyleInfo SI ON o.rPO_ID = SI.rPO_ID
//         LEFT JOIN GroupSource GS ON SI.rStyle_ID = GS.rStyle_ID AND SI.xTagStr = GS.xTagStr
//         INNER JOIN (
//             SELECT 
//                 res.rEmpl_ID,
//                 ROUND(SUM(CASE WHEN ISNULL(p.xTarget, 0) <> 0 
//                                THEN res.xQty / (p.xTarget * ISNULL(NULLIF(j.xHour, 0), 7)) * 100 
//                                ELSE 0 END), 3) AS xTRealRate
//             FROM HourlyOutput res
//             LEFT JOIN zv_worktime(NOLOCK) j ON res.xDate = j.xDate AND res.rEmpl_ID = j.rEmpl_Id
//             LEFT JOIN ltx_target(NOLOCK) p ON CAST(res.xPOS AS VARCHAR(50)) = CAST(p.xPO AS VARCHAR(50)) 
//                                             AND res.rWork_ID = p.rWork_ID 
//                                             AND res.rDept_ID = p.rDept_ID
//             GROUP BY res.rEmpl_ID
//         ) v ON o.rEmpl_ID = v.rEmpl_ID

//         LEFT JOIN zt_working w ON o.rWork_ID = w.sID
//         LEFT JOIN zv_worktime h ON o.xDate = h.xDate AND o.rEmpl_ID = h.rEmpl_Id
//         LEFT JOIN zt_dept dept ON o.rDept_ID = dept.sID
//         LEFT JOIN dbo.lxff_employee_entry_rate(@currentDate) e ON o.rEmpl_ID = e.sID
//         LEFT JOIN ltx_target t ON CAST(o.xPOS AS VARCHAR(50)) = CAST(t.xPO AS VARCHAR(50)) 
//                                AND o.rWork_ID = t.rWork_ID 
//                                AND o.rDept_ID = t.rDept_ID

//         ORDER BY xLine, e.xGroup, e.xEmplName, o.sCreateDate;
//       `);

//     res.json({
//       status: "success",
//       filter: { date: sDate, departments: [10161, 10221] },
//       total: result.recordset.length,
//       data: result.recordset
//     });

//   } catch (error) {
//     console.error("Error getTargetLinkingDay:", error);
//     res.status(500).json({ status: "error", message: error.message });
//   }
// };

exports.getTargetLinkingDay = async (req, res) => {
  try {
    const pool = await poolPromise; 
    
    // Menggunakan tanggal hari ini
    const sDate = new Date().toISOString().slice(0, 10); 

    const result = await pool.request()
      .input("sDate", sql.VarChar(10), sDate)
      .query(`
        DECLARE @currentDate DATETIME = CAST(@sDate AS DATE); 
        
        -- 1. Menentukan periode aktif berdasarkan jam sistem saat ini (Real-time)
DECLARE @currentHour INT = DATEPART(HOUR, GETDATE());
DECLARE @activePeriode VARCHAR(20) = 
    CASE 
        WHEN @currentHour BETWEEN 6 AND 9 THEN 'JAM 10 AM'
        WHEN @currentHour BETWEEN 10 AND 13 THEN 'JAM 01 PM'
        WHEN @currentHour BETWEEN 14 AND 16 THEN 'JAM 04 PM'
        WHEN @currentHour BETWEEN 17 AND 20 THEN 'JAM 08 PM'
        ELSE 'JAM 11 PM'
    END;

WITH StyleInfo AS (
    SELECT
        p.sID AS rPO_ID,
        i.mID AS rStyle_ID,
        i.xTagStr,
        MAX(i.xPOPrefix + i.xPOMark) AS xPOName,
        MAX(i.xPOPrefix + i.xPOMark) + '(' +
        STUFF((
            SELECT '/' + i2.xPOMark
            FROM et_shipment i2 (NOLOCK)
            WHERE i2.mID = i.mID AND i2.xTagStr = i.xTagStr
            FOR XML PATH(''), TYPE
        ).value('.', 'varchar(max)'), 1, 1, '') + ')' AS xPOCombined,
        MAX(CASE WHEN LEN(i.xOKUser) > 1 THEN i.xOKUser ELSE i.xPOPrefix + i.xPOMark END) AS xMark
    FROM et_shipment i (NOLOCK)
    INNER JOIN pt_prod p (NOLOCK) ON p.rShip_ID = i.sID
    WHERE i.xStatus = 1
    GROUP BY p.sID, i.mID, i.xTagStr
),

HourlyOutput AS (
    SELECT 
        rDept_ID, rPO_ID, xDate, xPOS, xStyleNo, rEmpl_ID, rWork_ID, xPeriode,
        SUM(xQty) AS TotalQty,
        MAX(sCreateDate) AS xDateTime 
    FROM (
        SELECT h.rDept_ID, h.rPO_ID, CAST(h.sCreateDate AS DATE) as xDate,
               CAST(h.rPO_ID AS VARCHAR(50)) as xPOS, h.sNumber as xStyleNo, 
               d.rEmpl_ID, d.rWork_ID, h.sCreateDate, d.xQty,
               CASE 
                    WHEN DATEPART(HOUR, h.sCreateDate) BETWEEN 6 AND 9 THEN 'JAM 10 AM'
                    WHEN DATEPART(HOUR, h.sCreateDate) BETWEEN 10 AND 13 THEN 'JAM 01 PM'
                    WHEN DATEPART(HOUR, h.sCreateDate) BETWEEN 14 AND 16 THEN 'JAM 04 PM'
                    WHEN DATEPART(HOUR, h.sCreateDate) BETWEEN 17 AND 20 THEN 'JAM 08 PM'
                    ELSE 'JAM 11 PM'
               END AS xPeriode
        FROM lt_sum_receive63 h (NOLOCK)
        INNER JOIN lt_sum_receive63_card d (NOLOCK) ON h.sID = d.mID
        WHERE CAST(h.sCreateDate AS DATE) = @currentDate AND h.rDept_ID = 10161
        UNION ALL
        SELECT h.rDept_ID, h.rPO_ID, CAST(h.sCreateDate AS DATE) as xDate,
               CAST(h.rPO_ID AS VARCHAR(50)) as xPOS, h.sNumber as xStyleNo, 
               d.rEmpl_ID, d.rWork_ID, h.sCreateDate, d.xQty,
               CASE 
                    WHEN DATEPART(HOUR, h.sCreateDate) BETWEEN 6 AND 9 THEN 'JAM 10 AM'
                    WHEN DATEPART(HOUR, h.sCreateDate) BETWEEN 10 AND 13 THEN 'JAM 01 PM'
                    WHEN DATEPART(HOUR, h.sCreateDate) BETWEEN 14 AND 16 THEN 'JAM 04 PM'
                    WHEN DATEPART(HOUR, h.sCreateDate) BETWEEN 17 AND 20 THEN 'JAM 08 PM'
                    ELSE 'JAM 11 PM'
               END AS xPeriode
        FROM lt_sum_receive69 h (NOLOCK)
        INNER JOIN lt_sum_receive69_card d (NOLOCK) ON h.sID = d.mID
        WHERE CAST(h.sCreateDate AS DATE) = @currentDate AND h.rDept_ID = 10221
    ) RawData
    WHERE xPeriode = @activePeriode
    GROUP BY rDept_ID, rPO_ID, xDate, xPOS, xStyleNo, rEmpl_ID, rWork_ID, xPeriode
)

SELECT 
    SI.xPOCombined AS xPO,
    SI.xMark,
    o.xPeriode,
    o.xPOS,
    o.xStyleNO,
    dept.xName AS xDeptName,
    w.xName AS xWorkName,
    o.xDateTime,
    e.xEmplName,
    e.xGroup,
    e.xJoinDate,
    Calc.Mnth AS xJoinMonth,
    CAST(e.xEmplCode AS VARCHAR(30)) AS xEmplCode,
    ROUND(Eff.xEffRatio * 100, 0) AS [BebanTarget_%],
    o.TotalQty AS xQty,
    ROUND(ISNULL(t.xTarget, 0.0), 2) AS xTargetFull,
    ROUND((ISNULL(t.xTarget, 0.0) * Eff.xEffRatio) * 3.0, 2) AS xTarget3Jam,
    
    -- xRealRate (Per Baris Pekerjaan)
    ROUND(CASE 
        WHEN (ISNULL(t.xTarget, 0.0) * Eff.xEffRatio) <> 0 
        THEN o.TotalQty / ((ISNULL(t.xTarget, 0.0) * Eff.xEffRatio) * 3.0) * 100.0 
        ELSE 0 
    END, 3) AS xRealRate,

    -- xtRealRate (Total Akumulasi Per Karyawan)
    ROUND(SUM(
        CASE 
            WHEN (ISNULL(t.xTarget, 0.0) * Eff.xEffRatio) <> 0 
            THEN o.TotalQty / ((ISNULL(t.xTarget, 0.0) * Eff.xEffRatio) * 3.0) * 100.0 
            ELSE 0 
        END
    ) OVER(PARTITION BY e.xEmplCode), 3) AS xtRealRate,

    CAST(CASE WHEN e.xInRate >= 80 THEN
        CASE 
             WHEN (ROUND(CASE WHEN (ISNULL(t.xTarget, 0.0) * Eff.xEffRatio) <> 0 THEN o.TotalQty / ((ISNULL(t.xTarget, 0.0) * Eff.xEffRatio) * 3.0) * 100.0 ELSE 0 END, 3)) >= 80 THEN 'OK(>=80)'
             WHEN (ROUND(CASE WHEN (ISNULL(t.xTarget, 0.0) * Eff.xEffRatio) <> 0 THEN o.TotalQty / ((ISNULL(t.xTarget, 0.0) * Eff.xEffRatio) * 3.0) * 100.0 ELSE 0 END, 3)) >= 60 THEN 'No Warning(60-79)'
             ELSE 'Warning(<60)'
        END                     
        ELSE '***'
    END AS VARCHAR(18)) AS xInfo,

    ROUND(o.TotalQty * ISNULL(t.xPrice, 0.0), 3) AS xMoney,
    ROUND(ISNULL(t.xPrice, 0.0), 3) AS xPrice,
    h.xHour AS xWorkHour,
    CAST(CASE 
        WHEN e.xGroup LIKE '%LINKING LINE A%' THEN 'LINE A' 
        WHEN e.xGroup LIKE '%LINKING LINE B%' THEN 'LINE B' 
        WHEN e.xGroup LIKE '%LINKING LINE C%' THEN 'LINE C'
        WHEN dept.xName LIKE '%SONTEX%' THEN 'SONTEX' 
        ELSE 'NONE' 
    END AS VARCHAR(20)) AS xLine

FROM HourlyOutput o
LEFT JOIN StyleInfo SI ON o.rPO_ID = SI.rPO_ID
LEFT JOIN zt_working w ON o.rWork_ID = w.sID
LEFT JOIN zt_dept dept ON o.rDept_ID = dept.sID
LEFT JOIN dbo.lxff_employee_entry_rate(@currentDate) e ON o.rEmpl_ID = e.sID
LEFT JOIN (SELECT * FROM zv_worktime(NOLOCK) WHERE xDate = @currentDate) h ON o.rEmpl_ID = h.rEmpl_Id
LEFT JOIN ltx_target t ON LTRIM(RTRIM(SI.xPOName)) = LTRIM(RTRIM(t.xPO))
                       AND o.rWork_ID = t.rWork_ID 
                       AND o.rDept_ID = t.rDept_ID

CROSS APPLY (
    SELECT dbo.lxfn_join_month(e.xJoinDate, @currentDate) AS Mnth
) AS Calc
CROSS APPLY (
    SELECT CASE 
        WHEN Calc.Mnth < 3 THEN 0.40
        WHEN Calc.Mnth < 4 THEN 0.55
        WHEN Calc.Mnth < 5 THEN 0.65
        WHEN Calc.Mnth < 6 THEN 0.70
        WHEN Calc.Mnth < 7 THEN 0.80
        WHEN Calc.Mnth < 8 THEN 0.90
        ELSE 1.00 
    END AS xEffRatio
) AS Eff

ORDER BY o.xPeriode, xLine, e.xEmplName;
      `);

    res.json({
      status: "success",
      filter: { date: sDate, departments: [10161, 10221] },
      total: result.recordset.length,
      data: result.recordset
    });

  } catch (error) {
    console.error("Error getTargetLinkingDay:", error);
    res.status(500).json({ status: "error", message: error.message });
  }
};

exports.getTargetSontexDay = async (req, res) => {
  try {
    const pool = await poolPromise; 
    
    // Menggunakan tanggal hari ini
    const sDate = new Date().toISOString().slice(0, 10); 

    const result = await pool.request()
      .input("sDate", sql.VarChar(10), sDate)
      .query(`
        DECLARE @currentDate DATETIME = CAST(@sDate AS DATE); 
        
        -- 1. Menentukan periode aktif berdasarkan jam sistem saat ini
        DECLARE @currentHour INT = DATEPART(HOUR, GETDATE());
        DECLARE @activePeriode VARCHAR(20) = 
            CASE 
                WHEN @currentHour BETWEEN 6 AND 9 THEN 'JAM 10 AM'
                WHEN @currentHour BETWEEN 10 AND 13 THEN 'JAM 01 PM'
                WHEN @currentHour BETWEEN 14 AND 16 THEN 'JAM 04 PM'
                WHEN @currentHour BETWEEN 17 AND 20 THEN 'JAM 08 PM'
                ELSE 'JAM 11 PM'
            END;

        WITH StyleInfo AS (
            SELECT
                p.sID AS rPO_ID,
                i.mID AS rStyle_ID,
                i.xTagStr,
                MAX(i.xPOPrefix + i.xPOMark) AS xPOName,
                MAX(i.xPOPrefix + i.xPOMark) + '(' +
                STUFF((
                    SELECT '/' + i2.xPOMark
                    FROM et_shipment i2 (NOLOCK)
                    WHERE i2.mID = i.mID AND i2.xTagStr = i.xTagStr
                    FOR XML PATH(''), TYPE
                ).value('.', 'varchar(max)'), 1, 1, '') + ')' AS xPOCombined,
                MAX(CASE WHEN LEN(i.xOKUser) > 1 THEN i.xOKUser ELSE i.xPOPrefix + i.xPOMark END) AS xMark
            FROM et_shipment i (NOLOCK)
            INNER JOIN pt_prod p (NOLOCK) ON p.rShip_ID = i.sID
            WHERE i.xStatus = 1
            GROUP BY p.sID, i.mID, i.xTagStr
        ),

        HourlyOutput AS (
            SELECT 
                rDept_ID, rPO_ID, xDate, xPOS, xStyleNo, rEmpl_ID, rWork_ID, xPeriode,
                SUM(xQty) AS TotalQty,
                MAX(sCreateDate) AS xDateTime 
            FROM (
                -- KHUSUS SONTEX (Dept 10221)
                SELECT h.rDept_ID, h.rPO_ID, CAST(h.sCreateDate AS DATE) as xDate,
                       CAST(h.rPO_ID AS VARCHAR(50)) as xPOS, h.sNumber as xStyleNo, 
                       d.rEmpl_ID, d.rWork_ID, h.sCreateDate, d.xQty,
                       CASE 
                            WHEN DATEPART(HOUR, h.sCreateDate) BETWEEN 6 AND 9 THEN 'JAM 10 AM'
                            WHEN DATEPART(HOUR, h.sCreateDate) BETWEEN 10 AND 13 THEN 'JAM 01 PM'
                            WHEN DATEPART(HOUR, h.sCreateDate) BETWEEN 14 AND 16 THEN 'JAM 04 PM'
                            WHEN DATEPART(HOUR, h.sCreateDate) BETWEEN 17 AND 20 THEN 'JAM 08 PM'
                            ELSE 'JAM 11 PM'
                       END AS xPeriode
                FROM lt_sum_receive69 h (NOLOCK)
                INNER JOIN lt_sum_receive69_card d (NOLOCK) ON h.sID = d.mID
                WHERE CAST(h.sCreateDate AS DATE) = @currentDate AND h.rDept_ID = 10221
            ) RawData
            WHERE xPeriode = @activePeriode
            GROUP BY rDept_ID, rPO_ID, xDate, xPOS, xStyleNo, rEmpl_ID, rWork_ID, xPeriode
        )

        SELECT 
            SI.xPOCombined AS xPO,
            SI.xMark,
            o.xPeriode,
            o.xPOS,
            o.xStyleNO,
            dept.xName AS xDeptName,
            w.xName AS xWorkName,
            o.xDateTime,
            e.xEmplName,
            e.xGroup,
            e.xJoinDate,
            Calc.Mnth AS xJoinMonth,
            CAST(e.xEmplCode AS VARCHAR(30)) AS xEmplCode,
            ROUND(Eff.xEffRatio * 100, 0) AS [BebanTarget_%],
            o.TotalQty AS xQty,
            ROUND(ISNULL(t.xTarget, 0.0), 2) AS xTargetFull,
            ROUND((ISNULL(t.xTarget, 0.0) * Eff.xEffRatio) * 3.0, 2) AS xTarget3Jam,
            
            ROUND(CASE 
                WHEN (ISNULL(t.xTarget, 0.0) * Eff.xEffRatio) <> 0 
                THEN o.TotalQty / ((ISNULL(t.xTarget, 0.0) * Eff.xEffRatio) * 3.0) * 100.0 
                ELSE 0 
            END, 3) AS xRealRate,

            ROUND(SUM(
                CASE 
                    WHEN (ISNULL(t.xTarget, 0.0) * Eff.xEffRatio) <> 0 
                    THEN o.TotalQty / ((ISNULL(t.xTarget, 0.0) * Eff.xEffRatio) * 3.0) * 100.0 
                    ELSE 0 
                END
            ) OVER(PARTITION BY e.xEmplCode), 3) AS xtRealRate,

            CAST(CASE WHEN e.xInRate >= 80 THEN
                CASE 
                     WHEN (ROUND(CASE WHEN (ISNULL(t.xTarget, 0.0) * Eff.xEffRatio) <> 0 THEN o.TotalQty / ((ISNULL(t.xTarget, 0.0) * Eff.xEffRatio) * 3.0) * 100.0 ELSE 0 END, 3)) >= 80 THEN 'OK(>=80)'
                     WHEN (ROUND(CASE WHEN (ISNULL(t.xTarget, 0.0) * Eff.xEffRatio) <> 0 THEN o.TotalQty / ((ISNULL(t.xTarget, 0.0) * Eff.xEffRatio) * 3.0) * 100.0 ELSE 0 END, 3)) >= 60 THEN 'No Warning(60-79)'
                     ELSE 'Warning(<60)'
                END                     
                ELSE '***'
            END AS VARCHAR(18)) AS xInfo,

            ROUND(o.TotalQty * ISNULL(t.xPrice, 0.0), 3) AS xMoney,
            ROUND(ISNULL(t.xPrice, 0.0), 3) AS xPrice,
            h.xHour AS xWorkHour,
            CAST('SONTEX' AS VARCHAR(20)) AS xLine

        FROM HourlyOutput o
        LEFT JOIN StyleInfo SI ON o.rPO_ID = SI.rPO_ID
        LEFT JOIN zt_working w ON o.rWork_ID = w.sID
        LEFT JOIN zt_dept dept ON o.rDept_ID = dept.sID
        LEFT JOIN dbo.lxff_employee_entry_rate(@currentDate) e ON o.rEmpl_ID = e.sID
        LEFT JOIN (SELECT * FROM zv_worktime(NOLOCK) WHERE xDate = @currentDate) h ON o.rEmpl_ID = h.rEmpl_Id
        LEFT JOIN ltx_target t ON LTRIM(RTRIM(SI.xPOName)) = LTRIM(RTRIM(t.xPO))
                               AND o.rWork_ID = t.rWork_ID 
                               AND o.rDept_ID = t.rDept_ID

        CROSS APPLY (
            SELECT 
                DATEDIFF(WEEK, e.xJoinDate, @currentDate) AS Wk,
                dbo.lxfn_join_month(e.xJoinDate, @currentDate) AS Mnth
        ) AS Calc
        CROSS APPLY (
            SELECT CASE 
                WHEN Calc.Wk <= 2 THEN 0.30   -- 0-2 Minggu 30%
                WHEN Calc.Wk <= 4 THEN 0.50   -- 3-4 Minggu 50%
                WHEN Calc.Mnth <= 2 THEN 0.70  -- 1-2 Bulan 70%
                WHEN Calc.Mnth <= 3 THEN 0.80  -- 2-3 Bulan 80%
                ELSE 1.00                      -- > 3 Bulan 100%
            END AS xEffRatio
        ) AS Eff

        ORDER BY o.xPeriode, e.xEmplName;
      `);

    res.json({
      status: "success",
      filter: { date: sDate, department: "SONTEX (10221)" },
      total: result.recordset.length,
      data: result.recordset
    });

  } catch (error) {
    console.error("Error getTargetSontexDay:", error);
    res.status(500).json({ status: "error", message: error.message });
  }
};

// exports.getTargetSulamDay = async (req, res) => {
//   try {
//     const pool = await poolPromise;
    
//     // Ambil tanggal hari ini (YYYY-MM-DD)
//     const sDate = new Date().toISOString().slice(0, 10);

//     const result = await pool.request()
//       .input("pDate", sql.VarChar(10), sDate)
//       .input("pDeptID", sql.Int, 10266) // ID Departemen SULAM
//       .query(`
//         DECLARE @currentDate DATETIME = CAST(@pDate AS DATE);

//         --------------------------------------------------------------
//         -- 1. CTE untuk format PO gabungan (Agar sama dengan Linking/Sontex)
//         --------------------------------------------------------------
//         WITH StyleInfo AS (
//     SELECT
//         p.sID AS rPO_ID,
//         i.mID AS rStyle_ID,
//         i.xTagStr,
//         MAX(i.xPOPrefix + i.xPOMark) AS xPOName,
//         MAX(i.xPOPrefix + i.xPOMark) + '(' +
//         STUFF((
//             SELECT '/' + i2.xPOMark
//             FROM et_shipment i2 WITH (NOLOCK)
//             WHERE i2.mID = i.mID AND i2.xTagStr = i.xTagStr
//             FOR XML PATH(''), TYPE
//         ).value('.', 'varchar(max)'), 1, 1, '') + ')' AS xPOCombined,
//         MAX(CASE WHEN LEN(i.xOKUser) > 1 THEN i.xOKUser ELSE i.xPOPrefix + i.xPOMark END) AS xMark
//     FROM et_shipment i WITH (NOLOCK)
//     INNER JOIN pt_prod p WITH (NOLOCK) ON p.rShip_ID = i.sID
//     WHERE i.xStatus = 1
//     GROUP BY p.sID, i.mID, i.xTagStr
// ),

// --------------------------------------------------------------
// -- 2. CTE HourlyOutput dengan Logika Periode Jam
// --------------------------------------------------------------
// HourlyOutput AS (
//     SELECT 
//         rDept_ID, rPO_ID, xDate, xPOS, rEmpl_ID, rWork_ID, xPeriode,
//         SUM(xQty) AS TotalQty,
//         MAX(sCreateDate) AS xDateTime 
//     FROM (
//         SELECT 
//             h.rDept_ID, 
//             h.rPO_ID, 
//             CAST(h.xDate AS DATE) as xDate,
//             CAST(h.rPO_ID AS VARCHAR(50)) as xPOS, 
//             h.rEmpl_ID, 
//             h.rWork_ID, 
//             h.sCreateDate, 
//             h.xQty,
//             CASE 
//                 WHEN DATEPART(HOUR, h.sCreateDate) BETWEEN 6 AND 10 THEN 'JAM 10 AM'
//                 WHEN DATEPART(HOUR, h.sCreateDate) BETWEEN 11 AND 13 THEN 'JAM 02 PM'
//                 WHEN DATEPART(HOUR, h.sCreateDate) BETWEEN 14 AND 17 THEN 'JAM 05 PM'
//                 WHEN DATEPART(HOUR, h.sCreateDate) BETWEEN 16 AND 20 THEN 'JAM 08 PM'
//                 ELSE 'JAM 11 PM'
//             END AS xPeriode
//         FROM lt_qty_receive h WITH (NOLOCK)
//         WHERE CAST(h.xDate AS DATE) = @currentDate 
//           AND h.rDept_ID = @pDeptID
//     ) RawData
//     GROUP BY rDept_ID, rPO_ID, xDate, xPOS, rEmpl_ID, rWork_ID, xPeriode
// )

// --------------------------------------------------------------
// -- 3. Kueri Utama (Final Output)
// --------------------------------------------------------------
// SELECT 
//     SI.xPOCombined AS xPO,
//     SI.xMark,
//     o.xPeriode,
//     o.xPOS,
//     d.xName AS xDeptName,
//     w.xName AS xWorkName,
//     o.xDateTime,
//     e.xEmplName,
//     e.xGroup,
//     e.xJoinDate,
//     dbo.lxfn_join_month(e.xJoinDate, @currentDate) AS xJoinMonth,
//     o.TotalQty AS xQty,
    
//     -- Target per Jam
//     ROUND(ISNULL(t.xTarget, 0.0), 2) AS xTarget,
    
//     -- Real Rate: Qty / (Target * Hour)
//     ROUND(CASE WHEN ISNULL(t.xTarget, 0.0) <> 0 
//                THEN o.TotalQty / (ISNULL(t.xTarget, 0.0) * CASE WHEN ISNULL(h.xHour, 0) > 0 THEN h.xHour ELSE 7 END) * 100.0 
//                ELSE 0 END, 3) AS xRealRate,

//     -- Logika Info/Warning
//     CAST(CASE WHEN e.xInRate >= 80 THEN
//         CASE 
//              WHEN (ROUND(CASE WHEN ISNULL(t.xTarget, 0.0) <> 0 THEN o.TotalQty / (ISNULL(t.xTarget, 0.0) * CASE WHEN ISNULL(h.xHour, 0) > 0 THEN h.xHour ELSE 7 END) * 100.0 ELSE 0 END, 3)) >= 80 THEN 'OK(>=80)'
//              WHEN (ROUND(CASE WHEN ISNULL(t.xTarget, 0.0) <> 0 THEN o.TotalQty / (ISNULL(t.xTarget, 0.0) * CASE WHEN ISNULL(h.xHour, 0) > 0 THEN h.xHour ELSE 7 END) * 100.0 ELSE 0 END, 3)) >= 60 THEN 'No Warning(60-79)'
//              ELSE 'Warning(<60)'
//         END                    
//         ELSE '***'
//     END AS VARCHAR(18)) AS xInfo,

//     ROUND(o.TotalQty * ISNULL(t.xPrice, 0.0), 3) AS xMoney,
//     ROUND(ISNULL(t.xPrice, 0.0), 3) AS xPrice,
//     h.xHour, 
//     CAST(CASE 
//         WHEN e.xGroup LIKE '%SULAM LINE%' THEN REPLACE(e.xGroup, 'SULAM ', '')
//         ELSE 'NONE' 
//     END AS VARCHAR(20)) AS xLine

// FROM HourlyOutput o
// LEFT JOIN StyleInfo SI ON o.rPO_ID = SI.rPO_ID
// LEFT JOIN zt_working w ON o.rWork_ID = w.sID
// LEFT JOIN zt_dept d ON o.rDept_ID = d.sID
// LEFT JOIN dbo.lxff_employee_entry_rate(@currentDate) e ON o.rEmpl_ID = e.sID
// LEFT JOIN (SELECT * FROM zv_worktime WITH (NOLOCK) WHERE xDate = @currentDate) h ON o.rEmpl_ID = h.rEmpl_Id
// LEFT JOIN ltx_target t ON LTRIM(RTRIM(SI.xPOName)) = LTRIM(RTRIM(t.xPO))
//                        AND o.rWork_ID = t.rWork_ID 
//                        AND o.rDept_ID = t.rDept_ID

// ORDER BY o.xPeriode, xLine, e.xEmplName;
//       `);

//     res.json({
//       status: "success",
//       filter: { 
//         date: sDate, 
//         deptId: 10266,
//         deptName: "SULAM" 
//       },
//       total: result.recordset.length,
//       data: result.recordset
//     });

//   } catch (error) {
//     console.error("Error getTargetSulamDay:", error);
//     res.status(500).json({ status: "error", message: error.message });
//   }
// };


exports.getTargetSulamDay = async (req, res) => {
  try {
    const pool = await poolPromise;
    
    // Ambil tanggal hari ini (YYYY-MM-DD)
    const now = new Date();
    const sDate = now.getFullYear() + '-' + 
                  String(now.getMonth() + 1).padStart(2, '0') + '-' + 
                  String(now.getDate()).padStart(2, '0');

    const result = await pool.request()
      .input("pDate", sql.VarChar(10), sDate)
      .input("pDeptID", sql.Int, 10266) // ID Departemen SULAM
      .query(`
        DECLARE @currentDate DATETIME = CAST(@pDate AS DATE);
        DECLARE @currentHour INT = DATEPART(HOUR, GETDATE());

        -- 1. Tentukan Periode Aktif berdasarkan jam server sekarang
        DECLARE @activePeriode VARCHAR(20) = 
            CASE 
                WHEN @currentHour BETWEEN 6 AND 10 THEN 'JAM 10 AM'
                WHEN @currentHour BETWEEN 11 AND 13 THEN 'JAM 02 PM'
                WHEN @currentHour BETWEEN 14 AND 17 THEN 'JAM 05 PM'
                WHEN @currentHour BETWEEN 18 AND 20 THEN 'JAM 08 PM'
                ELSE 'JAM 11 PM'
            END;

        --------------------------------------------------------------
        -- 1. CTE untuk format PO gabungan
        --------------------------------------------------------------
        WITH StyleInfo AS (
            SELECT
                p.sID AS rPO_ID,
                i.mID AS rStyle_ID,
                i.xTagStr,
                MAX(i.xPOPrefix + i.xPOMark) AS xPOName,
                MAX(i.xPOPrefix + i.xPOMark) + '(' +
                STUFF((
                    SELECT '/' + i2.xPOMark
                    FROM et_shipment i2 WITH (NOLOCK)
                    WHERE i2.mID = i.mID AND i2.xTagStr = i.xTagStr
                    FOR XML PATH(''), TYPE
                ).value('.', 'varchar(max)'), 1, 1, '') + ')' AS xPOCombined,
                MAX(CASE WHEN LEN(i.xOKUser) > 1 THEN i.xOKUser ELSE i.xPOPrefix + i.xPOMark END) AS xMark
            FROM et_shipment i WITH (NOLOCK)
            INNER JOIN pt_prod p WITH (NOLOCK) ON p.rShip_ID = i.sID
            WHERE i.xStatus = 1
            GROUP BY p.sID, i.mID, i.xTagStr
        ),

        --------------------------------------------------------------
        -- 2. CTE HourlyOutput dengan Logika Periode Jam
        --------------------------------------------------------------
        HourlyOutput AS (
            SELECT 
                rDept_ID, rPO_ID, xDate, xPOS, rEmpl_ID, rWork_ID, xPeriode,
                SUM(xQty) AS TotalQty,
                MAX(sCreateDate) AS xDateTime 
            FROM (
                SELECT 
                    h.rDept_ID, 
                    h.rPO_ID, 
                    CAST(h.xDate AS DATE) as xDate,
                    CAST(h.rPO_ID AS VARCHAR(50)) as xPOS, 
                    h.rEmpl_ID, 
                    h.rWork_ID, 
                    h.sCreateDate, 
                    h.xQty,
                    CASE 
                        WHEN DATEPART(HOUR, h.sCreateDate) BETWEEN 6 AND 10 THEN 'JAM 10 AM'
                        WHEN DATEPART(HOUR, h.sCreateDate) BETWEEN 11 AND 13 THEN 'JAM 02 PM'
                        WHEN DATEPART(HOUR, h.sCreateDate) BETWEEN 14 AND 17 THEN 'JAM 05 PM'
                        WHEN DATEPART(HOUR, h.sCreateDate) BETWEEN 18 AND 20 THEN 'JAM 08 PM'
                        ELSE 'JAM 11 PM'
                    END AS xPeriode
                FROM lt_qty_receive h WITH (NOLOCK)
                WHERE CAST(h.xDate AS DATE) = @currentDate 
                  AND h.rDept_ID = @pDeptID
            ) RawData
            GROUP BY rDept_ID, rPO_ID, xDate, xPOS, rEmpl_ID, rWork_ID, xPeriode
        )

        --------------------------------------------------------------
        -- 3. Kueri Utama dengan Filter Periode Aktif
        --------------------------------------------------------------
        SELECT 
            SI.xPOCombined AS xPO,
            SI.xMark,
            o.xPeriode,
            o.xPOS,
            d.xName AS xDeptName,
            w.xName AS xWorkName,
            o.xDateTime,
            e.xEmplName,
            e.xEmplCode,
            e.xGroup,
            e.xJoinDate,
            dbo.lxfn_join_month(e.xJoinDate, @currentDate) AS xJoinMonth,
            o.TotalQty AS xQty,
            ROUND(ISNULL(t.xTarget, 0.0), 2) AS xTarget,
            ROUND(ISNULL(t.xTarget, 0.0) * 3, 0) AS xTarget3Jam,
            
            ROUND(CASE WHEN ISNULL(t.xTarget, 0.0) <> 0 
                       THEN o.TotalQty / (ISNULL(t.xTarget, 0.0) * CASE WHEN ISNULL(h.xHour, 0) > 0 THEN h.xHour ELSE 1 END) * 100.0 
                       ELSE 0 END, 2) AS xRealRate,

            ROUND(CASE WHEN ISNULL(t.xTarget, 0.0) > 0 
                       THEN (o.TotalQty / (ISNULL(t.xTarget, 0.0) * 3)) * 100.0 
                       ELSE 0 END, 2) AS xTRealRate,

            CAST(CASE 
                WHEN (CASE WHEN ISNULL(t.xTarget, 0.0) > 0 THEN (o.TotalQty / (ISNULL(t.xTarget, 0.0) * 3)) * 100.0 ELSE 0 END) >= 80 THEN 'OK(>=80)'
                WHEN (CASE WHEN ISNULL(t.xTarget, 0.0) > 0 THEN (o.TotalQty / (ISNULL(t.xTarget, 0.0) * 3)) * 100.0 ELSE 0 END) >= 60 THEN 'No Warning(60-79)'
                ELSE 'Warning(<60)'
            END AS VARCHAR(18)) AS xInfo,

            h.xHour, 
            CAST(CASE 
                WHEN e.xGroup LIKE '%SULAM LINE%' THEN REPLACE(e.xGroup, 'SULAM ', '')
                ELSE e.xGroup 
            END AS VARCHAR(50)) AS xLine

        FROM HourlyOutput o
        LEFT JOIN StyleInfo SI ON o.rPO_ID = SI.rPO_ID
        LEFT JOIN zt_working w ON o.rWork_ID = w.sID
        LEFT JOIN zt_dept d ON o.rDept_ID = d.sID
        LEFT JOIN dbo.lxff_employee_entry_rate(@currentDate) e ON o.rEmpl_ID = e.sID
        LEFT JOIN (SELECT * FROM zv_worktime WITH (NOLOCK) WHERE xDate = @currentDate) h ON o.rEmpl_ID = h.rEmpl_Id
        LEFT JOIN ltx_target t ON LTRIM(RTRIM(SI.xPOName)) = LTRIM(RTRIM(t.xPO))
                               AND o.rWork_ID = t.rWork_ID 
                               AND o.rDept_ID = t.rDept_ID
        
        -- 🔥 FILTER UTAMA: Hanya proses SULAM dan Periode yang sedang berjalan
        WHERE w.xName = 'SULAM' 
          AND o.xPeriode = @activePeriode

        ORDER BY xLine, e.xEmplName;
      `);

    res.json({
      status: "success",
      currentActivePeriode: result.recordset.length > 0 ? result.recordset[0].xPeriode : "No Data",
      filter: { 
        date: sDate, 
        deptId: 10266,
        deptName: "SULAM",
        process: "SULAM"
      },
      total: result.recordset.length,
      data: result.recordset
    });

  } catch (error) {
    console.error("Error getTargetSulamDay:", error);
    res.status(500).json({ status: "error", message: error.message });
  }
};


// exports.getTargetSewingLODay = async (req, res) => {
//   try {
//     const pool = await poolPromise;
    
//     // Ambil tanggal hari ini (YYYY-MM-DD)
//     const sDate = new Date().toISOString().slice(0, 10);

//     const result = await pool.request()
//       .input("pDate", sql.VarChar(10), sDate)
//       .input("pDeptID", sql.Int, 10264) // ID Departemen Sewing LO
//       .query(`
//         DECLARE @currentDate DATETIME = CAST(@pDate AS DATE);

//         --- 1. CTE untuk mengambil data dari tabel lt_qty_receive ---
//         WITH HourlyOutput AS (
//             SELECT 
//                 h.rDept_ID,
//                 CAST(h.xDate AS DATE) as xDate,
//                 CAST(h.rPO_ID AS VARCHAR(50)) as xPO, 
//                 h.rEmpl_ID,
//                 h.rWork_ID,
//                 h.sCreateDate as sCreateDate, 
//                 h.xQty
//             FROM lt_qty_receive h (NOLOCK)
//             WHERE CAST(h.xDate AS DATE) = @currentDate 
//               AND h.rDept_ID = @pDeptID
//         )

//         --------------------
//         -- 2. Kueri Utama --
//         --------------------
//         SELECT 
//             o.xPO,
//             d.xName AS xDeptName,
//             w.xName AS xWorkName,
//             o.sCreateDate AS xDateTime,
//             dbo.lxfn_join_month(e.xJoinDate, @currentDate) AS xJoinMonth,
//             v.xTRealRate,
//             ROUND((v.xTRealRate / NULLIF(e.xInRate, 0)) * 100, 2) AS xConvertRate,
//             -- Logika Line: Menghapus kata 'SULAM ' agar lebih ringkas di display
//             CAST(CASE 
//                 WHEN e.xGroup LIKE '%Sewing Lo LINE%' THEN REPLACE(e.xGroup, 'Sewing Lo ', '')
//                 ELSE 'NONE' 
//             END AS VARCHAR(20)) AS xLine,                    
//             CAST(e.xEmplCode AS VARCHAR(30)) AS xEmplCode,
//             e.xEmplName,
//             e.xGroup,
//             e.xJoinDate,
//             o.xQty AS xQty,
//             ROUND(o.xQty * ISNULL(t.xPrice, 0), 3) AS xMoney,
//             ROUND(ISNULL(t.xPrice, 0), 3) AS xPrice,
//             e.xInRate,
//             CAST(CASE WHEN e.xInRate >= 80 THEN
//                 CASE WHEN v.xTRealRate >= 80 THEN 'OK(>=80)'
//                      WHEN v.xTRealRate >= 60 THEN 'No Warning(60-79)'
//                      ELSE 'Warning(<60)'
//                 END                 
//                 ELSE '***'
//             END AS VARCHAR(18)) AS xInfo,
//             ROUND(CASE WHEN ISNULL(t.xTarget, 0) <> 0 
//                         THEN o.xQty / (t.xTarget * ISNULL(NULLIF(h.xHour, 0), 7)) * 100 
//                         ELSE 0 END, 3) AS xRealRate,
//             ROUND(t.xTarget, 2) AS xTarget

//         FROM HourlyOutput o
//         -- Subquery Efisiensi Total per Karyawan
//         INNER JOIN (
//             SELECT 
//                 res.rEmpl_ID,
//                 ROUND(SUM(CASE WHEN ISNULL(p.xTarget, 0) <> 0 
//                                 THEN res.xQty / (p.xTarget * ISNULL(NULLIF(j.xHour, 0), 7)) * 100 
//                                 ELSE 0 END), 3) AS xTRealRate
//             FROM HourlyOutput res
//             LEFT JOIN zv_worktime(NOLOCK) j ON res.xDate = j.xDate AND res.rEmpl_ID = j.rEmpl_Id
//             LEFT JOIN ltx_target(NOLOCK) p ON CAST(res.xPO AS VARCHAR(50)) = CAST(p.xPO AS VARCHAR(50)) 
//                                             AND res.rWork_ID = p.rWork_ID 
//                                             AND res.rDept_ID = p.rDept_ID
//             GROUP BY res.rEmpl_ID
//         ) v ON o.rEmpl_ID = v.rEmpl_ID

//         LEFT JOIN zt_working w ON o.rWork_ID = w.sID
//         LEFT JOIN zv_worktime h ON o.xDate = h.xDate AND o.rEmpl_ID = h.rEmpl_Id
//         LEFT JOIN zt_dept d ON o.rDept_ID = d.sID
//         LEFT JOIN dbo.lxff_employee_entry_rate(@currentDate) e ON o.rEmpl_ID = e.sID
//         LEFT JOIN ltx_target t ON CAST(o.xPO AS VARCHAR(50)) = CAST(t.xPO AS VARCHAR(50)) 
//                                AND o.rWork_ID = t.rWork_ID 
//                                AND o.rDept_ID = t.rDept_ID

//         ORDER BY xLine, e.xGroup, e.xEmplName, o.sCreateDate;
//       `);

//     res.json({
//       status: "success",
//       filter: { 
//         date: sDate, 
//         deptId: 10266,
//         deptName: "SULAM" 
//       },
//       total: result.recordset.length,
//       data: result.recordset
//     });

//   } catch (error) {
//     console.error("Error getTargetSulamDay:", error);
//     res.status(500).json({ status: "error", message: error.message });
//   }
// };


// exports.getTargetSewingDay = async (req, res) => {
//   try {
//     const pool = await poolPromise;
    
//     // Ambil tanggal hari ini (YYYY-MM-DD)
//     const sDate = new Date().toISOString().slice(0, 10);

//     const result = await pool.request()
//       .input("pDate", sql.VarChar(10), sDate)
//       .input("pDeptID", sql.Int, 10221) // ID Departemen Sewing
//       .query(`
//         DECLARE @currentDate DATETIME = CAST(@pDate AS DATE);

//         --------------------------------------------------------------------
//         -- 1. CTE untuk format PO gabungan (Agar sama dengan Linking/Sontex)
//         --------------------------------------------------------------------
//         WITH StyleInfo AS (
//             SELECT
//                 p.sID AS rPO_ID,
//                 i.mID AS rStyle_ID,
//                 i.xTagStr,
//                 MAX(i.xPOPrefix + i.xPOMark) +
//                 '(' +
//                 STUFF((
//                     SELECT '/' + i2.xPOMark
//                     FROM et_shipment i2 WITH (NOLOCK)
//                     WHERE i2.mID = i.mID
//                       AND i2.xTagStr = i.xTagStr
//                     FOR XML PATH(''), TYPE
//                 ).value('.', 'varchar(max)'), 1, 1, '') +
//                 ')' AS xPOCombined,
//                 MAX(CASE WHEN LEN(i.xOKUser) > 1 THEN i.xOKUser ELSE i.xPOPrefix + i.xPOMark END) AS xMark
//             FROM et_shipment i WITH (NOLOCK)
//             INNER JOIN pt_prod p WITH (NOLOCK) ON p.rShip_ID = i.sID
//             WHERE i.xStatus = 1
//             GROUP BY p.sID, i.mID, i.xTagStr
//         ),

//         HourlyOutput AS (
//             SELECT 
//                 h.rDept_ID,
//                 CAST(h.xDate AS DATE) as xDate,
//                 h.rPO_ID, 
//                 CAST(h.rPO_ID AS VARCHAR(50)) as xPOS, 
//                 h.rEmpl_ID,
//                 h.rWork_ID,
//                 h.sCreateDate as sCreateDate, 
//                 h.xQty
//             FROM lt_qty_receive h WITH (NOLOCK)
//             WHERE CAST(h.xDate AS DATE) = @currentDate 
//               AND h.rDept_ID = @pDeptID
//         )

//         --------------------------------------------------------------
//         -- 2. Kueri Utama
//         --------------------------------------------------------------
//         SELECT 
//             ISNULL(SI.xPOCombined, o.xPOS) AS xPO,
//             SI.xMark,
//             d.xName AS xDeptName,
//             w.xName AS xWorkName,
//             o.sCreateDate AS xDateTime,
//             dbo.lxfn_join_month(e.xJoinDate, @currentDate) AS xJoinMonth,
//             v.xTRealRate,
//             ROUND((v.xTRealRate / NULLIF(e.xInRate, 0)) * 100, 2) AS xConvertRate,
//             CAST(CASE 
//                 WHEN e.xGroup LIKE '%SULAM LINE%' THEN REPLACE(e.xGroup, 'SULAM ', '')
//                 ELSE 'NONE' 
//             END AS VARCHAR(20)) AS xLine,                    
//             CAST(e.xEmplCode AS VARCHAR(30)) AS xEmplCode,
//             e.xEmplName,
//             e.xGroup,
//             e.xJoinDate,
//             o.xQty AS xQty,
//             ROUND(o.xQty * ISNULL(t.xPrice, 0), 3) AS xMoney,
//             ROUND(ISNULL(t.xPrice, 0), 3) AS xPrice,
//             e.xInRate,
//             CAST(CASE WHEN e.xInRate >= 80 THEN
//                 CASE WHEN v.xTRealRate >= 80 THEN 'OK(>=80)'
//                      WHEN v.xTRealRate >= 60 THEN 'No Warning(60-79)'
//                      ELSE 'Warning(<60)'
//                 END                 
//                 ELSE '***'
//             END AS VARCHAR(18)) AS xInfo,
//             ROUND(CASE WHEN ISNULL(t.xTarget, 0) <> 0 
//                         THEN o.xQty / (t.xTarget * ISNULL(NULLIF(h.xHour, 0), 7)) * 100 
//                         ELSE 0 END, 3) AS xRealRate,
//             ROUND(t.xTarget, 2) AS xTarget

//         FROM HourlyOutput o
//         LEFT JOIN StyleInfo SI ON o.rPO_ID = SI.rPO_ID
//         INNER JOIN (
//             SELECT 
//                 res.rEmpl_ID,
//                 ROUND(SUM(CASE WHEN ISNULL(p.xTarget, 0) <> 0 
//                                 THEN res.xQty / (p.xTarget * ISNULL(NULLIF(j.xHour, 0), 7)) * 100 
//                                 ELSE 0 END), 3) AS xTRealRate
//             FROM HourlyOutput res
//             LEFT JOIN zv_worktime j WITH (NOLOCK) ON res.xDate = j.xDate AND res.rEmpl_ID = j.rEmpl_Id
//             LEFT JOIN ltx_target p WITH (NOLOCK) ON res.xPOS = CAST(p.xPO AS VARCHAR(50)) 
//                                                 AND res.rWork_ID = p.rWork_ID 
//                                                 AND res.rDept_ID = p.rDept_ID
//             GROUP BY res.rEmpl_ID
//         ) v ON o.rEmpl_ID = v.rEmpl_ID

//         LEFT JOIN zt_working w ON o.rWork_ID = w.sID
//         LEFT JOIN zv_worktime h ON o.xDate = h.xDate AND o.rEmpl_ID = h.rEmpl_Id
//         LEFT JOIN zt_dept d ON o.rDept_ID = d.sID
//         LEFT JOIN dbo.lxff_employee_entry_rate(@currentDate) e ON o.rEmpl_ID = e.sID
//         LEFT JOIN ltx_target t ON o.xPOS = CAST(t.xPO AS VARCHAR(50)) 
//                                AND o.rWork_ID = t.rWork_ID 
//                                AND o.rDept_ID = t.rDept_ID

//         ORDER BY xLine, e.xGroup, e.xEmplName, o.sCreateDate;
//       `);

//     res.json({
//       status: "success",
//       filter: { 
//         date: sDate, 
//         deptId: 10221,
//         deptName: "SEWING" 
//       },
//       total: result.recordset.length,
//       data: result.recordset
//     });

//   } catch (error) {
//     console.error("Error getTargetSewingDay:", error);
//     res.status(500).json({ status: "error", message: error.message });
//   }
// };


exports.getTargetSewingLODay = async (req, res) => {
  try {
    const pool = await poolPromise;
    const sDate = new Date().toISOString().slice(0, 10);

    const result = await pool.request()
      .input("pDate", sql.VarChar(10), sDate)
      .input("pDeptID", sql.Int, 10264)
      .query(`
        DECLARE @currentDate DATETIME = CAST(@pDate AS DATE);
        DECLARE @currentHour INT = DATEPART(HOUR, GETDATE());

        -- 1. Definisikan Periode Aktif
        DECLARE @activePeriode VARCHAR(20) = 
            CASE 
                WHEN @currentHour BETWEEN 6 AND 10 THEN 'JAM 10 AM'
                WHEN @currentHour BETWEEN 11 AND 13 THEN 'JAM 02 PM'
                WHEN @currentHour BETWEEN 14 AND 17 THEN 'JAM 05 PM'
                WHEN @currentHour BETWEEN 18 AND 20 THEN 'JAM 08 PM'
                ELSE 'JAM 11 PM'
            END;

        WITH StyleInfo AS (
            SELECT
                p.sID AS rPO_ID, i.mID AS rStyle_ID, i.xTagStr,
                MAX(i.xPOPrefix + i.xPOMark) AS xPOName,
                MAX(i.xPOPrefix + i.xPOMark) + '(' +
                STUFF((SELECT '/' + i2.xPOMark FROM et_shipment i2 WITH (NOLOCK) 
                       WHERE i2.mID = i.mID AND i2.xTagStr = i.xTagStr FOR XML PATH(''), TYPE).value('.', 'varchar(max)'), 1, 1, '') + ')' AS xPOCombined,
                MAX(CASE WHEN LEN(i.xOKUser) > 1 THEN i.xOKUser ELSE i.xPOPrefix + i.xPOMark END) AS xMark
            FROM et_shipment i WITH (NOLOCK)
            INNER JOIN pt_prod p WITH (NOLOCK) ON p.rShip_ID = i.sID
            WHERE i.xStatus = 1
            GROUP BY p.sID, i.mID, i.xTagStr
        ),

        HourlyOutput AS (
            SELECT rDept_ID, rPO_ID, xDate, rEmpl_ID, rWork_ID, xPeriode,
                   SUM(xQty) AS TotalQty, MAX(sCreateDate) AS xDateTime 
            FROM (
                SELECT h.rDept_ID, h.rPO_ID, CAST(h.xDate AS DATE) as xDate, h.rEmpl_ID, h.rWork_ID, h.sCreateDate, h.xQty,
                    CASE 
                        WHEN DATEPART(HOUR, h.sCreateDate) BETWEEN 6 AND 10 THEN 'JAM 10 AM'
                        WHEN DATEPART(HOUR, h.sCreateDate) BETWEEN 11 AND 13 THEN 'JAM 02 PM'
                        WHEN DATEPART(HOUR, h.sCreateDate) BETWEEN 14 AND 17 THEN 'JAM 05 PM'
                        WHEN DATEPART(HOUR, h.sCreateDate) BETWEEN 18 AND 20 THEN 'JAM 08 PM'
                        ELSE 'JAM 11 PM'
                    END AS xPeriode
                FROM lt_qty_receive h WITH (NOLOCK)
                WHERE CAST(h.xDate AS DATE) = @currentDate AND h.rDept_ID = @pDeptID
            ) RawData GROUP BY rDept_ID, rPO_ID, xDate, rEmpl_ID, rWork_ID, xPeriode
        )

        SELECT 
            SI.xPOCombined AS xPO, SI.xMark, o.xPeriode, d.xName AS xDeptName, w.xName AS xWorkName, o.xDateTime,
            e.xEmplName, e.xEmplCode, e.xGroup, e.xJoinDate,
            dbo.lxfn_join_month(e.xJoinDate, @currentDate) AS xJoinMonth,
            o.TotalQty AS xQty,
            ROUND(ISNULL(t.xTarget, 0.0), 2) AS xTarget,
            ROUND(ISNULL(t.xTarget, 0.0) * 3, 0) AS xTarget3Jam,
            ROUND(CASE WHEN ISNULL(t.xTarget, 0.0) > 0 THEN (o.TotalQty / (ISNULL(t.xTarget, 0.0) * 3)) * 100.0 ELSE 0 END, 2) AS xTRealRate,
            CAST(CASE 
                WHEN (CASE WHEN ISNULL(t.xTarget, 0.0) > 0 THEN (o.TotalQty / (ISNULL(t.xTarget, 0.0) * 3)) * 100.0 ELSE 0 END) >= 80 THEN 'OK(>=80)'
                WHEN (CASE WHEN ISNULL(t.xTarget, 0.0) > 0 THEN (o.TotalQty / (ISNULL(t.xTarget, 0.0) * 3)) * 100.0 ELSE 0 END) >= 60 THEN 'No Warning(60-79)'
                ELSE 'Warning(<60)'
            END AS VARCHAR(18)) AS xInfo,
            CAST(CASE WHEN e.xGroup LIKE '%Sewing Lo LINE%' THEN REPLACE(e.xGroup, 'Sewing Lo ', '') ELSE e.xGroup END AS VARCHAR(50)) AS xLine
        FROM HourlyOutput o
        LEFT JOIN StyleInfo SI ON o.rPO_ID = SI.rPO_ID
        LEFT JOIN zt_working w ON o.rWork_ID = w.sID
        LEFT JOIN zt_dept d ON o.rDept_ID = d.sID
        LEFT JOIN dbo.lxff_employee_entry_rate(@currentDate) e ON o.rEmpl_ID = e.sID
        LEFT JOIN ltx_target t ON LTRIM(RTRIM(SI.xPOName)) = LTRIM(RTRIM(t.xPO)) AND o.rWork_ID = t.rWork_ID AND o.rDept_ID = t.rDept_ID
        WHERE o.xPeriode = @activePeriode
        ORDER BY xLine, e.xEmplName;
      `);

    res.json({ status: "success", data: result.recordset });
  } catch (error) {
    res.status(500).json({ status: "error", message: error.message });
  }
};

exports.getTargetSewingDay = async (req, res) => {
  try {
    const pool = await poolPromise;
    const sDate = new Date().toISOString().slice(0, 10);

    const result = await pool.request()
      .input("pDate", sql.VarChar(10), sDate)
      .input("pDeptID", sql.Int, 10221)
      .query(`
        DECLARE @currentDate DATETIME = CAST(@pDate AS DATE);
        DECLARE @currentHour INT = DATEPART(HOUR, GETDATE());

        DECLARE @activePeriode VARCHAR(20) = 
            CASE 
                WHEN @currentHour BETWEEN 6 AND 10 THEN 'JAM 10 AM'
                WHEN @currentHour BETWEEN 11 AND 13 THEN 'JAM 02 PM'
                WHEN @currentHour BETWEEN 14 AND 17 THEN 'JAM 05 PM'
                WHEN @currentHour BETWEEN 18 AND 20 THEN 'JAM 08 PM'
                ELSE 'JAM 11 PM'
            END;

        WITH StyleInfo AS (
            SELECT
                p.sID AS rPO_ID, i.mID AS rStyle_ID, i.xTagStr,
                MAX(i.xPOPrefix + i.xPOMark) AS xPOName,
                MAX(i.xPOPrefix + i.xPOMark) + '(' +
                STUFF((SELECT '/' + i2.xPOMark FROM et_shipment i2 WITH (NOLOCK) 
                       WHERE i2.mID = i.mID AND i2.xTagStr = i.xTagStr FOR XML PATH(''), TYPE).value('.', 'varchar(max)'), 1, 1, '') + ')' AS xPOCombined,
                MAX(CASE WHEN LEN(i.xOKUser) > 1 THEN i.xOKUser ELSE i.xPOPrefix + i.xPOMark END) AS xMark
            FROM et_shipment i WITH (NOLOCK)
            INNER JOIN pt_prod p WITH (NOLOCK) ON p.rShip_ID = i.sID
            WHERE i.xStatus = 1
            GROUP BY p.sID, i.mID, i.xTagStr
        ),

        HourlyOutput AS (
            SELECT rDept_ID, rPO_ID, xDate, rEmpl_ID, rWork_ID, xPeriode,
                   SUM(xQty) AS TotalQty, MAX(sCreateDate) AS xDateTime 
            FROM (
                SELECT h.rDept_ID, h.rPO_ID, CAST(h.xDate AS DATE) as xDate, h.rEmpl_ID, h.rWork_ID, h.sCreateDate, h.xQty,
                    CASE 
                        WHEN DATEPART(HOUR, h.sCreateDate) BETWEEN 6 AND 10 THEN 'JAM 10 AM'
                        WHEN DATEPART(HOUR, h.sCreateDate) BETWEEN 11 AND 13 THEN 'JAM 02 PM'
                        WHEN DATEPART(HOUR, h.sCreateDate) BETWEEN 14 AND 17 THEN 'JAM 05 PM'
                        WHEN DATEPART(HOUR, h.sCreateDate) BETWEEN 18 AND 20 THEN 'JAM 08 PM'
                        ELSE 'JAM 11 PM'
                    END AS xPeriode
                FROM lt_qty_receive h WITH (NOLOCK)
                WHERE CAST(h.xDate AS DATE) = @currentDate AND h.rDept_ID = @pDeptID
            ) RawData GROUP BY rDept_ID, rPO_ID, xDate, rEmpl_ID, rWork_ID, xPeriode
        )

        SELECT 
            SI.xPOCombined AS xPO, SI.xMark, o.xPeriode, d.xName AS xDeptName, w.xName AS xWorkName, o.xDateTime,
            e.xEmplName, e.xEmplCode, e.xGroup, e.xJoinDate,
            dbo.lxfn_join_month(e.xJoinDate, @currentDate) AS xJoinMonth,
            o.TotalQty AS xQty,
            ROUND(ISNULL(t.xTarget, 0.0), 2) AS xTarget,
            ROUND(ISNULL(t.xTarget, 0.0) * 3, 0) AS xTarget3Jam,
            ROUND(CASE WHEN ISNULL(t.xTarget, 0.0) > 0 THEN (o.TotalQty / (ISNULL(t.xTarget, 0.0) * 3)) * 100.0 ELSE 0 END, 2) AS xTRealRate,
            CAST(CASE 
                WHEN (CASE WHEN ISNULL(t.xTarget, 0.0) > 0 THEN (o.TotalQty / (ISNULL(t.xTarget, 0.0) * 3)) * 100.0 ELSE 0 END) >= 80 THEN 'OK(>=80)'
                WHEN (CASE WHEN ISNULL(t.xTarget, 0.0) > 0 THEN (o.TotalQty / (ISNULL(t.xTarget, 0.0) * 3)) * 100.0 ELSE 0 END) >= 60 THEN 'No Warning(60-79)'
                ELSE 'Warning(<60)'
            END AS VARCHAR(18)) AS xInfo,
            CAST(CASE WHEN e.xGroup LIKE '%SEWING LINE%' THEN REPLACE(e.xGroup, 'SEWING ', '') ELSE e.xGroup END AS VARCHAR(50)) AS xLine
        FROM HourlyOutput o
        LEFT JOIN StyleInfo SI ON o.rPO_ID = SI.rPO_ID
        LEFT JOIN zt_working w ON o.rWork_ID = w.sID
        LEFT JOIN zt_dept d ON o.rDept_ID = d.sID
        LEFT JOIN dbo.lxff_employee_entry_rate(@currentDate) e ON o.rEmpl_ID = e.sID
        LEFT JOIN ltx_target t ON LTRIM(RTRIM(SI.xPOName)) = LTRIM(RTRIM(t.xPO)) AND o.rWork_ID = t.rWork_ID AND o.rDept_ID = t.rDept_ID
        WHERE o.xPeriode = @activePeriode
        ORDER BY xLine, e.xEmplName;
      `);

    res.json({ status: "success", data: result.recordset });
  } catch (error) {
    res.status(500).json({ status: "error", message: error.message });
  }
};

async function getAllData() {
    const pool = await poolPromise;

    const date = new Date().toISOString().split("T")[0];

    const result = await pool.request()
        .input("sDate", sql.Date, date)
        .execute("linking_Group_TV_New");

    let data = result.recordset || [];

    // Filter xLine = LINE A
    data = data.filter(r =>
        r.xLine && r.xLine.toUpperCase() === "LINE A"
    );

    return data;
}


exports.getSummaryLinking = async (req, res) => {
  try {
    // Mendapatkan tanggal hari ini format YYYY-MM-DD
    const today = new Date().toISOString().split("T")[0];

    // ==================================================
    // 1️⃣ AMBIL TOTAL QTY DARI MYSQL (Tabel: summary_receives)
    // ==================================================
    const summaryToday = await SummaryReceive.findOne({
      where: { x_date: today },
      attributes: ["total"]
    });

    const totalQty = summaryToday ? Number(summaryToday.total) : 0;

    // ==================================================
    // 2️⃣ AMBIL ABSENSI DARI MYSQL (Tabel: jml_karyawan_linking)
    // ==================================================
    const attendanceData = await JmlKaryawanLinking.findOne({
      where: { 
        xDate: today // Menggunakan kolom xDate dari gambar
      },
      attributes: ["qty"], // Menggunakan kolom qty dari gambar
      raw: true
    });

    // Jika data ada, ambil nilai qty. Jika tidak ada (null), set ke 0.
    const attendanceToday = attendanceData ? Number(attendanceData.qty) : 0;

    // ==================================================
    // 3️⃣ AMBIL TARGET DARI MSSQL (Tabel: PlanningOfficeTls)
    // ==================================================
    const pool = await poolPromise;

    const qTarget = await pool.request()
      .input("xDate", sql.Date, today)
      .query(`
        SELECT planning 
        FROM PlanningOfficeTls 
        WHERE xDate = @xDate
      `);

    const target = qTarget.recordset.length > 0
      ? qTarget.recordset[0].planning
      : 0;

    // ==================================================
    // 4️⃣ HITUNG PERSENTASE FINISH
    // ==================================================
    const finishPercentage = target > 0 
      ? (totalQty / target) * 100 
      : 0;

    // ==================================================
    // 5️⃣ RESPONSE KE FRONTEND / TV DISPLAY
    // ==================================================
    return res.json({
      today_finish: totalQty,
      finish_percentage: finishPercentage.toFixed(2) + "%",
      attendance: attendanceToday, // Data dari tabel MySQL baru
      target: target
    });

  } catch (err) {
    console.error("[GET SUMMARY LINKING ERROR]:", err);
    return res.status(500).json({ 
      error: "Internal Server Error",
      message: err.message 
    });
  }
};


exports.getSummarySontex = async (req, res) => {
  try {
    const pool = await poolPromise;
    const today = new Date().toISOString().split("T")[0];

    // 1. Eksekusi Stored Procedure untuk Data Produksi
    const spResult = await pool
      .request()
      .input("sDate", sql.VarChar(10), today)
      .execute("Sontex_Group_TV_New");

    const rows = spResult.recordset || [];

    // 2. Filter data khusus STIK & STKB - KOMPLIT
    const filteredData = rows.filter(
      (row) =>
        row.xWorkName &&
        ["STIK", "STKB - KOMPLIT"].includes(row.xWorkName.toUpperCase())
    );

    // 3. Kalkulasi Output dan Kehadiran (Attendance)
    let totalQty = 0;
    const uniqueEmployees = new Set();

    filteredData.forEach((row) => {
      totalQty += row.xQty || 0;
      if (row.xEmplName) uniqueEmployees.add(row.xEmplName);
    });

    // 4. Ambil Target dari Tabel PlanningOfficeTls
    const targetResult = await pool
      .request()
      .input("xDate", sql.VarChar(10), today)
      .query("SELECT planning FROM PlanningOfficeTls WHERE xDate = @xDate");

    const target =
      targetResult.recordset.length > 0
        ? parseInt(targetResult.recordset[0].planning) || 0
        : 0;

    // 5. Hitung Persentase Finish
    const finishPercentage =
      target > 0 ? ((totalQty / target) * 100).toFixed(2) + "%" : "0%";

    // 6. Return Response JSON
    return res.json({
      success: true,
      today_finish: totalQty,
      finish_percentage: finishPercentage,
      attendance: uniqueEmployees.size,
      target: target,
      // filtered_count: filteredData.length // Opsional jika ingin tahu jumlah baris yang difilter
    });

  } catch (err) {
    console.error("❌ Error getSummary:", err);
    return res.status(500).json({ 
      success: false,
      message: "Internal Server Error",
      error: err.message 
    });
  }
};


exports.getSummarySewing = async (req, res) => {
  try {
    const pool = await poolPromise;
    const today = new Date().toISOString().split("T")[0];

    // 1. Eksekusi Stored Procedure (Sama dengan Sontex)
    const spResult = await pool
      .request()
      .input("sDate", sql.VarChar(10), today)
      .execute("Sontex_Group_TV_New");

    const rows = spResult.recordset || [];

    // 2. Filter data khusus SEWING
    // Logika: Mencari yang berawalan STIK tapi BUKAN "STIK" murni (Sontex)
    const filteredData = rows.filter((row) => {
      if (!row.xWorkName) return false;
      
      const workName = row.xWorkName.toUpperCase().trim();
      
      // Ambil yang mengandung STIK tapi bukan yang persis "STIK" (karena itu punya Sontex)
      // Dan juga bukan "STKB - KOMPLIT"
      return workName.startsWith("STIK") && 
             workName !== "STIK" && 
             workName !== "STKB - KOMPLIT";
    });

    // 3. Kalkulasi Output dan Kehadiran
    let totalQty = 0;
    const uniqueEmployees = new Set();

    filteredData.forEach((row) => {
      totalQty += row.xQty || 0;
      if (row.xEmplName) uniqueEmployees.add(row.xEmplName);
    });

    // 4. Ambil Target (Sesuaikan query jika tabel target sewing berbeda)
    const targetResult = await pool
      .request()
      .input("xDate", sql.VarChar(10), today)
      .query("SELECT planning FROM PlanningOfficeTls WHERE xDate = @xDate");

    const target =
      targetResult.recordset.length > 0
        ? parseInt(targetResult.recordset[0].planning) || 0
        : 0;

    // 5. Hitung Persentase Finish
    const finishPercentage =
      target > 0 ? ((totalQty / target) * 100).toFixed(2) + "%" : "0%";

    // 6. Return Response JSON
    return res.json({
      success: true,
      dept: "SEWING",
      today_finish: totalQty,
      finish_percentage: finishPercentage,
      attendance: uniqueEmployees.size,
      target: target
    });

  } catch (err) {
    console.error("❌ Error getSummarySewing:", err);
    return res.status(500).json({ 
      success: false,
      message: "Internal Server Error",
      error: err.message 
    });
  }
};


// exports.getSummaryLO = async (req, res) => {
//     try {
//         const pool = await poolPromise;
//         const today = new Date().toISOString().split("T")[0];

//         // 1. Ambil Data Produksi via Stored Procedure
//         const result = await pool.request()
//             .input("sDate", sql.Date, today)
//             .input("pDeptID", sql.Int, 10264) // ID Khusus LO
//             .execute("ltx_Sp_Target_Day");

//         const rawData = result.recordset || [];

//         // 2. Filter xGroup: Hanya LINE L.O A sampai LINE L.O N
//         const filteredData = rawData.filter(r => {
//             if (!r.xGroup) return false;
//             const group = r.xGroup.trim().toUpperCase();
//             // Regex untuk memastikan format "LINE L.O [Huruf A-N]"
//             return /^LINE L\.O LINE [A-N]$/.test(group);
//         });

//         // 3. Kalkulasi Qty dan Attendance
//         let totalQty = 0;
//         const uniqueEmployees = new Set();

//         filteredData.forEach(row => {
//             totalQty += Number(row.xQty || 0);
//             if (row.xEmplName) uniqueEmployees.add(row.xEmplName);
//         });

//         // 4. Ambil Target dari PlanningOfficeTls
//         const targetQuery = await pool.request()
//             .input("xDate", sql.Date, today)
//             .query("SELECT planning FROM PlanningOfficeTls WHERE xDate=@xDate");

//         const target = targetQuery.recordset.length
//             ? Number(targetQuery.recordset[0].planning)
//             : 0;

//         // 5. Hitung Persentase
//         const finishPct = target > 0 ? (totalQty / target) * 100 : 0;

//         // 6. Response JSON
//         return res.json({
//             success: true,
//             dept: "LO",
//             today_finish: totalQty,
//             finish_percentage: finishPct.toFixed(2) + "%",
//             attendance: uniqueEmployees.size,
//             target: target
//         });

//     } catch (e) {
//         console.error("❌ Error getSummaryLO:", e);
//         return res.status(500).json({ 
//             success: false, 
//             message: "Internal Server Error", 
//             error: e.message 
//         });
//     }
// };

exports.getSummaryLO = async (req, res) => {
    try {
        const pool = await poolPromise;
        const today = new Date().toISOString().split("T")[0];

        // 🔥 NORMALIZE (TANPA UBAH STRUCTURE RESPONSE)
        const normalizeGroup = (group) => {
            if (!group) return null;

            const g = group.toUpperCase();

            // ambil A01 dari berbagai format
            const match = g.match(/([A-N])(\d{2})/);

            if (!match) return null;

            return `L.O LINE ${match[1]}${match[2]}`;
        };

        // 1. Ambil Data
        const result = await pool.request()
            .input("sDate", sql.Date, today)
            .input("pDeptID", sql.Int, 10264)
            //.execute("ltx_Sp_Target_Day");
              .execute("tlsCOBA1_test_sp_Target_Day_04022026");

        const rawData = result.recordset || [];

        // 2. FILTER + NORMALIZE (TAPI TIDAK DIKIRIM KE RESPONSE)
        const filteredData = rawData.filter(r => {
            const newGroup = normalizeGroup(r.xGroup);
            return newGroup !== null; // hanya ambil yang valid
        });

        // 3. HITUNG
        let totalQty = 0;
        const uniqueEmployees = new Set();

        filteredData.forEach(row => {
            totalQty += Number(row.xQty || 0);
            if (row.xEmplName) uniqueEmployees.add(row.xEmplName);
        });

        // 4. TARGET
        const targetQuery = await pool.request()
            .input("xDate", sql.Date, today)
            .query("SELECT planning FROM PlanningOfficeTls WHERE xDate=@xDate");

        const target = targetQuery.recordset.length
            ? Number(targetQuery.recordset[0].planning)
            : 0;

        // 5. %
        const finishPct = target > 0 ? (totalQty / target) * 100 : 0;

        // ✅ RESPONSE TETAP SAMA PERSIS
        return res.json({
            success: true,
            dept: "LO",
            today_finish: totalQty,
            finish_percentage: finishPct.toFixed(2) + "%",
            attendance: uniqueEmployees.size,
            target: target
        });

    } catch (e) {
        console.error("❌ Error getSummaryLO:", e);
        return res.status(500).json({
            success: false,
            message: "Internal Server Error",
            error: e.message
        });
    }
};

exports.getSummarySulam = async (req, res) => {
    try {
        const pool = await poolPromise;
        const today = new Date().toISOString().split("T")[0];

        // 1. Ambil Data Produksi via Stored Procedure
        const result = await pool.request()
            .input("sDate", sql.Date, today)
            .input("pDeptID", sql.Int, 10266) // ID Khusus SULAM
            //.execute("ltx_Sp_Target_Day");
            .execute("tlsCOBA1_test_sp_Target_Day_04022026");

        const rawData = result.recordset || [];

        // 2. Filter khusus xWorkName yang isinya "SULAM"
        const filteredData = rawData.filter(r => 
            r.xWorkName && r.xWorkName.toUpperCase() === "SULAM"
        );

        // 3. Kalkulasi Qty dan Attendance
        let totalQty = 0;
        const uniqueEmployees = new Set();

        filteredData.forEach(row => {
            totalQty += Number(row.xQty || 0);
            if (row.xEmplName) uniqueEmployees.add(row.xEmplName);
        });

        // 4. Ambil Target dari PlanningOfficeTls
        const targetQuery = await pool.request()
            .input("xDate", sql.Date, today)
            .query("SELECT TOP 1 planning FROM PlanningOfficeTls WHERE xDate = @xDate");

        const target = targetQuery.recordset.length > 0
            ? Number(targetQuery.recordset[0].planning)
            : 0;

        // 5. Hitung Persentase
        const finishPct = target > 0 ? (totalQty / target) * 100 : 0;

        // 6. Response JSON
        return res.json({
            success: true,
            dept: "SULAM",
            today_finish: totalQty,
            finish_percentage: finishPct.toFixed(2) + "%",
            attendance: uniqueEmployees.size,
            target: target
        });

    } catch (e) {
        console.error("❌ Error getSummarySulam:", e);
        return res.status(500).json({ 
            success: false, 
            message: "Internal Server Error", 
            error: e.message 
        });
    }
};


exports.getSummaryAllDepartments = async (req, res) => {
    try {
        const pool = await poolPromise;
        const sql = require("mssql");

        // Konfigurasi Departemen
        const departments = [
            { id: 10161, name: 'LINKING', group: 'LINKING LINE' },
            { id: 10221, name: 'SONTEX',  group: 'SOOM SONTEX' },
            { id: 10221, name: 'STICK',  group: 'STICK' },
            { id: 10264, name: 'LO',      group: 'L.O' },
            { id: 10266, name: 'SULAM',   group: 'SULAM' }
        ];

        // =============================================
        // PERIODE OTOMATIS (UTC)
        // =============================================
        const now = new Date();
        const year = now.getUTCFullYear();
        const month = now.getUTCMonth();
        const day = now.getUTCDate();

        let per = day <= 15 ? 1 : 2;
        let startDateUTC = per === 1 ? new Date(Date.UTC(year, month, 1)) : new Date(Date.UTC(year, month, 16));
        let endDateUTC = per === 1 ? new Date(Date.UTC(year, month, 15)) : new Date(Date.UTC(year, month + 1, 0));

        const sbDate = startDateUTC.toISOString().split("T")[0];
        const seDate = endDateUTC.toISOString().split("T")[0];
        const totalDays = (endDateUTC.getTime() - startDateUTC.getTime()) / (1000 * 60 * 60 * 24) + 1;

        // =============================================
        // CALL SP PARALEL
        // =============================================
        const fetchPromises = departments.map(dept => {
            return pool.request()
                .input("sbDate", sql.VarChar, sbDate)
                .input("seDate", sql.VarChar, seDate)
                .input("pGroup", sql.VarChar, dept.group)
                .input("pDeptID", sql.Int, dept.id)
                .execute("ltx_Sp_Target_Person")
                .then(result => ({
                    deptName: dept.name,
                    deptId: dept.id,
                    recordset: result.recordset || []
                }));
        });

        const allResults = await Promise.all(fetchPromises);

        // =============================================
        // PROCESSING DATA (GROUP BY DEPT -> GROUP BY LINE)
        // =============================================
        const finalResult = allResults.map(deptRes => {
            const lineSummary = {};

            deptRes.recordset.forEach(row => {
                // Bersihkan nama line (Contoh: "LINKING LINE A01" tetap konsisten)
                let lineName = row.xGroup ? String(row.xGroup).toUpperCase().trim() : "NO LINE";

                if (!lineSummary[lineName]) {
                    lineSummary[lineName] = {
                        xLineName: lineName,
                        uniqueEmployees: new Set(),
                        totalRate: 0,
                        countRate: 0,
                        dailySums: Array(32).fill(0)
                    };
                }

                const currentLine = lineSummary[lineName];

                // Hitung Qty Harian (g01 - g31)
                for (let i = 1; i <= totalDays; i++) {
                    const key = "g" + String(i).padStart(2, "0");
                    currentLine.dailySums[i] += Number(row[key] || 0);
                }

                // Hitung Rate Efisiensi
                if (row.gRate) {
                    currentLine.totalRate += Number(row.gRate);
                    currentLine.countRate++;
                }
                currentLine.uniqueEmployees.add(row.xName);
            });

            // Format data Line untuk Departemen ini
            const linesArray = Object.values(lineSummary).map(line => {
                const divisor = Math.max(line.countRate, 1);
                const averages = {};
                for (let i = 1; i <= totalDays; i++) {
                    const k = "g" + String(i).padStart(2, "0");
                    averages[k] = parseFloat((line.dailySums[i] / divisor).toFixed(2));
                }

                return {
                    lineName: line.xLineName,
                    totalEmployees: line.uniqueEmployees.size,
                    avgEfficiency: parseFloat((line.totalRate / divisor).toFixed(2)),
                    ...averages
                };
            });

            return {
                deptId: deptRes.deptId,
                deptName: deptRes.deptName,
                totalLines: linesArray.length,
                lines: linesArray // Ini detail per line
            };
        });

        // Header Tanggal
        const dateHeaders = [];
        let cursor = new Date(startDateUTC);
        for (let i = 0; i < totalDays; i++) {
            dateHeaders.push(cursor.toISOString().split("T")[0]);
            cursor.setUTCDate(cursor.getUTCDate() + 1);
        }

        return res.json({
            success: true,
            meta: { periode: per, sbDate, seDate, dateHeaders },
            departments: finalResult
        });

    } catch (err) {
        console.error("❌ Error Multi-Dept with Lines:", err);
        return res.status(500).json({ error: err.message });
    }
};


exports.getExpedisi = async (req, res) => {
  try {
    const pool = await poolPromise;

    // ambil data SP
    const result = await pool.request().execute("sp_test_e");

    // ambil tanggal hari ini
    const today = new Date().toISOString().slice(0, 10);

    // ambil planning hari ini
    const planningResult = await pool.request()
      .input("today", sql.Date, today)
      .query(`
        SELECT TOP 1 planning 
        FROM PlanningOfficeTls 
        WHERE xDate = @today
      `);

    const value_today = planningResult.recordset[0]?.planning || 0;

    let data = result.recordset.map(row => {
      const blm_transfer = row.xC4 - row.xC3;

      return {
        idp: row.IDP,
        yesterday_ltxtoa2: row.xC1,
        ttl_ltxtoa2: row.tC1,
        today_a2tolinking: row.xC2,
        ttl_a2tolinking: row.tC2,
        kurang_a2tolinking: row.xC2 - row.xC1,
        today_a2ptoa2i: row.xC3,
        ttl_a2ptoa2i: row.tC3,
        kurang_a2ptoa2i: row.xC3 - row.xC2,
        today_a2itoltx: row.xC4,
        ttl_a2itoltx: row.tC4,
        blm_transfer,
        balance: row.bC4
      };
    });

    // sorting
    data.sort((a, b) => a.blm_transfer - b.blm_transfer);

    // total
    let total = {
      txC1: 0,
      txC2: 0,
      txC3: 0,
      txC4: 0,
      total_belum_transfer: 0
    };

    data.forEach(d => {
      total.txC1 += d.yesterday_ltxtoa2;
      total.txC2 += d.today_a2tolinking;
      total.txC3 += d.today_a2ptoa2i;
      total.txC4 += d.today_a2itoltx;
      total.total_belum_transfer += d.blm_transfer;
    });

    res.json({
      status: "success",
      data,
      total,
      target: value_today
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ status: "error", message: err.message });
  }
};
