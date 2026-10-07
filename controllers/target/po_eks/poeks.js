const { poolPromise, sql } = require("../../../config/mssql");
const { sql: sql2, poolPromise2 } = require("../../../config/mssql2");
const getPrefixAndMarkData = async (req, res) => {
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

const getPrefixAndMarkDataupdate = async (req, res) => {
  try {
    // Koneksi ke database pool
    const pool = await poolPromise;

    // Ambil SEMUA PO yang masih berjalan (tanpa TOP/LIKE) -> di-cache & difilter di sisi Vue
    const query = `
      SELECT DISTINCT xPO
        FROM kombinasiprod8andprod7
        ORDER BY xPO;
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

const getCombinedKombinasiData = async (req, res) => {
    // 1. Ambil Parameter Query dari Frontend
    const { pBeginDate, pEndDate, pPO, pIsMaster, pIsDiff, pIsSplit, pIsPO } = req.query;

    if (!pPO) {
        return res.status(400).json({ 
            success: false, 
            message: "Parameter pPO (Nomor PO) wajib diisi." 
        });
    }

    try {
        // Ambil Instance Connection Pool secara Paralel
        const [pool, pool2] = await Promise.all([poolPromise, poolPromise2]);
        
        // Helper Konversi Tanggal yang Aman untuk SQL Server DateTime
        const parseToDateObject = (dateStr) => {
            if (!dateStr) return new Date();
            let formattedStr = dateStr;
            if (dateStr.includes('/')) {
                const [m, d, y] = dateStr.split('/');
                formattedStr = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
            } else if (dateStr.includes('T')) {
                formattedStr = dateStr.split('T')[0];
            }
            const parsedDate = new Date(formattedStr);
            return isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
        };

        const beginDateObj = parseToDateObject(pBeginDate);
        const endDateObj = parseToDateObject(pEndDate);
        const beginDateStr = beginDateObj.toISOString().split('T')[0];
        const endDateStr = endDateObj.toISOString().split('T')[0];

        // SQL Drivers Fallback
        const sqlDriver2 = typeof sql2 !== 'undefined' ? sql2 : sql; 
        const sqlDriver = typeof sql !== 'undefined' ? sql : sql2;

        // =======================================================
        // 2. SETUP SP PROD 008 (Pool 2 - lx_Sp_PROD_008)
        // =======================================================
        const request8 = pool2.request();
        request8.input("pBeginDate", sqlDriver2.DateTime, beginDateObj);
        request8.input("pEndDate", sqlDriver2.DateTime, endDateObj);
        request8.input("pDept", sqlDriver2.VarChar(80), 'Linking Dept'); 
        request8.input("pPO", sqlDriver2.VarChar(48), pPO); 
        request8.input("pIsMaster", sqlDriver2.Int, pIsMaster !== undefined ? parseInt(pIsMaster) : 1);
        request8.input("pIsDiff", sqlDriver2.Int, pIsDiff !== undefined ? parseInt(pIsDiff) : 1);
        request8.input("pIsSplit", sqlDriver2.Int, pIsSplit !== undefined ? parseInt(pIsSplit) : 0);

        // =======================================================
        // 3. SETUP SP PROD 007 (Pool Utama - tls_kerjautamadankedua_20260731)
        // =======================================================
        const request7 = pool.request();
        const isPOVal = pIsPO !== undefined ? parseInt(pIsPO) : 0;

        request7.input("pBeginDate", sqlDriver.DateTime, beginDateObj);
        request7.input("pEndDate", sqlDriver.DateTime, endDateObj);
        request7.input("pPO", sqlDriver.VarChar(48), pPO);
        request7.input("pIsPO", sqlDriver.Int, isPOVal);

        console.log(`[EXEC] Running SPs secara Paralel | PO: ${pPO}`);

        // Run SP PROD 008 & PROD 007 secara bersamaan
        const [result8, result7] = await Promise.all([
            request8.execute("lx_Sp_PROD_008"), 
            request7.execute("tls_kerjautamadankedua_20260731")
        ]);

        const prod8Rows = result8.recordset || [];
        const prod7Rows = result7.recordset || [];

        // =======================================================
        // 4. QUERY TABEL LOKAL (Pool Utama)
        // =======================================================
        const requestLocal = pool.request();
        requestLocal.input("pPO", sqlDriver.VarChar(100), pPO);
        requestLocal.input("pBeginDate", sqlDriver.VarChar(20), beginDateStr);
        requestLocal.input("pEndDate", sqlDriver.VarChar(20), endDateStr);

        const localQueryResult = await requestLocal.query(`
            SELECT * FROM [dbo].[kombinasiprod8andprod7] 
            WHERE xPO = @pPO 
              AND (
                xDateTime IS NULL 
                OR CONVERT(DATE, xDateTime) BETWEEN CONVERT(DATE, @pBeginDate) AND CONVERT(DATE, @pEndDate)
              )
        `);
        const localRows = localQueryResult.recordset || [];

        // Helper Normalisasi Nilai
        const cleanStr = (val) => String(val || '').trim().toLowerCase();
        const cleanNum = (val) => parseInt(val, 10) || 0;

        // =======================================================
        // 5. PROSES PENGGABUNGAN DATA
        // =======================================================
        const combinedData = prod8Rows.map(p8 => {
            // KUNCI UTAMA HANYA rStyle_Id DAN rMColor_Id
            const currentMColorId = cleanStr(p8.rMColor_Id);
            const currentStyleId  = cleanStr(p8.rStyle_Id);
            const currentPO       = cleanStr(p8.xPO);

            // Matcher HANYA menggunakan 2 Kunci Utama
            const matchKeys = (p7Row) => {
                const matchMColor = cleanStr(p7Row.rMColor_Id) === currentMColorId;
                const matchStyle  = cleanStr(p7Row.rStyle_Id) === currentStyleId;
                return matchMColor && matchStyle;
            };

            // ==========================================
            // 1. MATCHING KERJA UTAMA (EXP To WH A2 -> xTO)
            // Filter Ketat: xType, xKind, xName, rWork_ID, xWorkName
            // ==========================================
            const kerjaUtama = prod7Rows.find(p7 => {
                const isType     = cleanStr(p7.xType) === '631';
                const isWorkId   = cleanStr(p7.rWork_ID) === '33136';
                const isKind     = cleanStr(p7.xKind) === 'l>t';
                const isName     = cleanStr(p7.xName) === 'exp';
                const isWorkName = cleanStr(p7.xWorkName) === cleanStr('EXP To WH A2 - ***TOTAL***');

                return matchKeys(p7) && isType && isWorkId && isKind && isName && isWorkName;
            }); // Fallback dihapus agar filter tetap ketat

            // ==========================================
            // 2. MATCHING KERJA KEDUA (WH A2I To EXP -> xTOD)
            // Filter Ketat: xType, xKind, xName, rWork_ID, xWorkName
            // ==========================================
            const kerjaKedua = prod7Rows.find(p7 => {
                const isType     = cleanStr(p7.xType) === '632';
                const isWorkId   = cleanStr(p7.rWork_ID) === '30057';
                const isKind     = cleanStr(p7.xKind) === 't>l';
                const isName     = cleanStr(p7.xName) === 'exp';
                const isWorkName = cleanStr(p7.xWorkName) === cleanStr('WH A2I To EXP - ***TOTAL***');

                return matchKeys(p7) && isType && isWorkId && isKind && isName && isWorkName;
            }); // Fallback dihapus agar filter tetap ketat

            // Matching ke Record Tabel Lokal
            const dataSavesLokal = localRows.find(loc => 
                cleanNum(loc.xNO) === cleanNum(p8.xTimes) && cleanStr(loc.xPO) === currentPO
            );

            // Objek Final Response
            const rowOutput = {
                xNO: p8.xTimes,
                xPO: p8.xPO,
                xFtyDate: p8.xFtyDate,
                xBuyer: p8.xBuyer,
                xStyleNo: p8.xStyleNo,
                rStyle_ID: p8.rStyle_ID || p8.rStyle_Id,
                xMColor: p8.xMColor,
                rMColor_ID: p8.rMColor_ID || p8.rMColor_Id,
                cTTQty: p8.cttQty,
                xTOL: p8.xShipTot,
                xPOMark: p8.xPOMark,
                xRegion: p8.xRegion,
                
                // Data Kerja 1 (Utama)
                xType: kerjaUtama ? kerjaUtama.xType : null,
                xKind: kerjaUtama ? kerjaUtama.xKind : null,
                xName: kerjaUtama ? kerjaUtama.xName : null,
                rWork_ID: kerjaUtama ? kerjaUtama.rWork_ID : null,
                xWorkCode: kerjaUtama ? kerjaUtama.xWorkCode : null,
                xWorkName: kerjaUtama ? kerjaUtama.xWorkName : null,
                
                // Data Kerja 2 (Kedua)
                xTypeD: kerjaKedua ? kerjaKedua.xType : null,
                xKindD: kerjaKedua ? kerjaKedua.xKind : null,
                xNameD: kerjaKedua ? kerjaKedua.xName : null,
                rWork_IDD: kerjaKedua ? kerjaKedua.rWork_ID : null,
                xWorkCodeD: kerjaKedua ? kerjaKedua.xWorkCode : null,
                xWorkNameD: kerjaKedua ? kerjaKedua.xWorkName : null,
                
                a1workname: dataSavesLokal ? dataSavesLokal.a1workname : '',
                A1TOT: dataSavesLokal ? cleanNum(dataSavesLokal.A1TOT) : 0,

                // Variabel Penampung Total
                xTOT: 0,
                xTODT: 0
            };

            // Map Matrix 15 Size untuk Supply xTO (Kerja 1) dan xTOD (Kerja 2)
            let sumXTO = 0;
            let sumXTOD = 0;

            for (let i = 1; i <= 15; i++) {
                rowOutput[`xSize${i}`] = p8[`xSize${i}`] || null;
                rowOutput[`xTTQty${i}`] = cleanNum(p8[`xttQty${i}`] || p8[`xTTQty${i}`]);
                
                // Nilai Matriks per Size
                const valXTO = kerjaUtama ? cleanNum(kerjaUtama[`xTO${i}`] || kerjaUtama[`xto${i}`]) : 0;
                const valXTOD = kerjaKedua ? cleanNum(kerjaKedua[`xTO${i}`] || kerjaKedua[`xto${i}`]) : 0;

                rowOutput[`xTO${i}`]  = valXTO;
                rowOutput[`xTOD${i}`] = valXTOD;
                
                rowOutput[`A1TO${i}`] = dataSavesLokal ? cleanNum(dataSavesLokal[`A1TO${i}`]) : 0;

                // Akumulasi Total
                sumXTO += valXTO;
                sumXTOD += valXTOD;
            }

            // Simpan Hasil Total ke Objek Utama
            rowOutput.xTOT = sumXTO;   // Total Keseluruhan xTO (EXP To WH A2)
            rowOutput.xTODT = sumXTOD; // Total Keseluruhan xTOD (WH A2I To EXP)

            return rowOutput;
        });

        return res.status(200).json({
            success: true,
            count: combinedData.length,
            data: combinedData
        });

    } catch (err) {
        console.error("=== ERROR GET COMBINED DATA ===");
        console.error("Message:", err.message);
        if (err.originalError && err.originalError.info) {
            console.error("SQL Error Info:", err.originalError.info.message);
        }

        return res.status(500).json({ 
            success: false, 
            message: "Gagal menyatukan data SP di backend: " + err.message,
            sqlError: err.originalError?.info?.message || null
        });
    }
};

// =======================================================
const getCombinedKombinasiDataupdate = async (req, res) => {
    const { pDate, pPO, xFtyDate } = req.query; // Tambahkan xFtyDate dari query

    if (!pPO) {
        return res.status(400).json({ success: false, message: "Parameter pPO (Nomor PO) wajib diisi untuk menu update." });
    }
    if (!pDate) {
        return res.status(400).json({ success: false, message: "Parameter pDate (tanggal) wajib diisi untuk menu update." });
    }

    try {
        const pool = await poolPromise;

        // SINKRONISASI FORMAT TANGGAL (terima 'YYYY-MM-DD' atau 'MM/DD/YYYY')
        const formatDateSafe = (dateStr) => {
            if (!dateStr) return '';
            if (dateStr.includes('/')) {
                const [m, d, y] = dateStr.split('/');
                return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
            }
            return dateStr.split('T')[0];
        };

        const dateValue = formatDateSafe(pDate);
        const ftyDateValue = xFtyDate ? formatDateSafe(xFtyDate) : null;

        // =======================================================
        // AMBIL DATA DARI TABEL LOKAL [dbo].[kombinasiprod8andprod7]
        // =======================================================
        const requestLocal = pool.request();
        requestLocal.input("pPO", sql.VarChar(100), pPO);
        requestLocal.input("pDate", sql.VarChar(20), dateValue);

        // Jika xFtyDate dikirimkan, tambahkan ke kueri SQL
        let ftyDateFilter = "";
        if (ftyDateValue) {
            requestLocal.input("pFtyDate", sql.VarChar(20), ftyDateValue);
            ftyDateFilter = "AND CONVERT(DATE, xFtyDate) = CONVERT(DATE, @pFtyDate)";
        }

        console.log(`[UPDATE MODE] Ambil data kombinasi untuk PO: ${pPO} | Tanggal: ${dateValue} ${ftyDateValue ? '| xFtyDate: ' + ftyDateValue : ''}`);

        const localQueryResult = await requestLocal.query(`
            SELECT 
                [xNO],[xPO],[xFtyDate],[xBuyer],[xMColor],
                [xSize1],[xSize2],[xSize3],[xSize4],[xSize5],[xSize6],[xSize7],[xSize8],[xSize9],[xSize10],[xSize11],[xSize12],[xSize13],[xSize14],[xSize15],
                [xTTQty1],[xTTQty2],[xTTQty3],[xTTQty4],[xTTQty5],[xTTQty6],[xTTQty7],[xTTQty8],[xTTQty9],[xTTQty10],[xTTQty11],[xTTQty12],[xTTQty13],[xTTQty14],[xTTQty15],
                [cTTQty],[xType],[xKind],[xName],[rWork_ID],[xWorkCode],[xWorkName],
                [xTO1],[xTO2],[xTO3],[xTO4],[xTO5],[xTO6],[xTO7],[xTO8],[xTO9],[xTO10],[xTO11],[xTO12],[xTO13],[xTO14],[xTO15],
                [xDateTime],[xTypeD],[xKindD],[xNameD],[rWork_IDD],[xWorkCodeD],[xWorkNameD],
                [xTOD1],[xTOD2],[xTOD3],[xTOD4],[xTOD5],[xTOD6],[xTOD7],[xTOD8],[xTOD9],[xTOD10],[xTOD11],[xTOD12],[xTOD13],[xTOD14],[xTOD15],
                [xTOL],[xPOMark],[xRegion],[a1workname],
                [A1TO1],[A1TO2],[A1TO3],[A1TO4],[A1TO5],[A1TO6],[A1TO7],[A1TO8],[A1TO9],[A1TO10],[A1TO11],[A1TO12],[A1TO13],[A1TO14],[A1TO15],[A1TOT],
                [S1workname],
                [S1TO1],[S1TO2],[S1TO3],[S1TO4],[S1TO5],[S1TO6],[S1TO7],[S1TO8],[S1TO9],[S1TO10],[S1TO11],[S1TO12],[S1TO13],[S1TO14],[S1TO15],[S1TOT]
            FROM [dbo].[kombinasiprod8andprod7]
            WHERE xPO = @pPO
              AND CONVERT(DATE, xDateTime) = CONVERT(DATE, @pDate)
              ${ftyDateFilter}
            ORDER BY xMColor, xNO
        `);

        const localRows = localQueryResult.recordset || [];

        // Mapping & Pengecekan Tambahan (Bila xFtyDate dikirim tetapi SQL tidak memformat ketat)
        const formattedData = [];

        for (const row of localRows) {
            // Pengecekan: Jika xFtyDate dikirim dan nilai row.xFtyDate tidak sama, maka SKIP
            if (ftyDateValue && row.xFtyDate) {
                const dbFtyDateFormatted = formatDateSafe(row.xFtyDate.toString());
                if (dbFtyDateFormatted !== ftyDateValue) {
                    continue; // Skip baris ini
                }
            }

            const rowOutput = {
                xNO: row.xNO,
                xPO: row.xPO,
                xFtyDate: row.xFtyDate,
                xBuyer: row.xBuyer,
                xMColor: row.xMColor,
                cTTQty: row.cTTQty,
                xTOL: row.xTOL,
                xPOMark: row.xPOMark,
                xRegion: row.xRegion,
                xDateTime: row.xDateTime,

                // Data Kerja Utama
                xType: row.xType,
                xKind: row.xKind,
                xName: row.xName,
                rWork_ID: row.rWork_ID,
                xWorkCode: row.xWorkCode,
                xWorkName: row.xWorkName,

                // Data Kerja Kedua (D)
                xTypeD: row.xTypeD,
                xKindD: row.xKindD,
                xNameD: row.xNameD,
                rWork_IDD: row.rWork_IDD,
                xWorkCodeD: row.xWorkCodeD,
                xWorkNameD: row.xWorkNameD,

                // Data Kerja Inputan Manual A1
                a1workname: row.a1workname || '',
                A1TOT: parseInt(row.A1TOT) || 0,

                // Data Kerja Inputan Manual SHORT / S1
                s1workname: row.S1workname || 'SHORT',
                S1TOT: parseInt(row.S1TOT) || 0
            };

            // Inject Loop Otomatis untuk kolom 1 sampai 15
            for (let i = 1; i <= 15; i++) {
                rowOutput[`xSize${i}`] = row[`xSize${i}`] || null;
                rowOutput[`xTTQty${i}`] = parseInt(row[`xTTQty${i}`]) || 0;
                rowOutput[`xTO${i}`] = parseInt(row[`xTO${i}`]) || 0;
                rowOutput[`xTOD${i}`] = parseInt(row[`xTOD${i}`]) || 0;
                rowOutput[`A1TO${i}`] = parseInt(row[`A1TO${i}`]) || 0;
                rowOutput[`S1TO${i}`] = parseInt(row[`S1TO${i}`]) || 0;
            }

            formattedData.push(rowOutput);
        }

        res.json({
            success: true,
            count: formattedData.length,
            data: formattedData
        });

    } catch (err) {
        console.error("Error Get Kombinasi Data for Update:", err.message);
        res.status(500).json({ success: false, message: "Gagal memuat data update dari tabel: " + err.message });
    }
};

/**
 * FITUR BARU: Ambil input A1/S1 TERAKHIR per xPO+xMColor (+ xFtyDate jika disediakan).
 */
const getLastA1S1Data = async (req, res) => {
    const { pPO, pDate, xFtyDate } = req.query;

    if (!pPO) {
        return res.status(400).json({ success: false, message: "Parameter pPO wajib diisi." });
    }

    try {
        const pool = await poolPromise;

        const formatDateSafe = (dateStr) => {
            if (!dateStr) return new Date().toISOString().split('T')[0];
            if (dateStr.includes('/')) {
                const [m, d, y] = dateStr.split('/');
                return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
            }
            return dateStr.split('T')[0];
        };

        const dateValue = formatDateSafe(pDate);
        const ftyDateValue = xFtyDate ? formatDateSafe(xFtyDate) : null;

        const request = pool.request();
        request.input("pPO", sql.VarChar(100), pPO);
        request.input("pDate", sql.VarChar(20), dateValue);

        let ftyDateFilter = "";
        if (ftyDateValue) {
            request.input("pFtyDate", sql.VarChar(20), ftyDateValue);
            ftyDateFilter = "AND CONVERT(DATE, xFtyDate) = CONVERT(DATE, @pFtyDate)";
        }

        const query = `
            SELECT xMColor, xBuyer, xRegion, xFtyDate, a1workname, A1TOT, S1workname, S1TOT,
                A1TO1, A1TO2, A1TO3, A1TO4, A1TO5, A1TO6, A1TO7, A1TO8, A1TO9, A1TO10, A1TO11, A1TO12, A1TO13, A1TO14, A1TO15,
                S1TO1, S1TO2, S1TO3, S1TO4, S1TO5, S1TO6, S1TO7, S1TO8, S1TO9, S1TO10, S1TO11, S1TO12, S1TO13, S1TO14, S1TO15
            FROM (
                SELECT *,
                    ROW_NUMBER() OVER (PARTITION BY xMColor, xBuyer, xRegion ORDER BY xDateTime DESC) AS rn
                FROM [dbo].[kombinasiprod8andprod7]
                WHERE xPO = @pPO
                  AND CONVERT(DATE, xDateTime) < CONVERT(DATE, @pDate)
                  ${ftyDateFilter}
            ) t
            WHERE rn = 1
        `;

        const result = await request.query(query);

        return res.status(200).json({ success: true, data: result.recordset });
    } catch (error) {
        console.error("Error getLastA1S1Data:", error);
        return res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * UPSERT KHUSUS HALAMAN UPDATE (sinkronisasi harian dari Prod 8 & Prod 7).
 * HANYA menulis kolom data ERP (xTO, xTOD, xTTQty, dst). TIDAK PERNAH menyentuh
 * kolom A1/S1 -- itu domain penuh halaman Edit2 (lihat upsertA1S1Selected di bawah).
 * Kunci MATCH sengaja TIDAK memasukkan qty (cTTQty/xTOL/xTTQty*) karena qty
 * selalu berubah tiap sinkron; qty tetap di-refresh via UPDATE SET saat baris cocok.
 */
const upsertKombinasiErp = async (req, res) => {
    const { items } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ success: false, message: "Tidak ada data pilihan yang dikirim dari Vue.js." });
    }

    try {
        const pool = await poolPromise;
        let successCount = 0;

        for (const item of items) {
            // Validasi data krusial identitas unik baris: PO dan Warna wajib ada
            if (!item.xPO || !item.xMColor) {
                continue;
            }

            // Normalisasi Tanggal Input ke Jam Murni 00:00:00.000 lewat String YYYY-MM-DD
            const dateObj = item.xDateTime ? new Date(item.xDateTime) : new Date();
            const year = dateObj.getFullYear();
            const month = String(dateObj.getMonth() + 1).padStart(2, '0');
            const day = String(dateObj.getDate()).padStart(2, '0');
            const dateStringOnly = `${year}-${month}-${day}`;

            // Isolasi request per baris agar parameter looping aman tidak saling tertukar
            await (async (currentItem, currentTargetDate) => {
                const request = pool.request();

                // 1. Bind Parameter Utama Identitas Baris
                request.input("xPO", sql.VarChar(100), currentItem.xPO);
                request.input("xMColor", sql.VarChar(100), currentItem.xMColor);
                request.input("xDateTime", sql.VarChar(20), currentTargetDate);
                
                request.input("xNO", sql.Int, parseInt(currentItem.xNO) || 0);
                request.input("xFtyDate", sql.Date, currentItem.xFtyDate || null);
                request.input("xBuyer", sql.VarChar(100), currentItem.xBuyer || null);
                request.input("cTTQty", sql.Int, parseInt(currentItem.cTTQty) || 0);
                request.input("xTOL", sql.Int, parseInt(currentItem.xTOL) || 0);
                request.input("xPOMark", sql.VarChar(100), currentItem.xPOMark || null);
                request.input("xRegion", sql.NVarChar(100), currentItem.xRegion ? String(currentItem.xRegion).slice(0, 100) : null);

                // 2. Bind Parameter Pekerjaan Pertama (Tanpa Akhiran D)
                request.input("xType", sql.Int, currentItem.xType || null);
                request.input("xKind", sql.VarChar(100), currentItem.xKind || null);
                request.input("xName", sql.VarChar(255), currentItem.xName || null);
                request.input("rWork_ID", sql.Int, currentItem.rWork_ID ? parseInt(currentItem.rWork_ID) : null);
                request.input("xWorkCode", sql.VarChar(100), currentItem.xWorkCode || null);
                request.input("xWorkName", sql.VarChar(255), currentItem.xWorkName || null);

                // 3. Bind Parameter Pekerjaan Kedua (Berakhiran D)
                request.input("xTypeD", sql.Int, currentItem.xTypeD || null);
                request.input("xKindD", sql.VarChar(100), currentItem.xKindD || null);
                request.input("xNameD", sql.VarChar(255), currentItem.xNameD || null);
                request.input("rWork_IDD", sql.Int, currentItem.rWork_IDD ? parseInt(currentItem.rWork_IDD) : null);
                request.input("xWorkCodeD", sql.VarChar(100), currentItem.xWorkCodeD || null);
                request.input("xWorkNameD", sql.VarChar(255), currentItem.xWorkNameD || null);

                // 4. Loop Otomatis Bind Parameter Size 1 - 15 (PROD 8)
                for (let i = 1; i <= 15; i++) {
                    request.input(`xSize${i}`, sql.VarChar(50), currentItem[`xSize${i}`] || null);
                }

                // 5. Loop Otomatis Bind Parameter Qty 1 - 15 (PROD 8)
                for (let i = 1; i <= 15; i++) {
                    request.input(`xTTQty${i}`, sql.Int, parseInt(currentItem[`xTTQty${i}`]) || 0);
                }

                // 6. Loop Otomatis Bind Target Output Kerja Pertama (xTO1 - xTO15)
                for (let i = 1; i <= 15; i++) {
                    request.input(`xTO${i}`, sql.Int, parseInt(currentItem[`xTO${i}`]) || 0);
                }

                // 7. Loop Otomatis Bind Target Output Kerja Kedua (xTOD1 - xTOD15)
                for (let i = 1; i <= 15; i++) {
                    request.input(`xTOD${i}`, sql.Int, parseInt(currentItem[`xTOD${i}`]) || 0);
                }

                // =========================================================================
                // CATATAN: Halaman Update TIDAK PERNAH mengirim / menyentuh kolom A1/S1.
                // Kolom A1/S1 murni domain halaman Edit2 (lihat upsertA1S1Selected).
                // =========================================================================
                // Query MERGE Berbasis Kunci Identitas + Detail Kerja + Size (TANPA qty di kunci,
                // karena qty selalu berubah tiap sinkron harian). Kalau baris identitas cocok -> UPDATE
                // qty-nya (refresh). Kalau identitas belum pernah ada -> INSERT baris baru.
                const query = `
                    MERGE [dbo].[kombinasiprod8andprod7] AS target
USING (
    SELECT
        @xNO AS xNO, @xPO AS xPO, CAST(@xDateTime AS DATETIME) AS xDateTime,
        @xFtyDate AS xFtyDate, @xBuyer AS xBuyer, @xMColor AS xMColor,
        @cTTQty AS cTTQty, @xTOL AS xTOL, @xPOMark as xPOMark, @xRegion as xRegion,
        @xType AS xType, @xKind AS xKind, @xName AS xName, @rWork_ID AS rWork_ID, @xWorkCode AS xWorkCode, @xWorkName AS xWorkName,
        @xTypeD AS xTypeD, @xKindD AS xKindD, @xNameD AS xNameD, @rWork_IDD AS rWork_IDD, @xWorkCodeD AS xWorkCodeD, @xWorkNameD AS xWorkNameD,
        @xSize1 AS xSize1, @xSize2 AS xSize2, @xSize3 AS xSize3, @xSize4 AS xSize4, @xSize5 AS xSize5, @xSize6 AS xSize6, @xSize7 AS xSize7, @xSize8 AS xSize8, @xSize9 AS xSize9, @xSize10 AS xSize10, @xSize11 AS xSize11, @xSize12 AS xSize12, @xSize13 AS xSize13, @xSize14 AS xSize14, @xSize15 AS xSize15,
        @xTTQty1 AS xTTQty1, @xTTQty2 AS xTTQty2, @xTTQty3 AS xTTQty3, @xTTQty4 AS xTTQty4, @xTTQty5 AS xTTQty5, @xTTQty6 AS xTTQty6, @xTTQty7 AS xTTQty7, @xTTQty8 AS xTTQty8, @xTTQty9 AS xTTQty9, @xTTQty10 AS xTTQty10, @xTTQty11 AS xTTQty11, @xTTQty12 AS xTTQty12, @xTTQty13 AS xTTQty13, @xTTQty14 AS xTTQty14, @xTTQty15 AS xTTQty15,
        @xTO1 AS xTO1, @xTO2 AS xTO2, @xTO3 AS xTO3, @xTO4 AS xTO4, @xTO5 AS xTO5, @xTO6 AS xTO6, @xTO7 AS xTO7, @xTO8 AS xTO8, @xTO9 AS xTO9, @xTO10 AS xTO10, @xTO11 AS xTO11, @xTO12 AS xTO12, @xTO13 AS xTO13, @xTO14 AS xTO14, @xTO15 AS xTO15,
        @xTOD1 AS xTOD1, @xTOD2 AS xTOD2, @xTOD3 AS xTOD3, @xTOD4 AS xTOD4, @xTOD5 AS xTOD5, @xTOD6 AS xTOD6, @xTOD7 AS xTOD7, @xTOD8 AS xTOD8, @xTOD9 AS xTOD9, @xTOD10 AS xTOD10, @xTOD11 AS xTOD11, @xTOD12 AS xTOD12, @xTOD13 AS xTOD13, @xTOD14 AS xTOD14, @xTOD15 AS xTOD15
) AS source
ON 
    -- 1. Identitas Utama Baris
    target.xNO = source.xNO 
    AND target.xPO = source.xPO 
    AND target.xDateTime = source.xDateTime
    AND ISNULL(target.xFtyDate, '') = ISNULL(source.xFtyDate, '')
    AND ISNULL(target.xBuyer, '') = ISNULL(source.xBuyer, '')
    AND ISNULL(target.xMColor, '') = ISNULL(source.xMColor, '')
    AND ISNULL(target.xPOMark, '') = ISNULL(source.xPOMark, '')
    AND ISNULL(target.xRegion, '') = ISNULL(source.xRegion, '')
    
    -- 2. Detail Kerja Utama
    AND ISNULL(target.xType, 0) = ISNULL(source.xType, 0)
    AND ISNULL(target.xKind, '') = ISNULL(source.xKind, '')
    AND ISNULL(target.xName, '') = ISNULL(source.xName, '')
    AND ISNULL(target.rWork_ID, 0) = ISNULL(source.rWork_ID, 0)
    AND ISNULL(target.xWorkCode, '') = ISNULL(source.xWorkCode, '')
    AND ISNULL(target.xWorkName, '') = ISNULL(source.xWorkName, '')
    
    -- 3. Detail Kerja Kedua (D)
    AND ISNULL(target.xTypeD, 0) = ISNULL(source.xTypeD, 0)
    AND ISNULL(target.xKindD, '') = ISNULL(source.xKindD, '')
    AND ISNULL(target.xNameD, '') = ISNULL(source.xNameD, '')
    AND ISNULL(target.rWork_IDD, 0) = ISNULL(source.rWork_IDD, 0)
    AND ISNULL(target.xWorkCodeD, '') = ISNULL(source.xWorkCodeD, '')
    AND ISNULL(target.xWorkNameD, '') = ISNULL(source.xWorkNameD, '')
    
    -- 4. Semua Ukuran Size (1 - 15)
    AND ISNULL(target.xSize1, '') = ISNULL(source.xSize1, '') AND ISNULL(target.xSize2, '') = ISNULL(source.xSize2, '') AND ISNULL(target.xSize3, '') = ISNULL(source.xSize3, '') AND ISNULL(target.xSize4, '') = ISNULL(source.xSize4, '') AND ISNULL(target.xSize5, '') = ISNULL(source.xSize5, '') AND ISNULL(target.xSize6, '') = ISNULL(source.xSize6, '') AND ISNULL(target.xSize7, '') = ISNULL(source.xSize7, '') AND ISNULL(target.xSize8, '') = ISNULL(source.xSize8, '') AND ISNULL(target.xSize9, '') = ISNULL(source.xSize9, '') AND ISNULL(target.xSize10, '') = ISNULL(source.xSize10, '') AND ISNULL(target.xSize11, '') = ISNULL(source.xSize11, '') AND ISNULL(target.xSize12, '') = ISNULL(source.xSize12, '') AND ISNULL(target.xSize13, '') = ISNULL(source.xSize13, '') AND ISNULL(target.xSize14, '') = ISNULL(source.xSize14, '') AND ISNULL(target.xSize15, '') = ISNULL(source.xSize15, '')

-- JIKA KUNCI UTAMA COCOK: Update semua nilai Qty yang berubah beserta inputan user
WHEN MATCHED THEN
    UPDATE SET
        -- Update Qty bawaan ERP yang dapat berubah berkala
        target.cTTQty    = source.cTTQty,
        target.xTOL      = source.xTOL,
        target.xTTQty1   = source.xTTQty1,   target.xTTQty2  = source.xTTQty2,   target.xTTQty3  = source.xTTQty3,
        target.xTTQty4   = source.xTTQty4,   target.xTTQty5  = source.xTTQty5,   target.xTTQty6  = source.xTTQty6,
        target.xTTQty7   = source.xTTQty7,   target.xTTQty8  = source.xTTQty8,   target.xTTQty9  = source.xTTQty9,
        target.xTTQty10  = source.xTTQty10,  target.xTTQty11 = source.xTTQty11,  target.xTTQty12 = source.xTTQty12,
        target.xTTQty13  = source.xTTQty13,  target.xTTQty14 = source.xTTQty14,  target.xTTQty15 = source.xTTQty15,

        target.xTO1      = source.xTO1,      target.xTO2     = source.xTO2,      target.xTO3     = source.xTO3,
        target.xTO4      = source.xTO4,      target.xTO5     = source.xTO5,      target.xTO6     = source.xTO6,
        target.xTO7      = source.xTO7,      target.xTO8     = source.xTO8,      target.xTO9     = source.xTO9,
        target.xTO10     = source.xTO10,     target.xTO11    = source.xTO11,     target.xTO12    = source.xTO12,
        target.xTO13     = source.xTO13,     target.xTO14    = source.xTO14,     target.xTO15    = source.xTO15,

        target.xTOD1     = source.xTOD1,     target.xTOD2    = source.xTOD2,     target.xTOD3    = source.xTOD3,
        target.xTOD4     = source.xTOD4,     target.xTOD5    = source.xTOD5,     target.xTOD6    = source.xTOD6,
        target.xTOD7     = source.xTOD7,     target.xTOD8    = source.xTOD8,     target.xTOD9    = source.xTOD9,
        target.xTOD10    = source.xTOD10,    target.xTOD11   = source.xTOD11,    target.xTOD12   = source.xTOD12,
        target.xTOD13    = source.xTOD13,    target.xTOD14   = source.xTOD14,    target.xTOD15   = source.xTOD15

-- JIKA DATA BELUM ADA SAMA SEKALI: Insert baris baru (A1/S1 baru dibiarkan default/0,
-- nanti diisi lewat Sinkronisasi Massal A1/S1 di halaman Edit2)
WHEN NOT MATCHED THEN
    INSERT (
        xDateTime, xNO, xPO, xFtyDate, xBuyer, xMColor, cTTQty, xTOL, xPOMark, xRegion,
        xType, xKind, xName, rWork_ID, xWorkCode, xWorkName,
        xTypeD, xKindD, xNameD, rWork_IDD, xWorkCodeD, xWorkNameD,
        xSize1, xSize2, xSize3, xSize4, xSize5, xSize6, xSize7, xSize8, xSize9, xSize10, xSize11, xSize12, xSize13, xSize14, xSize15,
        xTTQty1, xTTQty2, xTTQty3, xTTQty4, xTTQty5, xTTQty6, xTTQty7, xTTQty8, xTTQty9, xTTQty10, xTTQty11, xTTQty12, xTTQty13, xTTQty14, xTTQty15,
        xTO1, xTO2, xTO3, xTO4, xTO5, xTO6, xTO7, xTO8, xTO9, xTO10, xTO11, xTO12, xTO13, xTO14, xTO15,
        xTOD1, xTOD2, xTOD3, xTOD4, xTOD5, xTOD6, xTOD7, xTOD8, xTOD9, xTOD10, xTOD11, xTOD12, xTOD13, xTOD14, xTOD15
    )
    VALUES (
        source.xDateTime, source.xNO, source.xPO, source.xFtyDate, source.xBuyer, source.xMColor, source.cTTQty, source.xTOL, source.xPOMark, source.xRegion,
        source.xType, source.xKind, source.xName, source.rWork_ID, source.xWorkCode, source.xWorkName,
        source.xTypeD, source.xKindD, source.xNameD, source.rWork_IDD, source.xWorkCodeD, source.xWorkNameD,
        source.xSize1, source.xSize2, source.xSize3, source.xSize4, source.xSize5, source.xSize6, source.xSize7, source.xSize8, source.xSize9, source.xSize10, source.xSize11, source.xSize12, source.xSize13, source.xSize14, source.xSize15,
        source.xTTQty1, source.xTTQty2, source.xTTQty3, source.xTTQty4, source.xTTQty5, source.xTTQty6, source.xTTQty7, source.xTTQty8, source.xTTQty9, source.xTTQty10, source.xTTQty11, source.xTTQty12, source.xTTQty13, source.xTTQty14, source.xTTQty15,
        source.xTO1, source.xTO2, source.xTO3, source.xTO4, source.xTO5, source.xTO6, source.xTO7, source.xTO8, source.xTO9, source.xTO10, source.xTO11, source.xTO12, source.xTO13, source.xTO14, source.xTO15,
        source.xTOD1, source.xTOD2, source.xTOD3, source.xTOD4, source.xTOD5, source.xTOD6, source.xTOD7, source.xTOD8, source.xTOD9, source.xTOD10, source.xTOD11, source.xTOD12, source.xTOD13, source.xTOD14, source.xTOD15
    );
                `;

                await request.query(query);
                successCount++;
            })(item, dateStringOnly);
        }
        res.json({ success: true, message: `Berhasil memproses ${successCount} baris data ERP (Prod 8 & Prod 7) ke tabel.` });
    } catch (err) {
        console.error("Error Upsert ERP:", err.message);
        res.status(500).json({ success: false, message: "Gagal menyimpan data kombinasi ERP: " + err.message });
    }
};


const upsertA1S1Selected = async (req, res) => {
    const { items } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ success: false, message: "Tidak ada data pilihan yang dikirim dari Vue.js." });
    }

    try {
        const pool = await poolPromise;
        let successCount = 0;
        let notFoundCount = 0;

        for (const item of items) {
            if (!item.xPO || !item.xMColor) {
                continue;
            }

            const dateObj = item.xDateTime ? new Date(item.xDateTime) : new Date();
            const year = dateObj.getFullYear();
            const month = String(dateObj.getMonth() + 1).padStart(2, '0');
            const day = String(dateObj.getDate()).padStart(2, '0');
            const dateStringOnly = `${year}-${month}-${day}`;

            const rowsAffected = await (async (currentItem, currentTargetDate) => {
                const request = pool.request();

                // Identitas baris (dipakai untuk cari baris yang mau diupdate, BUKAN untuk insert)
                request.input("xPO", sql.VarChar(100), currentItem.xPO);
                request.input("xMColor", sql.VarChar(100), currentItem.xMColor);
                request.input("xDateTime", sql.VarChar(20), currentTargetDate);
                request.input("xNO", sql.Int, parseInt(currentItem.xNO) || 0);
                request.input("xFtyDate", sql.Date, currentItem.xFtyDate || null);
                request.input("xBuyer", sql.VarChar(100), currentItem.xBuyer || null);
                request.input("xRegion", sql.NVarChar(100), currentItem.xRegion ? String(currentItem.xRegion).slice(0, 100) : null);

                // Kolom A1/S1 yang mau ditulis
                request.input("a1workname", sql.VarChar(255), currentItem.a1workname || null);
                request.input("S1workname", sql.VarChar(255), currentItem.S1workname || 'SHORT');
                request.input("A1TOT", sql.Int, parseInt(currentItem.A1TOT) || 0);
                request.input("S1TOT", sql.Int, parseInt(currentItem.S1TOT) || 0);
                for (let i = 1; i <= 15; i++) {
                    request.input(`A1TO${i}`, sql.Int, parseInt(currentItem[`A1TO${i}`]) || 0);
                }
                for (let i = 1; i <= 15; i++) {
                    request.input(`S1TO${i}`, sql.Int, parseInt(currentItem[`S1TO${i}`]) || 0);
                }

                const query = `
                    UPDATE [dbo].[kombinasiprod8andprod7]
                    SET
                        a1workname = @a1workname,
                        A1TOT      = @A1TOT,
                        A1TO1 = @A1TO1, A1TO2 = @A1TO2, A1TO3 = @A1TO3, A1TO4 = @A1TO4, A1TO5 = @A1TO5,
                        A1TO6 = @A1TO6, A1TO7 = @A1TO7, A1TO8 = @A1TO8, A1TO9 = @A1TO9, A1TO10 = @A1TO10,
                        A1TO11 = @A1TO11, A1TO12 = @A1TO12, A1TO13 = @A1TO13, A1TO14 = @A1TO14, A1TO15 = @A1TO15,
                        S1workname = @S1workname,
                        S1TOT      = @S1TOT,
                        S1TO1 = @S1TO1, S1TO2 = @S1TO2, S1TO3 = @S1TO3, S1TO4 = @S1TO4, S1TO5 = @S1TO5,
                        S1TO6 = @S1TO6, S1TO7 = @S1TO7, S1TO8 = @S1TO8, S1TO9 = @S1TO9, S1TO10 = @S1TO10,
                        S1TO11 = @S1TO11, S1TO12 = @S1TO12, S1TO13 = @S1TO13, S1TO14 = @S1TO14, S1TO15 = @S1TO15
                    WHERE
                        xPO = @xPO
                        AND xNO = @xNO
                        AND CAST(xDateTime AS DATE) = CAST(@xDateTime AS DATE)
                        AND ISNULL(xFtyDate, '') = ISNULL(@xFtyDate, '')
                        AND ISNULL(xBuyer, '') = ISNULL(@xBuyer, '')
                        AND ISNULL(xMColor, '') = ISNULL(@xMColor, '')
                        AND ISNULL(xRegion, '') = ISNULL(@xRegion, '');
                `;

                const result = await request.query(query);
                return result.rowsAffected[0] || 0;
            })(item, dateStringOnly);

            if (rowsAffected > 0) {
                successCount++;
            } else {
                notFoundCount++;
            }
        }

        res.json({
            success: true,
            message: `Berhasil memperbarui A1/S1 pada ${successCount} baris.` + (notFoundCount > 0 ? ` ${notFoundCount} baris dilewati karena belum ada data ERP tersimpan di tanggal ini.` : ''),
            successCount,
            notFoundCount
        });
    } catch (err) {
        console.error("Error Upsert A1/S1:", err.message);
        res.status(500).json({ success: false, message: "Gagal menyimpan data A1/S1: " + err.message });
    }
};

/*************************************************************************
 * REVISI BACKEND CONTROLLER: Menghapus baris berdasarkan relasi PO Prefix
 *************************************************************************/
const deleteKombinasiByRange = async (req, res) => {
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
                cleanDateTime = `${y}-${m}-${d}`; // Menghasilkan format YYYY-MM-DD (10 karakter)
            }
        }

        // =========================================================================
        // 2. BIND PARAMETER (Persis sama dengan skema Upsert Anda)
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
        request.input("xRegion", sql.NVarChar(100), currentItem.xRegion ? String(currentItem.xRegion).slice(0, 100) : null);

        // Bind Parameter Pekerjaan Pertama (Tanpa Akhiran D)
        request.input("xType", sql.Int, currentItem.xType || null);
        request.input("xKind", sql.VarChar(100), currentItem.xKind || null);
        request.input("xName", sql.VarChar(255), currentItem.xName || null);
        request.input("rWork_ID", sql.Int, currentItem.rWork_ID ? parseInt(currentItem.rWork_ID) : null);
        request.input("xWorkCode", sql.VarChar(100), currentItem.xWorkCode || null);
        request.input("xWorkName", sql.VarChar(255), currentItem.xWorkName || null);

        // Bind Parameter Pekerjaan Kedua (Berakhiran D)
        request.input("xTypeD", sql.Int, currentItem.xTypeD || null);
        request.input("xKindD", sql.VarChar(100), currentItem.xKindD || null);
        request.input("xNameD", sql.VarChar(255), currentItem.xNameD || null);
        request.input("rWork_IDD", sql.Int, currentItem.rWork_IDD ? parseInt(currentItem.rWork_IDD) : null);
        request.input("xWorkCodeD", sql.VarChar(100), currentItem.xWorkCodeD || null);
        request.input("xWorkNameD", sql.VarChar(255), currentItem.xWorkNameD || null);

        // Loop Otomatis Bind Parameter Size 1 - 15
        for (let i = 1; i <= 15; i++) {
            request.input(`xSize${i}`, sql.VarChar(50), currentItem[`xSize${i}`] || null);
        }

        // Loop Otomatis Bind Parameter Qty 1 - 15
        for (let i = 1; i <= 15; i++) {
            request.input(`xTTQty${i}`, sql.Int, parseInt(currentItem[`xTTQty${i}`]) || 0);
        }

        // Loop Otomatis Bind Target Output Kerja Pertama (xTO1 - xTO15)
        for (let i = 1; i <= 15; i++) {
            request.input(`xTO${i}`, sql.Int, parseInt(currentItem[`xTO${i}`]) || 0);
        }

        // Loop Otomatis Bind Target Output Kerja Kedua (xTOD1 - xTOD15)
        for (let i = 1; i <= 15; i++) {
            request.input(`xTOD${i}`, sql.Int, parseInt(currentItem[`xTOD${i}`]) || 0);
        }

        // Bind Parameter Inputan Manual User (a1workname, A1TO1-15, A1TOT, S1workname, S1TO1-15, S1TOT)
        request.input("a1workname", sql.VarChar(255), currentItem.a1workname || null);
        request.input("S1workname", sql.VarChar(255), currentItem.S1workname || null);
        request.input("A1TOT", sql.Int, parseInt(currentItem.A1TOT) || 0);
        request.input("S1TOT", sql.Int, parseInt(currentItem.S1TOT) || 0);

        for (let i = 1; i <= 15; i++) {
            request.input(`A1TO${i}`, sql.Int, parseInt(currentItem[`A1TO${i}`]) || 0);
        }
        for (let i = 1; i <= 15; i++) {
            request.input(`S1TO${i}`, sql.Int, parseInt(currentItem[`S1TO${i}`]) || 0);
        }

        // =========================================================================
        // 3. DYNAMIC QUERY WHERE DENGAN PROTEKSI ISNULL (Super Ketat)
        // =========================================================================
        let whereClauses = [
            "CAST(xDateTime AS DATE) = CAST(@xDateTime AS DATE)",
            "[xPO] = @xPO",
            "[xNO] = @xNO",
            "[xMColor] = @xMColor",
            "ISNULL([xFtyDate], '') = ISNULL(@xFtyDate, '')",
            "ISNULL([xBuyer], '') = ISNULL(@xBuyer, '')",
            "ISNULL([cTTQty], 0) = ISNULL(@cTTQty, 0)",
            "ISNULL([xTOL], 0) = ISNULL(@xTOL, 0)",
            "ISNULL([xPOMark], '') = ISNULL(@xPOMark, '')",
            "ISNULL([xRegion], '') = ISNULL(@xRegion, '')",
           
            "ISNULL([xType], 0) = ISNULL(@xType, 0)",
            "ISNULL([xKind], '') = ISNULL(@xKind, '')",
            "ISNULL([xName], '') = ISNULL(@xName, '')",
            "ISNULL([rWork_ID], 0) = ISNULL(@rWork_ID, 0)",
            "ISNULL([xWorkCode], '') = ISNULL(@xWorkCode, '')",
            "ISNULL([xWorkName], '') = ISNULL(@xWorkName, '')",
            
            "ISNULL([xTypeD], 0) = ISNULL(@xTypeD, 0)",
            "ISNULL([xKindD], '') = ISNULL(@xKindD, '')",
            "ISNULL([xNameD], '') = ISNULL(@xNameD, '')",
            "ISNULL([rWork_IDD], 0) = ISNULL(@rWork_IDD, 0)",
            "ISNULL([xWorkCodeD], '') = ISNULL(@xWorkCodeD, '')",
            "ISNULL([xWorkNameD], '') = ISNULL(@xWorkNameD, '')",

            "ISNULL([a1workname], '') = ISNULL(@a1workname, '')",
            "ISNULL([S1workname], '') = ISNULL(@S1workname, '')",
            "ISNULL([A1TOT], 0) = ISNULL(@A1TOT, 0)",
            "ISNULL([S1TOT], 0) = ISNULL(@S1TOT, 0)"
        ];

        // Loop push clause untuk Size, Qty, TO, TOD, A1TO, S1TO (1-15)
        for (let i = 1; i <= 15; i++) {
            whereClauses.push(`ISNULL([xSize${i}], '') = ISNULL(@xSize${i}, '')`);
            whereClauses.push(`ISNULL([xTTQty${i}], 0) = ISNULL(@xTTQty${i}, 0)`);
            whereClauses.push(`ISNULL([xTO${i}], 0) = ISNULL(@xTO${i}, 0)`);
            whereClauses.push(`ISNULL([xTOD${i}], 0) = ISNULL(@xTOD${i}, 0)`);
            whereClauses.push(`ISNULL([A1TO${i}], 0) = ISNULL(@A1TO${i}, 0)`);
            whereClauses.push(`ISNULL([S1TO${i}], 0) = ISNULL(@S1TO${i}, 0)`);
        }

        const query = `
            DELETE FROM [dbo].[kombinasiprod8andprod7]
            WHERE ${whereClauses.join(" AND \n              ")};
        `;

        console.log(`[DELETE EXECUTE] Menghapus data spesifik -> PO: ${currentItem.xPO}, Warna: ${currentItem.xMColor}`);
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
            message: `Berhasil menghapus data kombinasi yang dipilih secara spesifik.`,
            rowsAffected: rowsDeleted
        });
    } catch (err) {
        console.error("Error Delete Kombinasi Row:", err.message);
        res.status(500).json({ success: false, message: "Gagal menghapus data: " + err.message });
    }
};

module.exports = {
     upsertKombinasiErp, upsertA1S1Selected, deleteKombinasiByRange,
     getCombinedKombinasiData, getPrefixAndMarkData, getCombinedKombinasiDataupdate,
     getPrefixAndMarkDataupdate, getLastA1S1Data
};