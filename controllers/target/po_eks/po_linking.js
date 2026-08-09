const { poolPromise, sql } = require("../../../config/mssql");

const getPrefixAndMarkDatalinking = async (req, res) => {
  try {
    // Koneksi ke database pool
    const pool = await poolPromise;

    // Ambil SEMUA PO yang masih berjalan (tanpa TOP/LIKE) -> di-cache & difilter di sisi Vue
    const query = `
      SELECT
          p.xPO
      FROM pt_prod AS p 
      INNER JOIN et_shipment AS et ON p.rShip_ID = et.sID
      WHERE p.sStatus = 6 
        AND p.xIsDone = 0 
        AND NOT (
          LEFT(p.xPO, CHARINDEX('-', p.xPO + '-') - 1) = '521252'
          AND RIGHT(p.xPO, 1) = 'B'
        )
      GROUP BY 
          p.xPO
      ORDER BY 
          p.xPO
    `;

    const result = await pool.request().query(query);

    return res.status(200).json({
      success: true,
      data: result.recordset
    });

  } catch (error) {
    console.error("Error getPrefixAndMarkData:", error);
    return res.status(500).json({ 
      success: false, 
      message: error.message 
    });
  }
};

const getCombinedKombinasiDatalinking = async (req, res) => {
    const { pBeginDate, pEndDate, pPO, pIsMaster, pIsDiff } = req.query;

    if (!pPO) {
        return res.status(400).json({ success: false, message: "Parameter pPO (Nomor PO) wajib diisi." });
    }

    try {
        const pool = await poolPromise;
        const todayStr = new Date().toISOString().split('T')[0];
        
        const formatDateSafe = (dateStr) => {
            if (!dateStr) return todayStr;
            if (dateStr.includes('/')) {
                const [m, d, y] = dateStr.split('/');
                return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
            }
            return dateStr.split('T')[0];
        };

        const beginDateValue = formatDateSafe(pBeginDate);
        const endDateValue = formatDateSafe(pEndDate);

        // =======================================================
        // 1. EKSEKUSI SP PROD 008 (Base Data & Tambahan Size/Qty)
        // =======================================================
        const request8 = pool.request();
        request8.input("pBeginDate", sql.DateTime, beginDateValue);
        request8.input("pEndDate", sql.DateTime, endDateValue);
        request8.input("pDeptName", sql.VarChar(80), 'Linking TLS'); // Disesuaikan filter di PROD 8
        request8.input("pPO", sql.VarChar(48), pPO); 
        request8.input("pIsMaster", sql.Int, pIsMaster !== undefined ? parseInt(pIsMaster) : 0);
        request8.input("pIsDiff", sql.Int, pIsDiff !== undefined ? parseInt(pIsDiff) : -1);

        console.log(`[EXEC] Running ltx_Sp_PROD_008 | PO: ${pPO} | Dept: Linking TLS`);
        const result8 = await request8.execute("ltx_Sp_PROD_008");
        const prod8Rows = result8.recordset || [];

        // =======================================================
        // 2. AMBIL DATA YANG SUDAH PERNAH TERSIMPAN DI TABEL LOKAL LINKING
        // =======================================================
        const requestLocal = pool.request();
        requestLocal.input("pPO", sql.VarChar(100), pPO);
        requestLocal.input("pBeginDate", sql.VarChar(20), beginDateValue);
        requestLocal.input("pEndDate", sql.VarChar(20), endDateValue);

        console.log(`[SELECT] Ambil data lokal untuk PO: ${pPO}`);
        const localQueryResult = await requestLocal.query(`
            SELECT * FROM [dbo].[kombinasiprod8andprod7linking] 
            WHERE xPO = @pPO 
              AND CONVERT(DATE, xDateTime) BETWEEN CONVERT(DATE, @pBeginDate) AND CONVERT(DATE, @pEndDate)
        `);
        const localRows = localQueryResult.recordset || [];

        const checkEqual = (val1, val2, type = 'string') => {
            if (type === 'number') {
                const num1 = parseInt(val1) || 0;
                const num2 = parseInt(val2) || 0;
                return num1 === num2;
            }
            if (type === 'date') {
                if (!val1 || !val2) return false;
                const d1 = new Date(val1).toISOString().split('T')[0];
                const d2 = new Date(val2).toISOString().split('T')[0];
                return d1 === d2;
            }
            const str1 = val1 ? String(val1).trim().toLowerCase() : '';
            const str2 = val2 ? String(val2).trim().toLowerCase() : '';
            return str1 === str2;
        };

        // =======================================================
        // 3. PROSES PEMETAAN DATA LIVE ERP (PROD 8)
        // =======================================================
        const combinedData = prod8Rows.map(p8 => {
            // Cocokkan ke data lokal berdasarkan field identitas utama
            const dataSavesLokal = localRows.find(loc => {
                return (
                    checkEqual(loc.xNO, p8.xNO, 'number') &&
                    checkEqual(loc.xPO, p8.xPO) &&
                    checkEqual(loc.xDateTime, beginDateValue, 'date') &&
                    checkEqual(loc.xFtyDate, p8.xFtyDate, 'date') &&
                    checkEqual(loc.xBuyer, p8.xBuyer) &&
                    checkEqual(loc.xMColor, p8.xMColor) &&
                    checkEqual(loc.cTTQty, p8.cTTQty, 'number') &&
                    checkEqual(loc.xTOL, p8.xTOL, 'number') &&
                    checkEqual(loc.xPOMark, p8.xPOMark) &&
                    checkEqual(loc.xRegion, p8.xRegion)
                );
            });

            // Struktur dasar objek output (tetap sama)
            const rowOutput = {
                xNO: p8.xNO,
                xPO: p8.xPO,
                xFtyDate: p8.xFtyDate,
                xBuyer: p8.xBuyer,
                xMColor: p8.xMColor,
                rMColor: p8.rMColor,
                rMColor_ID: p8.rMColor_ID,
                cTTQty: p8.cTTQty,
                xTOL: p8.xTOL,
                xPOMark: p8.xPOMark,
                xRegion: p8.xRegion,
                cOKTO: p8.cOK || null
            };

            // Inject dinamis untuk Size dan Qty Target Utama
            for (let i = 1; i <= 15; i++) {
                rowOutput[`xSize${i}`] = p8[`xSize${i}`] || null;
                rowOutput[`xTTQty${i}`] = p8[`xTTQty${i}`] || 0;
            }

            // Tambahan Baru: Inject data Body (xTO1 - xTO15) dari xTOQty1-15 milik SP PROD 8
            for (let i = 1; i <= 15; i++) {
                rowOutput[`xTO${i}`] = p8[`xTOQty${i}`] || 0;
            }

            // Tambahan Baru: Inject data Kerah (xTOD1 - xTOD15) dari xlQty1-15 milik SP PROD 8
            for (let i = 1; i <= 15; i++) {
                rowOutput[`xTOD${i}`] = p8[`xlQty${i}`] || 0;
            }

            // Tambahan Baru: Inject data status OK (cOK1 - cOK15) dari xOK1-15 milik SP PROD 8
            for (let i = 1; i <= 15; i++) {
                rowOutput[`cOK${i}`] = p8[`xOK${i}`] || null;
            }

            return rowOutput;
        });

        res.json({
            success: true,
            count: combinedData.length,
            data: combinedData
        });

    } catch (err) {
        console.error("Error Colab Data SP Backend Full PROD 8:", err.message);
        res.status(500).json({ success: false, message: "Gagal menyatukan data Full PROD 8 di backend: " + err.message });
    }
};

const upsertKombinasiSelectedlinking = async (req, res) => {
   const { items } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ success: false, message: "Tidak ada data pilihan yang dikirim." });
    }

    try {
        const pool = await poolPromise;
        let successCount = 0;

        for (const item of items) {
            if (!item.xPO || !item.xMColor) continue;

            const dateObj = item.xDateTime ? new Date(item.xDateTime) : new Date();
            const year = dateObj.getFullYear();
            const month = String(dateObj.getMonth() + 1).padStart(2, '0');
            const day = String(dateObj.getDate()).padStart(2, '0');
            const dateStringOnly = `${year}-${month}-${day}`;

            await (async (currentItem, currentTargetDate) => {
                const request = pool.request();

                // 1. Bind Parameter Utama & Informasi PO
                request.input("xNO", sql.Int, parseInt(currentItem.xNO) || 0);
                request.input("xPO", sql.VarChar(100), currentItem.xPO);
                request.input("xFtyDate", sql.Date, currentItem.xFtyDate || null);
                request.input("xBuyer", sql.VarChar(100), currentItem.xBuyer || null);
                request.input("xMColor", sql.VarChar(100), currentItem.xMColor || null);
                request.input("cTTQty", sql.Int, parseInt(currentItem.cTTQty) || 0);
                request.input("xDateTime", sql.VarChar(20), currentTargetDate);
                request.input("xTOL", sql.Int, parseInt(currentItem.xTOL) || 0);
                request.input("xPOMark", sql.VarChar(100), currentItem.xPOMark || null);
                request.input("xRegion", sql.VarChar(100), currentItem.xRegion || null);
                request.input("cOKTO", sql.VarChar(10), currentItem.cOKTO || null);

                // 2. Bind Informasi Meta Proses Kerja (Kosong/Default jika tidak dikirim dari front-end)
                // Proses Kerja Utama (Tanpa Akhiran)
                request.input("xType", sql.VarChar(50), currentItem.xType || null);
                request.input("xKind", sql.VarChar(50), currentItem.xKind || null);
                request.input("xName", sql.VarChar(100), currentItem.xName || null);
                request.input("rWork_ID", sql.Int, parseInt(currentItem.rWork_ID) || null);
                request.input("xWorkCode", sql.VarChar(50), currentItem.xWorkCode || null);
                request.input("xWorkName", sql.VarChar(100), currentItem.xWorkName || null);

                // Proses Kerja Akhiran D (Kerah)
                request.input("xTypeD", sql.VarChar(50), currentItem.xTypeD || null);
                request.input("xKindD", sql.VarChar(50), currentItem.xKindD || null);
                request.input("xNameD", sql.VarChar(100), currentItem.xNameD || null);
                request.input("rWork_IDD", sql.Int, parseInt(currentItem.rWork_IDD) || null);
                request.input("xWorkCodeD", sql.VarChar(50), currentItem.xWorkCodeD || null);
                request.input("xWorkNameD", sql.VarChar(100), currentItem.xWorkNameD || null);

                // Proses Kerja Akhiran C
                request.input("xTypeC", sql.VarChar(50), currentItem.xTypeC || null);
                request.input("xKindC", sql.VarChar(50), currentItem.xKindC || null);
                request.input("xNameC", sql.VarChar(100), currentItem.xNameC || null);
                request.input("rWork_IDC", sql.Int, parseInt(currentItem.rWork_IDC) || null);
                request.input("xWorkCodeC", sql.VarChar(50), currentItem.xWorkCodeC || null);
                request.input("xWorkNameC", sql.VarChar(100), currentItem.xWorkNameC || null);

                // Proses Kerja Akhiran E
                request.input("xTypeE", sql.VarChar(50), currentItem.xTypeE || null);
                request.input("xKindE", sql.VarChar(50), currentItem.xKindE || null);
                request.input("xNameE", sql.VarChar(100), currentItem.xNameE || null);
                request.input("rWork_IDE", sql.Int, parseInt(currentItem.rWork_IDE) || null);
                request.input("xWorkCodeE", sql.VarChar(50), currentItem.xWorkCodeE || null);
                request.input("xWorkNameE", sql.VarChar(100), currentItem.xWorkNameE || null);

                // Proses Kerja Akhiran F
                request.input("xTypeF", sql.VarChar(50), currentItem.xTypeF || null);
                request.input("xKindF", sql.VarChar(50), currentItem.xKindF || null);
                request.input("xNameF", sql.VarChar(100), currentItem.xNameF || null);
                request.input("rWork_IDF", sql.Int, parseInt(currentItem.rWork_IDF) || null);
                request.input("xWorkCodeF", sql.VarChar(50), currentItem.xWorkCodeF || null);
                request.input("xWorkNameF", sql.VarChar(100), currentItem.xWorkNameF || null);

                // Proses Kerja Akhiran G
                request.input("xTypeG", sql.VarChar(50), currentItem.xTypeG || null);
                request.input("xKindG", sql.VarChar(50), currentItem.xKindG || null);
                request.input("xNameG", sql.VarChar(100), currentItem.xNameG || null);
                request.input("rWork_IDG", sql.Int, parseInt(currentItem.rWork_IDG) || null);
                request.input("xWorkCodeG", sql.VarChar(50), currentItem.xWorkCodeG || null);
                request.input("xWorkNameG", sql.VarChar(100), currentItem.xWorkNameG || null);

                // Meta A1
                request.input("a1workname", sql.VarChar(100), currentItem.a1workname || null);
                request.input("A1TO5", sql.Int, parseInt(currentItem.A1TO5) || 0); // Diperlukan untuk mapping A1TO baris bawah
                request.input("A1TOT", sql.Int, parseInt(currentItem.A1TOT) || 0);

                // 3. Loop Bind Parameter Array Dinamis (1 s.d 15)
                for (let i = 1; i <= 15; i++) {
                    request.input(`xSize${i}`, sql.VarChar(50), currentItem[`xSize${i}`] || null);
                    request.input(`xTTQty${i}`, sql.Int, parseInt(currentItem[`xTTQty${i}`]) || 0);
                    request.input(`xTO${i}`, sql.Int, parseInt(currentItem[`xTO${i}`]) || 0);
                    request.input(`xTOD${i}`, sql.Int, parseInt(currentItem[`xTOD${i}`]) || 0);
                    request.input(`xTOC${i}`, sql.Int, parseInt(currentItem[`xTOC${i}`]) || 0);
                    request.input(`xTOE${i}`, sql.Int, parseInt(currentItem[`xTOE${i}`]) || 0);
                    request.input(`xTOF${i}`, sql.Int, parseInt(currentItem[`xTOF${i}`]) || 0);
                    request.input(`xTOG${i}`, sql.Int, parseInt(currentItem[`xTOG${i}`]) || 0);
                    request.input(`cOK${i}`, sql.VarChar(10), currentItem[`cOK${i}`] || null);

                    // Array Tambahan untuk struktur tabel: A1TO1 sampai A1TO15
                    request.input(`A1TO${i}`, sql.Int, parseInt(currentItem[`A1TO${i}`]) || 0);
                }

                // 4. Query MERGE SQL Server mencakup Seluruh Kolom Sesuai Tabel DBO Anda
                const query = `
                    MERGE [dbo].[kombinasiprod8andprod7linking] AS target
                    USING (
                        SELECT
                            @xNO AS xNO, @xPO AS xPO, @xFtyDate AS xFtyDate, @xBuyer AS xBuyer, @xMColor AS xMColor,
                            @cTTQty AS cTTQty, CAST(@xDateTime AS DATETIME) AS xDateTime, @xTOL AS xTOL, @xPOMark AS xPOMark, @xRegion AS xRegion,
                            @cOKTO AS cOKTO,
                            @xType AS xType, @xKind AS xKind, @xName AS xName, @rWork_ID AS rWork_ID, @xWorkCode AS xWorkCode, @xWorkName AS xWorkName,
                            @xTypeD AS xTypeD, @xKindD AS xKindD, @xNameD AS xNameD, @rWork_IDD AS rWork_IDD, @xWorkCodeD AS xWorkCodeD, @xWorkNameD AS xWorkNameD,
                            @xTypeC AS xTypeC, @xKindC AS xKindC, @xNameC AS xNameC, @rWork_IDC AS rWork_IDC, @xWorkCodeC AS xWorkCodeC, @xWorkNameC AS xWorkNameC,
                            @xTypeE AS xTypeE, @xKindE AS xKindE, @xNameE AS xNameE, @rWork_IDE AS rWork_IDE, @xWorkCodeE AS xWorkCodeE, @xWorkNameE AS xWorkNameE,
                            @xTypeF AS xTypeF, @xKindF AS xKindF, @xNameF AS xNameF, @rWork_IDF AS rWork_IDF, @xWorkCodeF AS xWorkCodeF, @xWorkNameF AS xWorkNameF,
                            @xTypeG AS xTypeG, @xKindG AS xKindG, @xNameG AS xNameG, @rWork_IDG AS rWork_IDG, @xWorkCodeG AS xWorkCodeG, @xWorkNameG AS xWorkNameG,
                            @a1workname AS a1workname, @A1TOT AS A1TOT,
                            @xSize1 AS xSize1, @xSize2 AS xSize2, @xSize3 AS xSize3, @xSize4 AS xSize4, @xSize5 AS xSize5, @xSize6 AS xSize6, @xSize7 AS xSize7, @xSize8 AS xSize8, @xSize9 AS xSize9, @xSize10 AS xSize10, @xSize11 AS xSize11, @xSize12 AS xSize12, @xSize13 AS xSize13, @xSize14 AS xSize14, @xSize15 AS xSize15,
                            @xTTQty1 AS xTTQty1, @xTTQty2 AS xTTQty2, @xTTQty3 AS xTTQty3, @xTTQty4 AS xTTQty4, @xTTQty5 AS xTTQty5, @xTTQty6 AS xTTQty6, @xTTQty7 AS xTTQty7, @xTTQty8 AS xTTQty8, @xTTQty9 AS xTTQty9, @xTTQty10 AS xTTQty10, @xTTQty11 AS xTTQty11, @xTTQty12 AS xTTQty12, @xTTQty13 AS xTTQty13, @xTTQty14 AS xTTQty14, @xTTQty15 AS xTTQty15,
                            @xTO1 AS xTO1, @xTO2 AS xTO2, @xTO3 AS xTO3, @xTO4 AS xTO4, @xTO5 AS xTO5, @xTO6 AS xTO6, @xTO7 AS xTO7, @xTO8 AS xTO8, @xTO9 AS xTO9, @xTO10 AS xTO10, @xTO11 AS xTO11, @xTO12 AS xTO12, @xTO13 AS xTO13, @xTO14 AS xTO14, @xTO15 AS xTO15,
                            @xTOD1 AS xTOD1, @xTOD2 AS xTOD2, @xTOD3 AS xTOD3, @xTOD4 AS xTOD4, @xTOD5 AS xTOD5, @xTOD6 AS xTOD6, @xTOD7 AS xTOD7, @xTOD8 AS xTOD8, @xTOD9 AS xTOD9, @xTOD10 AS xTOD10, @xTOD11 AS xTOD11, @xTOD12 AS xTOD12, @xTOD13 AS xTOD13, @xTOD14 AS xTOD14, @xTOD15 AS xTOD15,
                            @xTOC1 AS xTOC1, @xTOC2 AS xTOC2, @xTOC3 AS xTOC3, @xTOC4 AS xTOC4, @xTOC5 AS xTOC5, @xTOC6 AS xTOC6, @xTOC7 AS xTOC7, @xTOC8 AS xTOC8, @xTOC9 AS xTOC9, @xTOC10 AS xTOC10, @xTOC11 AS xTOC11, @xTOC12 AS xTOC12, @xTOC13 AS xTOC13, @xTOC14 AS xTOC14, @xTOC15 AS xTOC15,
                            @xTOE1 AS xTOE1, @xTOE2 AS xTOE2, @xTOE3 AS xTOE3, @xTOE4 AS xTOE4, @xTOE5 AS xTOE5, @xTOE6 AS xTOE6, @xTOE7 AS xTOE7, @xTOE8 AS xTOE8, @xTOE9 AS xTOE9, @xTOE10 AS xTOE10, @xTOE11 AS xTOE11, @xTOE12 AS xTOE12, @xTOE13 AS xTOE13, @xTOE14 AS xTOE14, @xTOE15 AS xTOE15,
                            @xTOF1 AS xTOF1, @xTOF2 AS xTOF2, @xTOF3 AS xTOF3, @xTOF4 AS xTOF4, @xTOF5 AS xTOF5, @xTOF6 AS xTOF6, @xTOF7 AS xTOF7, @xTOF8 AS xTOF8, @xTOF9 AS xTOF9, @xTOF10 AS xTOF10, @xTOF11 AS xTOF11, @xTOF12 AS xTOF12, @xTOF13 AS xTOF13, @xTOF14 AS xTOF14, @xTOF15 AS xTOF15,
                            @xTOG1 AS xTOG1, @xTOG2 AS xTOG2, @xTOG3 AS xTOG3, @xTOG4 AS xTOG4, @xTOG5 AS xTOG5, @xTOG6 AS xTOG6, @xTOG7 AS xTOG7, @xTOG8 AS xTOG8, @xTOG9 AS xTOG9, @xTOG10 AS xTOG10, @xTOG11 AS xTOG11, @xTOG12 AS xTOG12, @xTOG13 AS xTOG13, @xTOG14 AS xTOG14, @xTOG15 AS xTOG15,
                            @A1TO1 AS A1TO1, @A1TO2 AS A1TO2, @A1TO3 AS A1TO3, @A1TO4 AS A1TO4, @A1TO5 AS A1TO5, @A1TO6 AS A1TO6, @A1TO7 AS A1TO7, @A1TO8 AS A1TO8, @A1TO9 AS A1TO9, @A1TO10 AS A1TO10, @A1TO11 AS A1TO11, @A1TO12 AS A1TO12, @A1TO13 AS A1TO13, @A1TO14 AS A1TO14, @A1TO15 AS A1TO15,
                            @cOK1 AS cOK1, @cOK2 AS cOK2, @cOK3 AS cOK3, @cOK4 AS cOK4, @cOK5 AS cOK5, @cOK6 AS cOK6, @cOK7 AS cOK7, @cOK8 AS cOK8, @cOK9 AS cOK9, @cOK10 AS cOK10, @cOK11 AS cOK11, @cOK12 AS cOK12, @cOK13 AS cOK13, @cOK14 AS cOK14, @cOK15 AS cOK15
                    ) AS source
                    ON 
                        target.xNO = source.xNO 
                        AND target.xPO = source.xPO 
                        AND target.xDateTime = source.xDateTime
                        AND ISNULL(target.xMColor, '') = ISNULL(source.xMColor, '')

                    WHEN MATCHED THEN
                        UPDATE SET
                            target.xFtyDate = source.xFtyDate, target.xBuyer = source.xBuyer,
                            target.cTTQty = source.cTTQty, target.xTOL = source.xTOL,
                            target.xPOMark = source.xPOMark, target.xRegion = source.xRegion, target.cOKTO = source.cOKTO,
                            target.xType = source.xType, target.xKind = source.xKind, target.xName = source.xName, target.rWork_ID = source.rWork_ID, target.xWorkCode = source.xWorkCode, target.xWorkName = source.xWorkName,
                            target.xTypeD = source.xTypeD, target.xKindD = source.xKindD, target.xNameD = source.xNameD, target.rWork_IDD = source.rWork_IDD, target.xWorkCodeD = source.xWorkCodeD, target.xWorkNameD = source.xWorkNameD,
                            target.xTypeC = source.xTypeC, target.xKindC = source.xKindC, target.xNameC = source.xNameC, target.rWork_IDC = source.rWork_IDC, target.xWorkCodeC = source.xWorkCodeC, target.xWorkNameC = source.xWorkNameC,
                            target.xTypeE = source.xTypeE, target.xKindE = source.xKindE, target.xNameE = source.xNameE, target.rWork_IDE = source.rWork_IDE, target.xWorkCodeE = source.xWorkCodeE, target.xWorkNameE = source.xWorkNameE,
                            target.xTypeF = source.xTypeF, target.xKindF = source.xKindF, target.xNameF = source.xNameF, target.rWork_IDF = source.rWork_IDF, target.xWorkCodeF = source.xWorkCodeF, target.xWorkNameF = source.xWorkNameF,
                            target.xTypeG = source.xTypeG, target.xKindG = source.xKindG, target.xNameG = source.xNameG, target.rWork_IDG = source.rWork_IDG, target.xWorkCodeG = source.xWorkCodeG, target.xWorkNameG = source.xWorkNameG,
                            target.a1workname = source.a1workname, target.A1TOT = source.A1TOT,
                            target.xSize1 = source.xSize1, target.xSize2 = source.xSize2, target.xSize3 = source.xSize3, target.xSize4 = source.xSize4, target.xSize5 = source.xSize5, target.xSize6 = source.xSize6, target.xSize7 = source.xSize7, target.xSize8 = source.xSize8, target.xSize9 = source.xSize9, target.xSize10 = source.xSize10, target.xSize11 = source.xSize11, target.xSize12 = source.xSize12, target.xSize13 = source.xSize13, target.xSize14 = source.xSize14, target.xSize15 = source.xSize15,
                            target.xTTQty1 = source.xTTQty1, target.xTTQty2 = source.xTTQty2, target.xTTQty3 = source.xTTQty3, target.xTTQty4 = source.xTTQty4, target.xTTQty5 = source.xTTQty5, target.xTTQty6 = source.xTTQty6, target.xTTQty7 = source.xTTQty7, target.xTTQty8 = source.xTTQty8, target.xTTQty9 = source.xTTQty9, target.xTTQty10 = source.xTTQty10, target.xTTQty11 = source.xTTQty11, target.xTTQty12 = source.xTTQty12, target.xTTQty13 = source.xTTQty13, target.xTTQty14 = source.xTTQty14, target.xTTQty15 = source.xTTQty15,
                            target.xTO1 = source.xTO1, target.xTO2 = source.xTO2, target.xTO3 = source.xTO3, target.xTO4 = source.xTO4, target.xTO5 = source.xTO5, target.xTO6 = source.xTO6, target.xTO7 = source.xTO7, target.xTO8 = source.xTO8, target.xTO9 = source.xTO9, target.xTO10 = source.xTO10, target.xTO11 = source.xTO11, target.xTO12 = source.xTO12, target.xTO13 = source.xTO13, target.xTO14 = source.xTO14, target.xTO15 = source.xTO15,
                            target.xTOD1 = source.xTOD1, target.xTOD2 = source.xTOD2, target.xTOD3 = source.xTOD3, target.xTOD4 = source.xTOD4, target.xTOD5 = source.xTOD5, target.xTOD6 = source.xTOD6, target.xTOD7 = source.xTOD7, target.xTOD8 = source.xTOD8, target.xTOD9 = source.xTOD9, target.xTOD10 = source.xTOD10, target.xTOD11 = source.xTOD11, target.xTOD12 = source.xTOD12, target.xTOD13 = source.xTOD13, target.xTOD14 = source.xTOD14, target.xTOD15 = source.xTOD15,
                            target.xTOC1 = source.xTOC1, target.xTOC2 = source.xTOC2, target.xTOC3 = source.xTOC3, target.xTOC4 = source.xTOC4, target.xTOC5 = source.xTOC5, target.xTOC6 = source.xTOC6, target.xTOC7 = source.xTOC7, target.xTOC8 = source.xTOC8, target.xTOC9 = source.xTOC9, target.xTOC10 = source.xTOC10, target.xTOC11 = source.xTOC11, target.xTOC12 = source.xTOC12, target.xTOC13 = source.xTOC13, target.xTOC14 = source.xTOC14, target.xTOC15 = source.xTOC15,
                            target.xTOE1 = source.xTOE1, target.xTOE2 = source.xTOE2, target.xTOE3 = source.xTOE3, target.xTOE4 = source.xTOE4, target.xTOE5 = source.xTOE5, target.xTOE6 = source.xTOE6, target.xTOE7 = source.xTOE7, target.xTOE8 = source.xTOE8, target.xTOE9 = source.xTOE9, target.xTOE10 = source.xTOE10, target.xTOE11 = source.xTOE11, target.xTOE12 = source.xTOE12, target.xTOE13 = source.xTOE13, target.xTOE14 = source.xTOE14, target.xTOE15 = source.xTOE15,
                            target.xTOF1 = source.xTOF1, target.xTOF2 = source.xTOF2, target.xTOF3 = source.xTOF3, target.xTOF4 = source.xTOF4, target.xTOF5 = source.xTOF5, target.xTOF6 = source.xTOF6, target.xTOF7 = source.xTOF7, target.xTOF8 = source.xTOF8, target.xTOF9 = source.xTOF9, target.xTOF10 = source.xTOF10, target.xTOF11 = source.xTOF11, target.xTOF12 = source.xTOF12, target.xTOF13 = source.xTOF13, target.xTOF14 = source.xTOF14, target.xTOF15 = source.xTOF15,
                            target.xTOG1 = source.xTOG1, target.xTOG2 = source.xTOG2, target.xTOG3 = source.xTOG3, target.xTOG4 = source.xTOG4, target.xTOG5 = source.xTOG5, target.xTOG6 = source.xTOG6, target.xTOG7 = source.xTOG7, target.xTOG8 = source.xTOG8, target.xTOG9 = source.xTOG9, target.xTOG10 = source.xTOG10, target.xTOG11 = source.xTOG11, target.xTOG12 = source.xTOG12, target.xTOG13 = source.xTOG13, target.xTOG14 = source.xTOG14, target.xTOG15 = source.xTOG15,
                            target.A1TO1 = source.A1TO1, target.A1TO2 = source.A1TO2, target.A1TO3 = source.A1TO3, target.A1TO4 = source.A1TO4, target.A1TO5 = source.A1TO5, target.A1TO6 = source.A1TO6, target.A1TO7 = source.A1TO7, target.A1TO8 = source.A1TO8, target.A1TO9 = source.A1TO9, target.A1TO10 = source.A1TO10, target.A1TO11 = source.A1TO11, target.A1TO12 = source.A1TO12, target.A1TO13 = source.A1TO13, target.A1TO14 = source.A1TO14, target.A1TO15 = source.A1TO15,
                            target.cOK1 = source.cOK1, target.cOK2 = source.cOK2, target.cOK3 = source.cOK3, target.cOK4 = source.cOK4, target.cOK5 = source.cOK5, target.cOK6 = source.cOK6, target.cOK7 = source.cOK7, target.cOK8 = source.cOK8, target.cOK9 = source.cOK9, target.cOK10 = source.cOK10, target.cOK11 = source.cOK11, target.cOK12 = source.cOK12, target.cOK13 = source.cOK13, target.cOK14 = source.cOK14, target.cOK15 = source.cOK15

                    WHEN NOT MATCHED THEN
                        INSERT (
                            xNO, xPO, xFtyDate, xBuyer, xMColor, cTTQty, xDateTime, xTOL, xPOMark, xRegion, cOKTO,
                            xType, xKind, xName, rWork_ID, xWorkCode, xWorkName,
                            xTypeD, xKindD, xNameD, rWork_IDD, xWorkCodeD, xWorkNameD,
                            xTypeC, xKindC, xNameC, rWork_IDC, xWorkCodeC, xWorkNameC,
                            xTypeE, xKindE, xNameE, rWork_IDE, xWorkCodeE, xWorkNameE,
                            xTypeF, xKindF, xNameF, rWork_IDF, xWorkCodeF, xWorkNameF,
                            xTypeG, xKindG, xNameG, rWork_IDG, xWorkCodeG, xWorkNameG,
                            a1workname, A1TOT,
                            xSize1, xSize2, xSize3, xSize4, xSize5, xSize6, xSize7, xSize8, xSize9, xSize10, xSize11, xSize12, xSize13, xSize14, xSize15,
                            xTTQty1, xTTQty2, xTTQty3, xTTQty4, xTTQty5, xTTQty6, xTTQty7, xTTQty8, xTTQty9, xTTQty10, xTTQty11, xTTQty12, xTTQty13, xTTQty14, xTTQty15,
                            xTO1, xTO2, xTO3, xTO4, xTO5, xTO6, xTO7, xTO8, xTO9, xTO10, xTO11, xTO12, xTO13, xTO14, xTO15,
                            xTOD1, xTOD2, xTOD3, xTOD4, xTOD5, xTOD6, xTOD7, xTOD8, xTOD9, xTOD10, xTOD11, xTOD12, xTOD13, xTOD14, xTOD15,
                            xTOC1, xTOC2, xTOC3, xTOC4, xTOC5, xTOC6, xTOC7, xTOC8, xTOC9, xTOC10, xTOC11, xTOC12, xTOC13, xTOC14, xTOC15,
                            xTOE1, xTOE2, xTOE3, xTOE4, xTOE5, xTOE6, xTOE7, xTOE8, xTOE9, xTOE10, xTOE11, xTOE12, xTOE13, xTOE14, xTOE15,
                            xTOF1, xTOF2, xTOF3, xTOF4, xTOF5, xTOF6, xTOF7, xTOF8, xTOF9, xTOF10, xTOF11, xTOF12, xTOF13, xTOF14, xTOF15,
                            xTOG1, xTOG2, xTOG3, xTOG4, xTOG5, xTOG6, xTOG7, xTOG8, xTOG9, xTOG10, xTOG11, xTOG12, xTOG13, xTOG14, xTOG15,
                            A1TO1, A1TO2, A1TO3, A1TO4, A1TO5, A1TO6, A1TO7, A1TO8, A1TO9, A1TO10, A1TO11, A1TO12, A1TO13, A1TO14, A1TO15,
                            cOK1, cOK2, cOK3, cOK4, cOK5, cOK6, cOK7, cOK8, cOK9, cOK10, cOK11, cOK12, cOK13, cOK14, cOK15
                        )
                        VALUES (
                            source.xNO, source.xPO, source.xFtyDate, source.xBuyer, source.xMColor, source.cTTQty, source.xDateTime, source.xTOL, source.xPOMark, source.xRegion, source.cOKTO,
                            source.xType, source.xKind, source.xName, source.rWork_ID, source.xWorkCode, source.xWorkName,
                            source.xTypeD, source.xKindD, source.xNameD, source.rWork_IDD, source.xWorkCodeD, source.xWorkNameD,
                            source.xTypeC, source.xKindC, source.xNameC, source.rWork_IDC, source.xWorkCodeC, source.xWorkNameC,
                            source.xTypeE, source.xKindE, source.xNameE, source.rWork_IDE, source.xWorkCodeE, source.xWorkNameE,
                            source.xTypeF, source.xKindF, source.xNameF, source.rWork_IDF, source.xWorkCodeF, source.xWorkNameF,
                            source.xTypeG, source.xKindG, source.xNameG, source.rWork_IDG, source.xWorkCodeG, source.xWorkNameG,
                            source.a1workname, source.A1TOT,
                            source.xSize1, source.xSize2, source.xSize3, source.xSize4, source.xSize5, source.xSize6, source.xSize7, source.xSize8, source.xSize9, source.xSize10, source.xSize11, source.xSize12, source.xSize13, source.xSize14, source.xSize15,
                            source.xTTQty1, source.xTTQty2, source.xTTQty3, source.xTTQty4, source.xTTQty5, source.xTTQty6, source.xTTQty7, source.xTTQty8, source.xTTQty9, source.xTTQty10, source.xTTQty11, source.xTTQty12, source.xTTQty13, source.xTTQty14, source.xTTQty15,
                            source.xTO1, source.xTO2, source.xTO3, source.xTO4, source.xTO5, source.xTO6, source.xTO7, source.xTO8, source.xTO9, source.xTO10, source.xTO11, source.xTO12, source.xTO13, source.xTO14, source.xTO15,
                            source.xTOD1, source.xTOD2, source.xTOD3, source.xTOD4, source.xTOD5, source.xTOD6, source.xTOD7, source.xTOD8, source.xTOD9, source.xTOD10, source.xTOD11, source.xTOD12, source.xTOD13, source.xTOD14, source.xTOD15,
                            source.xTOC1, source.xTOC2, source.xTOC3, source.xTOC4, source.xTOC5, source.xTOC6, source.xTOC7, source.xTOC8, source.xTOC9, source.xTOC10, source.xTOC11, source.xTOC12, source.xTOC13, source.xTOC14, source.xTOC15,
                            source.xTOE1, source.xTOE2, source.xTOE3, source.xTOE4, source.xTOE5, source.xTOE6, source.xTOE7, source.xTOE8, source.xTOE9, source.xTOE10, source.xTOE11, source.xTOE12, source.xTOE13, source.xTOE14, source.xTOE15,
                            source.xTOF1, source.xTOF2, source.xTOF3, source.xTOF4, source.xTOF5, source.xTOF6, source.xTOF7, source.xTOF8, source.xTOF9, source.xTOF10, source.xTOF11, source.xTOF12, source.xTOF13, source.xTOF14, source.xTOF15,
                            source.xTOG1, source.xTOG2, source.xTOG3, source.xTOG4, source.xTOG5, source.xTOG6, source.xTOG7, source.xTOG8, source.xTOG9, source.xTOG10, source.xTOG11, source.xTOG12, source.xTOG13, source.xTOG14, source.xTOG15,
                            source.A1TO1, source.A1TO2, source.A1TO3, source.A1TO4, source.A1TO5, source.A1TO6, source.A1TO7, source.A1TO8, source.A1TO9, source.A1TO10, source.A1TO11, source.A1TO12, source.A1TO13, source.A1TO14, source.A1TO15,
                            source.cOK1, source.cOK2, source.cOK3, source.cOK4, source.cOK5, source.cOK6, source.cOK7, source.cOK8, source.cOK9, source.cOK10, source.cOK11, source.cOK12, source.cOK13, source.cOK14, source.cOK15
                        );
                `;

                await request.query(query);
                successCount++;
            })(item, dateStringOnly);
        }

        res.json({ success: true, message: `Berhasil memproses ${successCount} baris data kombinasi Linking ke tabel.` });
    } catch (err) {
        console.error("Error Selected Bulk Upsert Linking:", err.message);
        res.status(500).json({ success: false, message: "Gagal menyimpan data kombinasi terpilih: " + err.message });
    }
};

/**
 * REVISI BACKEND CONTROLLER: Menghapus baris berdasarkan relasi PO Prefix
 */
const deleteKombinasiByRangelinking = async (req, res) => {
    // 1. Ambil data dari req.body (BUKAN req.query karena datanya sangat banyak dan kompleks)
    const currentItem = req.body;

    // Validasi minimal komponen utama identitas baris
    if (!currentItem.xDateTime || !currentItem.xNO || !currentItem.xMColor || !currentItem.xPO) {
        return res.status(400).json({ 
            success: false, 
            message: "Parameter utama data (xDateTime, xPO, xNO, xMColor) wajib diisi." 
        });
    }

    try {
        const pool = await poolPromise;
        const request = pool.request();

        let cleanDateTime = currentItem.xDateTime;
        if (cleanDateTime) {
            const dateObj = new Date(cleanDateTime);
            if (!isNaN(dateObj.getTime())) {
                const y = dateObj.getFullYear();
                const m = String(dateObj.getMonth() + 1).padStart(2, '0');
                const d = String(dateObj.getDate()).padStart(2, '0');
                cleanDateTime = `${y}-${m}-${d}`; // Menghasilkan format YYYY-MM-DD
            }
        }

        // =========================================================================
        // 2. BIND PARAMETER (Lengkap & Sinkron dengan Skema Upsert Linking)
        // =========================================================================
        request.input("xPO", sql.VarChar(100), currentItem.xPO);
        request.input("xMColor", sql.VarChar(100), currentItem.xMColor);
        request.input("xDateTime", sql.VarChar(20), cleanDateTime);
        
        request.input("xNO", sql.Int, parseInt(currentItem.xNO) || 0);
        request.input("xFtyDate", sql.Date, currentItem.xFtyDate || null);
        request.input("xBuyer", sql.VarChar(100), currentItem.xBuyer || null);
        request.input("cTTQty", sql.Int, parseInt(currentItem.cTTQty) || 0);
        request.input("xTOL", sql.Int, parseInt(currentItem.xTOL) || 0);
        request.input("xPOMark", sql.VarChar(100), currentItem.xPOMark || null);
        request.input("xRegion", sql.VarChar(100), currentItem.xRegion || null);
        request.input("cOKTO", sql.VarChar(10), currentItem.cOKTO || null);

        // Bind Parameter Pekerjaan Utama (Tanpa Akhiran) - Diubah ke VarChar sesuai skema
        request.input("xType", sql.VarChar(50), currentItem.xType || null);
        request.input("xKind", sql.VarChar(50), currentItem.xKind || null);
        request.input("xName", sql.VarChar(100), currentItem.xName || null);
        request.input("rWork_ID", sql.Int, currentItem.rWork_ID ? parseInt(currentItem.rWork_ID) : null);
        request.input("xWorkCode", sql.VarChar(50), currentItem.xWorkCode || null);
        request.input("xWorkName", sql.VarChar(100), currentItem.xWorkName || null);

        // Bind Parameter Pekerjaan Akhiran D
        request.input("xTypeD", sql.VarChar(50), currentItem.xTypeD || null);
        request.input("xKindD", sql.VarChar(50), currentItem.xKindD || null);
        request.input("xNameD", sql.VarChar(100), currentItem.xNameD || null);
        request.input("rWork_IDD", sql.Int, currentItem.rWork_IDD ? parseInt(currentItem.rWork_IDD) : null);
        request.input("xWorkCodeD", sql.VarChar(50), currentItem.xWorkCodeD || null);
        request.input("xWorkNameD", sql.VarChar(100), currentItem.xWorkNameD || null);

        // Bind Parameter Pekerjaan Akhiran C
        request.input("xTypeC", sql.VarChar(50), currentItem.xTypeC || null);
        request.input("xKindC", sql.VarChar(50), currentItem.xKindC || null);
        request.input("xNameC", sql.VarChar(100), currentItem.xNameC || null);
        request.input("rWork_IDC", sql.Int, currentItem.rWork_IDC ? parseInt(currentItem.rWork_IDC) : null);
        request.input("xWorkCodeC", sql.VarChar(50), currentItem.xWorkCodeC || null);
        request.input("xWorkNameC", sql.VarChar(100), currentItem.xWorkNameC || null);

        // Bind Parameter Pekerjaan Akhiran E
        request.input("xTypeE", sql.VarChar(50), currentItem.xTypeE || null);
        request.input("xKindE", sql.VarChar(50), currentItem.xKindE || null);
        request.input("xNameE", sql.VarChar(100), currentItem.xNameE || null);
        request.input("rWork_IDE", sql.Int, currentItem.rWork_IDE ? parseInt(currentItem.rWork_IDE) : null);
        request.input("xWorkCodeE", sql.VarChar(50), currentItem.xWorkCodeE || null);
        request.input("xWorkNameE", sql.VarChar(100), currentItem.xWorkNameE || null);

        // Bind Parameter Pekerjaan Akhiran F
        request.input("xTypeF", sql.VarChar(50), currentItem.xTypeF || null);
        request.input("xKindF", sql.VarChar(50), currentItem.xKindF || null);
        request.input("xNameF", sql.VarChar(100), currentItem.xNameF || null);
        request.input("rWork_IDF", sql.Int, currentItem.rWork_IDF ? parseInt(currentItem.rWork_IDF) : null);
        request.input("xWorkCodeF", sql.VarChar(50), currentItem.xWorkCodeF || null);
        request.input("xWorkNameF", sql.VarChar(100), currentItem.xWorkNameF || null);

        // Bind Parameter Pekerjaan Akhiran G
        request.input("xTypeG", sql.VarChar(50), currentItem.xTypeG || null);
        request.input("xKindG", sql.VarChar(50), currentItem.xKindG || null);
        request.input("xNameG", sql.VarChar(100), currentItem.xNameG || null);
        request.input("rWork_IDG", sql.Int, currentItem.rWork_IDG ? parseInt(currentItem.rWork_IDG) : null);
        request.input("xWorkCodeG", sql.VarChar(50), currentItem.xWorkCodeG || null);
        request.input("xWorkNameG", sql.VarChar(100), currentItem.xWorkNameG || null);

        // Bind Parameter Inputan Manual User (A1)
        request.input("a1workname", sql.VarChar(100), currentItem.a1workname || null);
        request.input("A1TOT", sql.Int, parseInt(currentItem.A1TOT) || 0);

        // Loop Otomatis Bind Parameter Array 1 - 15 (Size, Qty, TO, TOD, TOC, TOE, TOF, TOG, A1TO, cOK)
        for (let i = 1; i <= 15; i++) {
            request.input(`xSize${i}`, sql.VarChar(50), currentItem[`xSize${i}`] || null);
            request.input(`xTTQty${i}`, sql.Int, parseInt(currentItem[`xTTQty${i}`]) || 0);
            request.input(`xTO${i}`, sql.Int, parseInt(currentItem[`xTO${i}`]) || 0);
            request.input(`xTOD${i}`, sql.Int, parseInt(currentItem[`xTOD${i}`]) || 0);
            request.input(`xTOC${i}`, sql.Int, parseInt(currentItem[`xTOC${i}`]) || 0);
            request.input(`xTOE${i}`, sql.Int, parseInt(currentItem[`xTOE${i}`]) || 0);
            request.input(`xTOF${i}`, sql.Int, parseInt(currentItem[`xTOF${i}`]) || 0);
            request.input(`xTOG${i}`, sql.Int, parseInt(currentItem[`xTOG${i}`]) || 0);
            request.input(`A1TO${i}`, sql.Int, parseInt(currentItem[`A1TO${i}`]) || 0);
            request.input(`cOK${i}`, sql.VarChar(10), currentItem[`cOK${i}`] || null);
        }

        // =========================================================================
        // 3. DYNAMIC QUERY WHERE DENGAN PROTEKSI ISNULL (Mencakup Semua Kolom Baru)
        // =========================================================================
        let whereClauses = [
            "CAST(xDateTime AS DATE) = CAST(@xDateTime AS DATE)",
            "[xPO] = @xPO",
            "[xNO] = @xNO",
            "ISNULL([xMColor], '') = ISNULL(@xMColor, '')",
            "ISNULL([xFtyDate], '') = ISNULL(@xFtyDate, '')",
            "ISNULL([xBuyer], '') = ISNULL(@xBuyer, '')",
            "ISNULL([cTTQty], 0) = ISNULL(@cTTQty, 0)",
            "ISNULL([xTOL], 0) = ISNULL(@xTOL, 0)",
            "ISNULL([xPOMark], '') = ISNULL(@xPOMark, '')",
            "ISNULL([xRegion], '') = ISNULL(@xRegion, '')",
            "ISNULL([cOKTO], '') = ISNULL(@cOKTO, '')",
            
            // Verifikasi Pekerjaan Utama
            "ISNULL([xType], '') = ISNULL(@xType, '')",
            "ISNULL([xKind], '') = ISNULL(@xKind, '')",
            "ISNULL([xName], '') = ISNULL(@xName, '')",
            "ISNULL([rWork_ID], 0) = ISNULL(@rWork_ID, 0)",
            "ISNULL([xWorkCode], '') = ISNULL(@xWorkCode, '')",
            "ISNULL([xWorkName], '') = ISNULL(@xWorkName, '')",
            
            // Verifikasi Akhiran D
            "ISNULL([xTypeD], '') = ISNULL(@xTypeD, '')",
            "ISNULL([xKindD], '') = ISNULL(@xKindD, '')",
            "ISNULL([xNameD], '') = ISNULL(@xNameD, '')",
            "ISNULL([rWork_IDD], 0) = ISNULL(@rWork_IDD, 0)",
            "ISNULL([xWorkCodeD], '') = ISNULL(@xWorkCodeD, '')",
            "ISNULL([xWorkNameD], '') = ISNULL(@xWorkNameD, '')",

            // Verifikasi Akhiran C
            "ISNULL([xTypeC], '') = ISNULL(@xTypeC, '')",
            "ISNULL([xKindC], '') = ISNULL(@xKindC, '')",
            "ISNULL([xNameC], '') = ISNULL(@xNameC, '')",
            "ISNULL([rWork_IDC], 0) = ISNULL(@rWork_IDC, 0)",
            "ISNULL([xWorkCodeC], '') = ISNULL(@xWorkCodeC, '')",
            "ISNULL([xWorkNameC], '') = ISNULL(@xWorkNameC, '')",

            // Verifikasi Akhiran E
            "ISNULL([xTypeE], '') = ISNULL(@xTypeE, '')",
            "ISNULL([xKindE], '') = ISNULL(@xKindE, '')",
            "ISNULL([xNameE], '') = ISNULL(@xNameE, '')",
            "ISNULL([rWork_IDE], 0) = ISNULL(@rWork_IDE, 0)",
            "ISNULL([xWorkCodeE], '') = ISNULL(@xWorkCodeE, '')",
            "ISNULL([xWorkNameE], '') = ISNULL(@xWorkNameE, '')",

            // Verifikasi Akhiran F
            "ISNULL([xTypeF], '') = ISNULL(@xTypeF, '')",
            "ISNULL([xKindF], '') = ISNULL(@xKindF, '')",
            "ISNULL([xNameF], '') = ISNULL(@xNameF, '')",
            "ISNULL([rWork_IDF], 0) = ISNULL(@rWork_IDF, 0)",
            "ISNULL([xWorkCodeF], '') = ISNULL(@xWorkCodeF, '')",
            "ISNULL([xWorkNameF], '') = ISNULL(@xWorkNameF, '')",

            // Verifikasi Akhiran G
            "ISNULL([xTypeG], '') = ISNULL(@xTypeG, '')",
            "ISNULL([xKindG], '') = ISNULL(@xKindG, '')",
            "ISNULL([xNameG], '') = ISNULL(@xNameG, '')",
            "ISNULL([rWork_IDG], 0) = ISNULL(@rWork_IDG, 0)",
            "ISNULL([xWorkCodeG], '') = ISNULL(@xWorkCodeG, '')",
            "ISNULL([xWorkNameG], '') = ISNULL(@xWorkNameG, '')",

            // Verifikasi Grup A1
            "ISNULL([a1workname], '') = ISNULL(@a1workname, '')",
            "ISNULL([A1TOT], 0) = ISNULL(@A1TOT, 0)"
        ];

        // Loop push clause secara berkala untuk Size, Qty, Semua TO Suffix (C, E, F, G), A1TO, dan cOK (1-15)
        for (let i = 1; i <= 15; i++) {
            whereClauses.push(`ISNULL([xSize${i}], '') = ISNULL(@xSize${i}, '')`);
            whereClauses.push(`ISNULL([xTTQty${i}], 0) = ISNULL(@xTTQty${i}, 0)`);
            whereClauses.push(`ISNULL([xTO${i}], 0) = ISNULL(@xTO${i}, 0)`);
            whereClauses.push(`ISNULL([xTOD${i}], 0) = ISNULL(@xTOD${i}, 0)`);
            whereClauses.push(`ISNULL([xTOC${i}], 0) = ISNULL(@xTOC${i}, 0)`);
            whereClauses.push(`ISNULL([xTOE${i}], 0) = ISNULL(@xTOE${i}, 0)`);
            whereClauses.push(`ISNULL([xTOF${i}], 0) = ISNULL(@xTOF${i}, 0)`);
            whereClauses.push(`ISNULL([xTOG${i}], 0) = ISNULL(@xTOG${i}, 0)`);
            whereClauses.push(`ISNULL([A1TO${i}], 0) = ISNULL(@A1TO${i}, 0)`);
            whereClauses.push(`ISNULL([cOK${i}], '') = ISNULL(@cOK${i}, '')`);
        }

        // Pastikan nama tabel target diganti ke [dbo].[kombinasiprod8andprod7linking] jika ditujukan ke tabel yang sama
        const query = `
            DELETE FROM [dbo].[kombinasiprod8andprod7linking]
            WHERE ${whereClauses.join(" AND \n              ")};
        `;

        console.log(`[DELETE EXECUTE] Menghapus data spesifik dari Linking -> PO: ${currentItem.xPO}, Warna: ${currentItem.xMColor}`);
        const result = await request.query(query);
        const rowsDeleted = result.rowsAffected[0] || 0;

        if (rowsDeleted === 0) {
            return res.json({
                success: false,
                message: "Gagal menghapus. Data spesifik yang dikirimkan tidak ditemukan di database."
            });
        }

        res.json({ 
            success: true, 
            message: `Berhasil menghapus data kombinasi linking yang dipilih secara spesifik.`,
            rowsAffected: rowsDeleted
        });
    } catch (err) {
        console.error("Error Delete Kombinasi Row:", err.message);
        res.status(500).json({ success: false, message: "Gagal menghapus data: " + err.message });
    }
};

module.exports = {
     upsertKombinasiSelectedlinking, deleteKombinasiByRangelinking, getCombinedKombinasiDatalinking, getPrefixAndMarkDatalinking
};
