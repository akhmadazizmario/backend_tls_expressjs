const xmlbuilder = require('xmlbuilder');
const sql = require('mssql');
const { poolPromise } = require('../../../config/mssql');

// ----------------------------------------------------------------------------------------------
// GET /api/planning-prod/source
// Katalog kandidat yang bisa direncanakan.
// ----------------------------------------------------------------------------------------------
exports.getSourceItems = async (req, res, next) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request().query(`
            WITH BaseData AS (
    SELECT
        t.xPO,
        p.xProdNote,
        ISNULL(NULLIF(LEFT(p.xProdNote, CHARINDEX('-', p.xProdNote + '-') - 1), ''), 
               LEFT(t.xPO, CHARINDEX('-', t.xPO + '-') - 1)) AS xMark,
        SUBSTRING(t.xPO, CHARINDEX('-', t.xPO + '-') + 1, LEN(t.xPO)) AS xSuffix,
        t.rDept_ID,
        t.rWork_ID,
        w.xName AS nama_work,
        d.xName AS nama_dept,
        t.xTarget,
        CASE
            WHEN t.rDept_ID = 10161 THEN 'Linking'
            WHEN t.rDept_ID = 10181 AND t.rWork_ID IN (32622, 32793, 32149) THEN 'Lo'
            WHEN t.rDept_ID = 10115 AND t.rWork_ID IN (32844) THEN 'Steam'
            WHEN t.rDept_ID = 10182 AND t.rWork_ID IN (32190, 32885) THEN 'CBS'
            WHEN t.rDept_ID = 10114 AND t.rWork_ID IN (34105, 34106) THEN 'Sewing'
            WHEN t.rDept_ID = 10221 AND t.rWork_ID IN (32139, 32143, 33467, 34098, 32396) THEN 'Soom Sontex'
            WHEN t.rDept_ID = 10265 AND t.rWork_ID IN (34099, 34100) THEN 'QC Lampu'
            WHEN t.rDept_ID = 10266 AND t.rWork_ID IN (34097, 33489) THEN 'Sulam'
        END AS proses,
        CASE WHEN t.rDept_ID = 10266 AND t.rWork_ID IN (34097, 33489) THEN 1 ELSE 0 END AS default_hanya_7jam,
        -- Menandai urutan data per xMark + rDept_ID + rWork_ID (1 = paling baru berdasarkan sLastUpdate)
        ROW_NUMBER() OVER (
            PARTITION BY 
                ISNULL(NULLIF(LEFT(p.xProdNote, CHARINDEX('-', p.xProdNote + '-') - 1), ''), 
                       LEFT(t.xPO, CHARINDEX('-', t.xPO + '-') - 1)),
                t.rDept_ID,
                t.rWork_ID
            ORDER BY t.sLastUpdate DESC -- DIUBAH: Mengurutkan dari sLastUpdate yang paling baru
        ) AS rn
    FROM ltx_target t
    LEFT JOIN pt_prod AS p ON t.xPO = p.xPO
    LEFT JOIN zt_working AS w ON w.sID = t.rWork_ID
    LEFT JOIN zt_dept AS d ON d.sID = t.rDept_ID
    WHERE
        p.sStatus = 6
        AND p.xIsDone = 0
        AND (
            t.rDept_ID = 10161
            OR (t.rDept_ID = 10181 AND t.rWork_ID IN (32622, 32793, 32149))
            OR (t.rDept_ID = 10115 AND t.rWork_ID IN (32844))
            OR (t.rDept_ID = 10182 AND t.rWork_ID IN (32190, 32885))
            OR (t.rDept_ID = 10114 AND t.rWork_ID IN (34105, 34106))
            OR (t.rDept_ID = 10221 AND t.rWork_ID IN (32139, 32143, 33467, 34098, 32396))
            OR (t.rDept_ID = 10265 AND t.rWork_ID IN (34099, 34100))
            OR (t.rDept_ID = 10266 AND t.rWork_ID IN (34097, 33489))
        )
)
SELECT
    -- Menggabungkan xMark dengan suffix menggunakan FOR XML PATH
    MAX(xMark) + ' (' + STUFF((
        SELECT '/' + b2.xSuffix
        FROM BaseData b2
        WHERE b2.xMark = BaseData.xMark 
          AND b2.rDept_ID = BaseData.rDept_ID 
          AND b2.rWork_ID = BaseData.rWork_ID
        GROUP BY b2.xSuffix
        ORDER BY b2.xSuffix
        FOR XML PATH('')
    ), 1, 1, '') + ')' AS xPO,
    MAX(xProdNote) AS xProdNote,
    MAX(xMark) AS xMark,
    rDept_ID,
    rWork_ID,
    MAX(nama_work) AS nama_work,
    MAX(nama_dept) AS nama_dept,
    -- Ambil nilai target hanya dari baris terbaru (rn = 1)
    MAX(CASE WHEN rn = 1 THEN xTarget END) AS xTarget,
    MAX(proses) AS proses,
    MAX(default_hanya_7jam) AS default_hanya_7jam
FROM BaseData
--WHERE xMark = '521374'
GROUP BY xMark, rDept_ID, rWork_ID
ORDER BY 
    MAX(xMark),
    CASE
        WHEN rDept_ID = 10161 THEN 1                        
        WHEN rDept_ID = 10181 AND rWork_ID IN (32622, 32793, 32149) THEN 2            
        WHEN rDept_ID = 10115 AND rWork_ID IN (32844) THEN 3                          
        WHEN rDept_ID = 10182 AND rWork_ID IN (32190, 32885) THEN 4                          
        WHEN rDept_ID = 10114 AND rWork_ID IN (34105, 34106) THEN 5                          
        WHEN rDept_ID = 10221 AND rWork_ID IN (32139, 32143, 33467, 34098, 32396) THEN 6    
        WHEN rDept_ID = 10265 AND rWork_ID IN (34099, 34100) THEN 7                          
        WHEN rDept_ID = 10266 AND rWork_ID IN (34097, 33489) THEN 8                          
        ELSE 9
    END;
        `);
        return res.json({ success: true, data: result.recordset });
    } catch (err) {
        return next(err);
    }
};

// ----------------------------------------------------------------------------------------------
// GET /api/planning-prod/teams
// ----------------------------------------------------------------------------------------------
exports.getTeams = async (req, res, next) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request().query(`
            SELECT id, nama_team, jml_org, rDept
            FROM planning_team_tls_20260911
            ORDER BY nama_team;
        `);
        return res.json({ success: true, data: result.recordset });
    } catch (err) {
        return next(err);
    }
};

// ----------------------------------------------------------------------------------------------
// GET /api/planning-prod/list
// Ringkasan planning per item (dipakai badge status di katalog & daftar di tab UPDATE).
// ----------------------------------------------------------------------------------------------
exports.getPlanningList = async (req, res, next) => {
    try {
        const { xPO, xMark, tgl_dari, tgl_sampai } = req.query;
        const pool = await poolPromise;
        const request = pool.request();

        let where = tgl_dari ? 'WHERE 1=1' : 'WHERE p.tgl_plan >= CAST(GETDATE() AS DATE)';

        if (xPO) { request.input('xPO', sql.NVarChar(100), xPO); where += ' AND p.xPO = @xPO'; }
        if (xMark) { request.input('xMark', sql.NVarChar(100), xMark); where += ' AND p.xMark = @xMark'; }
        if (tgl_dari) { request.input('tgl_dari', sql.Date, tgl_dari); where += ' AND p.tgl_plan >= @tgl_dari'; }
        if (tgl_sampai) { request.input('tgl_sampai', sql.Date, tgl_sampai); where += ' AND p.tgl_plan <= @tgl_sampai'; }

        const result = await request.query(`
            SELECT
                p.xPO, p.xProdNote, p.xMark, p.rDept_ID, p.rWork_ID, w.xName AS nama_work,
                MAX(p.xTarget) AS xTarget, SUM(p.qty_plan_perteam) AS qty_plan_total,
                MIN(p.tgl_plan) AS tgl_mulai, MAX(p.tgl_plan) AS tgl_selesai,
                COUNT(DISTINCT p.tgl_plan) AS jml_hari, COUNT(DISTINCT p.team_id) AS jml_team,
                MAX(CASE WHEN p.worker_14jam IS NOT NULL THEN 1 ELSE 0 END) AS hitung_14jam
            FROM planning_prod_tls_20260911 p
            LEFT JOIN zt_working AS w ON w.sID = p.rWork_ID
            ${where}
            GROUP BY p.xPO, p.xProdNote, p.xMark, p.rDept_ID, p.rWork_ID, w.xName
            ORDER BY MIN(p.tgl_plan);
        `);
        return res.json({ success: true, data: result.recordset });
    } catch (err) {
        return next(err);
    }
};

// ----------------------------------------------------------------------------------------------
// GET /api/planning-prod/planned-dates?xPO=&xMark=&rDept_ID=&rWork_ID=
// Daftar tanggal yang SUDAH terpakai untuk item ini (>= hari ini).
// Dipakai form CREATE untuk menolak tanggal yang sudah pernah dibuat.
// ----------------------------------------------------------------------------------------------
exports.getPlannedDates = async (req, res, next) => {
    try {
        const { xPO, xMark, rDept_ID, rWork_ID } = req.query;
        if (!xPO || !xMark || !rDept_ID || !rWork_ID) return res.status(400).json({ success: false, message: 'Invalid params.' });

        const pool = await poolPromise;
        const result = await pool.request()
            .input('xPO', sql.NVarChar(100), xPO).input('xMark', sql.NVarChar(100), xMark)
            .input('rDept_ID', sql.Int, rDept_ID).input('rWork_ID', sql.Int, rWork_ID)
            .query(`
                SELECT DISTINCT CONVERT(VARCHAR(10), tgl_plan, 23) AS tgl_plan
                FROM planning_prod_tls_20260911
                WHERE xPO = @xPO AND xMark = @xMark AND rDept_ID = @rDept_ID AND rWork_ID = @rWork_ID
                ORDER BY tgl_plan;
            `);
        return res.json({ success: true, data: result.recordset.map((r) => r.tgl_plan) });
    } catch (err) {
        return next(err);
    }
};

// ----------------------------------------------------------------------------------------------
// GET /api/planning-prod/detail-days?xPO=&xMark=&rDept_ID=&rWork_ID=[&tgl_dari=&tgl_sampai=]
// Isi planning PER TANGGAL (beserta alokasi team & qty-nya). Dipakai form UPDATE.
// ----------------------------------------------------------------------------------------------
exports.getPlanningDetailDays = async (req, res, next) => {
    try {
        const { xPO, xMark, rDept_ID, rWork_ID, tgl_dari, tgl_sampai } = req.query;
        if (!xPO || !xMark || !rDept_ID || !rWork_ID) return res.status(400).json({ success: false, message: 'Invalid params' });

        const pool = await poolPromise;
        const request = pool.request()
            .input('xPO', sql.NVarChar(100), xPO).input('xMark', sql.NVarChar(100), xMark)
            .input('rDept_ID', sql.Int, rDept_ID).input('rWork_ID', sql.Int, rWork_ID);

        let rangeClause = '';
        if (tgl_dari && tgl_sampai) {
            request.input('tgl_dari', sql.Date, tgl_dari).input('tgl_sampai', sql.Date, tgl_sampai);
            rangeClause = ' AND p.tgl_plan BETWEEN @tgl_dari AND @tgl_sampai';
        }

        const result = await request.query(`
            SELECT
                p.id, p.xPO, p.xProdNote, p.xMark, p.rDept_ID, p.rWork_ID, w.xName AS nama_work, p.xTarget,
                CONVERT(VARCHAR(10), p.tgl_plan, 23) AS tgl_plan,
                p.team_id, t.nama_team, t.jml_org,
                p.qty_plan_perteam, p.worker_7jam, p.worker_14jam
            FROM planning_prod_tls_20260911 p
            INNER JOIN planning_team_tls_20260911 t ON t.id = p.team_id
            LEFT JOIN zt_working AS w ON w.sID = p.rWork_ID
            WHERE p.xPO = @xPO AND p.xMark = @xMark AND p.rDept_ID = @rDept_ID AND p.rWork_ID = @rWork_ID ${rangeClause}
            ORDER BY p.tgl_plan, t.nama_team;
        `);

        const rows = result.recordset;
        if (rows.length === 0) return res.json({ success: true, data: null });

        const daysMap = new Map();
        let hitung_14jam = false;
        for (const r of rows) {
            if (r.worker_14jam !== null && r.worker_14jam !== undefined) hitung_14jam = true;
            if (!daysMap.has(r.tgl_plan)) daysMap.set(r.tgl_plan, { tgl_plan: r.tgl_plan, teams: [] });
            daysMap.get(r.tgl_plan).teams.push({
                plan_id: r.id,
                team_id: r.team_id, nama_team: r.nama_team, jml_org: r.jml_org,
                qty_plan_perteam: r.qty_plan_perteam, worker_7jam: r.worker_7jam, worker_14jam: r.worker_14jam,
            });
        }

        return res.json({
            success: true,
            data: {
                xPO: rows[0].xPO, xProdNote: rows[0].xProdNote, xMark: rows[0].xMark,
                rDept_ID: rows[0].rDept_ID, rWork_ID: rows[0].rWork_ID, nama_work: rows[0].nama_work,
                xTarget: rows[0].xTarget, hitung_14jam, days: Array.from(daysMap.values()),
            },
        });
    } catch (err) {
        return next(err);
    }
};

// ----------------------------------------------------------------------------------------------
// GET /api/planning-prod/capacity-detail
// Query: tgl_dari, tgl_sampai (wajib), exclude_* (opsional, dipakai saat UPDATE).
// Catatan: saat UPDATE, yang di-exclude hanya baris item tsb DI DALAM rentang yang sedang
// dilihat, karena hanya baris itu yang akan diganti. Ini sudah otomatis karena join-nya
// dibatasi BETWEEN @tgl_dari AND @tgl_sampai.
// ----------------------------------------------------------------------------------------------
exports.getCapacityDetail = async (req, res, next) => {
    try {
        const { tgl_dari, tgl_sampai, exclude_xPO, exclude_xMark, exclude_rDept_ID, exclude_rWork_ID } = req.query;
        if (!tgl_dari || !tgl_sampai) return res.status(400).json({ success: false, message: 'Tgl wajib' });

        const pool = await poolPromise;
        const request = pool.request().input('tgl_dari', sql.Date, tgl_dari).input('tgl_sampai', sql.Date, tgl_sampai);

        let excludeClause = '';
        if (exclude_xPO && exclude_xMark && exclude_rDept_ID && exclude_rWork_ID) {
            request.input('ex_xPO', sql.NVarChar(100), exclude_xPO).input('ex_xMark', sql.NVarChar(100), exclude_xMark)
                   .input('ex_rDept_ID', sql.Int, exclude_rDept_ID).input('ex_rWork_ID', sql.Int, exclude_rWork_ID);
            excludeClause = ` AND NOT (p.xPO = @ex_xPO AND p.xMark = @ex_xMark AND p.rDept_ID = @ex_rDept_ID AND p.rWork_ID = @ex_rWork_ID)`;
        }

        const result = await request.query(`
            SELECT
                team.id AS team_id, team.nama_team, team.jml_org,
                CONVERT(VARCHAR(10), p.tgl_plan, 23) AS tgl_plan,
                p.xPO, p.xProdNote, p.xMark, p.rDept_ID, p.rWork_ID, w.xName AS nama_work,
                p.qty_plan_perteam, p.worker_7jam, p.worker_14jam
            FROM planning_team_tls_20260911 team
            LEFT JOIN planning_prod_tls_20260911 p ON p.team_id = team.id AND p.tgl_plan BETWEEN @tgl_dari AND @tgl_sampai ${excludeClause}
            LEFT JOIN zt_working AS w ON w.sID = p.rWork_ID
            ORDER BY team.nama_team, p.tgl_plan;
        `);
        return res.json({ success: true, data: result.recordset });
    } catch (err) {
        return next(err);
    }
};

// ----------------------------------------------------------------------------------------------
// POST /api/planning-prod/create
// ----------------------------------------------------------------------------------------------
exports.createPlanning = async (req, res, next) => {
    try {
        const validation = validateItems(req.body.items);
        if (validation) return res.status(400).json({ success: false, message: validation });

        const pool = await poolPromise;
        await pool.request()
            .input('XmlData', sql.Xml, buildPlanningXml(req.body.items))
            .execute('usp_CreatePlanningProdppctlsi');

        return res.json({ success: true, message: 'Planning baru berhasil dibuat.' });
    } catch (err) {
        return handleSpError(err, res, next);
    }
};

// ----------------------------------------------------------------------------------------------
// POST /api/planning-prod/update
// Body: sama dengan /create. Bedanya, semua tanggal yang dikirim HARUS sudah ada.
// Tanggal yang tidak dikirim tidak akan disentuh.
// ----------------------------------------------------------------------------------------------
exports.updatePlanning = async (req, res, next) => {
    try {
        const validation = validateItems(req.body.items);
        if (validation) return res.status(400).json({ success: false, message: validation });

        const pool = await poolPromise;
        await pool.request()
            .input('XmlData', sql.Xml, buildPlanningXml(req.body.items))
            .execute('usp_UpdatePlanningProdppctlsi');

        return res.json({ success: true, message: 'Planning berhasil diperbarui.' });
    } catch (err) {
        return handleSpError(err, res, next);
    }
};

// ----------------------------------------------------------------------------------------------
// POST /api/planning-prod/delete-dates
// Menghapus tanggal-tanggal tertentu (boleh tidak berurutan). Ini satu-satunya cara
// mengosongkan tanggal yang sudah dibuat — UPDATE tidak boleh menghapus.
// ----------------------------------------------------------------------------------------------
exports.deletePlanningDates = async (req, res, next) => {
    try {
        const { xPO, xMark, rDept_ID, rWork_ID, dates } = req.body;

        if (!xPO || !xMark || !rDept_ID || !rWork_ID || !Array.isArray(dates) || dates.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'xPO, xMark, rDept_ID, rWork_ID, dan dates (array) wajib diisi.',
            });
        }

        const pool = await poolPromise;
        const request = pool.request()
            .input('xPO', sql.NVarChar(100), xPO)
            .input('xMark', sql.NVarChar(100), xMark)
            .input('rDept_ID', sql.Int, rDept_ID)
            .input('rWork_ID', sql.Int, rWork_ID);

        const params = dates.map((d, i) => {
            request.input(`d${i}`, sql.Date, d);
            return `@d${i}`;
        });

        // HAPUS syarat "AND tgl_plan >= CAST(GETDATE() AS DATE)" dari sini 
        // agar tanggal yang sudah lewat (seperti tanggal 21 saat ini tanggal 22) tetap bisa ditemukan dan dihapus.
        const idResult = await request.query(`
            SELECT id
            FROM planning_prod_tls_20260911
            WHERE xPO = @xPO AND xMark = @xMark
              AND rDept_ID = @rDept_ID AND rWork_ID = @rWork_ID
              AND tgl_plan IN (${params.join(', ')})
        `);

        const ids = idResult.recordset.map((r) => r.id);
        if (ids.length === 0) {
            return res.json({ success: true, message: 'Tidak ada baris yang perlu dihapus.' });
        }

        await pool.request()
            .input('Ids', sql.Xml, buildDeleteXml(ids))
            .execute('usp_DeletePlanningProdppctlsi_20260915');

        return res.json({ success: true, message: `${dates.length} tanggal berhasil dihapus.` });
    } catch (err) {
        return handleSpError(err, res, next);
    }
};

// ----------------------------------------------------------------------------------------------
// POST /api/planning-prod/delete
// Hapus by id baris (dipakai kalau perlu hapus alokasi 1 team di 1 tanggal).
// ----------------------------------------------------------------------------------------------
exports.deletePlanning = async (req, res, next) => {
    try {
        const { ids } = req.body;
        if (!Array.isArray(ids) || ids.length === 0) return res.status(400).json({ success: false, message: 'ids required.' });

        const pool = await poolPromise;
        await pool.request().input('Ids', sql.Xml, buildDeleteXml(ids)).execute('usp_DeletePlanningProdppctlsi_20260915');
        return res.json({ success: true, message: 'Data planning berhasil dihapus.' });
    } catch (err) {
        return handleSpError(err, res, next);
    }
};
// ----------------------------------------------------------------------------------------------
// GET /api/planning-prod/report-plan
// Memanggil SP spgetplanppc_new20260917 & menggabungkan data sisa qty
// ----------------------------------------------------------------------------------------------
exports.getReportPlanPpc = async (req, res, next) => {
    try {
        const { tgl_dari, tgl_sampai } = req.query;

        // Validasi parameter tanggal wajib diisi
        if (!tgl_dari || !tgl_sampai) {
            return res.status(400).json({
                success: false,
                message: "Parameter tgl_dari dan tgl_sampai wajib diisi (format: YYYY-MM-DD)."
            });
        }

        const pool = await poolPromise;

        // 1. Logika pDate Otomatis = Hari ini minus 1 hari (H-1)
        const dateOtomatis = new Date();
        dateOtomatis.setDate(dateOtomatis.getDate() - 1);
        
        const yyyy = dateOtomatis.getFullYear();
        const mm = String(dateOtomatis.getMonth() + 1).padStart(2, '0');
        const dd = String(dateOtomatis.getDate()).padStart(2, '0');
        const pDateOtomatis = `${yyyy}-${mm}-${dd}`;

        // 2. Eksekusi Stored Procedure Kirim (Parameter H-1)
        const requestKirim = pool.request();
        requestKirim.input('pDate', sql.DateTime, pDateOtomatis);
        const resultKirim = await requestKirim.execute('tls_target_report_finishing_pelengkap_Kirim_20260516');
        const dataKirim = resultKirim.recordset || [];

        // 3. Eksekusi Stored Procedure Linking (Parameter H-1)
        const requestLinking = pool.request();
        requestLinking.input('pDate', sql.DateTime, pDateOtomatis);
        const resultLinking = await requestLinking.execute('tls_target_report_finishing_pelengkap_Linking_20260516');
        const dataLinking = resultLinking.recordset || [];

        // 4. Mapping data Kirim ke dictionary berdasarkan xMark
        const mapKirim = {};
        dataKirim.forEach(item => {
            if (item.xMark) {
                mapKirim[item.xMark] = Number(item.akum_kirim) || 0;
            }
        });

        // 5. Mapping data Linking & hitung WIP per xMark
        const mapLinking = {};
        const mapWIPFinishing = {}; // akum_linkingP - akum_kirim
        
        dataLinking.forEach(item => {
            if (item.xMark) {
                const akum_linkingP = Number(item.akum_linkingP) || 0;
                const akum_kirim = mapKirim[item.xMark] || 0;
                
                mapLinking[item.xMark] = akum_linkingP;
                mapWIPFinishing[item.xMark] = akum_linkingP - akum_kirim;
            }
        });

        // 6. Eksekusi Stored Procedure Utama Plan PPC (Tetap pakai tgl_dari & tgl_sampai dari input user)
        const requestPlan = pool.request();
        requestPlan.input('StartDate', sql.Date, tgl_dari);
        requestPlan.input('EndDate', sql.Date, tgl_sampai);
        const resultPlan = await requestPlan.execute('spgetplanppc_new20260917');
        const dataPlan = resultPlan.recordset || [];

        // 7. Kalkulasi Sisa Qty yang Akurat
        const finalReportData = dataPlan.map(planItem => {
            const orderQty = Number(planItem.order_qty) || 0;
            const totalKirim = mapKirim[planItem.xMark] || 0;
            const wipFinishing = mapWIPFinishing[planItem.xMark] || 0;
            
            // Sisa order aktual yang BELUM terkirim
            const sisaQty = orderQty - totalKirim;

            return {
                ...planItem,
                akum_kirim_h1: totalKirim,
                hasil_akumlinkingpdikurangkirim: wipFinishing,
                sisa_qty: sisaQty
            };
        });

        return res.status(200).json({
            success: true,
            tanggal_akumulasi_dipakai: pDateOtomatis,
            total_data: finalReportData.length,
            data: finalReportData
        });

    } catch (err) {
        console.error("Error getReportPlanPpc:", err);
        return next(err);
    }
};

// ----------------------------------------------------------------------------------------------
// GET ALL / VIEW DATA TEAM TARGET (Beserta Kalkulasi Sisa Per Hari)
// ----------------------------------------------------------------------------------------------
exports.getTeamTarget = async (req, res, next) => {
    try {
        const { id, nama_team, rDept, kode_dept, tgl_plan, startDate, endDate, excludeHeaderId } = req.query;
        const pool = await poolPromise;
        const request = pool.request();

        // Mengakomodasi filter tanggal per hari tunggal (tgl_plan) atau rentang tanggal (startDate & endDate)
        const targetStartDate = tgl_plan || startDate;
        const targetEndDate = tgl_plan || endDate;
        const useDateScope = !!(targetStartDate && targetEndDate);

        const deptFilter = rDept || kode_dept;
        const excludeHeaderIdInt = excludeHeaderId ? parseInt(excludeHeaderId, 10) : null;

        let query;

        if (useDateScope) {
            // JIKA DAFTAR FILTER TANGGAL DILAKUKAN (PER HARI ATAU RENTANG TANGGAL):
            // Hitung akumulasi (worker_7jam + worker_14jam) pada tanggal tersebut.
            query = `
                SELECT 
                    t.id,
                    t.nama_team,
                    t.jml_org,
                    t.rDept,
                    ISNULL(u.used_org, 0) AS used_org,
                    ISNULL(t.jml_org, 0) - ISNULL(u.used_org, 0) AS sisa_org
                FROM planning_team_tls_20260911 t
                LEFT JOIN (
                    SELECT 
                        d.team_id, 
                        SUM(ISNULL(d.worker_7jam, 0) + ISNULL(d.worker_14jam, 0)) AS used_org
                    FROM planning_prod_tls_20260911 d
                    WHERE d.tgl_plan BETWEEN @startDate AND @endDate
                      AND (@excludeHeaderId IS NULL OR d.id <> @excludeHeaderId)
                    GROUP BY d.team_id
                ) u ON u.team_id = t.id
                WHERE 1=1
            `;
            request.input('startDate', sql.Date, targetStartDate);
            request.input('endDate', sql.Date, targetEndDate);
            request.input('excludeHeaderId', sql.Int, excludeHeaderIdInt);
        } else {
            // JIKA TIDAK ADA FILTER TANGGAL:
            // Semua data tim tetap ditampilkan, nilai used_org = 0 dan sisa_org = jml_org.
            query = `
                SELECT 
                    t.id,
                    t.nama_team,
                    t.jml_org,
                    t.rDept,
                    0 AS used_org,
                    ISNULL(t.jml_org, 0) AS sisa_org
                FROM planning_team_tls_20260911 t
                WHERE 1=1
            `;
        }

        // Filter Tambahan (Opsional)
        if (id) {
            query += ` AND t.id = @id`;
            request.input('id', sql.Int, parseInt(id, 10));
        }

        if (nama_team) {
            query += ` AND t.nama_team = @nama_team`;
            request.input('nama_team', sql.NVarChar(100), nama_team);
        }

        if (deptFilter) {
            query += ` AND t.rDept = @rDept`;
            request.input('rDept', sql.Int, parseInt(deptFilter, 10));
        }

        query += ` ORDER BY t.nama_team ASC`;

        const result = await request.query(query);

        return res.status(200).json({
            success: true,
            date_scoped: useDateScope,
            filter_date: useDateScope ? { startDate: targetStartDate, endDate: targetEndDate } : null,
            data: result.recordset
        });
    } catch (err) {
        return next(err);
    }
};

// ----------------------------------------------------------------------------------------------
// 2. CREATE / ADD NEW TEAM TARGET
// ----------------------------------------------------------------------------------------------
exports.createTeamTarget = async (req, res, next) => {
    try {
        const { nama_team, jml_org, rDept, kode_dept } = req.body;

        if (!nama_team) {
            return res.status(400).json({ success: false, message: "nama_team wajib diisi!" });
        }

        const deptVal = rDept || kode_dept ? parseInt(rDept || kode_dept, 10) : null;
        const pool = await poolPromise;

        // Cek apakah nama_team sudah terdaftar
        const checkExist = await pool.request()
            .input('nama_team', sql.NVarChar(100), nama_team)
            .query(`SELECT nama_team FROM planning_team_tls_20260911 WHERE nama_team = @nama_team`);

        if (checkExist.recordset.length > 0) {
            return res.status(400).json({ success: false, message: `Nama tim '${nama_team}' sudah ada.` });
        }

        // Insert data baru
        await pool.request()
            .input('nama_team', sql.NVarChar(100), nama_team)
            .input('jml_org', sql.Int, jml_org ? parseInt(jml_org, 10) : 0)
            .input('rDept', sql.Int, deptVal)
            .query(`
                INSERT INTO planning_team_tls_20260911 (nama_team, jml_org, rDept)
                VALUES (@nama_team, @jml_org, @rDept);
            `);

        return res.status(201).json({ success: true, message: "Data target tim berhasil ditambahkan." });
    } catch (err) {
        return next(err);
    }
};

// ----------------------------------------------------------------------------------------------
// 3. UPDATE TEAM TARGET
// ----------------------------------------------------------------------------------------------
exports.updateTeamTarget = async (req, res, next) => {
    try {
        const { id, nama_team, jml_org, rDept, kode_dept } = req.body;

        if (!id) {
            return res.status(400).json({ success: false, message: "id wajib dikirim untuk update!" });
        }

        const deptVal = rDept || kode_dept ? parseInt(rDept || kode_dept, 10) : null;
        const pool = await poolPromise;

        const result = await pool.request()
            .input('id', sql.Int, parseInt(id, 10))
            .input('nama_team', sql.NVarChar(100), nama_team || null)
            .input('jml_org', sql.Int, jml_org ? parseInt(jml_org, 10) : 0)
            .input('rDept', sql.Int, deptVal)
            .query(`
                UPDATE planning_team_tls_20260911
                SET 
                    nama_team = @nama_team,
                    jml_org = @jml_org,
                    rDept = @rDept
                WHERE id = @id;
            `);

        if (result.rowsAffected[0] === 0) {
            return res.status(404).json({ success: false, message: `Data dengan ID ${id} tidak ditemukan.` });
        }

        return res.status(200).json({ success: true, message: "Data target tim berhasil diperbarui." });
    } catch (err) {
        return next(err);
    }
};

// ----------------------------------------------------------------------------------------------
// 4. DELETE TEAM TARGET
// ----------------------------------------------------------------------------------------------
exports.deleteTeamTarget = async (req, res, next) => {
    try {
        const id = req.params.id || req.params.team_id;

        if (!id) {
            return res.status(400).json({ success: false, message: "ID team wajib diisi!" });
        }

        const pool = await poolPromise;

        const result = await pool.request()
            .input('id', sql.Int, parseInt(id, 10))
            .query(`DELETE FROM planning_team_tls_20260911 WHERE id = @id`);

        if (result.rowsAffected[0] === 0) {
            return res.status(404).json({ success: false, message: `Data dengan ID ${id} tidak ditemukan.` });
        }

        return res.status(200).json({ success: true, message: "Data target tim berhasil dihapus." });
    } catch (err) {
        if (err && err.number === 547) {
            return res.status(400).json({
                success: false,
                message: "Gagal menghapus data. Tim ini sedang digunakan di data planning."
            });
        }
        return next(err);
    }
};

// ==============================================================================================
// Helpers
// ==============================================================================================

function validateItems(items) {
    if (!Array.isArray(items) || items.length === 0) return '"items" wajib diisi dan berupa array.';
    for (const item of items) {
        if (!item.xPO || !item.xMark || !item.rDept_ID || !item.rWork_ID || !item.xTarget) return 'Setiap item wajib punya xPO, xMark, rDept_ID, rWork_ID, xTarget.';
        if (!Array.isArray(item.days) || item.days.length === 0) return `Item ${item.xPO}/${item.xMark} wajib punya minimal 1 tanggal.`;
        for (const day of item.days) {
            if (!day.tgl_plan) return `Ada tanggal kosong pada item ${item.xPO}/${item.xMark}.`;
            if (!Array.isArray(day.teams) || day.teams.length === 0) return `Tanggal ${day.tgl_plan} pada item ${item.xPO}/${item.xMark} wajib punya minimal 1 team.`;
            for (const team of day.teams) {
                if (!team.team_id) return `Ada team kosong di tanggal ${day.tgl_plan} (item ${item.xPO}/${item.xMark}).`;
                if (!(Number(team.qty_plan_perteam) > 0)) return `Qty team di tanggal ${day.tgl_plan} (item ${item.xPO}/${item.xMark}) harus lebih besar dari 0.`;
            }
        }
    }
    return null;
}

// XML yang dipakai BERSAMA oleh usp_Create... dan usp_Update...
function buildPlanningXml(items) {
    const root = xmlbuilder.create('root');
    for (const item of items) {
        const itemNode = root.ele('item');
        itemNode.ele('xPO', {}, item.xPO); itemNode.ele('xProdNote', {}, item.xProdNote || ''); itemNode.ele('xMark', {}, item.xMark);
        itemNode.ele('rDept_ID', {}, item.rDept_ID); itemNode.ele('rWork_ID', {}, item.rWork_ID); itemNode.ele('xTarget', {}, item.xTarget);
        itemNode.ele('hitung_14jam', {}, item.hitung_14jam === false ? 0 : 1);

        const daysNode = itemNode.ele('days');
        for (const day of item.days) {
            const dayNode = daysNode.ele('day');
            dayNode.ele('tgl_plan', {}, formatDate(day.tgl_plan));
            const teamsNode = dayNode.ele('teams');
            for (const team of day.teams) {
                const teamNode = teamsNode.ele('team');
                teamNode.ele('team_id', {}, team.team_id); teamNode.ele('qty_plan_perteam', {}, team.qty_plan_perteam);
            }
        }
    }
    return root.end({ pretty: false });
}

function buildDeleteXml(ids) {
    const root = xmlbuilder.create('root');
    for (const id of ids) root.ele('id', {}, id);
    return root.end({ pretty: false });
}

function formatDate(value) {
    if (value instanceof Date) return value.toISOString().slice(0, 10);
    return String(value).slice(0, 10);
}

function handleSpError(err, res, next) {
    if (err && err.originalError && err.originalError.info && err.originalError.info.message) {
        return res.status(400).json({ success: false, message: err.originalError.info.message });
    }
    return next(err);
}