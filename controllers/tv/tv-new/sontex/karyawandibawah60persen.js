const { sql, poolPromise } = require("../../../../config/mssql");   

// const getSontexWarning = async (req, res) => {
//   try {
//     const pool = await poolPromise;

//     // const today = new Date().toISOString().slice(0, 10);
//     // ✅ ambil kemarin
//     const yesterday = new Date();
//     yesterday.setDate(yesterday.getDate() - 1);
//     const sDate = yesterday.toISOString().slice(0, 10);

//     const result = await pool.request()
//       .input("sDate", sql.VarChar(10), sDate)
//       .input("pDeptID", sql.Int, 10221)
//       .execute("ltx_Sp_Target_Day");

//     const data = result.recordset
//       //.filter(row => row.xInfo === 'Warning(<0)')
//       .map(row => ({
//         xDeptName: row.xDeptName,
//         xJoinDate: row.xJoinDate,
//         xJoinMonth: row.xJoinMonth,
//         xLine: row.xLine,
//         xWorkName: row.xWorkName,
//         xPO: row.xPO,
//         xQty: row.xQty,
//         xEmplCode: row.xEmplCode,
//         xEmplName: row.xEmplName,
//         xGroup: row.xGroup,
//         xRealRate: row.xRealRate,
//         xInfo: row.xInfo
//       }));

//     res.json({ success: true, data });

//   } catch (error) {
//     console.error(error);
//     res.status(500).json({ success: false });
//   }
// };

// const getSontexWarning = async (req, res) => {
//   try {
//     const pool = await poolPromise;

//     // const today = new Date().toISOString().slice(0, 10);
//     // ✅ ambil kemarin
//     const yesterday = new Date();
//     yesterday.setDate(yesterday.getDate() - 1);
//     const sDate = yesterday.toISOString().slice(0, 10);

//     const result = await pool.request()
//       .input("sDate", sql.VarChar(10), sDate)
//       .input("pDeptID", sql.Int, 10221)
//       .execute("ltx_Sp_Target_Day");

//     const data = result.recordset
//     .filter(row => row.xTRealRate < 60) // 🔥 FILTER UTAMA
//     .map(row => ({
//     xDeptName: row.xDeptName,
//         xJoinDate: row.xJoinDate,
//         xJoinMonth: row.xJoinMonth,
//         xLine: row.xLine,
//         xWorkName: row.xWorkName,
//         xPO: row.xPO,
//         xQty: row.xQty,
//         xEmplCode: row.xEmplCode,
//         xEmplName: row.xEmplName,
//         xGroup: row.xGroup,
//         xRealRate: row.xRealRate,
//         xTRealRate: row.xTRealRate,
//         xInfo: row.xInfo
//   }));

//     res.json({ success: true, data });

//   } catch (error) {
//     console.error(error);
//     res.status(500).json({ success: false });
//   }
// };


const getSontexWarning = async (req, res) => {
  try {
    const pool = await poolPromise;

    // ✅ Ubah ke tanggal hari ini (sekarang)
    const today = new Date();
    // Jika server menggunakan UTC, pastikan formatnya tetap lokal jika perlu, 
    // tetapi standar ISO slice(0, 10) biasanya sudah cukup untuk format YYYY-MM-DD
    const sDate = today.toISOString().slice(0, 10);

    const result = await pool.request()
      .input("sDate", sql.VarChar(10), sDate)
      .input("pDeptID", sql.Int, 10221)
      //.execute("ltx_Sp_Target_Day");
      .execute("tlsCOBA1_test_sp_Target_Day_04022026");

    // 🔥 GROUPING PER KARYAWAN
    const dataMap = {};

    result.recordset
      .filter(row => 
        Number(row.xTRealRate) < 50 &&   // 🔥 filter utama rate < 50%
        row.xHour !== null               // 🔥 filter jam tidak kosong
      )
      .forEach(row => {
        const key = row.xEmplCode;
        const group = (row.xGroup || "").toUpperCase();

        // 🔥 Ambil nilai TERBURUK (paling rendah) per karyawan untuk dilaporkan
        if (!dataMap[key] || Number(row.xTRealRate) < dataMap[key].xTRealRate) {
          dataMap[key] = {
            xDeptName: row.xDeptName,
            xJoinDate: row.xJoinDate,
            xJoinMonth: row.xJoinMonth,
            xLine: row.xLine,
            xEmplCode: row.xEmplCode,
            xEmplName: row.xEmplName,
            xGroup: row.xGroup,
            xQty: row.xQty,
            xRealRate: Number(row.xRealRate),
            xTRealRate: Number(row.xTRealRate),
            xInfo: row.xInfo
          };
        }
      });

    // 🔥 convert ke array + sort dari yang terendah
    const data = Object.values(dataMap)
      .sort((a, b) => a.xTRealRate - b.xTRealRate);

    res.json({
      success: true,
      today: sDate, // Tambahan info tanggal hari ini di response
      total: data.length,
      data
    });

  } catch (error) {
    console.error("Error getSontexWarning:", error);
    res.status(500).json({
      success: false,
      message: "Internal Server Error"
    });
  }
};


module.exports = {
  getSontexWarning
};