const {
  SummaryReceive
} = require("../../models");
const { sql, poolPromise } = require("../../config/mssql");      // DB utama
const { sql: sql2, poolPromise2 } = require("../../config/mssql2");


// ======================================================
// 1. getAllData() – mirip CI3 get_all_data()
// ======================================================
async function getAllData() {
    const pool = await poolPromise;

    const date = new Date().toISOString().split("T")[0];

    const result = await pool.request()
        .input("sDate", sql.Date, date)
        .execute("linking_Group_TV_New");

    let data = result.recordset || [];

    // Filter xLine = LINE A
    data = data.filter(r =>
        r.xLine && r.xLine.toUpperCase() === "LINE A"
    );

    return data;
}



// ======================================================
// 2. get_summary()
// ======================================================
exports.getSummary = async (req, res) => {
  try {
    const today = new Date().toISOString().split("T")[0];

    // ==================================================
    // 1️⃣ AMBIL TOTAL QTY DARI MYSQL (summary_receive)
    // ==================================================
    const summaryToday = await SummaryReceive.findOne({
      where: { x_date: today },
      attributes: ["total"]
    });

    const totalQty = summaryToday ? Number(summaryToday.total) : 0;

    // ==================================================
    // 2️⃣ AMBIL ABSENSI (DB KEDUA – QUERY RINGAN)
    // ==================================================
    const pool2 = await poolPromise2;

    const qAbsensi = await pool2.request()
      .input("today", sql.Date, today)
      .query(`
        SELECT SUM(e.xQty) AS absen
        FROM ltx_rp_prod_person AS e
        WHERE e.rDept_ID = 10161
          AND e.xDate = @today
      `);

    const attendanceToday = qAbsensi.recordset[0]?.absen ?? 0;

    // ==================================================
    // 3️⃣ AMBIL TARGET (DB UTAMA)
    // ==================================================
    const pool = await poolPromise;

    const qTarget = await pool.request()
      .input("xDate", sql.Date, today)
      .query(`
        SELECT planning 
        FROM PlanningOfficeTls 
        WHERE xDate = @xDate
      `);

    const target = qTarget.recordset.length
      ? qTarget.recordset[0].planning
      : 0;

    // ==================================================
    // 4️⃣ HITUNG PERSENTASE
    // ==================================================
    const finishPercentage =
      target > 0 ? (totalQty / target) * 100 : 0;

    // ==================================================
    // 5️⃣ RESPONSE
    // ==================================================
    res.json({
      today_finish: totalQty,
      finish_percentage: finishPercentage.toFixed(2) + "%",
      attendance: attendanceToday,
      target
    });

  } catch (err) {
    console.error("[GET SUMMARY ERROR]", err);
    res.status(500).json({ error: err.message });
  }
};
 

// ======================================================
// 3. get_top_5()
// ======================================================
exports.getTop5 = async (req, res) => {
    try {
        const data = await getAllData();

        const result = {};

        data.forEach(row => {
            if (!result[row.xEmplName]) {
                result[row.xEmplName] = { xEmplName: row.xEmplName, xQty: 0 };
            }
            result[row.xEmplName].xQty += row.xQty;
        });

        const sorted = Object.values(result).sort((a, b) => b.xQty - a.xQty);

        res.json(sorted.slice(0, 5));

    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};


// ======================================================
// 4. get_bottom_5()
// ======================================================
exports.getBottom5 = async (req, res) => {
    try {
        const data = await getAllData();

        const result = {};

        data.forEach(row => {
            if (!result[row.xEmplName]) {
                result[row.xEmplName] = { xEmplName: row.xEmplName, xQty: 0 };
            }
            result[row.xEmplName].xQty += row.xQty;
        });

        const sorted = Object.values(result).sort((a, b) => a.xQty - b.xQty);

        res.json(sorted.slice(0, 5));

    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};


// ======================================================
// 5. get_last_5_days_finish() – AMBIL DARI MYSQL
// ======================================================
exports.getLast5DaysFinish = async (req, res) => {
  try {
    // ==================================================
    // 1️⃣ AMBIL 5 HARI TERAKHIR DARI MYSQL summary_receive
    // ==================================================
    const summaries = await SummaryReceive.findAll({
      attributes: ["x_date", "total"],
      order: [["x_date", "DESC"]],
      limit: 5,
      raw: true
    });

    // kalau belum ada data sama sekali
    if (!summaries.length) {
      return res.json([]);
    }

    // ==================================================
    // 2️⃣ AMBIL TARGET DARI DB UTAMA (SQL SERVER)
    // ==================================================
    const pool = await poolPromise;

    const result = [];

    for (const row of summaries.reverse()) {
      const date = row.x_date;
      const finish = Number(row.total) || 0;

      const qTarget = await pool.request()
        .input("xDate", sql.Date, date)
        .query(`
          SELECT planning 
          FROM PlanningOfficeTls 
          WHERE xDate = @xDate
        `);

      const target = qTarget.recordset.length
        ? qTarget.recordset[0].planning
        : 0;

      const finishPercentage =
        target > 0 ? (finish / target) * 100 : 0;

      result.push({
        xDate: date,
        finish,
        target,
        finish_percentage: finishPercentage.toFixed(2) + "%"
      });
    }

    // ==================================================
    // 3️⃣ RESPONSE
    // ==================================================
    res.json(result);

  } catch (err) {
    console.error("[GET LAST 5 DAYS ERROR]", err);
    res.status(500).json({ error: err.message });
  }
};


// ======================================================
// 6. get_summary_all_lines()
// ======================================================
exports.getSummaryAllLines = async (req, res) => {
    try {
        const pool = await poolPromise;
        const sql = require("mssql");

        const pDeptID = 10161;
        const pGroup = "LINKING LINE";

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
            'LINKING LINE A01', 'LINKING LINE A02', 'LINKING LINE A03', 'LINKING LINE A04', 'LINKING LINE A05', 'LINKING LINE A06', 'LINKING LINE A07', 'LINKING LINE A08', 'LINKING LINE A09', 'LINKING LINE A10',
                    'LINKING LINE A11', 'LINKING LINE A12', 'LINKING LINE A13', 'LINKING LINE A14', 'LINKING LINE A15', 'LINKING LINE A16', 'LINKING LINE A17', 'LINKING LINE A18', 'LINKING LINE A19', 'LINKING LINE A20',
                    'LINKING LINE A21', 'LINKING LINE A22', 'LINKING LINE A23', 'LINKING LINE A24', 'LINKING LINE A25', 'LINKING LINE A26', 'LINKING LINE A27', 'LINKING LINE A28', 'LINKING LINE A29', 'LINKING LINE A30',
                    'LINKING LINE A31', 'LINKING LINE A32', 'LINKING LINE A33', 'LINKING LINE A34', 'LINKING A35'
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
            line = line.replace(/LINKING LINE\s+/, "LINKING LINE");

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