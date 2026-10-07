const { sql, poolPromise } = require("../../../../config/mssql");   

// const getSewingloWarning = async (req, res) => {
//   try {
//     const pool = await poolPromise;

//     // const today = new Date().toISOString().slice(0, 10);
//     // ✅ ambil kemarin
//     const yesterday = new Date();
//     yesterday.setDate(yesterday.getDate() - 1);
//     const sDate = yesterday.toISOString().slice(0, 10);

//     const result = await pool.request()
//       .input("sDate", sql.VarChar(10), sDate)
//       .input("pDeptID", sql.Int, 10264)
//       .execute("ltx_Sp_Target_Day");

//     const data = result.recordset
//       .filter(row => row.xTRealRate < 60)
//       .map(row => ({
//         xDeptName: row.xDeptName,
//         xJoinDate: row.xJoinDate,
//         xJoinMonth: row.xJoinMonth,
//         xLine: row.xLine,
//         xWorkName: row.xWorkName,
//         xPO: row.xPO,
//         xEmplCode: row.xEmplCode,
//         xEmplName: row.xEmplName,
//         xGroup: row.xGroup,
//         xRealRate: row.xRealRate,
//         xTRealRate: row.xTRealRate,
//         xInfo: row.xInfo
//       }));

//     res.json({ success: true, data });

//   } catch (error) {
//     console.error(error);
//     res.status(500).json({ success: false });
//   }
// };

// const getSewingloWarning = async (req, res) => {
//   try {
//     const pool = await poolPromise;

//     // ✅ ambil tanggal kemarin
//     const yesterday = new Date();
//     yesterday.setDate(yesterday.getDate() - 1);
//     const sDate = yesterday.toISOString().slice(0, 10);

//     const result = await pool.request()
//       .input("sDate", sql.VarChar(10), sDate)
//       .input("pDeptID", sql.Int, 10264)
//       .execute("ltx_Sp_Target_Day");

//     // 🔥 GROUPING PER KARYAWAN
//     const dataMap = {};

//     result.recordset
//       .filter(row => Number(row.xTRealRate) < 50 &&   // 🔥 filter utama
//         row.xHour !== null               // 🔥 filter baru (WAJIB)
//        )
//       .forEach(row => {
//         const key = row.xEmplCode;

//         // 🔥 kalau belum ada → ambil
//         if (!dataMap[key]) {
//           dataMap[key] = {
//             xDeptName: row.xDeptName,
//             xJoinDate: row.xJoinDate,
//             xJoinMonth: row.xJoinMonth,
//             xLine: row.xLine,
//             xEmplCode: row.xEmplCode,
//             xEmplName: row.xEmplName,
//             xGroup: row.xGroup,
//             // xWorkName: row.xWorkName,
//             // xPO: row.xPO,
//             xRealRate: Number(row.xRealRate),
//             xTRealRate: Number(row.xTRealRate),
//             xInfo: row.xInfo
//           };
//         }
//       });

//     // 🔥 convert + sort (paling jelek dulu)
//     const data = Object.values(dataMap)
//       .sort((a, b) => a.xTRealRate - b.xTRealRate);

//     res.json({
//       success: true,
//       total: data.length,
//       data
//     });

//   } catch (error) {
//     console.error("Error getSewingloWarning:", error);
//     res.status(500).json({
//       success: false,
//       message: "Internal Server Error"
//     });
//   }
// };

const getSewingloWarning = async (req, res) => {
  try {
    const pool = await poolPromise;

    // ✅ Ambil tanggal HARI INI (Format Lokal YYYY-MM-DD)
    const now = new Date();
    const sDate = now.getFullYear() + '-' + 
                  String(now.getMonth() + 1).padStart(2, '0') + '-' + 
                  String(now.getDate()).padStart(2, '0');

    const result = await pool.request()
      .input("sDate", sql.VarChar(10), sDate)
      .input("pDeptID", sql.Int, 10264)
      //.execute("ltx_Sp_Target_Day");
       .execute("tlsCOBA1_test_sp_Target_Day_04022026");

    // 🔥 GROUPING PER KARYAWAN
    const dataMap = {};

    result.recordset
      .filter(row => 
        Number(row.xTRealRate) < 50 &&   // 🔥 Filter performa rendah
        row.xHour !== null &&             // 🔥 Filter jam kerja aktif
        row.xJoinMonth > 4                // Filter masa kerja > 4 bulan
      )
      .forEach(row => {
        const key = row.xEmplCode;
        const currentRate = Number(row.xTRealRate);

        // 🔥 Jika belum ada atau menemukan rate yang lebih rendah (lebih kritis), ambil baris tersebut
        if (!dataMap[key] || currentRate < dataMap[key].xTRealRate) {
          dataMap[key] = {
            xDeptName: row.xDeptName,
            xJoinDate: row.xJoinDate,
            xJoinMonth: row.xJoinMonth,
            xLine: row.xLine,
            xEmplCode: row.xEmplCode,
            xEmplName: row.xEmplName,
            xGroup: row.xGroup,
            xRealRate: Number(row.xRealRate),
            xTRealRate: currentRate,
            xInfo: row.xInfo
          };
        }
      });

    // 🔥 Convert ke array + Sort (dari rate paling kecil ke besar)
    const data = Object.values(dataMap)
      .sort((a, b) => a.xTRealRate - b.xTRealRate);

    res.json({
      success: true,
      today: sDate, // Untuk verifikasi tanggal di client
      total: data.length,
      data
    });

  } catch (error) {
    console.error("Error getSewingloWarning:", error);
    res.status(500).json({
      success: false,
      message: "Internal Server Error"
    });
  }
};

module.exports = {
  getSewingloWarning
};

module.exports = {
  getSewingloWarning
};