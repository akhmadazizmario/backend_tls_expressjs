const builder = require('xmlbuilder');
const xmlbuilder = require('xmlbuilder');
const sql = require('mssql');
const cron = require("node-cron");
const { poolPromise } = require("../../../config/mssql");


const triggerSyncTargetPlan = async (req, res) => {
    try {
        const pool = await poolPromise;

        // Eksekusi Stored Procedure Upsert secara langsung
        const result = await pool.request()
            .execute('sp_sync_plan_ppc_tlsi_proses_20260803');

        const details = result.recordset?.[0] || {};

        res.status(200).json({ 
            success: true, 
            message: details.message || 'Sinkronisasi data target plan berhasil diselesaikan.',
            affected_rows: details.affected_rows || 0,
            synced_at: new Date().toISOString()
        });
    } catch (err) {
        console.error("Error triggerSyncTargetPlan:", err);
        res.status(500).json({ 
            success: false, 
            message: err.message || "Gagal melakukan sinkronisasi data target plan" 
        });
    }
};


// GET ALL DATA PROSES (SINGLE QUERY RESULT SET)
const getTargetPlan = async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request().execute('sp_get_plan_ppc_tlsi_proses');

        const rows = result.recordset || [];

        // Grouping data menggunakan format Header -> Periods -> Details (Team)
        const groupedData = Object.values(
            rows.reduce((acc, row) => {
                const {
                    header_id, tgl_mulai, tgl_selesai, xPO, xProdNote, xMark, gedung, orderqty,
                    rDept_ID, rWork_ID, xworkname, dept, xTarget, qty_plan_total,
                    header_created_at, header_updated_at,
                    periode_id, periode_ke, periode_tgl_mulai, periode_tgl_selesai, periode_qty_plan,
                    detail_id, team_id, nama_team, kode_dept, jml_org_team, jml_org2,
                    qty_plan, qty_shift1, qty_shift2, worker_7jam, worker_14jam, sisa_org_7jam, sisa_org_14jam,
                    detail_created_at, detail_updated_at
                } = row;

                // 1. Buat Wadah Header Proses
                if (!acc[header_id]) {
                    acc[header_id] = {
                        id: header_id,
                        tgl_mulai, tgl_selesai,
                        xPO, xProdNote, xMark, gedung, orderqty,
                        rDept_ID, rWork_ID, xworkname, dept, xTarget, qty_plan_total,
                        created_at: header_created_at, updated_at: header_updated_at,
                        periods: [] // Sekarang menggunakan array periods
                    };
                }

                // 2. Cek & Masukkan Data Periode
                if (periode_id) {
                    let periodObj = acc[header_id].periods.find(p => p.id === periode_id);
                    
                    if (!periodObj) {
                        periodObj = {
                            id: periode_id,
                            periode_ke,
                            tgl_mulai: periode_tgl_mulai,
                            tgl_selesai: periode_tgl_selesai,
                            qty_plan: periode_qty_plan,
                            details: [] // Wadah untuk menampung tim di dalam periode ini
                        };
                        acc[header_id].periods.push(periodObj);
                    }

                    // 3. Masukkan Data Alokasi Tim ke dalam Periode tersebut
                    if (detail_id) {
                        periodObj.details.push({
                            id: detail_id,
                            team_id, nama_team, kode_dept, jml_org_team, jml_org2,
                            qty_plan, qty_shift1, qty_shift2, worker_7jam, worker_14jam, 
                            sisa_org_7jam, sisa_org_14jam,
                            created_at: detail_created_at, updated_at: detail_updated_at
                        });
                    }
                }

                return acc;
            }, {})
        );

        res.status(200).json({ success: true, total_data: groupedData.length, data: groupedData });

    } catch (err) {
        console.error("Error getPlanPpcProses:", err);
        res.status(500).json({ success: false, message: err.message || "Gagal mengambil data plan ppc proses" });
    }
};


const updateQty = async (req, res) => {
    try {
        const { dataUpdate } = req.body; 

        // Validasi input
        if (!dataUpdate || !Array.isArray(dataUpdate)) {
            return res.status(400).json({ success: false, message: "Data update tidak valid." });
        }

        const pool = await poolPromise;

        // 1. Buat Payload XML dengan Struktur BARU (mendukung periods)
        const xml = xmlbuilder.create('root'); 
        
        dataUpdate.forEach(item => {
            const node = xml.ele('item');
            node.ele('id', item.id || 0);

            // Buka tag <periods>
            const periodsNode = node.ele('periods');
            
            // Looping data periods dari frontend
            const periods = Array.isArray(item.periods) ? item.periods : [];
            periods.forEach(per => {
                const periodNode = periodsNode.ele('period');
                
                periodNode.ele('periode_ke', per.periode_ke || 1);
                periodNode.ele('qty_plan', per.qty_plan || 0);
                
                if (per.tgl_mulai) periodNode.ele('tgl_mulai', per.tgl_mulai);
                if (per.tgl_selesai) periodNode.ele('tgl_selesai', per.tgl_selesai);

                // Buka tag <teams> di dalam <period>
                const teamsNode = periodNode.ele('teams');
                const allocations = Array.isArray(per.team_allocations) ? per.team_allocations : [];
                
                allocations
                    .filter(alloc => alloc && alloc.team_id != null && alloc.team_id !== '')
                    .forEach(alloc => {
                        const teamNode = teamsNode.ele('team');
                        teamNode.ele('id', alloc.team_id);
                        teamNode.ele('qty1', alloc.qty_shift1 || 0);
                        teamNode.ele('qty2', alloc.qty_shift2 || 0);
                        teamNode.up();
                    });
                
                teamsNode.up(); // Tutup <teams>
                periodNode.up(); // Tutup <period>
            });

            periodsNode.up(); // Tutup <periods>
            node.up(); // Tutup <item>
        });

        const xmlString = xml.end({ pretty: true });

        // Log XML untuk mempermudah debugging (cek di terminal Node.js)
        // console.log("--- XML Generated (updateQty) ---");
        // console.log(xmlString);

        // 2. Eksekusi Stored Procedure
        await pool.request()
            .input('XmlData', sql.Xml, xmlString)
            .execute('sp_update_plan_ppc_tlsi_proses');

        // [BARU] Broadcast realtime ke user lain yang lagi buka halaman planning PPC.
        // Asumsi: instance socket.io sudah di-set lewat `app.set('io', io)` saat init server
        // (kalau belum ada, req.app.get('io') akan undefined dan baris ini otomatis di-skip).
        try {
            const io = req.app.get('io');
            if (io) {
                io.to('planppc').emit('planppc:updated', {
                    by: req.user?.nama || req.user?.username || null,
                    updated_at: new Date().toISOString(),
                    updated_ids: dataUpdate.map(item => item.id).filter(Boolean)
                });
            }
        } catch (broadcastErr) {
            console.warn('Gagal broadcast realtime planppc:updated:', broadcastErr.message);
        }

        res.status(200).json({ 
            success: true, 
            message: "Update planning PPC & perhitungan alokasi worker berhasil diselesaikan." 
        });

    } catch (err) {
        const realMessage =
            err.originalError?.info?.message ||
            err.precedingErrors?.[0]?.message ||
            err.message ||
            null;

        console.error("--- DETAIL ERROR SQL updateQty ---");
        console.error("message:", err.message);
        
        res.status(500).json({ 
            success: false, 
            message: realMessage || "Gagal memperbarui data planning PPC. Silakan coba lagi atau hubungi admin.",
            technical_detail: {
                sql_number: err.number,
                sql_line: err.lineNumber,
                sql_proc: err.procName
            }
        });
    }
};

const viewTarget = async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request().execute('sp_get_plan_ppc_tlsi_proses');
        const rows = result.recordset || [];

        // Grouping data menggunakan format Header -> Periods -> Details (Team)
        const groupedData = Object.values(
            rows.reduce((acc, row) => {
                const {
                    header_id, tgl_mulai, tgl_selesai, xPO, xProdNote, xMark, gedung,
                    rDept_ID, rWork_ID, xworkname, dept, xTarget, qty_plan_total,
                    header_created_at, header_updated_at,
                    periode_id, periode_ke, periode_tgl_mulai, periode_tgl_selesai, periode_qty_plan,
                    detail_id, team_id, nama_team, kode_dept, jml_org_team, jml_org2,
                    qty_plan, qty_shift1, qty_shift2, worker_7jam, worker_14jam, sisa_org_7jam, sisa_org_14jam,
                    detail_created_at, detail_updated_at
                } = row;

                // 1. Buat Wadah Header Proses
                if (!acc[header_id]) {
                    acc[header_id] = {
                        id: header_id,
                        tgl_mulai, tgl_selesai,
                        xPO, xProdNote, xMark, gedung,
                        rDept_ID, rWork_ID, xworkname, dept, xTarget, qty_plan_total,
                        created_at: header_created_at, updated_at: header_updated_at,
                        periods: [] // Sekarang menggunakan array periods
                    };
                }

                // 2. Cek & Masukkan Data Periode
                if (periode_id) {
                    let periodObj = acc[header_id].periods.find(p => p.id === periode_id);
                    
                    if (!periodObj) {
                        periodObj = {
                            id: periode_id,
                            periode_ke,
                            tgl_mulai: periode_tgl_mulai,
                            tgl_selesai: periode_tgl_selesai,
                            qty_plan: periode_qty_plan,
                            details: []
                        };
                        acc[header_id].periods.push(periodObj);
                    }

                    // 3. Masukkan Data Alokasi Tim ke dalam Periode tersebut
                    if (detail_id) {
                        periodObj.details.push({
                            id: detail_id,
                            team_id, nama_team, kode_dept, jml_org_team, jml_org2,
                            qty_plan, qty_shift1, qty_shift2, worker_7jam, worker_14jam, 
                            sisa_org_7jam, sisa_org_14jam,
                            created_at: detail_created_at, updated_at: detail_updated_at
                        });
                    }
                }

                return acc;
            }, {})
        );

        res.status(200).json({ success: true, total_data: groupedData.length, data: groupedData });

    } catch (err) {
        console.error("Error getPlanPpcProses:", err);
        res.status(500).json({ success: false, message: err.message || "Gagal mengambil data plan ppc proses" });
    }
};


const viewTargetOrderqty = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;
        const pool = await poolPromise;
        
        let query = `
        SELECT s.xPOPrefix, s.xMarkPrefix, ISNULL(NULLIF(s.xMarkPrefix, ''), s.xPOPrefix) AS xMark,
               SUM(s.xTO1 + s.xTO2 + s.xTO3 + s.xTO4 + s.xTO5 + s.xTO6 + s.xTO7 + s.xTO8 + s.xTO9 + s.xTO10 + s.xTO11 + s.xTO12 + s.xTO13 + s.xTO14 + s.xTO15) as order_qty
        FROM (
            SELECT LEFT(p.xPO, CHARINDEX('-', p.xPO + '-') - 1) AS xPOPrefix, 
                   LEFT(et.xOKUser, CHARINDEX('-', et.xOKUser + '-') - 1) AS xMarkPrefix,
                   -- xTO adalah total tanpa filter tanggal (sesuai SSMS Anda)
                   sum(a.xQty1+a.xAQty1) as xTO1, sum(a.xQty2+a.xAQty2) as xTO2, sum(a.xQty3+a.xAQty3) as xTO3,
                   sum(a.xQty4+a.xAQty4) as xTO4, sum(a.xQty5+a.xAQty5) as xTO5, sum(a.xQty6+a.xAQty6) as xTO6,
                   sum(a.xQty7+a.xAQty7) as xTO7, sum(a.xQty8+a.xAQty8) as xTO8, sum(a.xQty9+a.xAQty9) as xTO9,
                   sum(a.xQty10+a.xAQty10) as xTO10, sum(a.xQty11+a.xAQty11) as xTO11, sum(a.xQty12+a.xAQty12) as xTO12,
                   sum(a.xQty13+a.xAQty13) as xTO13, sum(a.xQty14+a.xAQty14) as xTO14, sum(a.xQty15+a.xAQty15) as xTO15
            FROM pt_prod AS p 
            INNER JOIN et_shipment AS et ON p.rShip_ID = et.sID
            INNER JOIN et_shipment_qty(nolock) AS a ON et.sID = a.mID
            WHERE p.sStatus = 6 AND p.xIsDone = 0 and NOT (
                LEFT(p.xPO, CHARINDEX('-', p.xPO + '-') - 1) = '521252'
                AND RIGHT(p.xPO, 1) = 'B' 
            )
            GROUP BY LEFT(p.xPO, CHARINDEX('-', p.xPO + '-') - 1), LEFT(et.xOKUser, CHARINDEX('-', et.xOKUser + '-') - 1)
        ) as s
        --WHERE ISNULL(NULLIF(s.xMarkPrefix, ''), s.xPOPrefix) LIKE '%521252%'
        GROUP BY s.xPOPrefix, s.xMarkPrefix
        `;

        const request = pool.request()
            .input('StartDate', sql.Date, startDate)
            .input('EndDate', sql.Date, endDate);

        const result = await request.query(query);
        res.status(200).json(result.recordset);
    } catch (err) {
        console.error("DEBUG ERROR BACKEND:", err);
        res.status(500).json({ success: false, message: err.message });
    }
};


// =============================================================
// CRUD CONTROLLERS UNTUK plan_ppc_tlsi_jml_tgt (tanpa rDept_ID)
// =============================================================

// 1. GET ALL / VIEW DATA TEAM TARGET
const getTeamTarget = async (req, res) => {
    try {
        const { id, nama_team, kode_dept, startDate, endDate, excludeHeaderId } = req.query;
        const pool = await poolPromise;
        const request = pool.request();

        // Sekarang shift 7 jam dan shift 14 jam punya kolam kapasitas SENDIRI-SENDIRI
        // (jumlah orangnya beda per shift):
        //   used_org_7jam  = total worker_7jam yang sudah terpakai tim ini, dibandingkan ke jml_org.
        //   used_org_14jam = total worker_14jam yang sudah terpakai tim ini, dibandingkan ke jml_org2.
        // Kedua kolam ini TIDAK dijumlah jadi satu lagi seperti sebelumnya.
        //
        // [BARU] Jika startDate & endDate dikirim, used_org_7jam/14jam HANYA dihitung dari
        // alokasi yang PERIODENYA BERIRISAN dengan rentang tanggal tsb (overlap-aware),
        // sama persis dengan logika validasi kapasitas di sp_update_plan_ppc_tlsi_proses.
        // Kalau periode lama sudah lewat tanggalnya (tidak overlap), tidak ikut dihitung,
        // sehingga jml_org tidak ter-akumulasi terus lintas periode yang berurutan.
        // Jika startDate/endDate TIDAK dikirim, perilaku lama (global, semua periode) dipakai
        // sebagai fallback (mis. untuk listing tim tanpa konteks tanggal tertentu).
        //
        // [BARU] excludeHeaderId (opsional): dipakai saat user sedang EDIT proses yang sudah ada.
        // Data lama milik header ini dikeluarkan dari hitungan "used", karena nanti pasti
        // ditimpa/dihapus juga saat disimpan (sp_update_plan_ppc_tlsi_proses melakukan hal yang
        // sama di #ExistingAlloc). Tanpa ini, preview kapasitas di UI bisa keliatan lebih kecil
        // dari yang sebenarnya pas user lagi edit data existing.
        const useDateScope = !!(startDate && endDate);
        const excludeHeaderIdInt = excludeHeaderId ? parseInt(excludeHeaderId) : null;

        let query;
        if (useDateScope) {
            query = `
                SELECT 
                    t.id,
                    t.nama_team,
                    t.jml_org,
                    t.jml_org2,
                    t.keterangan,
                    t.created_at,
                    t.updated_at,
                    t.kode_dept,
                    ISNULL(u.used_org_7jam, 0) AS used_org_7jam,
                    ISNULL(u.used_org_14jam, 0) AS used_org_14jam,
                    ISNULL(t.jml_org, 0) - ISNULL(u.used_org_7jam, 0) AS sisa_org_7jam,
                    ISNULL(t.jml_org2, 0) - ISNULL(u.used_org_14jam, 0) AS sisa_org_14jam
                FROM dbo.plan_ppc_tlsi_jml_tgt t
                LEFT JOIN (
                    SELECT 
                        d.team_id, 
                        SUM(ISNULL(d.worker_7jam, 0)) AS used_org_7jam,
                        SUM(ISNULL(d.worker_14jam, 0)) AS used_org_14jam
                    FROM dbo.plan_ppc_proses_tlsi_detail20260803 d
                    INNER JOIN dbo.plan_ppc_tlsi_periode per ON per.id = d.periode_id
                    WHERE per.tgl_mulai <= @endDate AND per.tgl_selesai >= @startDate
                      AND (@excludeHeaderId IS NULL OR d.plan_ppc_proses_id <> @excludeHeaderId)
                    GROUP BY d.team_id
                ) u ON u.team_id = t.id
                WHERE 1=1
            `;
            request.input('startDate', sql.Date, startDate);
            request.input('endDate', sql.Date, endDate);
            request.input('excludeHeaderId', sql.Int, excludeHeaderIdInt);
        } else {
            query = `
                SELECT 
                    t.id,
                    t.nama_team,
                    t.jml_org,
                    t.jml_org2,
                    t.keterangan,
                    t.created_at,
                    t.updated_at,
                    t.kode_dept,
                    ISNULL(u.used_org_7jam, 0) AS used_org_7jam,
                    ISNULL(u.used_org_14jam, 0) AS used_org_14jam,
                    ISNULL(t.jml_org, 0) - ISNULL(u.used_org_7jam, 0) AS sisa_org_7jam,
                    ISNULL(t.jml_org2, 0) - ISNULL(u.used_org_14jam, 0) AS sisa_org_14jam
                FROM dbo.plan_ppc_tlsi_jml_tgt t
                LEFT JOIN (
                    SELECT 
                        team_id, 
                        SUM(ISNULL(worker_7jam, 0)) AS used_org_7jam,
                        SUM(ISNULL(worker_14jam, 0)) AS used_org_14jam
                    FROM dbo.plan_ppc_proses_tlsi_detail20260803
                    GROUP BY team_id
                ) u ON u.team_id = t.id
                WHERE 1=1
            `;
        }

        if (id) {
            query += ` AND t.id = @id`;
            request.input('id', sql.Int, parseInt(id));
        }

        if (nama_team) {
            query += ` AND t.nama_team = @nama_team`;
            request.input('nama_team', sql.VarChar(100), nama_team);
        }

        if (kode_dept) {
            query += ` AND t.kode_dept = @kode_dept`;
            request.input('kode_dept', sql.VarChar(50), kode_dept);
        }

        query += ` ORDER BY t.id DESC`;

        const result = await request.query(query);
        res.status(200).json({
            success: true,
            date_scoped: useDateScope,
            data: result.recordset
        });
    } catch (err) {
        console.error("Error getTeamTarget:", err);
        res.status(500).json({ success: false, message: err.message });
    }
};

// 2. CREATE / ADD NEW TEAM TARGET
const createTeamTarget = async (req, res) => {
    try {
        const { 
            nama_team, 
            jml_org, 
            jml_org2,
            keterangan, 
            kode_dept 
        } = req.body;

        if (!nama_team) {
            return res.status(400).json({ success: false, message: "nama_team wajib diisi!" });
        }

        const pool = await poolPromise;

        // Cek apakah nama_team sudah terdaftar
        const checkExist = await pool.request()
            .input('nama_team', sql.VarChar(100), nama_team)
            .query(`SELECT nama_team FROM dbo.plan_ppc_tlsi_jml_tgt WHERE nama_team = @nama_team`);

        if (checkExist.recordset.length > 0) {
            return res.status(400).json({ success: false, message: `Nama tim '${nama_team}' sudah ada.` });
        }

        // Insert data baru ke tabel plan_ppc_tlsi_jml_tgt
        await pool.request()
            .input('nama_team', sql.VarChar(100), nama_team)
            .input('jml_org', sql.Int, jml_org ? parseInt(jml_org) : 0)
            .input('jml_org2', sql.Int, jml_org2 ? parseInt(jml_org2) : 0)
            .input('keterangan', sql.VarChar(255), keterangan || null)
            .input('kode_dept', sql.VarChar(50), kode_dept || null)
            .query(`
                INSERT INTO dbo.plan_ppc_tlsi_jml_tgt 
                    (nama_team, jml_org, jml_org2, keterangan, created_at, kode_dept)
                VALUES 
                    (@nama_team, @jml_org, @jml_org2, @keterangan, GETDATE(), @kode_dept);
            `);

        res.status(201).json({ success: true, message: "Data target tim berhasil ditambahkan." });
    } catch (err) {
        console.error("Error createTeamTarget:", err);
        res.status(500).json({ success: false, message: err.message });
    }
};

// 3. UPDATE TEAM TARGET
const updateTeamTarget = async (req, res) => {
    try {
        const { 
            id, 
            nama_team, 
            jml_org, 
            jml_org2,
            keterangan, 
            kode_dept 
        } = req.body;

        if (!id) {
            return res.status(400).json({ success: false, message: "id wajib dikirim untuk update!" });
        }

        const pool = await poolPromise;

        const result = await pool.request()
            .input('id', sql.Int, parseInt(id))
            .input('nama_team', sql.VarChar(100), nama_team || null)
            .input('jml_org', sql.Int, jml_org ? parseInt(jml_org) : 0)
            .input('jml_org2', sql.Int, jml_org2 ? parseInt(jml_org2) : 0)
            .input('keterangan', sql.VarChar(255), keterangan || null)
            .input('kode_dept', sql.VarChar(50), kode_dept || null)
            .query(`
                UPDATE dbo.plan_ppc_tlsi_jml_tgt
                SET 
                    nama_team = @nama_team,
                    jml_org = @jml_org,
                    jml_org2 = @jml_org2,
                    keterangan = @keterangan,
                    kode_dept = @kode_dept,
                    updated_at = GETDATE()
                WHERE id = @id;
            `);

        if (result.rowsAffected[0] === 0) {
            return res.status(404).json({ success: false, message: `Data dengan ID ${id} tidak ditemukan.` });
        }

        res.status(200).json({ success: true, message: "Data target tim berhasil diperbarui." });
    } catch (err) {
        console.error("Error updateTeamTarget:", err);
        res.status(500).json({ success: false, message: err.message });
    }
};

// 4. DELETE TEAM TARGET
const deleteTeamTarget = async (req, res) => {
    try {
        // Mendukung pembacaan req.params.id maupun req.params.team_id
        const id = req.params.id || req.params.team_id;

        if (!id) {
            return res.status(400).json({ success: false, message: "ID team wajib diisi!" });
        }

        const pool = await poolPromise;

        const result = await pool.request()
            .input('id', sql.Int, parseInt(id))
            .query(`DELETE FROM dbo.plan_ppc_tlsi_jml_tgt WHERE id = @id`);

        if (result.rowsAffected[0] === 0) {
            return res.status(404).json({ success: false, message: `Data dengan ID ${id} tidak ditemukan.` });
        }

        res.status(200).json({ success: true, message: `Data target tim berhasil dihapus.` });
    } catch (err) {
        console.error("Error deleteTeamTarget:", err);
        // Menampilkan detail error database jika gagal akibat Foreign Key / Constraint
        res.status(400).json({ 
            success: false, 
            message: err.message || "Gagal menghapus data. Pastikan tim tidak sedang digunakan di data planning." 
        });
    }
};

// Function baru untuk menghitung akumulasi Linking P dikurang akumulasi Kirim (Otomatis H-1)
const getAkumLinkingMinusKirim = async (req, res) => {
    try {
        // Panggil pool promise untuk koneksi MSSQL
        const pool = await poolPromise;
        
        // 1. Buat logika tanggal otomatis (H-1)
        const dateOtomatis = new Date();
        dateOtomatis.setDate(dateOtomatis.getDate() - 1); // Set ke hari kemarin
        
        // Format ke YYYY-MM-DD agar sesuai format SQL Server
        const yyyy = dateOtomatis.getFullYear();
        const mm = String(dateOtomatis.getMonth() + 1).padStart(2, '0');
        const dd = String(dateOtomatis.getDate()).padStart(2, '0');
        const pDateOtomatis = `${yyyy}-${mm}-${dd}`;

        // 2. Eksekusi Stored Procedure Kirim dengan tanggal H-1
        const requestKirim = pool.request();
        requestKirim.input('pDate', sql.DateTime, pDateOtomatis); 
        const resultKirim = await requestKirim.execute('tls_target_report_finishing_pelengkap_Kirim_20260516');
        const dataKirim = resultKirim.recordset || [];

        // 3. Eksekusi Stored Procedure Linking dengan tanggal H-1
        const requestLinking = pool.request();
        requestLinking.input('pDate', sql.DateTime, pDateOtomatis);
        const resultLinking = await requestLinking.execute('tls_target_report_finishing_pelengkap_Linking_20260516');
        const dataLinking = resultLinking.recordset || [];

        // 4. Mapping data Kirim ke dalam object dictionary berdasarkan xMark
        const mapKirim = {};
        dataKirim.forEach(item => {
            if (item.xMark) {
                mapKirim[item.xMark] = item.akum_kirim || 0;
            }
        });

        // 5. Loop data Linking, cocokan dengan data Kirim, dan lakukan kalkulasi
        const finalData = dataLinking.map(item => {
            const akum_linkingP = item.akum_linkingP || 0;
            const akum_kirim = mapKirim[item.xMark] || 0; 
            
            // Perhitungan otomatis akum_linkingP - akum_kirim
            const hasil_akumlinkingpdikurangkirim = akum_linkingP - akum_kirim;

            return {
                xMark: item.xMark, 
                hasil_akumlinkingpdikurangkirim: hasil_akumlinkingpdikurangkirim
            };
        });

        res.status(200).json({
            success: true,
            tanggal_dipakai: pDateOtomatis,
            total_data: finalData.length,
            data: finalData
        });

    } catch (err) {
        console.error("Error getAkumLinkingMinusKirim:", err);
        res.status(500).json({ success: false, message: err.message });
    }
};


module.exports = { 
    triggerSyncTargetPlan, getTargetPlan, updateQty, viewTarget, viewTargetOrderqty, 
    getTeamTarget, createTeamTarget, updateTeamTarget, deleteTeamTarget, getAkumLinkingMinusKirim
};