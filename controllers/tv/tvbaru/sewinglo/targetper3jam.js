const { sql, poolPromise } = require("../../../../config/mssql"); 

// const getSewingloReport = async (req, res) => {
//     try {
//         // Filter line tetap bisa dinamis dari user, default ke semua line (%)
//         const xLineFilter = req.query.line || '%'; 
//         const pool = await poolPromise;
//         const result = await pool.request()
//             .input('xLineFilter', sql.VarChar(20), xLineFilter)
//             .query(`
//                 DECLARE @currentDate DATE = CAST(GETDATE() AS DATE); 
//                WITH StyleInfo AS (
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
//     SELECT 
//         h.rDept_ID,
//         h.rPO_ID, 
//         CAST(h.sCreateDate AS DATE) AS xDate,
//         CAST(h.rPO_ID AS VARCHAR(50)) AS xPOS, 
//         d.rEmpl_ID,
//         d.rWork_ID,
//         h.sCreateDate,
//         d.xQty
//     FROM lt_sum_receive69 h (NOLOCK)
//     INNER JOIN lt_sum_receive69_card d (NOLOCK) ON h.sID = d.mID
//     WHERE CAST(h.sCreateDate AS DATE) = @currentDate 
//       AND h.rDept_ID = 10221

//     UNION ALL

//     SELECT 
//         h.rDept_ID,
//         h.rPO_ID,
//         CAST(h.xDate AS DATE) AS xDate, 
//         CAST(h.rPO_ID AS VARCHAR(50)) AS xPOS, 
//         h.rEmpl_ID,
//         h.rWork_ID,
//         h.sCreateDate AS sCreateDate, 
//         h.xQty
//     FROM lt_qty_receive h WITH (NOLOCK)
//     WHERE CAST(h.xDate AS DATE) = @currentDate 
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
//         dept.xName AS xDeptName,
//         w.xName AS xWorkName,
//         f.sCreateDate AS xDateTime,
//         dbo.lxfn_join_month(e.xJoinDate, @currentDate) AS xJoinMonth,
//         h.xHour,
//         v.xTRealRate,
//         ROUND((v.xTRealRate / NULLIF(e.xInRate, 0)) * 100, 2) AS xConvertRate,
//         CAST(CASE 
//             WHEN e.xGroup LIKE '%SEWING LINE A%' THEN 'LINE A'
//             WHEN e.xGroup LIKE '%SEWING LINE B%' THEN 'LINE B' 
//             WHEN e.xGroup LIKE '%LO LINE A%' THEN 'LINE A'
//             WHEN e.xGroup LIKE '%LO LINE B%' THEN 'LINE B' 
//             ELSE 'NONE' 
//         END AS VARCHAR(20)) AS xLine,          
//         CAST(e.xEmplCode AS VARCHAR(30)) AS xEmplCode,
//         e.xEmplName,
//         e.xGroup,
//         e.xJoinDate,
//         f.xQty AS xQty,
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
//         ISNULL(t.xTarget, 0) AS xRawTarget,

//         -- Pembagian kuantitas murni berdasarkan rentang jam scan riil karyawan
//         CASE WHEN f.sCreateDate >= CAST(@currentDate AS DATETIME) + ' 06:00:00' AND f.sCreateDate <= CAST(@currentDate AS DATETIME) + ' 08:00:00' THEN f.xQty ELSE 0 END AS xJam8_Raw,
//         CASE WHEN f.sCreateDate >= CAST(@currentDate AS DATETIME) + ' 06:00:00' AND f.sCreateDate <= CAST(@currentDate AS DATETIME) + ' 11:00:00' THEN f.xQty ELSE 0 END AS xJam11_Raw,
//         CASE WHEN f.sCreateDate >= CAST(@currentDate AS DATETIME) + ' 06:00:00' AND f.sCreateDate <= CAST(@currentDate AS DATETIME) + ' 14:00:00' THEN f.xQty ELSE 0 END AS xJam14_Raw,
        
//         -- Shift 2 Mandiri (Reset Akumulasi)
//         CASE WHEN f.sCreateDate >= CAST(@currentDate AS DATETIME) + ' 14:01:00' AND f.sCreateDate <= CAST(@currentDate AS DATETIME) + ' 17:00:00' THEN f.xQty ELSE 0 END AS xJam17_Raw,
//         CASE WHEN f.sCreateDate >= CAST(@currentDate AS DATETIME) + ' 14:01:00' AND f.sCreateDate <= CAST(@currentDate AS DATETIME) + ' 19:00:00' THEN f.xQty ELSE 0 END AS xJam19_Raw,
//         CASE WHEN f.sCreateDate >= CAST(@currentDate AS DATETIME) + ' 14:01:00' AND f.sCreateDate <= CAST(@currentDate AS DATETIME) + ' 22:00:00' THEN f.xQty ELSE 0 END AS xJam22_Raw
//     FROM FinalOutputPrep f
//     LEFT JOIN zv_worktime h ON f.xDate = h.xDate AND f.rEmpl_ID = h.rEmpl_Id
//     LEFT JOIN zt_working w ON f.rWork_ID = w.sID
//     LEFT JOIN zt_dept dept ON f.rDept_ID = dept.sID
//     LEFT JOIN dbo.lxff_employee_entry_rate(@currentDate) e ON f.rEmpl_ID = e.sID
//     LEFT JOIN ltx_target t ON f.xPOClean = CAST(t.xPO AS VARCHAR(50)) 
//                          AND f.rWork_ID = t.rWork_ID 
//                          AND f.rDept_ID = t.rDept_ID
//     INNER JOIN (
//         SELECT 
//             res.rEmpl_ID,
//             ROUND(SUM(CASE WHEN ISNULL(p.xTarget, 0) <> 0 
//                            THEN res.xQty / (p.xTarget * ISNULL(NULLIF(jh.xHour, 0), 7)) * 100 
//                            ELSE 0 END), 3) AS xTRealRate
//         FROM FinalOutputPrep res
//         LEFT JOIN zv_worktime jh ON res.xDate = jh.xDate AND res.rEmpl_ID = jh.rEmpl_Id
//         LEFT JOIN ltx_target p ON res.xPOClean = CAST(p.xPO AS VARCHAR(50)) 
//                                AND res.rWork_ID = p.rWork_ID 
//                                AND res.rDept_ID = p.rDept_ID
//         GROUP BY res.rEmpl_ID
//     ) v ON f.rEmpl_ID = v.rEmpl_ID
// )

// SELECT 
//     xPO, xMark, xIdpGroup, xPOS, xDeptName, xWorkName, xDateTime, xJoinMonth, xHour, xTRealRate, xConvertRate, xLine, xEmplCode, xEmplName, xGroup, xJoinDate, xQty,
    
//     -- Menggunakan SUM: Akumulasi total kuantitas berjalan murni hasil scan karyawan
//     SUM(xJam8_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS xJam8,
//     SUM(xJam11_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS xJam11,
//     SUM(xJam14_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS xJam14,
//     SUM(xJam17_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS xJam17,
//     SUM(xJam19_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS xJam19,
//     SUM(xJam22_Raw) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS xJam22,
    
//     -- Menggunakan MAX: Supaya nilai target master mengunci penuh dan tidak ada baris yang bernilai 0
//     MAX(xRawTarget * 3) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS target8,
//     MAX(xRawTarget * 6) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS target11,
//     MAX(xRawTarget * 7) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS target14,
    
//     MAX(xRawTarget * 3) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS target17,
//     MAX(xRawTarget * 6) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS target19,
//     MAX(xRawTarget * 7) OVER(PARTITION BY xEmplCode, xPO, xWorkName) AS target22,

//     xMoney, xPrice, xInRate, xInfo, xRealRate, xRawTarget AS xTarget
// FROM MainResult
// WHERE xLine LIKE @xLineFilter AND xLine != 'NONE' AND xJoinMonth > 4
//   AND xTRealRate < 50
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

const getSewingloReport = async (req, res) => {
    try {
        // Filter line tetap bisa dinamis dari user, default ke semua line (%)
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
    SELECT rStyle_ID, xTagStr, MAX(IdpGroup) AS IdpGroup
    FROM ltx_idp_shipment (NOLOCK)
    GROUP BY rStyle_ID, xTagStr
),

HourlyOutput AS (
    SELECT
        h.rDept_ID,
        h.rPO_ID,
        CAST(h.xDate AS DATE) AS xDate,
        h.rEmpl_ID,
        h.rWork_ID,
        h.sCreateDate AS sCreateDate,
        h.xQty
    FROM lt_qty_receive h WITH (NOLOCK)
    WHERE CAST(h.xDate AS DATE) = @currentDate 
    -- Kondisi qty_receive dibiarkan (belum diubah sesuai request)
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
        f.rEmpl_ID,
        dept.xName AS xDeptName,
        w.xName AS xWorkName,
        dbo.lxfn_join_month(e.xJoinDate, @currentDate) AS xJoinMonth,
        v.xTRealRate,
        ROUND((v.xTRealRate / NULLIF(e.xInRate, 0)) * 100, 2) AS xConvertRate,
        -- Pembulatan: >= .5 naik, < .5 turun (7.5 -> 8, 7.4 -> 7)
        CAST(FLOOR(ROUND((v.xTRealRate / NULLIF(e.xInRate, 0)) * 100, 2) + 0.5) AS INT) AS xBConvertRate,
        CAST(CASE
            WHEN e.xGroup LIKE '%SEWING LINE A%' THEN 'LINE A'
            WHEN e.xGroup LIKE '%SEWING LINE B%' THEN 'LINE B'
            WHEN e.xGroup LIKE '%LO LINE A%' THEN 'LINE A'
            WHEN e.xGroup LIKE '%LO LINE B%' THEN 'LINE B'
            ELSE 'NONE'
        END AS VARCHAR(20)) AS xLine,
        CAST(e.xEmplCode AS VARCHAR(30)) AS xEmplCode,
        e.xEmplName,
        e.xGroup,
        e.xJoinDate,
        f.xQty,
        -- Sesi
        CASE
            WHEN CAST(f.sCreateDate AS TIME) < '08:01:00' THEN 8
            WHEN CAST(f.sCreateDate AS TIME) < '11:01:00' THEN 11
            WHEN CAST(f.sCreateDate AS TIME) < '14:01:00' THEN 14
            WHEN CAST(f.sCreateDate AS TIME) < '17:01:00' THEN 17
            WHEN CAST(f.sCreateDate AS TIME) < '19:01:00' THEN 19
            ELSE 22
        END AS xSesi,
        ISNULL(t.xTarget, 0) AS xTargetPerJam
    FROM FinalOutputPrep f
    LEFT JOIN zt_working w ON f.rWork_ID = w.sID
    LEFT JOIN zt_dept dept ON f.rDept_ID = dept.sID
    LEFT JOIN dbo.lxff_employee_entry_rate(@currentDate) e ON f.rEmpl_ID = e.sID
    
    -- [PERUBAHAN 1]: Join target utama dibatasi pada rDept dan rWork baru 
    OUTER APPLY (
        SELECT TOP 1 t2.xTarget 
        FROM ltx_target t2 
        WHERE f.xPOClean = CAST(t2.xPO AS VARCHAR(50))
          AND t2.rDept_ID IN (10114, 10181)
          AND t2.rWork_ID IN (32149, 32622, 32793, 34105, 34106)
    ) t

    INNER JOIN (
        SELECT
            res.rEmpl_ID,
            ROUND(SUM(CASE WHEN ISNULL(p.xTarget, 0) <> 0
                           THEN res.xQty / (p.xTarget * ISNULL(NULLIF(jh.xHour, 0), 7)) * 100
                           ELSE 0 END), 3) AS xTRealRate
        FROM FinalOutputPrep res
        LEFT JOIN zv_worktime jh ON res.xDate = jh.xDate AND res.rEmpl_ID = jh.rEmpl_Id
        
        -- [PERUBAHAN 2]: Join target untuk kalkulasi Rate dibatasi pada rDept dan rWork baru
        OUTER APPLY (
            SELECT TOP 1 p2.xTarget 
            FROM ltx_target p2 
            WHERE res.xPOClean = CAST(p2.xPO AS VARCHAR(50))
              AND p2.rDept_ID IN (10114, 10181)
              AND p2.rWork_ID IN (32149, 32622, 32793, 34105, 34106)
        ) p
        
        GROUP BY res.rEmpl_ID
    ) v ON f.rEmpl_ID = v.rEmpl_ID
)

SELECT
    xPO, xMark, xIdpGroup, xDeptName, xWorkName, xJoinMonth,
    xTRealRate, xConvertRate, xBConvertRate,
    xLine, xEmplCode, xEmplName, xGroup, xJoinDate,

    -- Shift 1
    SUM(CASE WHEN xSesi = 8  THEN xQty ELSE 0 END) AS hasil_jam8,
    ROUND(MAX(xTargetPerJam) * 1, 2)               AS xTarget8,
    SUM(CASE WHEN xSesi = 11 THEN xQty ELSE 0 END) AS hasil_jam11,
    ROUND(MAX(xTargetPerJam) * 2, 2)               AS xTarget11,
    SUM(CASE WHEN xSesi = 14 THEN xQty ELSE 0 END) AS hasil_jam14,
    ROUND(MAX(xTargetPerJam) * 3, 2)               AS xTarget14,

    -- Shift 2
    SUM(CASE WHEN xSesi = 17 THEN xQty ELSE 0 END) AS hasil_jam17,
    ROUND(MAX(xTargetPerJam) * 1, 2)               AS xTarget17,
    SUM(CASE WHEN xSesi = 19 THEN xQty ELSE 0 END) AS hasil_jam19,
    ROUND(MAX(xTargetPerJam) * 2, 2)               AS xTarget19,
    SUM(CASE WHEN xSesi = 22 THEN xQty ELSE 0 END) AS hasil_jam22,
    ROUND(MAX(xTargetPerJam) * 3, 2)               AS xTarget22,

    -- Total hasil operator
    SUM(xQty) AS hasil
FROM MainResult
WHERE xLine LIKE @xLineFilter
  AND xLine <> 'NONE'
  AND xJoinMonth > 4
  AND xBConvertRate < 50
GROUP BY
    xPO, xMark, xIdpGroup, rEmpl_ID, xDeptName, xWorkName, xJoinMonth,
    xTRealRate, xConvertRate, xBConvertRate,
    xLine, xEmplCode, xEmplName, xGroup, xJoinDate
ORDER BY xLine, xGroup, xEmplName, xMark, xWorkName;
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

const getSewingloWarning = async (req, res) => {
  try {
    const pool = await poolPromise;
    const today = new Date();
    //today.setDate(today.getDate() - 1);
    const sDate = today.toISOString().slice(0, 10);
    

    // Menggabungkan kedua pDeptID ke dalam satu array
    const pDeptIDs = [10114, 10181];
    let allData = [];
    for (const deptId of pDeptIDs) {
      const result = await pool.request()
        .input("sDate", sql.VarChar(10), sDate)
        .input("pDeptID", sql.Int, deptId)
        .execute("tlsCOBA1_test_sp_Target_Day_04022026");
      allData = allData.concat(result.recordset);
    }

    // Master list data xWorkName untuk masing-masing kategori
    const sulamWorkNames = [
      'STIK Lurus', 'STIK Zigzag'
    ];
    
    const sewingLoWorkNames = ['Cup Seam', 'LO Belum Soom', 'LO.Tangan'];
    const dataMap = {};

    allData.forEach(row => {
      const isUnderRate = Number(row.xBConvertRate) < 50;
      if (!isUnderRate) return;
      const workNameClean = row.xWorkName ? row.xWorkName.trim() : '';
      let category = null;

      // Cek masuk ke kategori mana proses kerja ini
      if (sulamWorkNames.includes(workNameClean)) {
        category = 'Sulam';
      } else if (sewingLoWorkNames.includes(workNameClean)) {
        category = 'Sewing LO';
      }

      // Jika xWorkName cocok dengan salah satu kategori, masukkan ke dataMap
      if (category) {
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
            xWorkName: workNameClean,
            xCategory: category, // Kategori pembeda: 'Sulam' atau 'Sewing LO'
            xInfo: row.xInfo,
            xTRealRate: Number(row.xBConvertRate)
          };
        }
      }
    });

    // Urutkan dari yang real rate-nya paling rendah/kecil
    const data = Object.values(dataMap)
      .sort((a, b) => a.xBConvertRate - b.xBConvertRate);
    res.json({
      success: true,
      total: data.length,
      data
    });

  } catch (error) {
    console.error("Error getCombinedWarning:", error);
    res.status(500).json({
      success: false,
      message: "Internal Server Error"
    });
  }
};

const getSewingloReport2 = async (req, res) => {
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
        --h.sNumber as xStyleNo, 
        d.rEmpl_ID,
        d.rWork_ID,
        h.sCreateDate,
        d.xQty
    FROM lt_sum_receive69 h (NOLOCK)
    INNER JOIN lt_sum_receive69_card d (NOLOCK) ON h.sID = d.mID
    WHERE CAST(h.sCreateDate AS DATE) = @currentDate 
      AND h.rDept_ID = 10221

	  union all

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
              --AND h.rDept_ID = 10221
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
            WHEN e.xGroup LIKE '%SEWING LINE A%' THEN 'LINE A'
            WHEN e.xGroup LIKE '%SEWING LINE B%' THEN 'LINE B' 
            WHEN e.xGroup LIKE '%LO LINE A%' THEN 'LINE A'
            WHEN e.xGroup LIKE '%LO LINE B%' THEN 'LINE B' 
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
--SELECT * FROM MainResult
--WHERE xLine LIKE @xLineFilter --and xWorkName like '%st hotmelt%'
--ORDER BY xLine, xGroup, xEmplName, xDateTime;
-- OUTPUT FINAL: Mengubah kolom jam menjadi Akumulasi (sama seperti xTTargetJM)
SELECT 
     xLine,
                    SUM(CASE WHEN xWorkName like '%STIK%' THEN xQty ELSE 0 END) AS hasil_sewing,
                    SUM(CASE WHEN xWorkName IN ('Cup Seam', 'LO Belum Soom', 'LO.Tangan') THEN xQty ELSE 0 END) AS hasil_lo,
					COUNT(DISTINCT CASE WHEN xDeptName = 'Sewing Lo' THEN xEmplCode END) AS employee_lo,
                    COUNT(DISTINCT CASE WHEN xDeptName = 'Soom Sontex' THEN xEmplCode END) AS employee_sewing,
                    COUNT(DISTINCT xEmplCode) AS total_employee
FROM MainResult
WHERE xLine LIKE @xLineFilter AND xLine != 'NONE'
group by xLine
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

module.exports = { getSewingloReport, getSewingloWarning, getSewingloReport2 };