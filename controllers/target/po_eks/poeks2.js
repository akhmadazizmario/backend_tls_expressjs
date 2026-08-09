const { poolPromise, sql } = require("../../../config/mssql");

const getProd8Data = async (req, res) => {
    // Jika tidak diisi di URL, maka akan menggunakan nilai default yang Anda berikan
    const { pBeginDate, pEndDate, pDeptName, pPO, pIsMaster, pIsDiff } = req.query;

    try {
        const pool = await poolPromise;
        const request = pool.request();

        const todayStr = new Date().toISOString().split('T')[0];
        
        request.input("pBeginDate", sql.DateTime, pBeginDate || todayStr);
        request.input("pEndDate", sql.DateTime, pEndDate || todayStr);
        
        // Aturan SP: Jika dept kosong/null, set ke 'Linking Dept'
        const finalDept = (pDeptName && pDeptName.trim() !== '') ? pDeptName : 'Linking Dept';
        request.input("pDeptName", sql.VarChar(80), finalDept);
        
        request.input("pPO", sql.VarChar(48), pPO || null); 
        request.input("pIsMaster", sql.Int, pIsMaster !== undefined ? parseInt(pIsMaster) : 0);
        request.input("pIsDiff", sql.Int, pIsDiff !== undefined ? parseInt(pIsDiff) : -1);

        console.log(`[EXEC] Running ltx_Sp_PROD_008 dengan PO: ${pPO || 'Semua PO'}, Dept: ${finalDept}`);

        // 2. Eksekusi Stored Procedure
        const result = await request.execute("ltx_Sp_PROD_008");
        
        // 3. Mapping data untuk hanya mengambil kolom-kolom yang Anda inginkan saja
        const filteredData = result.recordset.map(row => ({
            xNO: row.xNO,
            xPO: row.xPO,
            xFtyDate: row.xFtyDate,
            xBuyer: row.xBuyer,
            xMColor: row.xMColor,
            rMColor: row.rMColor,
            
            // Kolom Size (1 - 15)
            xSize1: row.xSize1,
            xSize2: row.xSize2,
            xSize3: row.xSize3,
            xSize4: row.xSize4,
            xSize5: row.xSize5,
            xSize6: row.xSize6,
            xSize7: row.xSize7,
            xSize8: row.xSize8,
            xSize9: row.xSize9,
            xSize10: row.xSize10,
            xSize11: row.xSize11, // Duplikasi otomatis ter-handle satu kali di objek JavaScript
            xSize12: row.xSize12,
            xSize13: row.xSize13,
            xSize14: row.xSize14,
            xSize15: row.xSize15,
            // Kolom Qty (1 - 15)
            xTTQty1: row.xTTQty1,
            xTTQty2: row.xTTQty2,
            xTTQty3: row.xTTQty3,
            xTTQty4: row.xTTQty4,
            xTTQty5: row.xTTQty5,
            xTTQty6: row.xTTQty6,
            xTTQty7: row.xTTQty7,
            xTTQty8: row.xTTQty8,
            xTTQty9: row.xTTQty9,
            xTTQty10: row.xTTQty10,
            xTTQty11: row.xTTQty11,
            xTTQty12: row.xTTQty12,
            xTTQty13: row.xTTQty13,
            xTTQty14: row.xTTQty14,
            xTTQty15: row.xTTQty15,
            
            cTTQty: row.cTTQty
        }));

        // 4. Kirim respon sukses ke frontend
        res.json({
            success: true,
            count: filteredData.length,
            data: filteredData
        });

    } catch (err) {
        console.error("Error call SP PROD 008:", err.message);
        res.status(500).json({ 
            success: false, 
            message: "Gagal memuat data PROD 8: " + err.message 
        });
    }
};

const getProd7Data = async (req, res) => {
    const { 
        pBeginDate, 
        pEndDate, 
        pPO, 
        pIsPO 
    } = req.query;

    try {
        const pool = await poolPromise;
        const request = pool.request();
        const todayStr = new Date().toISOString().split('T')[0];

        request.input("pBeginDate", sql.DateTime, pBeginDate || todayStr);
        request.input("pEndDate", sql.DateTime, pEndDate || todayStr);
        request.input("pPO", sql.VarChar(48), pPO || null);
        request.input("pIsPO", sql.Int, pIsPO !== undefined ? parseInt(pIsPO) : 0);

        console.log(`[EXEC] Running ltx_Sp_PROD_007 dengan PO: ${pPO || 'Semua PO'}`);

        const result = await request.execute("ltx_Sp_PROD_007");

        // --- PERBAIKAN LOGIKA FILTER ---
        const filteredData = result.recordset
            .filter(row => {
                const typeStr = String(row.xType).trim();
                const workIdNum = parseInt(row.rWork_ID);

                // Mengecek apakah xType berisi 631 atau 632
                const isAllowedType = (typeStr === '631' || typeStr === '632');
                
                // Mengecek apakah rWork_ID berisi 33136 atau 30057
                const isAllowedWorkId = (workIdNum === 33136 || workIdNum === 30057);

                // Tampilkan baris data JIKA memenuhi syarat Type ATAU syarat WorkID
                // Jadi, semua data dari ke-4 kondisi ini akan lolos dan ditampilkan semua
                return isAllowedType || isAllowedWorkId;
            })
            .map(row => ({
                xPO: row.xPO,
                xType: row.xType,
                xKind: row.xKind,
                xName: row.xName,
                rWork_ID: row.rWork_ID,
                xWorkCode: row.xWorkCode,
                xWorkName: row.xWorkName,
                // Kolom TO / Target Output (1 - 15)
                xTO1: row.xTO1,
                xTO2: row.xTO2,
                xTO3: row.xTO3,
                xTO4: row.xTO4,
                xTO5: row.xTO5,
                xTO6: row.xTO6,
                xTO7: row.xTO7,
                xTO8: row.xTO8,
                xTO9: row.xTO9,
                xTO10: row.xTO10,
                xTO11: row.xTO11,
                xTO12: row.xTO12,
                xTO13: row.xTO13,
                xTO14: row.xTO14,
                xTO15: row.xTO15
            }));

        res.json({
            success: true,
            count: filteredData.length,
            data: filteredData
        });

    } catch (err) {
        console.error("Error call SP PROD 007:", err.message);
        res.status(500).json({
            success: false,
            message: "Gagal memuat data PROD 7 dengan filter gabungan: " + err.message
        });
    }
};
 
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

// const getCombinedKombinasiData = async (req, res) => {
//     const { pBeginDate, pEndDate, pPO, pIsMaster, pIsDiff, pIsPO } = req.query;

//     if (!pPO) {
//         return res.status(400).json({ success: false, message: "Parameter pPO (Nomor PO) wajib diisi." });
//     }

//     try {
//         const pool = await poolPromise;
//         const todayStr = new Date().toISOString().split('T')[0];
//         const beginDateValue = pBeginDate || todayStr;
//         const endDateValue = pEndDate || todayStr;

//         // =======================================================
//         // 1. EKSEKUSI SP PROD 008 (Base Row Data Warna & Size)
//         // =======================================================
//         const request8 = pool.request();
//         request8.input("pBeginDate", sql.DateTime, beginDateValue);
//         request8.input("pEndDate", sql.DateTime, endDateValue);
//         request8.input("pDeptName", sql.VarChar(80), 'TLS Transfer'); 
//         request8.input("pPO", sql.VarChar(48), pPO); 
//         request8.input("pIsMaster", sql.Int, pIsMaster !== undefined ? parseInt(pIsMaster) : 0);
//         request8.input("pIsDiff", sql.Int, pIsDiff !== undefined ? parseInt(pIsDiff) : -1);

//         console.log(`[EXEC] Running ltx_Sp_PROD_008 | PO: ${pPO} | Dept: TLS Transfer`);
//         const result8 = await request8.execute("ltx_Sp_PROD_008");
//         const prod8Rows = result8.recordset || [];

//         // =======================================================
//         // 2. EKSEKUSI SP PROD 007 (Data Target Output Kerja)
//         // =======================================================
//         const request7 = pool.request();
//         request7.input("pBeginDate", sql.DateTime, beginDateValue);
//         request7.input("pEndDate", sql.DateTime, endDateValue);
//         request7.input("pPO", sql.VarChar(48), pPO);
//         request7.input("pIsPO", sql.Int, pIsPO !== undefined ? parseInt(pIsPO) : 0);

//         console.log(`[EXEC] Running ltx_Sp_PROD_007 | PO: ${pPO}`);
//         const result7 = await request7.execute("ltx_Sp_PROD_007");
        
//         const prod7Rows = (result7.recordset || []).filter(row => {
//             const typeStr = String(row.xType).trim();
//             const workIdNum = parseInt(row.rWork_ID);
//             return (typeStr === '631' || typeStr === '632' || workIdNum === 33136 || workIdNum === 30057);
//         });

//         // =======================================================
//         // 3. PROSES COLLABORATION / CROSS-JOIN DI BACKEND
//         // =======================================================
//         const combinedData = prod8Rows.map(p8 => {
//             const currentPO = String(p8.xPO).trim();
//             // Ambil ID warna dari PROD 8 (pastikan nama propertinya sesuai, di sini menggunakan p8.rMColor_ID)
//             const currentColorId = p8.rMColor_ID ? String(p8.rMColor_ID).trim() : null;

//             // Cari pekerjaan pertama (631 / 33136) dengan filter PO DAN Warna
//             const kerjaUtama = prod7Rows.find(p7 => 
//                 String(p7.xPO).trim() === currentPO && 
//                 (currentColorId && p7.rMColor_ID ? String(p7.rMColor_ID).trim() : String(p7.rMColor)) === currentColorId && // <-- Kunci perbaikan warna
//                 (String(p7.xType).trim() === '631' || parseInt(p7.rWork_ID) === 33136)
//             );

//             // Cari pekerjaan kedua (632 / 30057) dengan filter PO DAN Warna
//             const kerjaKedua = prod7Rows.find(p7 => 
//                 String(p7.xPO).trim() === currentPO && 
//                 (currentColorId && p7.rMColor_ID ? String(p7.rMColor_ID).trim() : String(p7.rMColor)) === currentColorId && // <-- Kunci perbaikan warna
//                 (String(p7.xType).trim() === '632' || parseInt(p7.rWork_ID) === 30057)
//             );

//             // Bentuk objek datar struktural lengkap
//             const rowOutput = {
//                 xNO: p8.xNO,
//                 xPO: p8.xPO,
//                 xFtyDate: p8.xFtyDate,
//                 xBuyer: p8.xBuyer,
//                 xMColor: p8.xMColor,
//                 rMColor: p8.rMColor,
//                 rMColor_ID: p8.rMColor_ID, // Ditambahkan agar data ID warna ikut terlempar ke frontend
//                 cTTQty: p8.cTTQty,
//                 xTOL: p8.xTOL,
//                 xPOMark: p8.xPOMark,
//                 xRegion: p8.xRegion,

//                 // Kerjaan Pertama
//                 xType: kerjaUtama ? kerjaUtama.xType : null,
//                 xKind: kerjaUtama ? kerjaUtama.xKind : null,
//                 xName: kerjaUtama ? kerjaUtama.xName : null,
//                 rWork_ID: kerjaUtama ? kerjaUtama.rWork_ID : null,
//                 xWorkCode: kerjaUtama ? kerjaUtama.xWorkCode : null,
//                 xWorkName: kerjaUtama ? kerjaUtama.xWorkName : null,

//                 // Kerjaan Kedua (D)
//                 xTypeD: kerjaKedua ? kerjaKedua.xType : null,
//                 xKindD: kerjaKedua ? kerjaKedua.xKind : null,
//                 xNameD: kerjaKedua ? kerjaKedua.xName : null,
//                 rWork_IDD: kerjaKedua ? kerjaKedua.rWork_ID : null,
//                 xWorkCodeD: kerjaKedua ? kerjaKedua.xWorkCode : null,
//                 xWorkNameD: kerjaKedua ? kerjaKedua.xWorkName : null
//             };

//             // Inject otomatis xSize1 - xSize15 & xTTQty1 - xTTQty15 dari PROD 8
//             for (let i = 1; i <= 15; i++) {
//                 rowOutput[`xSize${i}`] = p8[`xSize${i}`] || null;
//                 rowOutput[`xTTQty${i}`] = p8[`xTTQty${i}`] || 0;
//             }

//             // Inject otomatis xTO1 - xTO15 (Kerjaan Pertama)
//             for (let i = 1; i <= 15; i++) {
//                 rowOutput[`xTO${i}`] = kerjaUtama ? (kerjaUtama[`xTO${i}`] || 0) : 0;
//             }

//             // Inject otomatis xTOD1 - xTOD15 (Kerjaan Kedua)
//             for (let i = 1; i <= 15; i++) {
//                 rowOutput[`xTOD${i}`] = kerjaKedua ? (kerjaKedua[`xTO${i}`] || 0) : 0;
//             }

//             return rowOutput;
//         });

//         res.json({
//             success: true,
//             count: combinedData.length,
//             data: combinedData
//         });

//     } catch (err) {
//         console.error("Error Colab Data SP Backend:", err.message);
//         res.status(500).json({ success: false, message: "Gagal menyatukan data SP di backend: " + err.message });
//     }
// };

const getCombinedKombinasiData = async (req, res) => {
    const { pBeginDate, pEndDate, pPO, pIsMaster, pIsDiff, pIsPO } = req.query;

    if (!pPO) {
        return res.status(400).json({ success: false, message: "Parameter pPO (Nomor PO) wajib diisi." });
    }

    try {
        const pool = await poolPromise;
        const todayStr = new Date().toISOString().split('T')[0];
        
        // PENTING: SINKRONISASI FORMAT TANGGAL
        // Jika format dari frontend berupa MM/DD/YYYY, ubah ke YYYY-MM-DD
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
        // 1. EKSEKUSI SP PROD 008 (Base Row Data Warna & Size ERP)
        // =======================================================
        const request8 = pool.request();
        request8.input("pBeginDate", sql.DateTime, beginDateValue);
        request8.input("pEndDate", sql.DateTime, endDateValue);
        request8.input("pDeptName", sql.VarChar(80), 'TLS Transfer'); 
        request8.input("pPO", sql.VarChar(48), pPO); 
        request8.input("pIsMaster", sql.Int, pIsMaster !== undefined ? parseInt(pIsMaster) : 0);
        request8.input("pIsDiff", sql.Int, pIsDiff !== undefined ? parseInt(pIsDiff) : -1);

        console.log(`[EXEC] Running ltx_Sp_PROD_008 | PO: ${pPO} | Dept: TLS Transfer`);
        const result8 = await request8.execute("ltx_Sp_PROD_008");
        const prod8Rows = result8.recordset || [];

        // =======================================================
        // 2. EKSEKUSI SP PROD 007 (Data Target Output Kerja ERP)
        // =======================================================
        const request7 = pool.request();
        request7.input("pBeginDate", sql.DateTime, beginDateValue);
        request7.input("pEndDate", sql.DateTime, endDateValue);
        request7.input("pPO", sql.VarChar(48), pPO);
        request7.input("pIsPO", sql.Int, pIsPO !== undefined ? parseInt(pIsPO) : 0);

        console.log(`[EXEC] Running ltx_Sp_PROD_007 | PO: ${pPO}`);
        const result7 = await request7.execute("ltx_Sp_PROD_007");
        
        const prod7Rows = (result7.recordset || []).filter(row => {
            const typeStr = String(row.xType).trim();
            const workIdNum = parseInt(row.rWork_ID);
            return (typeStr === '631' || typeStr === '632' || workIdNum === 33136 || workIdNum === 30057);
        });

        // =======================================================
        // 3. AMBIL DATA YANG SUDAH PERNAH TERSIMPAN DI TABEL LOKAL
        // =======================================================
        const requestLocal = pool.request();
        requestLocal.input("pPO", sql.VarChar(100), pPO);
        requestLocal.input("pBeginDate", sql.VarChar(20), beginDateValue);
        requestLocal.input("pEndDate", sql.VarChar(20), endDateValue);

        console.log(`[SELECT] Ambil data lokal untuk PO: ${pPO} | Range: ${beginDateValue} - ${endDateValue}`);
        const localQueryResult = await requestLocal.query(`
            SELECT * FROM [dbo].[kombinasiprod8andprod7] 
            WHERE xPO = @pPO 
              AND CONVERT(DATE, xDateTime) BETWEEN CONVERT(DATE, @pBeginDate) AND CONVERT(DATE, @pEndDate)
        `);
        const localRows = localQueryResult.recordset || [];

        // Helper untuk menyamakan perbandingan NULL / Kosong (seperti ISNULL di SQL)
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
        // 4. PROSES GABUNG & COCOKKAN (LIVE ERP + TABEL LOKAL)
        // =======================================================
        const combinedData = prod8Rows.map(p8 => {
            const currentPO = String(p8.xPO).trim();
            const currentColorId = p8.rMColor_ID ? String(p8.rMColor_ID).trim() : null;

            // A. Cari Detail Kerja Pertama (631 / 33136) dari ERP
            const kerjaUtama = prod7Rows.find(p7 => 
                String(p7.xPO).trim() === currentPO && 
                (currentColorId && p7.rMColor_ID ? String(p7.rMColor_ID).trim() : String(p7.rMColor)) === currentColorId && 
                (String(p7.xType).trim() === '631' || parseInt(p7.rWork_ID) === 33136)
            );

            // B. Cari Detail Kerja Kedua (632 / 30057) dari ERP
            const kerjaKedua = prod7Rows.find(p7 => 
                String(p7.xPO).trim() === currentPO && 
                (currentColorId && p7.rMColor_ID ? String(p7.rMColor_ID).trim() : String(p7.rMColor)) === currentColorId && 
                (String(p7.xType).trim() === '632' || parseInt(p7.rWork_ID) === 30057)
            );

            // C. COCOKKAN KE DATA LOKAL MENGGUNAKAN COMPOSITE KEY SECARA PRESISI (Sama seperti logic MERGE target = source)
            const dataSavesLokal = localRows.find(loc => {
                return (
                    checkEqual(loc.xNO, p8.xNO, 'number') &&
                    checkEqual(loc.xPO, p8.xPO) &&
                    checkEqual(loc.xDateTime, beginDateValue, 'date') && // atau p8.xDateTime jika dinamis
                    checkEqual(loc.xFtyDate, p8.xFtyDate, 'date') &&
                    checkEqual(loc.xBuyer, p8.xBuyer) &&
                    checkEqual(loc.xMColor, p8.xMColor) &&
                    checkEqual(loc.cTTQty, p8.cTTQty, 'number') &&
                    checkEqual(loc.xTOL, p8.xTOL, 'number') &&
                    checkEqual(loc.xPOMark, p8.xPOMark) &&
                    checkEqual(loc.xRegion, p8.xRegion) &&
                    
                    // Detail Kerja Utama (Dari kerjaUtama ERP)
                    checkEqual(loc.xType, kerjaUtama ? kerjaUtama.xType : '') &&
                    checkEqual(loc.xKind, kerjaUtama ? kerjaUtama.xKind : '') &&
                    checkEqual(loc.xName, kerjaUtama ? kerjaUtama.xName : '') &&
                    checkEqual(loc.rWork_ID, kerjaUtama ? kerjaUtama.rWork_ID : 0, 'number') &&
                    checkEqual(loc.xWorkCode, kerjaUtama ? kerjaUtama.xWorkCode : '') &&
                    checkEqual(loc.xWorkName, kerjaUtama ? kerjaUtama.xWorkName : '') &&

                    // Detail Kerja Kedua (Dari kerjaKedua ERP)
                    checkEqual(loc.xTypeD, kerjaKedua ? kerjaKedua.xType : '') &&
                    checkEqual(loc.xKindD, kerjaKedua ? kerjaKedua.xKind : '') &&
                    checkEqual(loc.xNameD, kerjaKedua ? kerjaKedua.xName : '') &&
                    checkEqual(loc.rWork_IDD, kerjaKedua ? kerjaKedua.rWork_ID : 0, 'number') &&
                    checkEqual(loc.xWorkCodeD, kerjaKedua ? kerjaKedua.xWorkCode : '') &&
                    checkEqual(loc.xWorkNameD, kerjaKedua ? kerjaKedua.xWorkName : '')
                );
            });

            // D. Bentuk Objek Struktur Dasar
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

                // Data Kerja Pertama (ERP)
                xType: kerjaUtama ? kerjaUtama.xType : null,
                xKind: kerjaUtama ? kerjaUtama.xKind : null,
                xName: kerjaUtama ? kerjaUtama.xName : null,
                rWork_ID: kerjaUtama ? kerjaUtama.rWork_ID : null,
                xWorkCode: kerjaUtama ? kerjaUtama.xWorkCode : null,
                xWorkName: kerjaUtama ? kerjaUtama.xWorkName : null,

                // Data Kerja Kedua (ERP)
                xTypeD: kerjaKedua ? kerjaKedua.xType : null,
                xKindD: kerjaKedua ? kerjaKedua.xKind : null,
                xNameD: kerjaKedua ? kerjaKedua.xName : null,
                rWork_IDD: kerjaKedua ? kerjaKedua.rWork_ID : null,
                xWorkCodeD: kerjaKedua ? kerjaKedua.xWorkCode : null,
                xWorkNameD: kerjaKedua ? kerjaKedua.xWorkName : null,

                // KUNCI UTAMA: Jika ada data lokal, ambil dari lokal. Jika tidak, set default kosong/0.
                a1workname: dataSavesLokal ? dataSavesLokal.a1workname : '',
                A1TOT: dataSavesLokal ? (parseInt(dataSavesLokal.A1TOT) || 0) : 0
            };

            // Inject otomatis xSize1 - xSize15 & xTTQty1 - xTTQty15 dari PROD 8
            for (let i = 1; i <= 15; i++) {
                rowOutput[`xSize${i}`] = p8[`xSize${i}`] || null;
                rowOutput[`xTTQty${i}`] = p8[`xTTQty${i}`] || 0;
            }

            // Inject otomatis xTO1 - xTO15 (Kerjaan Pertama ERP)
            for (let i = 1; i <= 15; i++) {
                rowOutput[`xTO${i}`] = kerjaUtama ? (kerjaUtama[`xTO${i}`] || 0) : 0;
            }

            // Inject otomatis xTOD1 - xTOD15 (Kerjaan Kedua ERP)
            for (let i = 1; i <= 15; i++) {
                rowOutput[`xTOD${i}`] = kerjaKedua ? (kerjaKedua[`xTO${i}`] || 0) : 0;
            }

            // Inject otomatis data INPUT MANUAL A1TO1 - A1TO15 dari data lokal (jika ada)
            for (let i = 1; i <= 15; i++) {
                rowOutput[`A1TO${i}`] = dataSavesLokal ? (parseInt(dataSavesLokal[`A1TO${i}`]) || 0) : 0;
            }

            return rowOutput;
        });

        res.json({
            success: true,
            count: combinedData.length,
            data: combinedData
        });

    } catch (err) {
        console.error("Error Colab Data SP Backend:", err.message);
        res.status(500).json({ success: false, message: "Gagal menyatukan data SP di backend: " + err.message });
    }
};

// =======================================================
const getCombinedKombinasiDataupdate = async (req, res) => {
    const { pDate, pPO } = req.query;
 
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
            if (dateStr.includes('/')) {
                const [m, d, y] = dateStr.split('/');
                return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
            }
            return dateStr.split('T')[0];
        };
 
        const dateValue = formatDateSafe(pDate);
 
        // =======================================================
        // AMBIL DATA DARI TABEL LOKAL [dbo].[kombinasiprod8andprod7]
        // untuk PO ini, HANYA untuk 1 tanggal (bukan semua riwayat).
        // =======================================================
        const requestLocal = pool.request();
        requestLocal.input("pPO", sql.VarChar(100), pPO);
        requestLocal.input("pDate", sql.VarChar(20), dateValue);
 
        console.log(`[UPDATE MODE] Ambil data kombinasi untuk PO: ${pPO} | Tanggal: ${dateValue}`);
 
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
            ORDER BY xMColor, xNO
        `);
 
        const localRows = localQueryResult.recordset || [];
 
        // Mapping data agar properti dinamis (1-15) terisi dengan aman ke objek JSON
        const formattedData = localRows.map(row => {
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
 
                // Data Kerja Inputan Manual A1 (auto fill-down by warna di frontend)
                a1workname: row.a1workname || '',
                A1TOT: parseInt(row.A1TOT) || 0,
 
                // Data Kerja Inputan Manual SHORT / S1 (samakan lowercase dg frontend)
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
 
            return rowOutput;
        });
 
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

// const upsertKombinasiSelected = async (req, res) => {
//     const { items } = req.body;

//     if (!items || !Array.isArray(items) || items.length === 0) {
//         return res.status(400).json({ success: false, message: "Tidak ada data pilihan yang dikirim dari Vue.js." });
//     }

//     try {
//         const pool = await poolPromise;
//         let successCount = 0;

//         for (const item of items) {
//             // Validasi data krusial identitas unik baris: PO dan Warna wajib ada
//             if (!item.xPO || !item.xMColor) {
//                 continue;
//             }

//             // Normalisasi Tanggal Input ke Jam Murni 00:00:00.000 lewat String YYYY-MM-DD
//             const dateObj = item.xDateTime ? new Date(item.xDateTime) : new Date();
//             const year = dateObj.getFullYear();
//             const month = String(dateObj.getMonth() + 1).padStart(2, '0');
//             const day = String(dateObj.getDate()).padStart(2, '0');
//             const dateStringOnly = `${year}-${month}-${day}`;

//             // Isolasi request per baris agar parameter looping aman tidak saling tertukar
//             await (async (currentItem, currentTargetDate) => {
//                 const request = pool.request();

//                 // 1. Bind Parameter Utama Identitas Baris
//                 request.input("xPO", sql.VarChar(100), currentItem.xPO);
//                 request.input("xMColor", sql.VarChar(100), currentItem.xMColor);
//                 request.input("xDateTime", sql.VarChar(20), currentTargetDate);
                
//                 request.input("xNO", sql.Int, parseInt(currentItem.xNO) || 0);
//                 request.input("xFtyDate", sql.Date, currentItem.xFtyDate || null);
//                 request.input("xBuyer", sql.VarChar(100), currentItem.xBuyer || null);
//                 request.input("cTTQty", sql.Int, parseInt(currentItem.cTTQty) || 0);
//                 request.input("xTOL", sql.Int, parseInt(currentItem.xTOL) || 0);
//                 request.input("xPOMark", sql.VarChar(100), currentItem.xPOMark || null);
//                 request.input("xRegion", sql.VarChar(100), currentItem.xRegion || null);

//                 // 2. Bind Parameter Pekerjaan Pertama (Tanpa Akhiran D)
//                 request.input("xType", sql.Int, currentItem.xType || null);
//                 request.input("xKind", sql.VarChar(100), currentItem.xKind || null);
//                 request.input("xName", sql.VarChar(255), currentItem.xName || null);
//                 request.input("rWork_ID", sql.Int, currentItem.rWork_ID ? parseInt(currentItem.rWork_ID) : null);
//                 request.input("xWorkCode", sql.VarChar(100), currentItem.xWorkCode || null);
//                 request.input("xWorkName", sql.VarChar(255), currentItem.xWorkName || null);

//                 // 3. Bind Parameter Pekerjaan Kedua (Berakhiran D)
//                 request.input("xTypeD", sql.Int, currentItem.xTypeD || null);
//                 request.input("xKindD", sql.VarChar(100), currentItem.xKindD || null);
//                 request.input("xNameD", sql.VarChar(255), currentItem.xNameD || null);
//                 request.input("rWork_IDD", sql.Int, currentItem.rWork_IDD ? parseInt(currentItem.rWork_IDD) : null);
//                 request.input("xWorkCodeD", sql.VarChar(100), currentItem.xWorkCodeD || null);
//                 request.input("xWorkNameD", sql.VarChar(255), currentItem.xWorkNameD || null);

//                 // 4. Loop Otomatis Bind Parameter Size 1 - 15 (PROD 8)
//                 for (let i = 1; i <= 15; i++) {
//                     request.input(`xSize${i}`, sql.VarChar(50), currentItem[`xSize${i}`] || null);
//                 }

//                 // 5. Loop Otomatis Bind Parameter Qty 1 - 15 (PROD 8)
//                 for (let i = 1; i <= 15; i++) {
//                     request.input(`xTTQty${i}`, sql.Int, parseInt(currentItem[`xTTQty${i}`]) || 0);
//                 }

//                 // 6. Loop Otomatis Bind Target Output Kerja Pertama (xTO1 - xTO15)
//                 for (let i = 1; i <= 15; i++) {
//                     request.input(`xTO${i}`, sql.Int, parseInt(currentItem[`xTO${i}`]) || 0);
//                 }

//                 // 7. Loop Otomatis Bind Target Output Kerja Kedua (xTOD1 - xTOD15)
//                 for (let i = 1; i <= 15; i++) {
//                     request.input(`xTOD${i}`, sql.Int, parseInt(currentItem[`xTOD${i}`]) || 0);
//                 }

//                 // Query MERGE Berbasis Kunci Tunggal: xPO + xMColor + xDateTime
//                 // Query MERGE Berbasis Kunci PENUH (SEMUA kolom, TERMASUK cTTQty & xTOL)
// // Jika SEMUA kolom (dari xNO s/d xTOD15, termasuk cTTQty & xTOL) sama persis -> UPDATE (refresh)
// // Jika ada satu saja yang beda (termasuk cTTQty/xTOL beda) -> INSERT baris baru
// const query = `
//     MERGE [dbo].[kombinasiprod8andprod7] AS target
//     USING (
//         SELECT
//             @xNO AS xNO, @xPO AS xPO, CAST(@xDateTime AS DATETIME) AS xDateTime,
//             @xFtyDate AS xFtyDate, @xBuyer AS xBuyer, @xMColor AS xMColor,
//             @cTTQty AS cTTQty, @xTOL AS xTOL, @xPOMark as xPOMark, @xRegion as xRegion,
//             @xType AS xType, @xKind AS xKind, @xName AS xName, @rWork_ID AS rWork_ID, @xWorkCode AS xWorkCode, @xWorkName AS xWorkName,
//             @xTypeD AS xTypeD, @xKindD AS xKindD, @xNameD AS xNameD, @rWork_IDD AS rWork_IDD, @xWorkCodeD AS xWorkCodeD, @xWorkNameD AS xWorkNameD,
//             @xSize1 AS xSize1, @xSize2 AS xSize2, @xSize3 AS xSize3, @xSize4 AS xSize4, @xSize5 AS xSize5, @xSize6 AS xSize6, @xSize7 AS xSize7, @xSize8 AS xSize8, @xSize9 AS xSize9, @xSize10 AS xSize10, @xSize11 AS xSize11, @xSize12 AS xSize12, @xSize13 AS xSize13, @xSize14 AS xSize14, @xSize15 AS xSize15,
//             @xTTQty1 AS xTTQty1, @xTTQty2 AS xTTQty2, @xTTQty3 AS xTTQty3, @xTTQty4 AS xTTQty4, @xTTQty5 AS xTTQty5, @xTTQty6 AS xTTQty6, @xTTQty7 AS xTTQty7, @xTTQty8 AS xTTQty8, @xTTQty9 AS xTTQty9, @xTTQty10 AS xTTQty10, @xTTQty11 AS xTTQty11, @xTTQty12 AS xTTQty12, @xTTQty13 AS xTTQty13, @xTTQty14 AS xTTQty14, @xTTQty15 AS xTTQty15,
//             @xTO1 AS xTO1, @xTO2 AS xTO2, @xTO3 AS xTO3, @xTO4 AS xTO4, @xTO5 AS xTO5, @xTO6 AS xTO6, @xTO7 AS xTO7, @xTO8 AS xTO8, @xTO9 AS xTO9, @xTO10 AS xTO10, @xTO11 AS xTO11, @xTO12 AS xTO12, @xTO13 AS xTO13, @xTO14 AS xTO14, @xTO15 AS xTO15,
//             @xTOD1 AS xTOD1, @xTOD2 AS xTOD2, @xTOD3 AS xTOD3, @xTOD4 AS xTOD4, @xTOD5 AS xTOD5, @xTOD6 AS xTOD6, @xTOD7 AS xTOD7, @xTOD8 AS xTOD8, @xTOD9 AS xTOD9, @xTOD10 AS xTOD10, @xTOD11 AS xTOD11, @xTOD12 AS xTOD12, @xTOD13 AS xTOD13, @xTOD14 AS xTOD14, @xTOD15 AS xTOD15
//     ) AS source

//     -- Perbandingan NULL-SAFE untuk SEMUA kolom identitas (xNO s/d xTOD15)
//     -- TERMASUK cTTQty dan xTOL (ikut menentukan apakah insert baru atau update)
//     ON  target.xNO       = source.xNO
//     AND target.xPO       = source.xPO
//     AND target.xMColor   = source.xMColor
//     AND target.xDateTime = source.xDateTime
//     AND ISNULL(target.xFtyDate, '19000101')      = ISNULL(source.xFtyDate, '19000101')
//     AND ISNULL(target.xBuyer, '')                = ISNULL(source.xBuyer, '')
//     AND ISNULL(target.cTTQty, -1)                = ISNULL(source.cTTQty, -1)
//     AND ISNULL(target.xTOL, -1)                  = ISNULL(source.xTOL, -1)
//     AND ISNULL(target.xPOMark, '')               = ISNULL(source.xPOMark, '')
//     AND ISNULL(target.xRegion, '')               = ISNULL(source.xRegion, '')
//     AND ISNULL(target.xType, -999999)            = ISNULL(source.xType, -999999)
//     AND ISNULL(target.xKind, '')                 = ISNULL(source.xKind, '')
//     AND ISNULL(target.xName, '')                 = ISNULL(source.xName, '')
//     AND ISNULL(target.rWork_ID, -999999)         = ISNULL(source.rWork_ID, -999999)
//     AND ISNULL(target.xWorkCode, '')             = ISNULL(source.xWorkCode, '')
//     AND ISNULL(target.xWorkName, '')             = ISNULL(source.xWorkName, '')
//     AND ISNULL(target.xTypeD, -999999)           = ISNULL(source.xTypeD, -999999)
//     AND ISNULL(target.xKindD, '')                = ISNULL(source.xKindD, '')
//     AND ISNULL(target.xNameD, '')                = ISNULL(source.xNameD, '')
//     AND ISNULL(target.rWork_IDD, -999999)        = ISNULL(source.rWork_IDD, -999999)
//     AND ISNULL(target.xWorkCodeD, '')            = ISNULL(source.xWorkCodeD, '')
//     AND ISNULL(target.xWorkNameD, '')            = ISNULL(source.xWorkNameD, '')
//     AND ISNULL(target.xSize1, '')                = ISNULL(source.xSize1, '')
//     AND ISNULL(target.xSize2, '')  = ISNULL(source.xSize2, '')
//     AND ISNULL(target.xSize3, '')  = ISNULL(source.xSize3, '')
//     AND ISNULL(target.xSize4, '')  = ISNULL(source.xSize4, '')
//     AND ISNULL(target.xSize5, '')  = ISNULL(source.xSize5, '')
//     AND ISNULL(target.xSize6, '')  = ISNULL(source.xSize6, '')
//     AND ISNULL(target.xSize7, '')  = ISNULL(source.xSize7, '')
//     AND ISNULL(target.xSize8, '')  = ISNULL(source.xSize8, '')
//     AND ISNULL(target.xSize9, '')  = ISNULL(source.xSize9, '')
//     AND ISNULL(target.xSize10, '') = ISNULL(source.xSize10, '')
//     AND ISNULL(target.xSize11, '') = ISNULL(source.xSize11, '')
//     AND ISNULL(target.xSize12, '') = ISNULL(source.xSize12, '')
//     AND ISNULL(target.xSize13, '') = ISNULL(source.xSize13, '')
//     AND ISNULL(target.xSize14, '') = ISNULL(source.xSize14, '')
//     AND ISNULL(target.xSize15, '') = ISNULL(source.xSize15, '')
//     AND ISNULL(target.xTTQty1, -1)  = ISNULL(source.xTTQty1, -1)
//     AND ISNULL(target.xTTQty2, -1)  = ISNULL(source.xTTQty2, -1)
//     AND ISNULL(target.xTTQty3, -1)  = ISNULL(source.xTTQty3, -1)
//     AND ISNULL(target.xTTQty4, -1)  = ISNULL(source.xTTQty4, -1)
//     AND ISNULL(target.xTTQty5, -1)  = ISNULL(source.xTTQty5, -1)
//     AND ISNULL(target.xTTQty6, -1)  = ISNULL(source.xTTQty6, -1)
//     AND ISNULL(target.xTTQty7, -1)  = ISNULL(source.xTTQty7, -1)
//     AND ISNULL(target.xTTQty8, -1)  = ISNULL(source.xTTQty8, -1)
//     AND ISNULL(target.xTTQty9, -1)  = ISNULL(source.xTTQty9, -1)
//     AND ISNULL(target.xTTQty10, -1) = ISNULL(source.xTTQty10, -1)
//     AND ISNULL(target.xTTQty11, -1) = ISNULL(source.xTTQty11, -1)
//     AND ISNULL(target.xTTQty12, -1) = ISNULL(source.xTTQty12, -1)
//     AND ISNULL(target.xTTQty13, -1) = ISNULL(source.xTTQty13, -1)
//     AND ISNULL(target.xTTQty14, -1) = ISNULL(source.xTTQty14, -1)
//     AND ISNULL(target.xTTQty15, -1) = ISNULL(source.xTTQty15, -1)
//     AND ISNULL(target.xTO1, -1)  = ISNULL(source.xTO1, -1)
//     AND ISNULL(target.xTO2, -1)  = ISNULL(source.xTO2, -1)
//     AND ISNULL(target.xTO3, -1)  = ISNULL(source.xTO3, -1)
//     AND ISNULL(target.xTO4, -1)  = ISNULL(source.xTO4, -1)
//     AND ISNULL(target.xTO5, -1)  = ISNULL(source.xTO5, -1)
//     AND ISNULL(target.xTO6, -1)  = ISNULL(source.xTO6, -1)
//     AND ISNULL(target.xTO7, -1)  = ISNULL(source.xTO7, -1)
//     AND ISNULL(target.xTO8, -1)  = ISNULL(source.xTO8, -1)
//     AND ISNULL(target.xTO9, -1)  = ISNULL(source.xTO9, -1)
//     AND ISNULL(target.xTO10, -1) = ISNULL(source.xTO10, -1)
//     AND ISNULL(target.xTO11, -1) = ISNULL(source.xTO11, -1)
//     AND ISNULL(target.xTO12, -1) = ISNULL(source.xTO12, -1)
//     AND ISNULL(target.xTO13, -1) = ISNULL(source.xTO13, -1)
//     AND ISNULL(target.xTO14, -1) = ISNULL(source.xTO14, -1)
//     AND ISNULL(target.xTO15, -1) = ISNULL(source.xTO15, -1)
//     AND ISNULL(target.xTOD1, -1)  = ISNULL(source.xTOD1, -1)
//     AND ISNULL(target.xTOD2, -1)  = ISNULL(source.xTOD2, -1)
//     AND ISNULL(target.xTOD3, -1)  = ISNULL(source.xTOD3, -1)
//     AND ISNULL(target.xTOD4, -1)  = ISNULL(source.xTOD4, -1)
//     AND ISNULL(target.xTOD5, -1)  = ISNULL(source.xTOD5, -1)
//     AND ISNULL(target.xTOD6, -1)  = ISNULL(source.xTOD6, -1)
//     AND ISNULL(target.xTOD7, -1)  = ISNULL(source.xTOD7, -1)
//     AND ISNULL(target.xTOD8, -1)  = ISNULL(source.xTOD8, -1)
//     AND ISNULL(target.xTOD9, -1)  = ISNULL(source.xTOD9, -1)
//     AND ISNULL(target.xTOD10, -1) = ISNULL(source.xTOD10, -1)
//     AND ISNULL(target.xTOD11, -1) = ISNULL(source.xTOD11, -1)
//     AND ISNULL(target.xTOD12, -1) = ISNULL(source.xTOD12, -1)
//     AND ISNULL(target.xTOD13, -1) = ISNULL(source.xTOD13, -1)
//     AND ISNULL(target.xTOD14, -1) = ISNULL(source.xTOD14, -1)
//     AND ISNULL(target.xTOD15, -1) = ISNULL(source.xTOD15, -1)

//     -- MATCH = SEMUA kolom (dari xNO s/d xTOD15, termasuk cTTQty & xTOL) identik -> update (refresh) saja
//     -- (Nilainya sebenarnya sudah sama, ini hanya memastikan xFtyDate/xBuyer dsb ikut ter-refresh
//     --  kalau suatu saat ada kolom non-key yang berubah tanpa memengaruhi kunci pembanding)
//     WHEN MATCHED THEN
//         UPDATE SET
//             xFtyDate = @xFtyDate,
//             xBuyer   = @xBuyer,
//             cTTQty   = @cTTQty,
//             xTOL     = @xTOL

//     -- NOT MATCHED = ada perbedaan di salah satu kolom (dari xNO s/d xTOD15, TERMASUK cTTQty/xTOL) -> insert baris baru
//     WHEN NOT MATCHED THEN
//         INSERT (
//             xDateTime, xNO, xPO, xFtyDate, xBuyer, xMColor, cTTQty, xTOL, xPOMark, xRegion,
//             xType, xKind, xName, rWork_ID, xWorkCode, xWorkName,
//             xTypeD, xKindD, xNameD, rWork_IDD, xWorkCodeD, xWorkNameD,
//             xSize1, xSize2, xSize3, xSize4, xSize5, xSize6, xSize7, xSize8, xSize9, xSize10, xSize11, xSize12, xSize13, xSize14, xSize15,
//             xTTQty1, xTTQty2, xTTQty3, xTTQty4, xTTQty5, xTTQty6, xTTQty7, xTTQty8, xTTQty9, xTTQty10, xTTQty11, xTTQty12, xTTQty13, xTTQty14, xTTQty15,
//             xTO1, xTO2, xTO3, xTO4, xTO5, xTO6, xTO7, xTO8, xTO9, xTO10, xTO11, xTO12, xTO13, xTO14, xTO15,
//             xTOD1, xTOD2, xTOD3, xTOD4, xTOD5, xTOD6, xTOD7, xTOD8, xTOD9, xTOD10, xTOD11, xTOD12, xTOD13, xTOD14, xTOD15
//         )
//         VALUES (
//             source.xDateTime, @xNO, @xPO, @xFtyDate, @xBuyer, @xMColor, @cTTQty, @xTOL, @xPOMark, @xRegion,
//             @xType, @xKind, @xName, @rWork_ID, @xWorkCode, @xWorkName,
//             @xTypeD, @xKindD, @xNameD, @rWork_IDD, @xWorkCodeD, @xWorkNameD,
//             @xSize1, @xSize2, @xSize3, @xSize4, @xSize5, @xSize6, @xSize7, @xSize8, @xSize9, @xSize10, @xSize11, @xSize12, @xSize13, @xSize14, @xSize15,
//             @xTTQty1, @xTTQty2, @xTTQty3, @xTTQty4, @xTTQty5, @xTTQty6, @xTTQty7, @xTTQty8, @xTTQty9, @xTTQty10, @xTTQty11, @xTTQty12, @xTTQty13, @xTTQty14, @xTTQty15,
//             @xTO1, @xTO2, @xTO3, @xTO4, @xTO5, @xTO6, @xTO7, @xTO8, @xTO9, @xTO10, @xTO11, @xTO12, @xTO13, @xTO14, @xTO15,
//             @xTOD1, @xTOD2, @xTOD3, @xTOD4, @xTOD5, @xTOD6, @xTOD7, @xTOD8, @xTOD9, @xTOD10, @xTOD11, @xTOD12, @xTOD13, @xTOD14, @xTOD15
//         );
// `;

// await request.query(query);
// successCount++;
//             })(item, dateStringOnly);
//         }

//         res.json({ success: true, message: `Berhasil memproses ${successCount} baris data kombinasi (Struktur 2 Kerja) ke tabel.` });
//     } catch (err) {
//         console.error("Error Selected Bulk Upsert:", err.message);
//         res.status(500).json({ success: false, message: "Gagal menyimpan data kombinasi terpilih: " + err.message });
//     }
// };

const upsertKombinasiSelected = async (req, res) => {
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
                request.input("xRegion", sql.VarChar(100), currentItem.xRegion || null);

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
                // TAMBAHAN BARU: Bind Parameter Inputan Manual User (a1workname, A1TO1-15, A1TOT)
                // =========================================================================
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

                // Query MERGE Berbasis Kunci Tunggal: xPO + xMColor + xDateTime
                // Query MERGE Berbasis Kunci PENUH (SEMUA kolom, TERMASUK cTTQty & xTOL)
                // Jika SEMUA kolom sama persis -> UPDATE (refresh)
                // Jika ada satu saja yang beda (termasuk cTTQty/xTOL/A1TO beda) -> INSERT baris baru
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
        @xTOD1 AS xTOD1, @xTOD2 AS xTOD2, @xTOD3 AS xTOD3, @xTOD4 AS xTOD4, @xTOD5 AS xTOD5, @xTOD6 AS xTOD6, @xTOD7 AS xTOD7, @xTOD8 AS xTOD8, @xTOD9 AS xTOD9, @xTOD10 AS xTOD10, @xTOD11 AS xTOD11, @xTOD12 AS xTOD12, @xTOD13 AS xTOD13, @xTOD14 AS xTOD14, @xTOD15 AS xTOD15,
        @a1workname AS a1workname, @A1TOT AS A1TOT,
        @A1TO1 AS A1TO1, @A1TO2 AS A1TO2, @A1TO3 AS A1TO3, @A1TO4 AS A1TO4, @A1TO5 AS A1TO5, @A1TO6 AS A1TO6, @A1TO7 AS A1TO7, @A1TO8 AS A1TO8, @A1TO9 AS A1TO9, @A1TO10 AS A1TO10, @A1TO11 AS A1TO11, @A1TO12 AS A1TO12, @A1TO13 AS A1TO13, @A1TO14 AS A1TO14, @A1TO15 AS A1TO15,
        @S1workname AS S1workname, @S1TOT AS S1TOT,
        @S1TO1 AS S1TO1, @S1TO2 AS S1TO2, @S1TO3 AS S1TO3, @S1TO4 AS S1TO4, @S1TO5 AS S1TO5, @S1TO6 AS S1TO6, @S1TO7 AS S1TO7, @S1TO8 AS S1TO8, @S1TO9 AS S1TO9, 
        @S1TO10 AS S1TO10, @S1TO11 AS S1TO11, @S1TO12 AS S1TO12, @S1TO13 AS S1TO13, @S1TO14 AS S1TO14, @S1TO15 AS S1TO15

        ) AS source
ON 
    -- 1. Identitas Baris Utama
    target.xNO = source.xNO 
    AND target.xPO = source.xPO 
    AND target.xDateTime = source.xDateTime
    AND ISNULL(target.xFtyDate, '') = ISNULL(source.xFtyDate, '')
    AND ISNULL(target.xBuyer, '') = ISNULL(source.xBuyer, '')
    AND ISNULL(target.xMColor, '') = ISNULL(source.xMColor, '')
    AND ISNULL(target.cTTQty, 0) = ISNULL(source.cTTQty, 0)
    AND ISNULL(target.xTOL, 0) = ISNULL(source.xTOL, 0)
    AND ISNULL(target.xPOMark, '') = ISNULL(source.xPOMark, '')
    AND ISNULL(target.xRegion, '') = ISNULL(source.xRegion, '')
    
    -- 2. Detail Kerja Utama
    AND ISNULL(target.xType, '') = ISNULL(source.xType, '')
    AND ISNULL(target.xKind, '') = ISNULL(source.xKind, '')
    AND ISNULL(target.xName, '') = ISNULL(source.xName, '')
    AND ISNULL(target.rWork_ID, 0) = ISNULL(source.rWork_ID, 0)
    AND ISNULL(target.xWorkCode, '') = ISNULL(source.xWorkCode, '')
    AND ISNULL(target.xWorkName, '') = ISNULL(source.xWorkName, '')
    
    -- 3. Detail Kerja Kedua (D)
    AND ISNULL(target.xTypeD, '') = ISNULL(source.xTypeD, '')
    AND ISNULL(target.xKindD, '') = ISNULL(source.xKindD, '')
    AND ISNULL(target.xNameD, '') = ISNULL(source.xNameD, '')
    AND ISNULL(target.rWork_IDD, 0) = ISNULL(source.rWork_IDD, 0)
    AND ISNULL(target.xWorkCodeD, '') = ISNULL(source.xWorkCodeD, '')
    AND ISNULL(target.xWorkNameD, '') = ISNULL(source.xWorkNameD, '')
    
    -- 4. Semua Ukuran Size (1 - 15)
    AND ISNULL(target.xSize1, '') = ISNULL(source.xSize1, '') AND ISNULL(target.xSize2, '') = ISNULL(source.xSize2, '') AND ISNULL(target.xSize3, '') = ISNULL(source.xSize3, '') AND ISNULL(target.xSize4, '') = ISNULL(source.xSize4, '') AND ISNULL(target.xSize5, '') = ISNULL(source.xSize5, '') AND ISNULL(target.xSize6, '') = ISNULL(source.xSize6, '') AND ISNULL(target.xSize7, '') = ISNULL(source.xSize7, '') AND ISNULL(target.xSize8, '') = ISNULL(source.xSize8, '') AND ISNULL(target.xSize9, '') = ISNULL(source.xSize9, '') AND ISNULL(target.xSize10, '') = ISNULL(source.xSize10, '') AND ISNULL(target.xSize11, '') = ISNULL(source.xSize11, '') AND ISNULL(target.xSize12, '') = ISNULL(source.xSize12, '') AND ISNULL(target.xSize13, '') = ISNULL(source.xSize13, '') AND ISNULL(target.xSize14, '') = ISNULL(source.xSize14, '') AND ISNULL(target.xSize15, '') = ISNULL(source.xSize15, '')
    
    -- 5. Semua Qty Target (1 - 15)
    AND ISNULL(target.xTTQty1, 0) = ISNULL(source.xTTQty1, 0) AND ISNULL(target.xTTQty2, 0) = ISNULL(source.xTTQty2, 0) AND ISNULL(target.xTTQty3, 0) = ISNULL(source.xTTQty3, 0) AND ISNULL(target.xTTQty4, 0) = ISNULL(source.xTTQty4, 0) AND ISNULL(target.xTTQty5, 0) = ISNULL(source.xTTQty5, 0) AND ISNULL(target.xTTQty6, 0) = ISNULL(source.xTTQty6, 0) AND ISNULL(target.xTTQty7, 0) = ISNULL(source.xTTQty7, 0) AND ISNULL(target.xTTQty8, 0) = ISNULL(source.xTTQty8, 0) AND ISNULL(target.xTTQty9, 0) = ISNULL(source.xTTQty9, 0) AND ISNULL(target.xTTQty10, 0) = ISNULL(source.xTTQty10, 0) AND ISNULL(target.xTTQty11, 0) = ISNULL(source.xTTQty11, 0) AND ISNULL(target.xTTQty12, 0) = ISNULL(source.xTTQty12, 0) AND ISNULL(target.xTTQty13, 0) = ISNULL(source.xTTQty13, 0) AND ISNULL(target.xTTQty14, 0) = ISNULL(source.xTTQty14, 0) AND ISNULL(target.xTTQty15, 0) = ISNULL(source.xTTQty15, 0)
    
    -- 6. Semua Qty Kerja Utama (1 - 15)
    AND ISNULL(target.xTO1, 0) = ISNULL(source.xTO1, 0) AND ISNULL(target.xTO2, 0) = ISNULL(source.xTO2, 0) AND ISNULL(target.xTO3, 0) = ISNULL(source.xTO3, 0) AND ISNULL(target.xTO4, 0) = ISNULL(source.xTO4, 0) AND ISNULL(target.xTO5, 0) = ISNULL(source.xTO5, 0) AND ISNULL(target.xTO6, 0) = ISNULL(source.xTO6, 0) AND ISNULL(target.xTO7, 0) = ISNULL(source.xTO7, 0) AND ISNULL(target.xTO8, 0) = ISNULL(source.xTO8, 0) AND ISNULL(target.xTO9, 0) = ISNULL(source.xTO9, 0) AND ISNULL(target.xTO10, 0) = ISNULL(source.xTO10, 0) AND ISNULL(target.xTO11, 0) = ISNULL(source.xTO11, 0) AND ISNULL(target.xTO12, 0) = ISNULL(source.xTO12, 0) AND ISNULL(target.xTO13, 0) = ISNULL(source.xTO13, 0) AND ISNULL(target.xTO14, 0) = ISNULL(source.xTO14, 0) AND ISNULL(target.xTO15, 0) = ISNULL(source.xTO15, 0)
    
    -- 7. Semua Qty Kerja Kedua (1 - 15)
    AND ISNULL(target.xTOD1, 0) = ISNULL(source.xTOD1, 0) AND ISNULL(target.xTOD2, 0) = ISNULL(source.xTOD2, 0) AND ISNULL(target.xTOD3, 0) = ISNULL(source.xTOD3, 0) AND ISNULL(target.xTOD4, 0) = ISNULL(source.xTOD4, 0) AND ISNULL(target.xTOD5, 0) = ISNULL(source.xTOD5, 0) AND ISNULL(target.xTOD6, 0) = ISNULL(source.xTOD6, 0) AND ISNULL(target.xTOD7, 0) = ISNULL(source.xTOD7, 0) AND ISNULL(target.xTOD8, 0) = ISNULL(source.xTOD8, 0) AND ISNULL(target.xTOD9, 0) = ISNULL(source.xTOD9, 0) AND ISNULL(target.xTOD10, 0) = ISNULL(source.xTOD10, 0) AND ISNULL(target.xTOD11, 0) = ISNULL(source.xTOD11, 0) AND ISNULL(target.xTOD12, 0) = ISNULL(source.xTOD12, 0) AND ISNULL(target.xTOD13, 0) = ISNULL(source.xTOD13, 0) AND ISNULL(target.xTOD14, 0) = ISNULL(source.xTOD14, 0) AND ISNULL(target.xTOD15, 0) = ISNULL(source.xTOD15, 0)

-- JIKA COCOK (artinya semua data bawaan ERP sama), MAKA UPDATE nilai manual A1 saja!
WHEN MATCHED THEN
    UPDATE SET
        target.a1workname = source.a1workname,
        target.A1TOT      = source.A1TOT,
        target.A1TO1      = source.A1TO1, target.A1TO2 = source.A1TO2, target.A1TO3 = source.A1TO3, 
        target.A1TO4      = source.A1TO4, target.A1TO5 = source.A1TO5, target.A1TO6 = source.A1TO6, 
        target.A1TO7      = source.A1TO7, target.A1TO8 = source.A1TO8, target.A1TO9 = source.A1TO9, 
        target.A1TO10     = source.A1TO10, target.A1TO11 = source.A1TO11, target.A1TO12 = source.A1TO12, 
        target.A1TO13     = source.A1TO13, target.A1TO14 = source.A1TO14, target.A1TO15 = source.A1TO15,
        target.S1workname = source.S1workname,
        target.S1TOT      = source.S1TOT,
        target.S1TO1      = source.S1TO1, target.S1TO2 = source.S1TO2, target.S1TO3 = source.S1TO3, 
        target.S1TO4      = source.S1TO4, target.S1TO5 = source.S1TO5, target.S1TO6 = source.S1TO6, 
        target.S1TO7      = source.S1TO7, target.S1TO8 = source.S1TO8, target.S1TO9 = source.S1TO9, 
        target.S1TO10     = source.S1TO10, target.S1TO11 = source.S1TO11, target.S1TO12 = source.S1TO12, 
        target.S1TO13     = source.S1TO13, target.S1TO14 = source.S1TO14, target.S1TO15 = source.S1TO15

-- JIKA BELUM PERNAH ADA DATA SAMA SEKALI, LAKUKAN INSERT BARU
WHEN NOT MATCHED THEN
    INSERT (
        xDateTime, xNO, xPO, xFtyDate, xBuyer, xMColor, cTTQty, xTOL, xPOMark, xRegion,
        xType, xKind, xName, rWork_ID, xWorkCode, xWorkName,
        xTypeD, xKindD, xNameD, rWork_IDD, xWorkCodeD, xWorkNameD,
        xSize1, xSize2, xSize3, xSize4, xSize5, xSize6, xSize7, xSize8, xSize9, xSize10, xSize11, xSize12, xSize13, xSize14, xSize15,
        xTTQty1, xTTQty2, xTTQty3, xTTQty4, xTTQty5, xTTQty6, xTTQty7, xTTQty8, xTTQty9, xTTQty10, xTTQty11, xTTQty12, xTTQty13, xTTQty14, xTTQty15,
        xTO1, xTO2, xTO3, xTO4, xTO5, xTO6, xTO7, xTO8, xTO9, xTO10, xTO11, xTO12, xTO13, xTO14, xTO15,
        xTOD1, xTOD2, xTOD3, xTOD4, xTOD5, xTOD6, xTOD7, xTOD8, xTOD9, xTOD10, xTOD11, xTOD12, xTOD13, xTOD14, xTOD15,
        a1workname, A1TOT,
        A1TO1, A1TO2, A1TO3, A1TO4, A1TO5, A1TO6, A1TO7, A1TO8, A1TO9, A1TO10, A1TO11, A1TO12, A1TO13, A1TO14, A1TO15,
        S1workname, S1TOT,
        S1TO1, S1TO2, S1TO3, S1TO4, S1TO5, S1TO6, S1TO7, S1TO8, S1TO9, S1TO10, S1TO11, S1TO12, S1TO13, S1TO14, S1TO15
    )
    VALUES (
        source.xDateTime, source.xNO, source.xPO, source.xFtyDate, source.xBuyer, source.xMColor, source.cTTQty, source.xTOL, source.xPOMark, source.xRegion,
        source.xType, source.xKind, source.xName, source.rWork_ID, source.xWorkCode, source.xWorkName,
        source.xTypeD, source.xKindD, source.xNameD, source.rWork_IDD, source.xWorkCodeD, source.xWorkNameD,
        source.xSize1, source.xSize2, source.xSize3, source.xSize4, source.xSize5, source.xSize6, source.xSize7, source.xSize8, source.xSize9, source.xSize10, source.xSize11, source.xSize12, source.xSize13, source.xSize14, source.xSize15,
        source.xTTQty1, source.xTTQty2, source.xTTQty3, source.xTTQty4, source.xTTQty5, source.xTTQty6, source.xTTQty7, source.xTTQty8, source.xTTQty9, source.xTTQty10, source.xTTQty11, source.xTTQty12, source.xTTQty13, source.xTTQty14, source.xTTQty15,
        source.xTO1, source.xTO2, source.xTO3, source.xTO4, source.xTO5, source.xTO6, source.xTO7, source.xTO8, source.xTO9, source.xTO10, source.xTO11, source.xTO12, source.xTO13, source.xTO14, source.xTO15,
        source.xTOD1, source.xTOD2, source.xTOD3, source.xTOD4, source.xTOD5, source.xTOD6, source.xTOD7, source.xTOD8, source.xTOD9, source.xTOD10, source.xTOD11, source.xTOD12, source.xTOD13, source.xTOD14, source.xTOD15,
        source.a1workname, source.A1TOT,
        source.A1TO1, source.A1TO2, source.A1TO3, source.A1TO4, source.A1TO5, source.A1TO6, source.A1TO7, source.A1TO8, source.A1TO9, source.A1TO10, source.A1TO11, source.A1TO12, source.A1TO13, source.A1TO14, source.A1TO15,
        source.S1workname, source.S1TOT,
        source.S1TO1, source.S1TO2, source.S1TO3, source.S1TO4, source.S1TO5, source.S1TO6, source.S1TO7, source.S1TO8, source.S1TO9, source.S1TO10, source.S1TO11, 
        source.S1TO12, source.S1TO13, source.S1TO14, source.S1TO15
    );
                `;

                await request.query(query);
                successCount++;
            })(item, dateStringOnly);
        }

        res.json({ success: true, message: `Berhasil memproses ${successCount} baris data kombinasi (Struktur 3 Kerja) ke tabel.` });
    } catch (err) {
        console.error("Error Selected Bulk Upsert:", err.message);
        res.status(500).json({ success: false, message: "Gagal menyimpan data kombinasi terpilih: " + err.message });
    }
};

/**
 * REVISI BACKEND CONTROLLER: Menghapus baris berdasarkan relasi PO Prefix
 */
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
        request.input("xRegion", sql.VarChar(100), currentItem.xRegion || null);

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
    getProd8Data, getProd7Data, upsertKombinasiSelected, deleteKombinasiByRange, getCombinedKombinasiData, getPrefixAndMarkData, getCombinedKombinasiDataupdate, getPrefixAndMarkDataupdate
};