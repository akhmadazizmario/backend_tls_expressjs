const { sql, poolPromise } = require("../../config/mssql");

// ======================================================
// Helper: daftar xWorkName yang valid
// ======================================================
// const VALID_WORKNAMES = [
//     'STIK 24','STIK 26','STIK 06','STIK 07','STIK 10','STIK 11','STIK 12','STIK 14',
//     'STIK 15','STIK 16','STIK 17','STIK 18','STIK 20','STIK 21','STIK 22','STIK 23',
//     'STIK 13','STIK 05','STIK 08','STIK 17','STIK 02','STIK 09','STIK 03','STIK 19',
//     'STIK 25','STIK 27','STIK 34','STIK 28','STIK 29','STIK 30','STIK 31','STIK 32',
//     'STIK 33','STIK 04'
// ];

// ======================================================
// 1. get_all_data1 (versi Express tanpa session CI3)
// ======================================================
async function getAllData1() {
    const pool = await poolPromise;

    // HARI INI SAJA
    const today = new Date().toISOString().split("T")[0];

    const result = await pool.request()
        .input("sDate", sql.Date, today)
        .query("EXEC Sontex_Group_TV_New @sDate");

    let data = result.recordset || [];

    // ✅ FILTER STIK LANGSUNG (TANPA ARRAY)
    data = data.filter(r =>
        r.xWorkName && (
            r.xWorkName.toUpperCase() === "STIK 24" ||
            r.xWorkName.toUpperCase() === "STIK 26" ||
            r.xWorkName.toUpperCase() === "STIK 06" ||
            r.xWorkName.toUpperCase() === "STIK 07" ||
            r.xWorkName.toUpperCase() === "STIK 10" ||
            r.xWorkName.toUpperCase() === "STIK 11" ||
            r.xWorkName.toUpperCase() === "STIK 12" ||
            r.xWorkName.toUpperCase() === "STIK 14" ||
            r.xWorkName.toUpperCase() === "STIK 15" ||
            r.xWorkName.toUpperCase() === "STIK 16" ||
            r.xWorkName.toUpperCase() === "STIK 17" ||
            r.xWorkName.toUpperCase() === "STIK 18" ||
            r.xWorkName.toUpperCase() === "STIK 20" ||
            r.xWorkName.toUpperCase() === "STIK 21" ||
            r.xWorkName.toUpperCase() === "STIK 22" ||
            r.xWorkName.toUpperCase() === "STIK 23" ||
            r.xWorkName.toUpperCase() === "STIK 13" ||
            r.xWorkName.toUpperCase() === "STIK 05" ||
            r.xWorkName.toUpperCase() === "STIK 08" ||
            r.xWorkName.toUpperCase() === "STIK 02" ||
            r.xWorkName.toUpperCase() === "STIK 09" ||
            r.xWorkName.toUpperCase() === "STIK 03" ||
            r.xWorkName.toUpperCase() === "STIK 19" ||
            r.xWorkName.toUpperCase() === "STIK 25" ||
            r.xWorkName.toUpperCase() === "STIK 27" ||
            r.xWorkName.toUpperCase() === "STIK 34" ||
            r.xWorkName.toUpperCase() === "STIK 28" ||
            r.xWorkName.toUpperCase() === "STIK 29" ||
            r.xWorkName.toUpperCase() === "STIK 30" ||
            r.xWorkName.toUpperCase() === "STIK 31" ||
            r.xWorkName.toUpperCase() === "STIK 32" ||
            r.xWorkName.toUpperCase() === "STIK 33" ||
            r.xWorkName.toUpperCase() === "STIK 04"
        )
    );

    return data; // hari ini saja
}

// ======================================================
// 2. get_summary1
// ======================================================
exports.getSummary1 = async (req, res) => {
    try {
        const data = await getAllData1();

        let totalQty = 0;
        const uniqueEmployees = {};

        data.forEach(row => {
            totalQty += row.xQty;
            uniqueEmployees[row.xEmplName] = true;
        });

        const today = new Date().toISOString().split("T")[0];

        const pool = await poolPromise;
        const targetQuery = await pool.request()
            .input("xDate", sql.Date, today)
            .query("SELECT TOP 1 planning FROM PlanningOfficeTls WHERE xDate=@xDate");

        const target = targetQuery.recordset.length > 0
            ? targetQuery.recordset[0].planning
            : 0;

        const finishPercentage = target > 0 ? (totalQty / target) * 100 : 0;

        res.json({
            today_finish: totalQty,
            finish_percentage: finishPercentage.toFixed(2) + "%",
            attendance: Object.keys(uniqueEmployees).length,
            target
        });

    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};


// ======================================================
// 3. get_top_51
// ======================================================
exports.getTop51 = async (req, res) => {
    try {
        const data = await getAllData1();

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
// 4. get_bottom_51
// ======================================================
exports.getBottom51 = async (req, res) => {
    try {
        const data = await getAllData1();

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
// 5. get_last_5_days_finish1
// ======================================================
exports.getLast5DaysFinish1 = async (req, res) => {
    try {
        const deptID = 10221;
        const pool = await poolPromise;

        const result = [];

        // Ambil 5 hari terakhir (4 → 0)
        for (let i = 5; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);

            const sDate = d.toISOString().split("T")[0];

            const query = await pool.request()
                .input("sDate", sql.Date, sDate)
                .input("pDeptID", sql.Int, deptID)
                //.execute("ltx_Sp_Target_Day");
                .execute("tlsCOBA1_test_sp_Target_Day_04022026");

            let rows = query.recordset || [];

            // Filter hanya SULAM
            const filtered = rows.filter(
                r =>
        r.xWorkName && (
            r.xWorkName.toUpperCase() === "STIK 24" ||
            r.xWorkName.toUpperCase() === "STIK 26" ||
            r.xWorkName.toUpperCase() === "STIK 06" ||
            r.xWorkName.toUpperCase() === "STIK 07" ||
            r.xWorkName.toUpperCase() === "STIK 10" ||
            r.xWorkName.toUpperCase() === "STIK 11" ||
            r.xWorkName.toUpperCase() === "STIK 12" ||
            r.xWorkName.toUpperCase() === "STIK 14" ||
            r.xWorkName.toUpperCase() === "STIK 15" ||
            r.xWorkName.toUpperCase() === "STIK 16" ||
            r.xWorkName.toUpperCase() === "STIK 17" ||
            r.xWorkName.toUpperCase() === "STIK 18" ||
            r.xWorkName.toUpperCase() === "STIK 20" ||
            r.xWorkName.toUpperCase() === "STIK 21" ||
            r.xWorkName.toUpperCase() === "STIK 22" ||
            r.xWorkName.toUpperCase() === "STIK 23" ||
            r.xWorkName.toUpperCase() === "STIK 13" ||
            r.xWorkName.toUpperCase() === "STIK 05" ||
            r.xWorkName.toUpperCase() === "STIK 08" ||
            r.xWorkName.toUpperCase() === "STIK 02" ||
            r.xWorkName.toUpperCase() === "STIK 09" ||
            r.xWorkName.toUpperCase() === "STIK 03" ||
            r.xWorkName.toUpperCase() === "STIK 19" ||
            r.xWorkName.toUpperCase() === "STIK 25" ||
            r.xWorkName.toUpperCase() === "STIK 27" ||
            r.xWorkName.toUpperCase() === "STIK 34" ||
            r.xWorkName.toUpperCase() === "STIK 28" ||
            r.xWorkName.toUpperCase() === "STIK 29" ||
            r.xWorkName.toUpperCase() === "STIK 30" ||
            r.xWorkName.toUpperCase() === "STIK 31" ||
            r.xWorkName.toUpperCase() === "STIK 32" ||
            r.xWorkName.toUpperCase() === "STIK 33" ||
            r.xWorkName.toUpperCase() === "STIK 04"
        )
            );

            const totalQty = filtered.reduce((sum, r) => sum + r.xQty, 0);

            // Ambil target
            const targetQuery = await pool.request()
                .input("xDate", sql.Date, sDate)
                .query("SELECT planning FROM PlanningOfficeTls WHERE xDate = @xDate");

            const target = targetQuery.recordset.length > 0
                ? targetQuery.recordset[0].planning
                : 0;

            const finishPercentage = target > 0 ? (totalQty / target) * 100 : 0;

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
// 6. get_summary_all_lines1
// ======================================================
exports.getSummaryAllLines1 = async (req, res) => {
    try {
        const pool = await poolPromise;
        const sql = require("mssql");

        const pDeptID = 10221;
        const pGroup = "SOOM SONTEX STICK";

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
            "SOOM SONTEX STICK A", "SOOM SONTEX STICK B", "SOOM SONTEX STICK D",
            "SOOM SONTEX STICK E", "SOOM SONTEX STICK F", "SOOM SONTEX STICK G",
            "SOOM SONTEX STICK H", "SOOM SONTEX STICK I", "SOOM SONTEX STICK J",
            "SOOM SONTEX STICK K", "SOOM SONTEX STICK L", "SOOM SONTEX STICK M",
            "SOOM SONTEX STICK N", "SOOM SONTEX STICK O", "SOOM SONTEX STICK P",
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
