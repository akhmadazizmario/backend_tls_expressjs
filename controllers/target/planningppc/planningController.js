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

        // Grouping data berdasarkan header_id agar berstruktur (Nested Array)
        const groupedData = Object.values(
            rows.reduce((acc, row) => {
                const {
                    header_id, tgl_mulai, tgl_selesai, xPO, xProdNote, xMark, gedung, orderqty,
                    rDept_ID, rWork_ID, xworkname, dept, xTarget, qty_plan_total,
                    header_created_at, header_updated_at,
                    detail_id, team_id, nama_team, kode_dept, jml_org_team,
                    qty_plan, worker_7jam, worker_14jam, sisa_org_7jam, sisa_org_14jam,
                    detail_created_at, detail_updated_at
                } = row;

                // Jika header belum ada di accumulator, buat wadahnya
                if (!acc[header_id]) {
                    acc[header_id] = {
                        id: header_id,
                        tgl_mulai,
                        tgl_selesai,
                        xPO,
                        xProdNote,
                        xMark,
                        gedung,
                        orderqty,
                        rDept_ID,
                        rWork_ID,
                        xworkname,
                        dept,
                        xTarget,
                        qty_plan_total,
                        created_at: header_created_at,
                        updated_at: header_updated_at,
                        details: []
                    };
                }

                // Jika ada data detail (tidak NULL/kosong), masukkan ke array details
                if (detail_id) {
                    acc[header_id].details.push({
                        id: detail_id,
                        team_id,
                        nama_team,
                        kode_dept,
                        jml_org_team,
                        qty_plan,
                        worker_7jam,
                        worker_14jam,
                        sisa_org_7jam,
                        sisa_org_14jam,
                        created_at: detail_created_at,
                        updated_at: detail_updated_at
                    });
                }

                return acc;
            }, {})
        );

        res.status(200).json({
            success: true,
            total_data: groupedData.length,
            data: groupedData
        });

    } catch (err) {
        console.error("Error getPlanPpcProses:", err);
        res.status(500).json({ 
            success: false, 
            message: err.message || "Gagal mengambil data plan ppc proses" 
        });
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

        // 1. Buat Payload XML
        const xml = xmlbuilder.create('root'); 
        
        dataUpdate.forEach(item => {
            const node = xml.ele('item');
            node.ele('id', item.id || 0);
            node.ele('qty_plan_total', item.qty_plan_total || 0);

            // qty_plan PER TEAM diinput manual oleh PPC (bukan dibagi rata oleh
            // sistem). Setiap alokasi dikirim sebagai <team><id>..</id><qty>..</qty></team>.
            const teamsNode = node.ele('teams');
            const allocations = Array.isArray(item.team_allocations) ? item.team_allocations : [];
            allocations
                .filter(alloc => alloc && alloc.team_id != null && alloc.team_id !== '')
                .forEach(alloc => {
                    const teamNode = teamsNode.ele('team');
                    teamNode.ele('id', alloc.team_id);
                    teamNode.ele('qty', alloc.qty_plan || 0);
                    teamNode.up();
                });
            teamsNode.up();

            // Jangan buat elemen XML tgl jika null/string kosong, 
            // biarkan tidak ada di XML agar SQL bisa baca NULL
            if (item.tgl_mulai) {
                node.ele('tgl_mulai', item.tgl_mulai);
            }
            if (item.tgl_selesai) {
                node.ele('tgl_selesai', item.tgl_selesai);
            }
            
            node.up();
        });

        const xmlString = xml.end({ pretty: true });

        // Log XML untuk mempermudah debugging
        console.log("--- XML Generated (updateQty) ---");
        console.log(xmlString);

        // 2. Eksekusi Stored Procedure
        await pool.request()
            .input('XmlData', sql.Xml, xmlString)
            .execute('sp_update_plan_ppc_tlsi_proses');

        res.status(200).json({ 
            success: true, 
            message: "Update planning PPC & perhitungan alokasi worker berhasil diselesaikan." 
        });

    } catch (err) {
        // node-mssql sering menaruh pesan SQL asli di originalError.info.message
        // atau di precedingErrors[], BUKAN di err.message langsung — jadi err.message
        // bisa kosong walau SQL Server sebenarnya memberi tahu error spesifiknya.
        // Pesan ini yang berisi hal-hal seperti "Tim X melebihi kapasitas org"
        // kalau stored procedure melempar RAISERROR saat validasi kapasitas gagal.
        const realMessage =
            err.originalError?.info?.message ||
            err.precedingErrors?.[0]?.message ||
            err.message ||
            null;

        console.error("--- DETAIL ERROR SQL updateQty ---");
        console.error("message:", err.message);
        console.error("number:", err.number, "| state:", err.state, "| class:", err.class);
        console.error("lineNumber:", err.lineNumber, "| procName:", err.procName);
        console.error("originalError.info:", err.originalError?.info);
        console.error("precedingErrors:", err.precedingErrors);
        console.error("full error object:", err);

        // PENTING: `message` HARUS berisi pesan spesifik (realMessage) karena
        // ini yang dibaca & ditampilkan oleh frontend (Swal.fire). Kalau taruh
        // teks generik di sini, user tidak akan pernah tahu alasan gagalnya
        // (misal "melebihi batas jumlah orang di tim tersebut").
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

        // Grouping data berdasarkan header_id agar berstruktur (Nested Array)
        const groupedData = Object.values(
            rows.reduce((acc, row) => {
                const {
                    header_id, tgl_mulai, tgl_selesai, xPO, xProdNote, xMark, gedung,
                    rDept_ID, rWork_ID, xworkname, dept, xTarget, qty_plan_total,
                    header_created_at, header_updated_at,
                    detail_id, team_id, nama_team, kode_dept, jml_org_team,
                    qty_plan, worker_7jam, worker_14jam, sisa_org_7jam, sisa_org_14jam,
                    detail_created_at, detail_updated_at
                } = row;

                // Jika header belum ada di accumulator, buat wadahnya
                if (!acc[header_id]) {
                    acc[header_id] = {
                        id: header_id,
                        tgl_mulai,
                        tgl_selesai,
                        xPO,
                        xProdNote,
                        xMark,
                        gedung,
                        rDept_ID,
                        rWork_ID,
                        xworkname,
                        dept,
                        xTarget,
                        qty_plan_total,
                        created_at: header_created_at,
                        updated_at: header_updated_at,
                        details: []
                    };
                }

                // Jika ada data detail (tidak NULL/kosong), masukkan ke array details
                if (detail_id) {
                    acc[header_id].details.push({
                        id: detail_id,
                        team_id,
                        nama_team,
                        kode_dept,
                        jml_org_team,
                        qty_plan,
                        worker_7jam,
                        worker_14jam,
                        sisa_org_7jam,
                        sisa_org_14jam,
                        created_at: detail_created_at,
                        updated_at: detail_updated_at
                    });
                }

                return acc;
            }, {})
        );

        res.status(200).json({
            success: true,
            total_data: groupedData.length,
            data: groupedData
        });

    } catch (err) {
        console.error("Error getPlanPpcProses:", err);
        res.status(500).json({ 
            success: false, 
            message: err.message || "Gagal mengambil data plan ppc proses" 
        });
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
        const { id, nama_team, kode_dept } = req.query;
        const pool = await poolPromise;
        const request = pool.request();

        // used_org = total worker_7jam + worker_14jam yang SUDAH terpakai oleh
        // tim ini di SELURUH proses/style (bukan cuma 1 proses). jml_org adalah
        // "kolam" bersama, jadi kalau used_org >= jml_org, tim itu sudah penuh
        // dan tidak boleh dipilih lagi di proses lain sampai ada slot kosong.
        let query = `
            SELECT 
                t.id,
                t.nama_team,
                t.jml_org,
                t.keterangan,
                t.created_at,
                t.updated_at,
                t.kode_dept,
                ISNULL(u.used_org, 0) AS used_org,
                ISNULL(t.jml_org, 0) - ISNULL(u.used_org, 0) AS sisa_org
            FROM dbo.plan_ppc_tlsi_jml_tgt t
            LEFT JOIN (
                SELECT team_id, SUM(ISNULL(worker_7jam, 0) + ISNULL(worker_14jam, 0)) AS used_org
                FROM dbo.plan_ppc_proses_tlsi_detail20260803
                GROUP BY team_id
            ) u ON u.team_id = t.id
            WHERE 1=1
        `;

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
            .input('keterangan', sql.VarChar(255), keterangan || null)
            .input('kode_dept', sql.VarChar(50), kode_dept || null)
            .query(`
                INSERT INTO dbo.plan_ppc_tlsi_jml_tgt 
                    (nama_team, jml_org, keterangan, created_at, kode_dept)
                VALUES 
                    (@nama_team, @jml_org, @keterangan, GETDATE(), @kode_dept);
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
            .input('keterangan', sql.VarChar(255), keterangan || null)
            .input('kode_dept', sql.VarChar(50), kode_dept || null)
            .query(`
                UPDATE dbo.plan_ppc_tlsi_jml_tgt
                SET 
                    nama_team = @nama_team,
                    jml_org = @jml_org,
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


module.exports = { 
    triggerSyncTargetPlan, getTargetPlan, updateQty, viewTarget, viewTargetOrderqty, 
    getTeamTarget, createTeamTarget, updateTeamTarget, deleteTeamTarget
};