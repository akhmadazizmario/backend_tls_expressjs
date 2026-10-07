const { sql, poolPromise } = require("../../../../config/mssql");   

// const getSulamWarning = async (req, res) => {
//   try {
//     const pool = await poolPromise;

//     //const today = new Date().toISOString().slice(0, 10);
//     // ✅ ambil kemarin
//     const yesterday = new Date();
//     yesterday.setDate(yesterday.getDate() - 1);
//     const sDate = yesterday.toISOString().slice(0, 10);

//     const result = await pool.request()
//       .input("sDate", sql.VarChar(10), sDate)
//       .input("pDeptID", sql.Int, 10266)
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
//         xTRealRate: row.xRealRate,
//         xInfo: row.xInfo
//       }));

//     res.json({ success: true, data });

//   } catch (error) {
//     console.error(error);
//     res.status(500).json({ success: false });
//   }
// };

// const getSulamWarning = async (req, res) => {
//   try {
//     const pool = await poolPromise;

//     // ✅ ambil tanggal kemarin
//     const yesterday = new Date();
//     yesterday.setDate(yesterday.getDate() - 1);
//     const sDate = yesterday.toISOString().slice(0, 10);

//     const result = await pool.request()
//       .input("sDate", sql.VarChar(10), sDate)
//       .input("pDeptID", sql.Int, 10266)
//       .execute("ltx_Sp_Target_Day");

//     // 🔥 GROUPING PER KARYAWAN
//     const dataMap = {};

//     result.recordset
//       .filter(row => Number(row.xTRealRate) < 50 &&   // 🔥 filter utama
//         row.xHour !== null               // 🔥 filter baru (WAJIB)
//       )
//       .forEach(row => {
//         const key = row.xEmplCode;

//         // 🔥 ambil nilai TERBURUK per karyawan
//         if (!dataMap[key] || Number(row.xTRealRate) < dataMap[key].xTRealRate) {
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
//             xTRealRate: Number(row.xTRealRate), // ✅ FIX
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
//     console.error("Error getSulamWarning:", error);
//     res.status(500).json({
//       success: false,
//       message: "Internal Server Error"
//     });
//   }
// };

const getSulamWarning = async (req, res) => {
  try {
    const pool = await poolPromise;

    // ✅ Ambil tanggal HARI INI (Format Lokal YYYY-MM-DD)
    const now = new Date();
    const sDate = now.getFullYear() + '-' + 
                  String(now.getMonth() + 1).padStart(2, '0') + '-' + 
                  String(now.getDate()).padStart(2, '0');

    const result = await pool.request()
      .input("sDate", sql.VarChar(10), sDate)
      .input("pDeptID", sql.Int, 10266)
      //.execute("ltx_Sp_Target_Day");
      .execute("tlsCOBA1_test_sp_Target_Day_04022026");

    // 🔥 GROUPING PER KARYAWAN (Satu orang satu baris)
    const dataMap = {};

    result.recordset
      .filter(row => 
        Number(row.xTRealRate) < 50 &&   // 🔥 Filter performa rendah
        row.xHour !== null &&             // 🔥 Filter jam kerja aktif
        row.xJoinMonth > 4               // Hanya yang sudah kerja > 4 bulan
      )
      .forEach(row => {
        const key = row.xEmplCode;
        const currentRate = Number(row.xTRealRate);

        // 🔥 Ambil 1 entri saja per karyawan. 
        // Jika ada 2 baris untuk orang yang sama, ambil yang Rate-nya paling rendah (terburuk).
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

    // 🔥 Convert + Sort (Paling rendah di urutan pertama)
    const data = Object.values(dataMap)
      .sort((a, b) => a.xTRealRate - b.xTRealRate);

    res.json({
      success: true,
      today: sDate, // Info tambahan untuk cek tanggal di Postman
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

module.exports = {
  getSulamWarning
};