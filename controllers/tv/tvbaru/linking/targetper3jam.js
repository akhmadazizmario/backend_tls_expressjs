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


const getLinkingReport = async (req, res) => {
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
                        CAST(h.sCreateDate AS DATE) as xDate,
                        CAST(h.rPO_ID AS VARCHAR(50)) as xPOS, 
                        h.sNumber as xStyleNo, 
                        d.rEmpl_ID,
                        d.rWork_ID,
                        h.sCreateDate,
                        d.xQty
                    FROM lt_sum_receive63 h (NOLOCK)
                    INNER JOIN lt_sum_receive63_card d (NOLOCK) ON h.sID = d.mID
                    WHERE CAST(h.sCreateDate AS DATE) = @currentDate 
                      AND h.rDept_ID = 10161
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
                        f.xStyleNO,
                        dept.xName AS xDeptName,
                        w.xName AS xWorkName,
                        f.sCreateDate AS xDateTime, -- Menggunakan datetime lengkap dari transaksi
                        dbo.lxfn_join_month(e.xJoinDate, @currentDate) AS xJoinMonth,
                        h.xHour,
                        v.xTRealRate,
                        ROUND((v.xTRealRate / NULLIF(e.xInRate, 0)) * 100, 2) AS xConvertRate,
                        CAST(CASE 
                            WHEN e.xGroup LIKE '%LINKING LINE A%' THEN 'LINE A' 
                            WHEN e.xGroup LIKE '%LINKING LINE B%' THEN 'LINE B' 
                            WHEN e.xGroup LIKE '%LINKING LINE C%' THEN 'LINE C'
                            WHEN e.xGroup LIKE '%LINKING LINE D%' THEN 'LINE D' 
                            ELSE 'NONE' 
                        END AS VARCHAR(20)) AS xLine,                    
                        CAST(e.xEmplCode AS VARCHAR(30)) AS xEmplCode,
                        e.xEmplName,
                        e.xGroup,
                        e.xJoinDate,
                        f.xQty AS xQty,

                        -- PERUBAHAN: Menentukan Masuk Sesi Jam Mana Berdasarkan xDateTime
                        CASE 
                            WHEN CAST(f.sCreateDate AS TIME) >= '07:00:00' AND CAST(f.sCreateDate AS TIME) <= '09:00:00' THEN 9
                            WHEN CAST(f.sCreateDate AS TIME) > '09:00:00' AND CAST(f.sCreateDate AS TIME) <= '12:00:00' THEN 12
                            WHEN CAST(f.sCreateDate AS TIME) > '12:00:00' AND CAST(f.sCreateDate AS TIME) <= '15:00:00' THEN 15
                            ELSE 0 
                        END AS xTargetJamKelompok,

                        ROUND(f.xQty * ISNULL(t.xPrice, 0), 3) AS xMoney,
                        ROUND(ISNULL(t.xPrice, 0), 3) AS xPrice,
                        e.xInRate,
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

                -- OUTPUT FINAL SEKARANG BERBENTUK TRANSACTIONAL RAW DATA (Vue yang akan mengelompokkan)
                SELECT 
                    xPO, xMark, xIdpGroup, xPOS, xStyleNO, xDeptName, xWorkName, xDateTime, xJoinMonth, xHour, xTRealRate, xConvertRate, xLine, xEmplCode, xEmplName, xGroup, xJoinDate, xQty,
                    xTargetJamKelompok, xMoney, xPrice, xInRate, xRealRate, xTarget,
                    CAST(CASE WHEN xInRate >= 80 THEN
                        CASE WHEN xTRealRate >= 80 THEN 'OK(>=80)'
                             WHEN xTRealRate >= 60 THEN 'No Warning(60-79)'
                             ELSE 'Warning(<60)'
                        END         
                        ELSE '***'
                    END AS VARCHAR(18)) AS xInfo
                FROM MainResult
                WHERE xLine LIKE @xLineFilter AND xTargetJamKelompok <> 0 AND xJoinMonth > 4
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
//      SELECT 
//         h.rDept_ID,
//         h.rPO_ID, 
//         CAST(h.sCreateDate AS DATE) as xDate,
//         CAST(h.rPO_ID AS VARCHAR(50)) as xPOS, 
//         h.sNumber as xStyleNo, 
//         d.rEmpl_ID,
//         d.rWork_ID,
//         h.sCreateDate,
//         d.xQty
//     FROM lt_sum_receive63 h (NOLOCK)
//     INNER JOIN lt_sum_receive63_card d (NOLOCK) ON h.sID = d.mID
//     WHERE CAST(h.sCreateDate AS DATE) = @currentDate 
//       AND h.rDept_ID = 10161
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

// MainResult AS (
//     SELECT 
//         f.xPOCombined AS xPO,
//         f.xMark,
//         ISNULL(f.IdpGroup, '') AS xIdpGroup,
//         f.xPOS,
//         f.xStyleNO,
//         dept.xName AS xDeptName,
//         w.xName AS xWorkName,
//         f.sCreateDate AS xDateTime,
//         dbo.lxfn_join_month(e.xJoinDate, @currentDate) AS xJoinMonth,
//         h.xHour,
//         v.xTRealRate,
//         ROUND((v.xTRealRate / NULLIF(e.xInRate, 0)) * 100, 2) AS xConvertRate,
//         CAST(CASE 
//             WHEN e.xGroup LIKE '%LINKING LINE A%' THEN 'LINE A' 
//             WHEN e.xGroup LIKE '%LINKING LINE B%' THEN 'LINE B' 
//             WHEN e.xGroup LIKE '%LINKING LINE C%' THEN 'LINE C'
//             WHEN e.xGroup LIKE '%LINKING LINE D%' THEN 'LINE D' 
//             ELSE 'NONE' 
//         END AS VARCHAR(20)) AS xLine,                    
//         CAST(e.xEmplCode AS VARCHAR(30)) AS xEmplCode,
//         e.xEmplName,
//         e.xGroup,
//         e.xJoinDate,
//         f.xQty AS xQty,

//         -- Logika Pembagian Jam Produksi (Qty) - Raw per baris
//         CASE WHEN CAST(f.sCreateDate AS TIME) <= '09:00:00' THEN f.xQty ELSE 0 END AS xJam9_Raw,
//         CASE WHEN CAST(f.sCreateDate AS TIME) > '09:00:00' AND CAST(f.sCreateDate AS TIME) <= '12:00:00' THEN f.xQty ELSE 0 END AS xJam12_Raw,
//         CASE WHEN CAST(f.sCreateDate AS TIME) > '12:00:00' AND CAST(f.sCreateDate AS TIME) <= '15:00:00' THEN f.xQty ELSE 0 END AS xJam15_Raw,

//         -- Logika Pembagian Target per Baris Jam - Raw per baris
//         CASE WHEN CAST(f.sCreateDate AS TIME) <= '09:00:00' THEN ISNULL(t.xTarget, 0) ELSE 0 END AS target9_Raw,
//         CASE WHEN CAST(f.sCreateDate AS TIME) > '09:00:00' AND CAST(f.sCreateDate AS TIME) <= '12:00:00' THEN ISNULL(t.xTarget, 0) ELSE 0 END AS target12_Raw,
//         CASE WHEN CAST(f.sCreateDate AS TIME) > '12:00:00' AND CAST(f.sCreateDate AS TIME) <= '15:00:00' THEN ISNULL(t.xTarget, 0) ELSE 0 END AS target15_Raw,

//         ROUND(f.xQty * ISNULL(t.xPrice, 0), 3) AS xMoney,
//         ROUND(ISNULL(t.xPrice, 0), 3) AS xPrice,
//         e.xInRate,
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

// -- OUTPUT FINAL: Mengubah kolom jam menjadi Akumulasi (sama seperti xTTargetJM)
// SELECT 
//     xPO, xMark, xIdpGroup, xPOS, xStyleNO, xDeptName, xWorkName, xDateTime, xJoinMonth, xHour, xTRealRate, xConvertRate, xLine, xEmplCode, xEmplName, xGroup, xJoinDate, xQty,
    
//     -- Akumulasi Qty Per Jam
//     SUM(xJam9_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS xJam9,
//     SUM(xJam12_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS xJam12,
//     SUM(xJam15_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS xJam15,
    
//     -- Akumulasi Target Per Jam (Total Target Jam Berjalan)
//     -- Jika di Jam 9 dapet 7.5 dan Jam 12 dapet 7.5, maka target9 akan bernilai 7.5 di semua baris, target12 bernilai 7.5, dst.
//     -- Kita gunakan MAX karena target per sesi jam itu unik per kategori waktu
//     MAX(target9_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS target9,
//     MAX(target12_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS target12,
//     MAX(target15_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS target15,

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
//     SUM(target9_Raw + target12_Raw + target15_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS xTTargetJM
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

const getLinkingWarning = async (req, res) => {
  try {
    const pool = await poolPromise;

    // ✅ Ambil tanggal hari ini lalu kurangi 1 hari (Kemarin)
    const today = new Date();
    today.setDate(today.getDate() - 1); // Mengubah ke tanggal kemarin
    
    // Konversi ke format YYYY-MM-DD dengan aman menggunakan waktu lokal/WIB agar tidak tergeser timezone UTC
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    const sDate = `${year}-${month}-${day}`; 

    const result = await pool.request()
      .input("sDate", sql.VarChar(10), sDate)
      .input("pDeptID", sql.Int, 10161)
      //.execute("ltx_Sp_Target_Day");
      .execute("tlsCOBA1_test_sp_Target_Day_04022026");

    const dataMap = {};

    result.recordset
      .filter(row => 
        Number(row.xTRealRate) < 10
         //&& row.xHour !== null
      )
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
    console.error("Error getLinkingWarning:", error);
    res.status(500).json({
      success: false,
      message: "Internal Server Error"
    });
  }
};

// const getLinkingWarning = async (req, res) => {
//   try {
//     const pool = await poolPromise;

//     // ✅ ambil tanggal hari ini
//     const today = new Date();
//     const sDate = today.toISOString().slice(0, 10);

//     const result = await pool.request()
//       .input("sDate", sql.VarChar(10), sDate)
//       .input("pDeptID", sql.Int, 10161)
//       //.execute("ltx_Sp_Target_Day");
//       .execute("tlsCOBA1_test_sp_Target_Day_04022026");

//     const dataMap = {};

//     result.recordset
//       .filter(row => 
//         Number(row.xTRealRate) < 1
//          //&& row.xHour !== null
//       )
//       .forEach(row => {
//         const key = row.xEmplCode;

//         if (!dataMap[key]) {
//           dataMap[key] = {
//             xDeptName: row.xDeptName,
//             xJoinDate: row.xJoinDate,
//             xJoinMonth: row.xJoinMonth,
//             xLine: row.xLine,
//             xEmplCode: row.xEmplCode,
//             xEmplName: row.xEmplName,
//             xGroup: row.xGroup,
//             xInfo: row.xInfo,
//             xTRealRate: Number(row.xTRealRate)
//           };
//         }
//       });

//     const data = Object.values(dataMap)
//       .sort((a, b) => a.xTRealRate - b.xTRealRate);

//     res.json({
//       success: true,
//       total: data.length,
//       data
//     });

//   } catch (error) {
//     console.error("Error getLinkingWarning:", error);
//     res.status(500).json({
//       success: false,
//       message: "Internal Server Error"
//     });
//   }
// };




const getLinkingReport2 = async (req, res) => {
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
                        CAST(h.sCreateDate AS DATE) as xDate,
                        CAST(h.rPO_ID AS VARCHAR(50)) as xPOS, 
                        h.sNumber as xStyleNo, 
                        d.rEmpl_ID,
                        d.rWork_ID,
                        h.sCreateDate,
                        d.xQty
                    FROM lt_sum_receive63 h (NOLOCK)
                    INNER JOIN lt_sum_receive63_card d (NOLOCK) ON h.sID = d.mID
                    WHERE CAST(h.sCreateDate AS DATE) = @currentDate 
                      AND h.rDept_ID = 10161
                ),

                FinalOutputPrep AS (
                    SELECT 
                        o.*,
                        SI.xPOCombined,
                        SI.xMark,
                        GS.IdpGroup,
                        -- Tambahkan logika xPrimary & xBody di sini agar bisa dihitung di MainResult
                        ISNULL((SELECT TOP 1 CASE WHEN pw.xLevel <= 2000 THEN 1 ELSE 0 END 
                                FROM pt_prod_working pw (NOLOCK) 
                                WHERE pw.mID = o.rPO_ID AND pw.rWork_ID = o.rWork_ID), 0) AS xPrimary,
                        ISNULL((SELECT TOP 1 CASE WHEN pw.xIsOK3 = 1 THEN 1 ELSE 0 END 
                                FROM pt_prod_working pw (NOLOCK) 
                                WHERE pw.mID = o.rPO_ID AND pw.rWork_ID = o.rWork_ID), 0) AS xBody,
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
                        f.xStyleNO,
                        f.xPrimary,
                        f.xBody,
                        f.xQty,
                        CAST(CASE 
                            WHEN e.xGroup LIKE '%LINKING LINE A%' THEN 'LINE A' 
                            WHEN e.xGroup LIKE '%LINKING LINE B%' THEN 'LINE B' 
                            WHEN e.xGroup LIKE '%LINKING LINE C%' THEN 'LINE C'
                            WHEN e.xGroup LIKE '%LINKING LINE D%' THEN 'LINE D' 
                            ELSE 'NONE' 
                        END AS VARCHAR(20)) AS xLine,                   
                        CAST(e.xEmplCode AS VARCHAR(30)) AS xEmplCode,
                        e.xEmplName
                    FROM FinalOutputPrep f
                    LEFT JOIN dbo.lxff_employee_entry_rate(@currentDate) e ON f.rEmpl_ID = e.sID
                )

                -- OUTPUT RINGKASAN (SUMMARY)
                SELECT 
                    xLine,
                    SUM(CASE WHEN xPrimary = 1 THEN xQty ELSE 0 END) AS hasil_primary,
                    SUM(CASE WHEN xBody = 1 THEN xQty ELSE 0 END) AS hasil_body,
                    COUNT(DISTINCT xEmplCode) AS total_employee
                FROM MainResult
                WHERE xLine LIKE @xLineFilter
                GROUP BY xLine;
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

module.exports = { getLinkingReport, getLinkingWarning, getLinkingReport2 };