const { sql, poolPromise } = require("../../config/mssql");

exports.getSontexQty = async (req, res) => {
  try {
    const pool = await poolPromise;

    // --- Hitung tanggal kemarin (format YYYY-MM-DD) ---
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yDate = yesterday.toISOString().split("T")[0];

    // --- Kirim parameter @sDate ke stored procedure ---
    const result = await pool.request()
      .input("sDate", sql.VarChar(10), yDate)
      .execute("Sontex_Group_TV_New");

    let rows = result.recordset || [];

    // --- Filter WORKNAME + GROUP ---
    rows = rows.filter(row =>
      (
        row.xWorkName?.toUpperCase() === "STIK" ||
        row.xWorkName?.toUpperCase() === "STKB - KOMPLIT"
      ) &&
      /^SOOM SONTEX [A-L]$/i.test(row.xGroup)
    );

    // Hitung total qty
    const totalQty = rows.reduce((sum, item) => sum + (item.xQty || 0), 0);

    res.status(200).json({
      success: true,
      sDate: yDate,
      countRows: rows.length,
      totalQty,
      data: rows
    });

  } catch (err) {
    console.error("❌ Error getSontexQty:", err);
    res.status(500).json({
      success: false,
      message: "Server error",
      error: err.message
    });
  }
};

exports.getLast5DaysFinish = async (req, res) => {
  try {
    const pool = await poolPromise;
    const resultFinal = [];

    // Loop 5 hari ke belakang (seperti CI3)
    for (let i = 5; i >= 0; i--) {
      const dateObj = new Date();
      dateObj.setDate(dateObj.getDate() - i);
      const sDate = dateObj.toISOString().split("T")[0]; // YYYY-MM-DD

      // === 1. Execute Stored Procedure per Tanggal ===
      const spResult = await pool
        .request()
        .input("sDate", sql.VarChar(10), sDate)
        .execute("Sontex_Group_TV_New");

      const rows = spResult.recordset || [];

      // === 2. Ambil target dari tabel PlanningOfficeTls ===
      const targetQuery = await pool
        .request()
        .input("xDate", sql.VarChar(10), sDate)
        .query(`
          SELECT planning 
          FROM PlanningOfficeTls 
          WHERE xDate = @xDate
        `);

      const target =
        targetQuery.recordset.length > 0
          ? parseInt(targetQuery.recordset[0].planning)
          : 0;

      // === 3. Hitung TOTAL QTY (STIK + STKB - KOMPLIT) ===
      let totalQty = 0;

      rows.forEach((row) => {
        const name = row.xWorkName?.toUpperCase();
        if (name === "STIK" || name === "STKB - KOMPLIT") {
          totalQty += row.xQty || 0;
        }
      });

      // === 4. Hitung Persentase ===
      const finishPercentage =
        target > 0 ? ((totalQty / target) * 100).toFixed(2) : "0.00";

      // === 5. Masukkan ke result ===
      const formattedDate = sDate.split("-").reverse().join("-"); // opsional

      resultFinal.push({
        xDate: sDate, // format: YYYY-MM-DD
        finish: totalQty,
        finish_percentage: finishPercentage + "%",
      });
    }

    // === SEND RESPONSE ===
    res.status(200).json({
      success: true,
      days: resultFinal,
    });
  } catch (err) {
    console.error("❌ Error getLast5DaysFinish:", err);
    res.status(500).json({
      success: false,
      message: "Server error",
      error: err.message,
    });
  }
};

///////////////////////////////////////////////////////////////////////

// Helper untuk ambil data hari ini dan kelompokkan qty per karyawan
async function getEmployeeDataToday() {
  const pool = await poolPromise;

  const employeeTotals = {};

  const dateObj = new Date();
  const sDate = dateObj.toISOString().split("T")[0];

  const spResult = await pool
    .request()
    .input("sDate", sql.VarChar(10), sDate)
    .execute("Sontex_Group_TV_New");

  const rows = spResult.recordset || [];

  rows.forEach((row) => {
    const work = row.xWorkName?.toUpperCase();
    const name = row.xEmplName;
    const qty = row.xQty || 0;

    if (!name) return;

    // === FILTER SESUAI getLast5DaysFinish ===
    if (work !== "STIK" && work !== "STKB - KOMPLIT") {
      return;
    }

    if (!employeeTotals[name]) {
      employeeTotals[name] = { xEmplName: name, xQty: 0 };
    }

    employeeTotals[name].xQty += qty;
  });

  return Object.values(employeeTotals);
}

exports.getTop5 = async (req, res) => {
  try {
    const employees = await getEmployeeDataToday();

    const top5 = employees.sort((a, b) => b.xQty - a.xQty).slice(0, 5);

    return res.json({
      success: true,
      top5,
    });
  } catch (err) {
    console.error("❌ Error getTop5:", err);
    return res.status(500).json({ error: err.message });
  }
};

exports.getBottom5 = async (req, res) => {
  try {
    const employees = await getEmployeeDataToday();

    const bottom5 = employees.sort((a, b) => a.xQty - b.xQty).slice(0, 5);

    return res.json({
      success: true,
      bottom5,
    });
  } catch (err) {
    console.error("❌ Error getBottom5:", err);
    return res.status(500).json({ error: err.message });
  }
};


// sumarry all lines
exports.getSummaryAllLines = async (req, res) => {
    try {
        const pool = await poolPromise;
        const sql = require("mssql");

        const pDeptID = 10221;
        const pGroup = "SOOM SONTEX";

        // =============================================
        // PERIODE OTOMATIS (1-15 atau 16-akhir bulan) - UTC
        // =============================================
        const now = new Date(); // UTC real
        const year = now.getUTCFullYear();
        const month = now.getUTCMonth();
        const day = now.getUTCDate();

        // Tentukan periode otomatis
        let per = day <= 15 ? 1 : 2;

        let startDateUTC, endDateUTC;

        if (per === 1) {
            // Periode 1: tanggal 1 - 15
            startDateUTC = new Date(Date.UTC(year, month, 1));
            endDateUTC = new Date(Date.UTC(year, month, 15));
        } else {
            // Periode 2: tanggal 16 - akhir bulan
            startDateUTC = new Date(Date.UTC(year, month, 16));
            endDateUTC = new Date(Date.UTC(year, month + 1, 0)); // 0 = last day prev month
        }

        // Format YYYY-MM-DD untuk SQL Server
        const sbDate = startDateUTC.toISOString().split("T")[0];
        const seDate = endDateUTC.toISOString().split("T")[0];

        //console.log(`DEBUG PERIODE AUTO (${per}): ${sbDate} s/d ${seDate}`);

        // =============================================
        // CALL STORED PROCEDURE
        // =============================================
        const result = await pool
            .request()
            .input("sbDate", sql.VarChar, sbDate)
            .input("seDate", sql.VarChar, seDate)
            .input("pGroup", sql.VarChar, pGroup)
            .input("pDeptID", sql.Int, pDeptID)
            .execute("ltx_Sp_Target_Person12");

        const data = result.recordset || [];

        // =============================================
        // FILTER LINES
        // =============================================
        const allowedLines = [
            "SOOM SONTEX A","SOOM SONTEX B","SOOM SONTEX C","SOOM SONTEX D","SOOM SONTEX E",
            "SOOM SONTEX F","SOOM SONTEX G","SOOM SONTEX H","SOOM SONTEX I","SOOM SONTEX J",
            "SOOM SONTEX K","SOOM SONTEX L","SOOM SONTEX M","SOOM SONTEX N","SOOM SONTEX O",
            "SOOM SONTEX P","SOOM SONTEX Q","SOOM SONTEX R","SOOM SONTEX S",
        ];

        const filteredData = data.filter((row) =>
            allowedLines.includes(String(row.xGroup).toUpperCase())
        );

        // =============================================
        // SUMMARY PER LINE
        // =============================================
        const resultSummary = {};

        // hitung jumlah hari periode
        const totalDays =
            (endDateUTC.getTime() - startDateUTC.getTime()) /
                (1000 * 60 * 60 * 24) + 1;

        filteredData.forEach((row) => {
            let line = String(row.xGroup).toUpperCase();
            line = line.replace(/SOOM SONTEX\s+/, "SOOMSONTEX ");

            if (!resultSummary[line]) {
                resultSummary[line] = {
                    xGroup: line,
                    uniqueEmployees: new Set(),
                    totalRate: 0,
                    countRate: 0,
                    sums: Array(32).fill(0),
                };
            }

            // g01 ... g31
            for (let i = 1; i <= totalDays; i++) {
                const key = "g" + String(i).padStart(2, "0");
                resultSummary[line].sums[i] += Number(row[key] || 0);
            }

            // rate
            if (row.gRate) {
                resultSummary[line].totalRate += Number(row.gRate);
                resultSummary[line].countRate++;
            }

            resultSummary[line].uniqueEmployees.add(row.xName);
        });

        // =============================================
        // RATA-RATA & OUTPUT FORMAT
        // =============================================
        const finalSummary = [];

        for (const line in resultSummary) {
            const info = resultSummary[line];
            const totalEntries = Math.max(info.countRate, 1);

            const averages = {};

            for (let i = 1; i <= totalDays; i++) {
                const k = "g" + String(i).padStart(2, "0");
                averages[k] = parseFloat(
                    (info.sums[i] / totalEntries).toFixed(2)
                );
            }

            finalSummary.push({
                xGroup: info.xGroup,
                uniqueEmployees: info.uniqueEmployees.size,
                Rata2: parseFloat((info.totalRate / totalEntries).toFixed(2)),
                ...averages,
            });
        }

        // =============================================
        // HEADER TANGGAL
        // =============================================
        const dateHeaders = [];
        let cursor = new Date(startDateUTC);

        for (let i = 0; i < totalDays; i++) {
            dateHeaders.push(cursor.toISOString().split("T")[0]);
            cursor.setUTCDate(cursor.getUTCDate() + 1);
        }

        // =============================================
        // FINAL RESPONSE
        // =============================================
        return res.json({
            success: true,
            periode: per,
            sbDate,
            seDate,
            dateHeaders,
            summary_all_lines: finalSummary,
        });

    } catch (err) {
        console.error("❌ Error summary_all_lines:", err);
        return res.status(500).json({ error: err.message });
    }
};



///////////////////////////////////////////
async function get_all_data() {
  const pool = await poolPromise;

  const today = new Date().toISOString().split("T")[0];

  const spResult = await pool
    .request()
    .input("sDate", sql.VarChar(10), today)
    .execute("Sontex_Group_TV_New");

  const rows = spResult.recordset || [];

  // Filter khusus STIK & STKB - KOMPLIT
  return rows.filter(
    (row) =>
      row.xWorkName &&
      ["STIK", "STKB - KOMPLIT"].includes(row.xWorkName.toUpperCase())
  );
}


// ===================================================
// Fungsi mirip CI3: get_summary()
// ===================================================
exports.getSummary = async (req, res) => {
  try {
    const data = await get_all_data();

    let totalQty = 0;
    const uniqueEmployees = new Set();

    data.forEach((row) => {
      totalQty += row.xQty || 0;
      if (row.xEmplName) uniqueEmployees.add(row.xEmplName);
    });

    // Ambil target dari tabel PlanningOfficeTls
    const pool = await poolPromise;
    const today = new Date().toISOString().split("T")[0];

    const targetResult = await pool
      .request()
      .input("xDate", sql.VarChar(10), today)
      .query("SELECT planning FROM PlanningOfficeTls WHERE xDate = @xDate");

    const target =
      targetResult.recordset.length > 0
        ? parseInt(targetResult.recordset[0].planning)
        : 0;

    // Hitung persentase
    const finishPercentage =
      target > 0 ? ((totalQty / target) * 100).toFixed(2) + "%" : "0%";

    return res.json({
      success: true,
      today_finish: totalQty,
      finish_percentage: finishPercentage,
      attendance: uniqueEmployees.size,
      target: target,
    });
  } catch (err) {
    console.error("❌ Error getSummary:", err);
    return res.status(500).json({ error: err.message });
  }
};
