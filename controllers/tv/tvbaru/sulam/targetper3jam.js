const { sql, poolPromise } = require("../../../../config/mssql"); 

// const getLinkingReport = async (req, res) => {
//     try {
//         // Filter line tetap bisa dinamis dari user, default ke semua line (%)
//         const xLineFilter = req.query.line || '%'; 

//         const pool = await poolPromise;
//         const result = await pool.request()
//             .input('xLineFilter', sql.VarChar(20), xLineFilter)
//             .query(`
//                 DECLARE @currentDate DATE = CAST(GETDATE() AS DATE); 

//                 WITH StyleInfo AS (
//                     SELECT
//                         p.sID AS rPO_ID,
//                         i.mID AS rStyle_ID,
//                         i.xTagStr,
//                         MAX(i.xPOPrefix + i.xPOMark) +
//                         '(' +
//                         STUFF((
//                             SELECT '/' + i2.xPOMark
//                             FROM et_shipment i2 (NOLOCK)
//                             WHERE i2.mID = i.mID
//                               AND i2.xTagStr = i.xTagStr
//                             FOR XML PATH(''), TYPE
//                         ).value('.', 'varchar(max)'), 1, 1, '') +
//                         ')' AS xPOCombined,
//                         MAX(
//                             CASE
//                                 WHEN LEN(i.xOKUser) > 1 THEN i.xOKUser
//                                 ELSE i.xPOPrefix + i.xPOMark
//                             END
//                         ) AS xMark
//                     FROM et_shipment i (NOLOCK)
//                     INNER JOIN pt_prod p (NOLOCK) ON p.rShip_ID = i.sID
//                     WHERE i.xStatus = 1
//                     GROUP BY p.sID, i.mID, i.xTagStr
//                 ),

//                 GroupSource AS (
//                     SELECT
//                         rStyle_ID,
//                         xTagStr,
//                         MAX(IdpGroup) AS IdpGroup
//                     FROM ltx_idp_shipment (NOLOCK)
//                     GROUP BY rStyle_ID, xTagStr
//                 ),

//                 HourlyOutput AS (
//                      SELECT 
//                         h.rDept_ID,
//                         h.rPO_ID, 
//                         CAST(h.sCreateDate AS DATE) as xDate,
//                         CAST(h.rPO_ID AS VARCHAR(50)) as xPOS, 
//                         h.sNumber as xStyleNo, 
//                         d.rEmpl_ID,
//                         d.rWork_ID,
//                         h.sCreateDate,
//                         d.xQty
//                     FROM lt_sum_receive63 h (NOLOCK)
//                     INNER JOIN lt_sum_receive63_card d (NOLOCK) ON h.sID = d.mID
//                     WHERE CAST(h.sCreateDate AS DATE) = @currentDate 
//                       AND h.rDept_ID = 10161
//                 ),

//                 FinalOutputPrep AS (
//                     SELECT 
//                         o.*,
//                         SI.xPOCombined,
//                         SI.xMark,
//                         GS.IdpGroup,
//                         CASE 
//                             WHEN CHARINDEX('(', SI.xPOCombined) > 0 
//                             THEN LEFT(SI.xPOCombined, CHARINDEX('(', SI.xPOCombined) - 1)
//                             ELSE SI.xPOCombined 
//                         END AS xPOClean
//                     FROM HourlyOutput o
//                     LEFT JOIN StyleInfo SI ON o.rPO_ID = SI.rPO_ID
//                     LEFT JOIN GroupSource GS ON SI.rStyle_ID = GS.rStyle_ID AND SI.xTagStr = GS.xTagStr
//                 ),

//                 MainResult AS (
//                     SELECT 
//                         f.xPOCombined AS xPO,
//                         f.xMark,
//                         ISNULL(f.IdpGroup, '') AS xIdpGroup,
//                         f.xPOS,
//                         f.xStyleNO,
//                         dept.xName AS xDeptName,
//                         w.xName AS xWorkName,
//                         f.sCreateDate AS xDateTime,
//                         dbo.lxfn_join_month(e.xJoinDate, @currentDate) AS xJoinMonth,
//                         h.xHour,
//                         v.xTRealRate,
//                         ROUND((v.xTRealRate / NULLIF(e.xInRate, 0)) * 100, 2) AS xConvertRate,
//                         CAST(CASE 
//                         WHEN e.xGroup LIKE '%LINKING LINE A%' THEN 'LINE A' 
//                         WHEN e.xGroup LIKE '%LINKING LINE B%' THEN 'LINE B' 
//                         WHEN e.xGroup LIKE '%LINKING LINE C%' THEN 'LINE C'
//                         WHEN e.xGroup LIKE '%LINKING LINE D%' THEN 'LINE D' 
//                         ELSE 'NONE' 
//                         END AS VARCHAR(20)) AS xLine,                   
//                         CAST(e.xEmplCode AS VARCHAR(30)) AS xEmplCode,
//                         e.xEmplName,
//                         e.xGroup,
//                         e.xJoinDate,
//                         f.xQty AS xQty,
//                         ROUND(f.xQty * ISNULL(t.xPrice, 0), 3) AS xMoney,
//                         ROUND(ISNULL(t.xPrice, 0), 3) AS xPrice,
//                         e.xInRate,
//                         CAST(CASE WHEN e.xInRate >= 80 THEN
//                             CASE WHEN v.xTRealRate >= 80 THEN 'OK(>=80)'
//                                  WHEN v.xTRealRate >= 60 THEN 'No Warning(60-79)'
//                                  ELSE 'Warning(<60)'
//                             END         
//                             ELSE '***'
//                         END AS VARCHAR(18)) AS xInfo,
//                         ROUND(CASE WHEN ISNULL(t.xTarget, 0) <> 0 
//                                    THEN f.xQty / (t.xTarget * ISNULL(NULLIF(h.xHour, 0), 7)) * 100 
//                                    ELSE 0 END, 3) AS xRealRate,
//                         ROUND(t.xTarget, 2) AS xTarget
//                     FROM FinalOutputPrep f
//                     LEFT JOIN zv_worktime h ON f.xDate = h.xDate AND f.rEmpl_ID = h.rEmpl_Id
//                     LEFT JOIN zt_working w ON f.rWork_ID = w.sID
//                     LEFT JOIN zt_dept dept ON f.rDept_ID = dept.sID
//                     LEFT JOIN dbo.lxff_employee_entry_rate(@currentDate) e ON f.rEmpl_ID = e.sID
//                     LEFT JOIN ltx_target t ON f.xPOClean = CAST(t.xPO AS VARCHAR(50)) 
//                                            AND f.rWork_ID = t.rWork_ID 
//                                            AND f.rDept_ID = t.rDept_ID
//                     INNER JOIN (
//                         SELECT 
//                             res.rEmpl_ID,
//                             ROUND(SUM(CASE WHEN ISNULL(p.xTarget, 0) <> 0 
//                                            THEN res.xQty / (p.xTarget * ISNULL(NULLIF(jh.xHour, 0), 7)) * 100 
//                                            ELSE 0 END), 3) AS xTRealRate
//                         FROM FinalOutputPrep res
//                         LEFT JOIN zv_worktime jh ON res.xDate = jh.xDate AND res.rEmpl_ID = jh.rEmpl_Id
//                         LEFT JOIN ltx_target p ON res.xPOClean = CAST(p.xPO AS VARCHAR(50)) 
//                                                 AND res.rWork_ID = p.rWork_ID 
//                                                 AND res.rDept_ID = p.rDept_ID
//                         GROUP BY res.rEmpl_ID
//                     ) v ON f.rEmpl_ID = v.rEmpl_ID
//                 )

//                 SELECT * FROM MainResult
//                 WHERE xLine LIKE @xLineFilter
//                 ORDER BY xLine, xGroup, xEmplName, xDateTime;
//             `);

//         res.json({
//             success: true,
//             count: result.recordset.length,
//             data: result.recordset
//         });

//     } catch (err) {
//         res.status(500).json({
//             success: false,
//             message: err.message
//         });
//     }
// };

// const getSulamReport = async (req, res) => {
//     try {
//         // Filter line tetap bisa dinamis dari user, default ke semua line (%)
//         const xLineFilter = req.query.line || '%'; 

//         const pool = await poolPromise;
//         const result = await pool.request()
//             .input('xLineFilter', sql.VarChar(20), xLineFilter)
//             .query(`
//                 DECLARE @currentDate DATE = CAST(GETDATE() AS DATE); 

//                 WITH StyleInfo AS (
//     SELECT
//         p.sID AS rPO_ID,
//         i.mID AS rStyle_ID,
//         i.xTagStr,
//         MAX(i.xPOPrefix + i.xPOMark) +
//         '(' +
//         STUFF((
//             SELECT '/' + i2.xPOMark
//             FROM et_shipment i2 (NOLOCK)
//             WHERE i2.mID = i.mID
//               AND i2.xTagStr = i.xTagStr
//             FOR XML PATH(''), TYPE
//         ).value('.', 'varchar(max)'), 1, 1, '') +
//         ')' AS xPOCombined,
//         MAX(
//             CASE
//                 WHEN LEN(i.xOKUser) > 1 THEN i.xOKUser
//                 ELSE i.xPOPrefix + i.xPOMark
//             END
//         ) AS xMark
//     FROM et_shipment i (NOLOCK)
//     INNER JOIN pt_prod p (NOLOCK) ON p.rShip_ID = i.sID
//     WHERE i.xStatus = 1
//     GROUP BY p.sID, i.mID, i.xTagStr
// ),

// GroupSource AS (
//     SELECT
//         rStyle_ID,
//         xTagStr,
//         MAX(IdpGroup) AS IdpGroup
//     FROM ltx_idp_shipment (NOLOCK)
//     GROUP BY rStyle_ID, xTagStr
// ),

// HourlyOutput AS (

// 	  SELECT 
//                 h.rDept_ID,
// 				h.rPO_ID,
//                 CAST(h.xDate AS DATE) as xDate, 
//                 CAST(h.rPO_ID AS VARCHAR(50)) as xPOS, 
// 				--h.sNumber as xStyleNo, 
//                 h.rEmpl_ID,
//                 h.rWork_ID,
//                 h.sCreateDate as sCreateDate, 
//                 h.xQty
//             FROM lt_qty_receive h WITH (NOLOCK)
//             WHERE CAST(h.xDate AS DATE) = @currentDate 
//               AND h.rDept_ID IN (10266, 10265)
// ),

// FinalOutputPrep AS (
//     SELECT 
//         o.*,
//         SI.xPOCombined,
//         SI.xMark,
//         GS.IdpGroup,
//         CASE 
//             WHEN CHARINDEX('(', SI.xPOCombined) > 0 
//             THEN LEFT(SI.xPOCombined, CHARINDEX('(', SI.xPOCombined) - 1)
//             ELSE SI.xPOCombined 
//         END AS xPOClean
//     FROM HourlyOutput o
//     LEFT JOIN StyleInfo SI ON o.rPO_ID = SI.rPO_ID
//     LEFT JOIN GroupSource GS ON SI.rStyle_ID = GS.rStyle_ID AND SI.xTagStr = GS.xTagStr
// ),

// -- CTE Hasil Akhir sebelum difilter
// MainResult AS (
//     SELECT 
//         f.xPOCombined AS xPO,
//         f.xMark,
//         ISNULL(f.IdpGroup, '') AS xIdpGroup,
//         f.xPOS,
//         --f.xStyleNO,
//         dept.xName AS xDeptName,
//         w.xName AS xWorkName,
//         f.sCreateDate AS xDateTime,
//         dbo.lxfn_join_month(e.xJoinDate, @currentDate) AS xJoinMonth,
//         h.xHour,
//         v.xTRealRate,
//         ROUND((v.xTRealRate / NULLIF(e.xInRate, 0)) * 100, 2) AS xConvertRate,
//         CAST(CASE 
//             WHEN e.xGroup LIKE '%QC. LAMPU LINE A%' THEN 'LINE A'
//             WHEN e.xGroup LIKE '%QC. LAMPU LINE B%' THEN 'LINE B' 
// 			WHEN e.xGroup LIKE '%SULAM LINE A%' THEN 'LINE A'
// 			WHEN e.xGroup LIKE '%SULAM LINE B%' THEN 'LINE B' 
//             ELSE 'NONE' 
//         END AS VARCHAR(20)) AS xLine,          
//         CAST(e.xEmplCode AS VARCHAR(30)) AS xEmplCode,
//         e.xEmplName,
//         e.xGroup,
//         e.xJoinDate,
//         f.xQty AS xQty,

// 		 -- Logika Pembagian Jam Produksi (Qty) - Raw per baris
//         CASE WHEN CAST(f.sCreateDate AS TIME) <= '08:00:00' THEN f.xQty ELSE 0 END AS xJam8_Raw,
//         CASE WHEN CAST(f.sCreateDate AS TIME) > '08:00:00' AND CAST(f.sCreateDate AS TIME) <= '11:00:00' THEN f.xQty ELSE 0 END AS xJam11_Raw,
//         CASE WHEN CAST(f.sCreateDate AS TIME) > '11:00:00' AND CAST(f.sCreateDate AS TIME) <= '14:00:00' THEN f.xQty ELSE 0 END AS xJam14_Raw,
// 		CASE WHEN CAST(f.sCreateDate AS TIME) > '14:00:00' AND CAST(f.sCreateDate AS TIME) <= '17:00:00' THEN f.xQty ELSE 0 END AS xJam17_Raw,
// 		CASE WHEN CAST(f.sCreateDate AS TIME) > '17:00:00' AND CAST(f.sCreateDate AS TIME) <= '19:00:00' THEN f.xQty ELSE 0 END AS xJam19_Raw,
// 		CASE WHEN CAST(f.sCreateDate AS TIME) > '19:00:00' AND CAST(f.sCreateDate AS TIME) <= '22:00:00' THEN f.xQty ELSE 0 END AS xJam22_Raw,


//         -- Logika Pembagian Target per Baris Jam - Raw per baris
//         CASE WHEN CAST(f.sCreateDate AS TIME) <= '08:00:00' THEN ISNULL(t.xTarget, 0) ELSE 0 END AS target8_Raw,
//         CASE WHEN CAST(f.sCreateDate AS TIME) > '08:00:00' AND CAST(f.sCreateDate AS TIME) <= '11:00:00' THEN ISNULL(t.xTarget, 0) ELSE 0 END AS target11_Raw,
//         CASE WHEN CAST(f.sCreateDate AS TIME) > '11:00:00' AND CAST(f.sCreateDate AS TIME) <= '14:00:00' THEN ISNULL(t.xTarget, 0) ELSE 0 END AS target14_Raw,
// 		CASE WHEN CAST(f.sCreateDate AS TIME) > '14:00:00' AND CAST(f.sCreateDate AS TIME) <= '17:00:00' THEN ISNULL(t.xTarget, 0) ELSE 0 END AS target17_Raw,
// 		CASE WHEN CAST(f.sCreateDate AS TIME) > '17:00:00' AND CAST(f.sCreateDate AS TIME) <= '19:00:00' THEN ISNULL(t.xTarget, 0) ELSE 0 END AS target19_Raw,
// 		CASE WHEN CAST(f.sCreateDate AS TIME) > '19:00:00' AND CAST(f.sCreateDate AS TIME) <= '22:00:00' THEN ISNULL(t.xTarget, 0) ELSE 0 END AS target22_Raw,

//         ROUND(f.xQty * ISNULL(t.xPrice, 0), 3) AS xMoney,
//         ROUND(ISNULL(t.xPrice, 0), 3) AS xPrice,
//         e.xInRate,
//         CAST(CASE WHEN e.xInRate >= 80 THEN
//             CASE WHEN v.xTRealRate >= 80 THEN 'OK(>=80)'
//                  WHEN v.xTRealRate >= 60 THEN 'No Warning(60-79)'
//                  ELSE 'Warning(<60)'
//             END         
//             ELSE '***'
//         END AS VARCHAR(18)) AS xInfo,
//         ROUND(CASE WHEN ISNULL(t.xTarget, 0) <> 0 
//                    THEN f.xQty / (t.xTarget * ISNULL(NULLIF(h.xHour, 0), 7)) * 100 
//                    ELSE 0 END, 3) AS xRealRate,
//         ROUND(t.xTarget, 2) AS xTarget
//     FROM FinalOutputPrep f
//     LEFT JOIN zv_worktime h ON f.xDate = h.xDate AND f.rEmpl_ID = h.rEmpl_Id
//     LEFT JOIN zt_working w ON f.rWork_ID = w.sID
//     LEFT JOIN zt_dept dept ON f.rDept_ID = dept.sID
//     LEFT JOIN dbo.lxff_employee_entry_rate(@currentDate) e ON f.rEmpl_ID = e.sID
//     LEFT JOIN ltx_target t ON f.xPOClean = CAST(t.xPO AS VARCHAR(50)) 
//                            AND f.rWork_ID = t.rWork_ID 
//                            AND f.rDept_ID = t.rDept_ID
//     INNER JOIN (
//         SELECT 
//             res.rEmpl_ID,
//             ROUND(SUM(CASE WHEN ISNULL(p.xTarget, 0) <> 0 
//                            THEN res.xQty / (p.xTarget * ISNULL(NULLIF(jh.xHour, 0), 7)) * 100 
//                            ELSE 0 END), 3) AS xTRealRate
//         FROM FinalOutputPrep res
//         LEFT JOIN zv_worktime jh ON res.xDate = jh.xDate AND res.rEmpl_ID = jh.rEmpl_Id
//         LEFT JOIN ltx_target p ON res.xPOClean = CAST(p.xPO AS VARCHAR(50)) 
//                                 AND res.rWork_ID = p.rWork_ID 
//                                 AND res.rDept_ID = p.rDept_ID
//         GROUP BY res.rEmpl_ID
//     ) v ON f.rEmpl_ID = v.rEmpl_ID
// )

// -- Pemanggilan Akhir dengan Filter
// --SELECT * FROM MainResult
// --WHERE xLine LIKE @xLineFilter --and xWorkName like '%st hotmelt%'
// --ORDER BY xLine, xGroup, xEmplName, xDateTime;
// -- OUTPUT FINAL: Mengubah kolom jam menjadi Akumulasi (sama seperti xTTargetJM)
// SELECT 
//     xPO, xMark, xIdpGroup, xPOS,  xDeptName, xWorkName, xDateTime, xJoinMonth, xHour, xTRealRate, xConvertRate, xLine, xEmplCode, xEmplName, xGroup, xJoinDate, xQty,
    
//     -- Akumulasi Qty Per Jam
//     SUM(xJam8_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS xJam8,
//     SUM(xJam11_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS xJam11,
//     SUM(xJam14_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS xJam14,
// 	SUM(xJam17_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS xJam17,
// 	SUM(xJam19_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS xJam19,
// 	SUM(xJam22_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS xJam22,
    
//     -- Akumulasi Target Per Jam (Total Target Jam Berjalan)
//     -- Jika di Jam 9 dapet 7.5 dan Jam 12 dapet 7.5, maka target9 akan bernilai 7.5 di semua baris, target12 bernilai 7.5, dst.
//     -- Kita gunakan MAX karena target per sesi jam itu unik per kategori waktu
//     MAX(target8_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS target9,
//     MAX(target11_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS target11,
//     MAX(target14_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS target14,
// 	MAX(target17_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS target17,
// 	MAX(target19_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS target19,
// 	MAX(target22_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS target22,

//     xMoney, xPrice, xInRate,
//     CAST(CASE WHEN xInRate >= 80 THEN
//         CASE WHEN xTRealRate >= 80 THEN 'OK(>=80)'
//              WHEN xTRealRate >= 60 THEN 'No Warning(60-79)'
//              ELSE 'Warning(<60)'
//         END         
//         ELSE '***'
//     END AS VARCHAR(18)) AS xInfo,
//     xRealRate, xTarget,
    
//     -- Akumulasi Total Target (Sama dengan penjumlahan target9, 12, 15)
//     SUM(target8_Raw + target11_Raw + target14_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS xTTargetJM
// FROM MainResult
// WHERE xLine LIKE @xLineFilter
// ORDER BY xLine, xGroup, xEmplName, xDateTime;
//             `);

//         res.json({
//             success: true,
//             count: result.recordset.length,
//             data: result.recordset
//         });

//     } catch (err) {
//         res.status(500).json({
//             success: false,
//             message: err.message
//         });
//     }
// };

const getSulamReport = async (req, res) => {
    try {
        const xLineFilter = req.query.line || '%'; 

        const pool = await poolPromise;
        const result = await pool.request()
            .input('xLineFilter', sql.VarChar(20), xLineFilter)
            .query(`
                DECLARE @currentDate DATE = CAST(GETDATE() AS DATE); 

                WITH StyleInfo AS (
    SELECT
        p.sID AS rPO_ID,
        i.mID AS rStyle_ID,
        i.xTagStr,
        MAX(i.xPOPrefix + i.xPOMark) +
        '(' +
        STUFF((
            SELECT '/' + i2.xPOMark
            FROM et_shipment i2 (NOLOCK)
            WHERE i2.mID = i.mID
              AND i2.xTagStr = i.xTagStr
            FOR XML PATH(''), TYPE
        ).value('.', 'varchar(max)'), 1, 1, '') +
        ')' AS xPOCombined,
        MAX(
            CASE
                WHEN LEN(i.xOKUser) > 1 THEN i.xOKUser
                ELSE i.xPOPrefix + i.xPOMark
            END
        ) AS xMark
    FROM et_shipment i (NOLOCK)
    INNER JOIN pt_prod p (NOLOCK) ON p.rShip_ID = i.sID
    WHERE i.xStatus = 1
    GROUP BY p.sID, i.mID, i.xTagStr
),

GroupSource AS (
    SELECT
        rStyle_ID,
        xTagStr,
        MAX(IdpGroup) AS IdpGroup
    FROM ltx_idp_shipment (NOLOCK)
    GROUP BY rStyle_ID, xTagStr
),

HourlyOutput AS (
    SELECT 
        h.rDept_ID,
        h.rPO_ID,
        CAST(h.xDate AS DATE) as xDate, 
        CAST(h.rPO_ID AS VARCHAR(50)) as xPOS, 
        h.rEmpl_ID,
        h.rWork_ID,
        h.sCreateDate as sCreateDate, 
        h.xQty
    FROM lt_qty_receive h WITH (NOLOCK)
    WHERE CAST(h.xDate AS DATE) = @currentDate 
      AND h.rDept_ID IN (10266, 10265) -- Departemen Khas Sulam
),

FinalOutputPrep AS (
    SELECT 
        o.*,
        SI.xPOCombined,
        SI.xMark,
        GS.IdpGroup,
        CASE 
            WHEN CHARINDEX('(', SI.xPOCombined) > 0 
            THEN LEFT(SI.xPOCombined, CHARINDEX('(', SI.xPOCombined) - 1)
            ELSE SI.xPOCombined 
        END AS xPOClean
    FROM HourlyOutput o
    LEFT JOIN StyleInfo SI ON o.rPO_ID = SI.rPO_ID
    LEFT JOIN GroupSource GS ON SI.rStyle_ID = GS.rStyle_ID AND SI.xTagStr = GS.xTagStr
),

MainResult AS (
    SELECT 
        f.xPOCombined AS xPO,
        f.xMark,
        ISNULL(f.IdpGroup, '') AS xIdpGroup,
        f.xPOS,
        dept.xName AS xDeptName,
        w.xName AS xWorkName,
        f.sCreateDate AS xDateTime,
        dbo.lxfn_join_month(e.xJoinDate, @currentDate) AS xJoinMonth,
        h.xHour,
        v.xTRealRate,
        ROUND((v.xTRealRate / NULLIF(e.xInRate, 0)) * 100, 2) AS xConvertRate,
        CAST(CASE 
            WHEN e.xGroup LIKE '%QC. LAMPU LINE A%' THEN 'LINE A'
            WHEN e.xGroup LIKE '%QC. LAMPU LINE B%' THEN 'LINE B' 
            WHEN e.xGroup LIKE '%SULAM LINE A%' THEN 'LINE A'
            WHEN e.xGroup LIKE '%SULAM LINE B%' THEN 'LINE B' 
            ELSE 'NONE' 
        END AS VARCHAR(20)) AS xLine,          
        CAST(e.xEmplCode AS VARCHAR(30)) AS xEmplCode,
        e.xEmplName,
        e.xGroup,
        e.xJoinDate,
        f.xQty AS xQty,
        ISNULL(t.xTarget, 0) AS xRawTarget,

        -- Pembagian Sesi Jam Murni Berdasarkan xDateTime (Sama seperti Sontex)
        CASE WHEN f.sCreateDate >= CAST(@currentDate AS DATETIME) + ' 06:00:00' AND f.sCreateDate <= CAST(@currentDate AS DATETIME) + ' 08:00:00' THEN f.xQty ELSE 0 END AS xJam8_Raw,
        CASE WHEN f.sCreateDate >= CAST(@currentDate AS DATETIME) + ' 06:00:00' AND f.sCreateDate <= CAST(@currentDate AS DATETIME) + ' 11:00:00' THEN f.xQty ELSE 0 END AS xJam11_Raw,
        CASE WHEN f.sCreateDate >= CAST(@currentDate AS DATETIME) + ' 06:00:00' AND f.sCreateDate <= CAST(@currentDate AS DATETIME) + ' 14:00:00' THEN f.xQty ELSE 0 END AS xJam14_Raw,
        
        -- Shift 2 Mandiri (Reset Akumulasi)
        CASE WHEN f.sCreateDate >= CAST(@currentDate AS DATETIME) + ' 14:01:00' AND f.sCreateDate <= CAST(@currentDate AS DATETIME) + ' 17:00:00' THEN f.xQty ELSE 0 END AS xJam17_Raw,
        CASE WHEN f.sCreateDate >= CAST(@currentDate AS DATETIME) + ' 14:01:00' AND f.sCreateDate <= CAST(@currentDate AS DATETIME) + ' 19:00:00' THEN f.xQty ELSE 0 END AS xJam19_Raw,
        CASE WHEN f.sCreateDate >= CAST(@currentDate AS DATETIME) + ' 14:01:00' AND f.sCreateDate <= CAST(@currentDate AS DATETIME) + ' 22:00:00' THEN f.xQty ELSE 0 END AS xJam22_Raw,

        ROUND(f.xQty * ISNULL(t.xPrice, 0), 3) AS xMoney,
        ROUND(ISNULL(t.xPrice, 0), 3) AS xPrice,
        e.xInRate
    FROM FinalOutputPrep f
    LEFT JOIN zv_worktime h ON f.xDate = h.xDate AND f.rEmpl_ID = h.rEmpl_Id
    LEFT JOIN zt_working w ON f.rWork_ID = w.sID
    LEFT JOIN zt_dept dept ON f.rDept_ID = dept.sID
    LEFT JOIN dbo.lxff_employee_entry_rate(@currentDate) e ON f.rEmpl_ID = e.sID
    LEFT JOIN ltx_target t ON f.xPOClean = CAST(t.xPO AS VARCHAR(50)) 
                         AND f.rWork_ID = t.rWork_ID 
                         AND f.rDept_ID = t.rDept_ID
    INNER JOIN (
        SELECT 
            res.rEmpl_ID,
            ROUND(SUM(CASE WHEN ISNULL(p.xTarget, 0) <> 0 
                           THEN res.xQty / (p.xTarget * ISNULL(NULLIF(jh.xHour, 0), 7)) * 100 
                           ELSE 0 END), 3) AS xTRealRate
        FROM FinalOutputPrep res
        LEFT JOIN zv_worktime jh ON res.xDate = jh.xDate AND res.rEmpl_ID = jh.rEmpl_Id
        LEFT JOIN ltx_target p ON res.xPOClean = CAST(p.xPO AS VARCHAR(50)) 
                               AND res.rWork_ID = p.rWork_ID 
                               AND res.rDept_ID = p.rDept_ID
        GROUP BY res.rEmpl_ID
    ) v ON f.rEmpl_ID = v.rEmpl_ID
)

-- OUTPUT FINAL: Menggunakan window function agar pembagian jam berjalan dengan benar
SELECT 
    xPO, xMark, xIdpGroup, xPOS, xDeptName, xWorkName, xDateTime, xJoinMonth, xHour, xTRealRate, xConvertRate, xLine, xEmplCode, xEmplName, xGroup, xJoinDate, xQty,
    
    -- Akumulasi total kuantitas scan karyawan berjalan
    SUM(xJam8_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS xJam8,
    SUM(xJam11_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS xJam11,
    SUM(xJam14_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS xJam14,
    SUM(xJam17_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS xJam17,
    SUM(xJam19_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS xJam19,
    SUM(xJam22_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS xJam22,
    
    -- Mengunci nilai target master agar selalu terisi penuh (*3, *6, *7)
    MAX(xRawTarget * 3) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS target8,
    MAX(xRawTarget * 6) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS target11,
    MAX(xRawTarget * 7) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS target14,
    
    MAX(xRawTarget * 3) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS target17,
    MAX(xRawTarget * 6) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS target19,
    MAX(xRawTarget * 7) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS target22,

    xMoney, xPrice, xInRate,
    CAST(CASE WHEN xInRate >= 80 THEN
        CASE WHEN xTRealRate >= 80 THEN 'OK(>=80)'
             WHEN xTRealRate >= 60 THEN 'No Warning(60-79)'
             ELSE 'Warning(<60)'
        END         
        ELSE '***'
    END AS VARCHAR(18)) AS xInfo
FROM MainResult
-- Klausa filter dipasang di bagian akhir agar tidak bentrok dengan scope alias database
WHERE xLine LIKE @xLineFilter 
  AND xLine != 'NONE' 
  AND xJoinMonth > 4
  AND xTRealRate < 50
ORDER BY xLine, xGroup, xEmplName, xDateTime;
            `);

        res.json({
            success: true,
            count: result.recordset.length,
            data: result.recordset
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            message: err.message
        });
    }
};

const getSulamWarning = async (req, res) => {
  try {
    const pool = await poolPromise;

    const today = new Date();
    const sDate = today.toISOString().slice(0, 10);

    const pDeptIDs = [10266, 10265];

    let allData = [];

    for (const deptId of pDeptIDs) {
      const result = await pool.request()
        .input("sDate", sql.VarChar(10), sDate)
        .input("pDeptID", sql.Int, deptId)
        .execute("tlsCOBA1_test_sp_Target_Day_04022026");

      allData = allData.concat(result.recordset);
    }

    const dataMap = {};

    allData
      .filter(row => Number(row.xTRealRate) < 10)
      .forEach(row => {
        const key = row.xEmplCode;

        if (!dataMap[key]) {
          dataMap[key] = {
            xDeptName: row.xDeptName,
            xJoinDate: row.xJoinDate,
            xJoinMonth: row.xJoinMonth,
            xLine: row.xLine,
            xEmplCode: row.xEmplCode,
            xEmplName: row.xEmplName,
            xGroup: row.xGroup,
            xInfo: row.xInfo,
            xTRealRate: Number(row.xTRealRate)
          };
        }
      });

    const data = Object.values(dataMap)
      .sort((a, b) => a.xTRealRate - b.xTRealRate);

    res.json({
      success: true,
      total: data.length,
      data
    });

  } catch (error) {
    console.error("Error getSulamWarning:", error);

    res.status(500).json({
      success: false,
      message: "Internal Server Error"
    });
  }
};

const getSulamReport2 = async (req, res) => {
    try {
        const xLineFilter = req.query.line || '%'; 

        const pool = await poolPromise;
        const result = await pool.request()
            .input('xLineFilter', sql.VarChar(20), xLineFilter)
            .query(`
                DECLARE @currentDate DATE = CAST(GETDATE() AS DATE); 

                WITH StyleInfo AS (
    SELECT
        p.sID AS rPO_ID,
        i.mID AS rStyle_ID,
        i.xTagStr,
        MAX(i.xPOPrefix + i.xPOMark) +
        '(' +
        STUFF((
            SELECT '/' + i2.xPOMark
            FROM et_shipment i2 (NOLOCK)
            WHERE i2.mID = i.mID
              AND i2.xTagStr = i.xTagStr
            FOR XML PATH(''), TYPE
        ).value('.', 'varchar(max)'), 1, 1, '') +
        ')' AS xPOCombined,
        MAX(
            CASE
                WHEN LEN(i.xOKUser) > 1 THEN i.xOKUser
                ELSE i.xPOPrefix + i.xPOMark
            END
        ) AS xMark
    FROM et_shipment i (NOLOCK)
    INNER JOIN pt_prod p (NOLOCK) ON p.rShip_ID = i.sID
    WHERE i.xStatus = 1
    GROUP BY p.sID, i.mID, i.xTagStr
),

GroupSource AS (
    SELECT
        rStyle_ID,
        xTagStr,
        MAX(IdpGroup) AS IdpGroup
    FROM ltx_idp_shipment (NOLOCK)
    GROUP BY rStyle_ID, xTagStr
),

HourlyOutput AS (

	  SELECT 
                h.rDept_ID,
				h.rPO_ID,
                CAST(h.xDate AS DATE) as xDate, 
                CAST(h.rPO_ID AS VARCHAR(50)) as xPOS, 
				--h.sNumber as xStyleNo, 
                h.rEmpl_ID,
                h.rWork_ID,
                h.sCreateDate as sCreateDate, 
                h.xQty
            FROM lt_qty_receive h WITH (NOLOCK)
            WHERE CAST(h.xDate AS DATE) = @currentDate 
              AND h.rDept_ID IN (10266, 10265)
),

FinalOutputPrep AS (
    SELECT 
        o.*,
        SI.xPOCombined,
        SI.xMark,
        GS.IdpGroup,
        CASE 
            WHEN CHARINDEX('(', SI.xPOCombined) > 0 
            THEN LEFT(SI.xPOCombined, CHARINDEX('(', SI.xPOCombined) - 1)
            ELSE SI.xPOCombined 
        END AS xPOClean
    FROM HourlyOutput o
    LEFT JOIN StyleInfo SI ON o.rPO_ID = SI.rPO_ID
    LEFT JOIN GroupSource GS ON SI.rStyle_ID = GS.rStyle_ID AND SI.xTagStr = GS.xTagStr
),

-- CTE Hasil Akhir sebelum difilter
MainResult AS (
    SELECT 
        f.xPOCombined AS xPO,
        f.xMark,
        ISNULL(f.IdpGroup, '') AS xIdpGroup,
        f.xPOS,
        --f.xStyleNO,
        dept.xName AS xDeptName,
        w.xName AS xWorkName,
        f.sCreateDate AS xDateTime,
        dbo.lxfn_join_month(e.xJoinDate, @currentDate) AS xJoinMonth,
        h.xHour,
        v.xTRealRate,
        ROUND((v.xTRealRate / NULLIF(e.xInRate, 0)) * 100, 2) AS xConvertRate,
        CAST(CASE 
            WHEN e.xGroup LIKE '%QC. LAMPU LINE A%' THEN 'LINE A'
            WHEN e.xGroup LIKE '%QC. LAMPU LINE B%' THEN 'LINE B' 
			WHEN e.xGroup LIKE '%SULAM LINE A%' THEN 'LINE A'
			WHEN e.xGroup LIKE '%SULAM LINE B%' THEN 'LINE B' 
            ELSE 'NONE' 
        END AS VARCHAR(20)) AS xLine,          
        CAST(e.xEmplCode AS VARCHAR(30)) AS xEmplCode,
        e.xEmplName,
        e.xGroup,
        e.xJoinDate,
        f.xQty AS xQty,

		 -- Logika Pembagian Jam Produksi (Qty) - Raw per baris
        CASE WHEN CAST(f.sCreateDate AS TIME) <= '08:00:00' THEN f.xQty ELSE 0 END AS xJam8_Raw,
        CASE WHEN CAST(f.sCreateDate AS TIME) > '08:00:00' AND CAST(f.sCreateDate AS TIME) <= '11:00:00' THEN f.xQty ELSE 0 END AS xJam11_Raw,
        CASE WHEN CAST(f.sCreateDate AS TIME) > '11:00:00' AND CAST(f.sCreateDate AS TIME) <= '14:00:00' THEN f.xQty ELSE 0 END AS xJam14_Raw,
		CASE WHEN CAST(f.sCreateDate AS TIME) > '14:00:00' AND CAST(f.sCreateDate AS TIME) <= '17:00:00' THEN f.xQty ELSE 0 END AS xJam17_Raw,
		CASE WHEN CAST(f.sCreateDate AS TIME) > '17:00:00' AND CAST(f.sCreateDate AS TIME) <= '19:00:00' THEN f.xQty ELSE 0 END AS xJam19_Raw,
		CASE WHEN CAST(f.sCreateDate AS TIME) > '19:00:00' AND CAST(f.sCreateDate AS TIME) <= '22:00:00' THEN f.xQty ELSE 0 END AS xJam22_Raw,

        -- Logika Pembagian Target per Baris Jam - Raw per baris
        CASE WHEN CAST(f.sCreateDate AS TIME) <= '08:00:00' THEN ISNULL(t.xTarget, 0) ELSE 0 END AS target8_Raw,
        CASE WHEN CAST(f.sCreateDate AS TIME) > '08:00:00' AND CAST(f.sCreateDate AS TIME) <= '11:00:00' THEN ISNULL(t.xTarget, 0) ELSE 0 END AS target11_Raw,
        CASE WHEN CAST(f.sCreateDate AS TIME) > '11:00:00' AND CAST(f.sCreateDate AS TIME) <= '14:00:00' THEN ISNULL(t.xTarget, 0) ELSE 0 END AS target14_Raw,
		CASE WHEN CAST(f.sCreateDate AS TIME) > '14:00:00' AND CAST(f.sCreateDate AS TIME) <= '17:00:00' THEN ISNULL(t.xTarget, 0) ELSE 0 END AS target17_Raw,
		CASE WHEN CAST(f.sCreateDate AS TIME) > '17:00:00' AND CAST(f.sCreateDate AS TIME) <= '19:00:00' THEN ISNULL(t.xTarget, 0) ELSE 0 END AS target19_Raw,
		CASE WHEN CAST(f.sCreateDate AS TIME) > '19:00:00' AND CAST(f.sCreateDate AS TIME) <= '22:00:00' THEN ISNULL(t.xTarget, 0) ELSE 0 END AS target22_Raw,

        ROUND(f.xQty * ISNULL(t.xPrice, 0), 3) AS xMoney,
        ROUND(ISNULL(t.xPrice, 0), 3) AS xPrice,
        e.xInRate,
        CAST(CASE WHEN e.xInRate >= 80 THEN
            CASE WHEN v.xTRealRate >= 80 THEN 'OK(>=80)'
                 WHEN v.xTRealRate >= 60 THEN 'No Warning(60-79)'
                 ELSE 'Warning(<60)'
            END         
            ELSE '***'
        END AS VARCHAR(18)) AS xInfo,
        ROUND(CASE WHEN ISNULL(t.xTarget, 0) <> 0 
                   THEN f.xQty / (t.xTarget * ISNULL(NULLIF(h.xHour, 0), 7)) * 100 
                   ELSE 0 END, 3) AS xRealRate,
        ROUND(t.xTarget, 2) AS xTarget
    FROM FinalOutputPrep f
    LEFT JOIN zv_worktime h ON f.xDate = h.xDate AND f.rEmpl_ID = h.rEmpl_Id
    LEFT JOIN zt_working w ON f.rWork_ID = w.sID
    LEFT JOIN zt_dept dept ON f.rDept_ID = dept.sID
    LEFT JOIN dbo.lxff_employee_entry_rate(@currentDate) e ON f.rEmpl_ID = e.sID
    LEFT JOIN ltx_target t ON f.xPOClean = CAST(t.xPO AS VARCHAR(50)) 
                           AND f.rWork_ID = t.rWork_ID 
                           AND f.rDept_ID = t.rDept_ID
    INNER JOIN (
        SELECT 
            res.rEmpl_ID,
            ROUND(SUM(CASE WHEN ISNULL(p.xTarget, 0) <> 0 
                           THEN res.xQty / (p.xTarget * ISNULL(NULLIF(jh.xHour, 0), 7)) * 100 
                           ELSE 0 END), 3) AS xTRealRate
        FROM FinalOutputPrep res
        LEFT JOIN zv_worktime jh ON res.xDate = jh.xDate AND res.rEmpl_ID = jh.rEmpl_Id
        LEFT JOIN ltx_target p ON res.xPOClean = CAST(p.xPO AS VARCHAR(50)) 
                                AND res.rWork_ID = p.rWork_ID 
                                AND res.rDept_ID = p.rDept_ID
        GROUP BY res.rEmpl_ID
    ) v ON f.rEmpl_ID = v.rEmpl_ID
)

-- Pemanggilan Akhir dengan Filter
SELECT 
    xLine,
                    SUM(CASE WHEN xDeptName = 'QC Lampu' THEN xQty ELSE 0 END) AS hasil_qc,
                    SUM(CASE WHEN xDeptName = 'SULAM' THEN xQty ELSE 0 END) AS hasil_sulam,
					COUNT(DISTINCT CASE WHEN xDeptName = 'QC Lampu' THEN xEmplCode END) AS employee_qc,
                    COUNT(DISTINCT CASE WHEN xDeptName = 'SULAM' THEN xEmplCode END) AS employee_sulam,
                    COUNT(DISTINCT xEmplCode) AS total_employee
FROM MainResult
WHERE xLine LIKE @xLineFilter
GROUP BY xLine
ORDER BY xLine;
            `);

        res.json({
            success: true,
            count: result.recordset.length,
            // Sekarang 'data' berisi hasil summary (xLine, hasil_primary, hasil_body, total_employee)
            data: result.recordset
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            message: err.message
        });
    } 
};

module.exports = { getSulamReport, getSulamWarning, getSulamReport2 };