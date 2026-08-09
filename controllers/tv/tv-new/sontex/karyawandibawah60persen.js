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

    // ✅ ambil tanggal kemarin
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const sDate = yesterday.toISOString().slice(0, 10);

    const result = await pool.request()
      .input("sDate", sql.VarChar(10), sDate)
      .input("pDeptID", sql.Int, 10221)
      //.execute("ltx_Sp_Target_Day");
      .execute("tlsCOBA1_test_sp_Target_Day_04022026");

    // 🔥 GROUPING PER KARYAWAN
    const dataMap = {};

    result.recordset
      .filter(row => Number(row.xTRealRate) < 50 &&   // 🔥 filter utama
        row.xHour !== null               // 🔥 filter baru (WAJIB)
      ) // 🔥 filter utama
      .forEach(row => {
        const key = row.xEmplCode;

        const group = (row.xGroup || "").toUpperCase();

        // 🔥 OPTIONAL: hanya LINE A01–A15 & B01–B15
        const isValidLine = /^SOOM SONTEX LINE (A|B)(0[1-9]|1[0-5])$/.test(group);

        // 👉 kalau mau aktifkan filter line, pakai ini:
        // if (!isValidLine) return;

        // 🔥 ambil nilai TERBURUK per karyawan
        if (!dataMap[key] || Number(row.xTRealRate) < dataMap[key].xTRealRate) {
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
            xQty: row.xQty,
            xRealRate: Number(row.xRealRate),
            xTRealRate: Number(row.xTRealRate),
            xInfo: row.xInfo
          };
        }
      });

    // 🔥 convert + sort
    const data = Object.values(dataMap)
      .sort((a, b) => a.xTRealRate - b.xTRealRate);

    res.json({
      success: true,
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