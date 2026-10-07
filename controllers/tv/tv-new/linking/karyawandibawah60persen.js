const { sql, poolPromise } = require("../../../../config/mssql");   

// const getLinkingWarning = async (req, res) => {
//   try {
//     const pool = await poolPromise;

//     //const today = new Date().toISOString().slice(0, 10);
//     // ✅ ambil kemarin
//     const yesterday = new Date();
//     yesterday.setDate(yesterday.getDate() - 1);
//     const sDate = yesterday.toISOString().slice(0, 10);

//     const result = await pool.request()
//       .input("sDate", sql.VarChar(10), sDate)
//       .input("pDeptID", sql.Int, 10161)
//       .execute("ltx_Sp_Target_Day");

//     const data = result.recordset
//       .filter(row => row.xTRealRate < 60)
//       .map(row => ({
//         xDeptName: row.xDeptName,
//         xJoinDate: row.xJoinDate,
//         xJoinMonth: row.xJoinMonth,
//         xLine: row.xLine,
//         // xWorkName: row.xWorkName,
//         // xPO: row.xPO,
//         // xEmplCode: row.xEmplCode,
//         xEmplName: row.xEmplName,
//         xGroup: row.xGroup,
//         // xRealRate: row.xRealRate,
//         xInfo: row.xInfo,
//         xTRealRate: row.xTRealRate
//       }));

//     res.json({ success: true, data });

//   } catch (error) {
//     console.error(error);
//     res.status(500).json({ success: false });
//   }
// };

const getLinkingWarning = async (req, res) => {
  try {
    const pool = await poolPromise;

    // ✅ Ambil tanggal HARI INI
    const today = new Date();
    
    // Gunakan format YYYY-MM-DD sesuai zona waktu lokal server (WIB)
    // Agar tidak terjadi bug tanggal berubah saat lewat tengah malam UTC
    const sDate = today.getFullYear() + '-' + 
                  String(today.getMonth() + 1).padStart(2, '0') + '-' + 
                  String(today.getDate()).padStart(2, '0');

    const result = await pool.request()
      .input("sDate", sql.VarChar(10), sDate)
      .input("pDeptID", sql.Int, 10161)
      //.execute("ltx_Sp_Target_Day");
       .execute("tlsCOBA1_test_sp_Target_Day_04022026");

    // 🔥 GROUPING PER KARYAWAN (Satu orang satu baris)
    const dataMap = {};

    result.recordset
      .filter(row => 
        Number(row.xTRealRate) < 50 &&   // 🔥 Filter performa rendah
        row.xHour !== null &&             // 🔥 Pastikan ada jam kerja
        row.xJoinMonth > 4               // Tambahan: Filter masa kerja > 4 bln jika konsisten dengan Vue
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
      today: sDate, // Tambahan informasi tanggal untuk debugging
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

module.exports = {
  getLinkingWarning
};