const { sql, poolPromise } = require("../../config/mssql");

// const VALID_WORKNAMES = [
//     "CUP SEAM",
//     "LO BELUM SOOM",
//     "LO.TANGAN"
// ];

// ======================================================
// 1. get_all_data()
// ======================================================
async function getAllData() {
    const pool = await poolPromise;

    // HARI INI SAJA
    const today = new Date().toISOString().split("T")[0];

    const result = await pool.request()
        .input("sDate", sql.Date, today)
        .input("pDeptID", sql.Int, 10264)
        //.query("EXEC ltx_Sp_Target_Day @sDate, @pDeptID");
        .query("EXEXC tlsCOBA1_test_sp_Target_Day_04022026 @sDate, @pDeptID");

    let data = result.recordset || [];

    // ✅ FILTER xGroup : LINE L.O A sampai LINE L.O N
    data = data.filter(r => {
        if (!r.xGroup) return false;

        const group = r.xGroup.trim().toUpperCase();

        return /^LINE L\.O [A-N]$/.test(group);
    });

    return data; // bisa kosong, tapi tetap hari ini
}


// ======================================================
// 2. get_summary()
// ======================================================
exports.getSummary = async (req, res) => {
    try {
        const data = await getAllData();

        let totalQty = 0;
        const uniqueEmployees = {};

        data.forEach(row => {
            totalQty += Number(row.xQty);
            uniqueEmployees[row.xEmplName] = true;
        });

        const today = new Date().toISOString().split("T")[0];
        const pool = await poolPromise;

        const targetQuery = await pool.request()
            .input("xDate", sql.Date, today)
            .query("SELECT planning FROM PlanningOfficeTls WHERE xDate=@xDate");

        const target = targetQuery.recordset.length
            ? Number(targetQuery.recordset[0].planning)
            : 0;

        const finishPct = target > 0 ? (totalQty / target) * 100 : 0;

        res.json({
            today_finish: totalQty,
            finish_percentage: finishPct.toFixed(2) + "%",
            attendance: Object.keys(uniqueEmployees).length,
            target
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};


// ======================================================
// 3. get_top_5()
// ======================================================
exports.getTop5 = async (req, res) => {
    try {
        const data = await getAllData();

        const map = {};

        data.forEach(row => {
            const name = row.xEmplName;
            if (!map[name]) map[name] = { xEmplName: name, xQty: 0 };

            map[name].xQty += Number(row.xQty);
        });

        const sorted = Object.values(map).sort((a, b) => b.xQty - a.xQty);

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

        const map = {};

        data.forEach(row => {
            const name = row.xEmplName;
            if (!map[name]) map[name] = { xEmplName: name, xQty: 0 };

            map[name].xQty += Number(row.xQty);
        });

        const sorted = Object.values(map).sort((a, b) => a.xQty - b.xQty);

        res.json(sorted.slice(0, 5));
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};


// ======================================================
// 5. get_last_5_days_finish()
// ======================================================
exports.getLast5DaysFinish = async (req, res) => {
  try {
    const deptID = 10264;
    const pool = await poolPromise;

    const result = [];

    // Ambil 5 hari terakhir
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);

      const sDate = d.toISOString().split("T")[0];

      const query = await pool.request()
        .input("sDate", sql.Date, sDate)
        .input("pDeptID", sql.Int, deptID)
        //.execute("ltx_Sp_Target_Day");
        .execute("tlsCOBA1_test_sp_Target_Day_04022026");

      const rows = query.recordset || [];

      // Langsung total semua qty (tanpa filter)
      const totalQty = rows.reduce(
        (sum, r) => sum + (r.xQty || 0),
        0
      );

      // Ambil target planning
      const targetQuery = await pool.request()
        .input("xDate", sql.Date, sDate)
        .query(`
          SELECT planning
          FROM PlanningOfficeTls
          WHERE xDate = @xDate
        `);

      const target =
        targetQuery.recordset.length > 0
          ? targetQuery.recordset[0].planning
          : 0;

      const finishPercentage =
        target > 0 ? (totalQty / target) * 100 : 0;

      result.push({
        xDate: sDate,
        finish: totalQty,
        finish_percentage: finishPercentage.toFixed(2) + "%"
      });
    }

    return res.json(result);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};


// ======================================================
// 6. get_summary_all_lines()
// ======================================================
exports.getSummaryAllLines = async (req, res) => {
    try {
        const pool = await poolPromise;
        const sql = require("mssql");

        const pDeptID = 10264;
        const pGroup = "LINE L.O";

        // =============================================
        // PERIODE OTOMATIS (1-15 / 16-akhir bulan)
        // =============================================
        const now = new Date();
        const year = now.getUTCFullYear();
        const month = now.getUTCMonth();
        const day = now.getUTCDate();

        const periode = day <= 15 ? 1 : 2;

        let startDateUTC, endDateUTC;

        if (periode === 1) {
            startDateUTC = new Date(Date.UTC(year, month, 1));
            endDateUTC = new Date(Date.UTC(year, month, 15));
        } else {
            startDateUTC = new Date(Date.UTC(year, month, 16));
            endDateUTC = new Date(Date.UTC(year, month + 1, 0));
        }

        const sbDate = startDateUTC.toISOString().split("T")[0];
        const seDate = endDateUTC.toISOString().split("T")[0];

        // =============================================
        // CALL STORED PROCEDURE
        // =============================================
        const result = await pool.request()
            .input("pDeptID", sql.Int, pDeptID)
            .input("pGroup", sql.VarChar, pGroup)
            .input("sbDate", sql.VarChar, sbDate)
            .input("seDate", sql.VarChar, seDate)
            .execute("ltx_Sp_Target_Person");

        const data = result.recordset || [];

        // =============================================
        // DAFTAR LINE VALID
        // =============================================
        const allowedLines = [
            "LINE L.O A", "LINE L.O B", "LINE L.O D",
            "LINE L.O E", "LINE L.O F", "LINE L.O G",
            "LINE L.O H", "LINE L.O I", "LINE L.O J",
            "LINE L.O K", "LINE L.O L", "LINE L.O M",
            "LINE L.O N", "LINE L.O O", "LINE L.O P",
        ];

        // =============================================
        // SUMMARY PER LINE (STYLE SULAM)
        // =============================================
        const summaryMap = {};

        const totalDays =
            Math.floor(
                (endDateUTC - startDateUTC) / (1000 * 60 * 60 * 24)
            ) + 1;

        data.forEach(row => {
            if (!row.xGroup) return;

            const raw = String(row.xGroup).toUpperCase();

            const foundLine = allowedLines.find(l => raw.includes(l));
            if (!foundLine) return;

            if (!summaryMap[foundLine]) {
                summaryMap[foundLine] = {
                    xGroup: foundLine,
                    uniqueEmployees: new Set(),
                    totalRate: 0,
                    countRate: 0,
                    sums: Array(totalDays + 1).fill(0)
                };
            }

            for (let i = 1; i <= totalDays; i++) {
                const k = "g" + String(i).padStart(2, "0");
                summaryMap[foundLine].sums[i] += Number(row[k] || 0);
            }

            if (row.gRate !== null) {
                summaryMap[foundLine].totalRate += Number(row.gRate);
                summaryMap[foundLine].countRate++;
            }

            summaryMap[foundLine].uniqueEmployees.add(row.xName);
        });

        // =============================================
        // FINAL OUTPUT
        // =============================================
        const summary_all_lines = Object.values(summaryMap).map(info => {
            const total = Math.max(info.countRate, 1);
            const obj = {
                xGroup: info.xGroup,
                uniqueEmployees: info.uniqueEmployees.size,
                Rata2: Math.round(info.totalRate / total)
            };

            for (let i = 1; i <= totalDays; i++) {
                const k = "g" + String(i).padStart(2, "0");
                obj[k] = parseFloat((info.sums[i] / total).toFixed(2));
            }

            return obj;
        });

        // =============================================
        // DATE HEADERS
        // =============================================
        const dateHeaders = [];
        const cursor = new Date(startDateUTC);

        for (let i = 0; i < totalDays; i++) {
            dateHeaders.push(cursor.toISOString().split("T")[0]);
            cursor.setUTCDate(cursor.getUTCDate() + 1);
        }

        // =============================================
        // RESPONSE (IDENTIK SULAM)
        // =============================================
        return res.json({
            success: true,
            periode,
            sbDate,
            seDate,
            dateHeaders,
            summary_all_lines
        });

    } catch (err) {
        console.error("❌ summary_all_lines error:", err);
        return res.status(500).json({ error: err.message });
    }
};
