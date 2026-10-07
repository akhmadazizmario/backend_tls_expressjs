const { sql, poolPromise } = require("../../config/mssql");

// ======================================================
// 1. get_all_data()
// ======================================================
async function getAllData() {
    const deptID = 10266;

    const pool = await poolPromise;

    // Ambil tanggal hari ini
    const today = new Date().toISOString().split("T")[0];

    const result = await pool.request()
        .input("sDate", sql.Date, today)
        .input("pDeptID", sql.Int, deptID)
        //.execute("ltx_Sp_Target_Day");
        .execute("tlsCOBA1_test_sp_Target_Day_04022026");

    let data = result.recordset || [];

    // Filter xWorkName = SULAM
    data = data.filter(r => r.xWorkName && r.xWorkName.toUpperCase() === "SULAM");

    return data; // Bisa kosong, tapi tetap return hari ini saja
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
            totalQty += row.xQty;
            uniqueEmployees[row.xEmplName] = true;
        });

        const today = new Date().toISOString().split("T")[0];
        const pool = await poolPromise;

        // Ambil target
        const targetQuery = await pool.request()
            .input("xDate", sql.Date, today)
            .query("SELECT TOP 1 planning FROM PlanningOfficeTls WHERE xDate = @xDate");

        const target = targetQuery.recordset.length > 0
            ? targetQuery.recordset[0].planning
            : 0;

        const finishPercentage = target > 0 ? (totalQty / target) * 100 : 0;

        return res.json({
            today_finish: totalQty,
            finish_percentage: finishPercentage.toFixed(2) + "%",
            attendance: Object.keys(uniqueEmployees).length,
            target: target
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

        const result = {};

        data.forEach(row => {
            if (!result[row.xEmplName]) {
                result[row.xEmplName] = { xEmplName: row.xEmplName, xQty: 0 };
            }
            result[row.xEmplName].xQty += row.xQty;
        });

        const sorted = Object.values(result).sort((a, b) => b.xQty - a.xQty);

        return res.json(sorted.slice(0, 5));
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

        return res.json(sorted.slice(0, 5));
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// ======================================================
// 5. get_last_5_days_finish()
// ======================================================
exports.getLast5DaysFinish = async (req, res) => {
    try {
        const deptID = 10266;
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
            const filtered = rows.filter(r =>
                r.xWorkName && r.xWorkName.toUpperCase() === "SULAM"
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
// 6. get_summary_all_lines()
// ======================================================
// exports.getSummaryAllLines = async (req, res) => {
//     try {
//         const pDeptID = 10266;
//         const pGroup = "SULAM";

//         // Tentukan tanggal auto
//         const today = new Date();
//         const day = today.getDate();
//         const year = today.getFullYear();
//         const month = String(today.getMonth() + 1).padStart(2, "0");

//         const sbDate = day <= 15
//             ? `${year}-${month}-01`
//             : `${year}-${month}-16`;

//         const lastDay = new Date(year, month, 0).getDate();
//         const seDate = day <= 15
//             ? `${year}-${month}-15`
//             : `${year}-${month}-${lastDay}`;

//         const pool = await poolPromise;

//         const query = await pool.request()
//             .input("sbDate", sql.Date, sbDate)
//             .input("seDate", sql.Date, seDate)
//             .input("pGroup", sql.VarChar, pGroup)
//             .input("pDeptID", sql.Int, pDeptID)
//             .execute("ltx_Sp_Target_Person");

//         const data = query.recordset || [];

//         // Filter line SULAM A–T
//         const filteredData = data.filter(row =>
//             row.xGroup &&
//             /^SULAM\.[A-T]$/.test(row.xGroup.toUpperCase())
//         );

//         const result = {};

//         filteredData.forEach(row => {
//             const line = row.xGroup;

//             if (!result[line]) {
//                 result[line] = {
//                     xGroup: line,
//                     uniqueEmployees: {},
//                     totalRate: 0,
//                     countRate: 0,
//                     sums: Array(16).fill(0),
//                 };
//             }

//             // Sum g01–g15
//             for (let i = 1; i <= 15; i++) {
//                 const key = "g" + String(i).padStart(2, "0");
//                 result[line].sums[i] += Number(row[key]);
//             }

//             if (row.gRate) {
//                 result[line].totalRate += Number(row.gRate);
//                 result[line].countRate++;
//             }

//             result[line].uniqueEmployees[row.xName] = true;
//         });

//         const summary = Object.values(result).map(info => {
//             const totalEntries = Math.max(info.countRate, 1);
//             const averages = {};

//             for (let i = 1; i <= 15; i++) {
//                 averages["g" + String(i).padStart(2, "0")] =
//                     Number((info.sums[i] / totalEntries).toFixed(2));
//             }

//             return {
//                 xGroup: info.xGroup,
//                 uniqueEmployees: Object.keys(info.uniqueEmployees).length,
//                 Rata2: Number((info.totalRate / totalEntries).toFixed(2)),
//                 ...averages
//             };
//         });

//         return res.json(summary);

//     } catch (e) {
//         res.status(500).json({ error: e.message });
//     }
// };
// sumarry all lines
exports.getSummaryAllLines = async (req, res) => {
    try {
        const pool = await poolPromise;
        const sql = require("mssql");

        const pDeptID = 10266;
        const pGroup = "SULAM";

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
            .execute("ltx_Sp_Target_Person");

        const data = result.recordset || [];

        // =============================================
        // FILTER LINES
        // =============================================
        const allowedLines = [
            'SULAM.A', 'SULAM.B', 'SULAM.C', 'SULAM.D', 'SULAM.E', 'SULAM.F', 'SULAM.G', 'SULAM.H', 'SULAM.I', 'SULAM.J',
            'SULAM.K', 'SULAM.L', 'SULAM.M', 'SULAM.N', 'SULAM.O', 'SULAM.P', 'SULAM.Q', 'SULAM.R', 'SULAM.S', 'SULAM.T'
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
            line = line.replace(/SULAM\s+/, "SULAM");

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