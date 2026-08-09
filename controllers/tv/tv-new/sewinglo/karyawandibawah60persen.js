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

const getSewingloWarning = async (req, res) => {
  try {
    const pool = await poolPromise;

    // ✅ ambil tanggal kemarin
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const sDate = yesterday.toISOString().slice(0, 10);

    const result = await pool.request()
      .input("sDate", sql.VarChar(10), sDate)
      .input("pDeptID", sql.Int, 10264)
      //.execute("ltx_Sp_Target_Day");
      .execute("tlsCOBA1_test_sp_Target_Day_04022026");

    // 🔥 GROUPING PER KARYAWAN
    const dataMap = {};

    result.recordset
      .filter(row => Number(row.xTRealRate) < 50 &&   // 🔥 filter utama
        row.xHour !== null               // 🔥 filter baru (WAJIB)
       )
      .forEach(row => {
        const key = row.xEmplCode;

        // 🔥 kalau belum ada → ambil
        if (!dataMap[key]) {
          dataMap[key] = {
            xDeptName: row.xDeptName,
            xJoinDate: row.xJoinDate,
            xJoinMonth: row.xJoinMonth,
            xLine: row.xLine,
            xEmplCode: row.xEmplCode,
            xEmplName: row.xEmplName,
            xGroup: row.xGroup,
            // xWorkName: row.xWorkName,
            // xPO: row.xPO,
            xRealRate: Number(row.xRealRate),
            xTRealRate: Number(row.xTRealRate),
            xInfo: row.xInfo
          };
        }
      });

    // 🔥 convert + sort (paling jelek dulu)
    const data = Object.values(dataMap)
      .sort((a, b) => a.xTRealRate - b.xTRealRate);

    res.json({
      success: true,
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