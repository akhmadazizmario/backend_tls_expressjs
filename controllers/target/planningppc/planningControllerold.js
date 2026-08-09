const builder = require('xmlbuilder');
const xmlbuilder = require('xmlbuilder');
const sql = require('mssql');
const cron = require("node-cron");
const { poolPromise } = require("../../../config/mssql");

const triggerSyncTargetPlan = async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request().query(`
            SELECT t.xPO, p.xProdNote, MAX(
                CASE 
                    WHEN NULLIF(LEFT(p.xProdNote, CHARINDEX('-', p.xProdNote + '-') - 1), '') IS NOT NULL 
                    THEN LEFT(p.xProdNote, CHARINDEX('-', p.xProdNote + '-') - 1)
                    ELSE LEFT(t.xPO, CHARINDEX('-', t.xPO + '-') - 1)
                END
            ) AS xMark, t.rDept_ID, t.rWork_ID, MAX(t.xTarget) AS xTarget
            FROM ltx_target t
            LEFT JOIN pt_prod AS p ON t.xPO = p.xPO
            WHERE p.sStatus = 6 AND p.xIsDone = 0
            GROUP BY t.xPO, t.rDept_ID, t.rWork_ID, p.xProdNote
            ORDER BY t.xPO, t.rDept_ID, t.rWork_ID, p.xProdNote;
        `);

        // Snapshot sekali aja, gak per-tanggal lagi.
        // xDateTime cuma dipakai sebagai penanda "kapan terakhir disinkron"
        const syncDateTime = new Date().toISOString();

        let xmlData = '<root>';
        result.recordset.forEach(row => {
            xmlData += `<item>
                <xDateTime>${syncDateTime}</xDateTime>
                <xPO>${row.xPO}</xPO>
                <xMark>${row.xMark || ''}</xMark>
                <rDept_ID>${row.rDept_ID}</rDept_ID>
                <rWork_ID>${row.rWork_ID}</rWork_ID>
                <xProdNote>${row.xProdNote || ''}</xProdNote>
                <xTarget>${row.xTarget}</xTarget>
            </item>`;
        });
        xmlData += '</root>';

        // Eksekusi SP dengan input XML
        await pool.request()
            .input('xmlData', xmlData)
            .execute('tls_upsert_target_plan_ppc_finishingL_20260511');

        res.status(200).json({ 
            success: true, 
            message: `Sinkronisasi data target plan sukses pada ${syncDateTime}. Total ${result.recordset.length} item diproses.`
        });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

const getTargetPlan = async (req, res) => {
    try {
        const { rDept_ID, xMark } = req.query;
        const pool = await poolPromise;
        
        const request = pool.request()
            .input('rDept_ID', sql.Int, rDept_ID ? parseInt(rDept_ID) : null);

        const result = await request.execute('tls_view_target_plan_ppc_finishingL_20260511');
        let data = result.recordset;

        if (xMark) {
            data = data.filter(item => item.xMark === xMark);
        }

        res.status(200).json(data);
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

// Controller
const updateQty = async (req, res) => {
    try {
        const { dataUpdate } = req.body;
        const pool = await poolPromise;

        // 1. Buat XML
        const xml = xmlbuilder.create('root'); 
        dataUpdate.forEach(item => {
            xml.ele('item')
                .ele('id', item.id).up()
                .ele('qty', item.qty_plan).up()
                .ele('team', item.team || null).up()
                .ele('team_bantuan', item.team_bantuan || null).up()
                .ele('teamdua', item.teamdua || null).up()
                .ele('team_bantuandua', item.team_bantuandua || null).up()
                .ele('startdatetime', item.startdatetime || null).up()
                .ele('enddatetime', item.enddatetime || null).up();
        });
        const xmlString = xml.end({ pretty: true });

        // 2. Eksekusi Stored Procedure
        await pool.request()
            .input('XmlData', sql.Xml, xmlString)
            .execute('tls_update_target_plan_ppc_finishingL_20260511');

        res.status(200).json({ success: true, message: "Update berhasil" });
    } catch (err) {
        console.error("--- DETAIL ERROR SQL ---");
        console.error(err); 
        res.status(500).json({ success: false, message: err.message });
    }
};

const viewTarget = async (req, res) => {
    try {
        const { rDept_ID, xMark } = req.query;
        const pool = await poolPromise;
        const request = pool.request()
            .input('rDept_ID', sql.Int, rDept_ID ? parseInt(rDept_ID) : null);
            
        const result = await request.execute('tls_view_target_plan_ppc_finishingL_20260511');
        let data = result.recordset;

        if (xMark) {
            data = data.filter(item => item.xMark === xMark);
        }

        res.status(200).json(data);
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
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


// =========================================================
// CRUD CONTROLLERS UNTUK plan_ppc_tlsi_target_jmlh_target
// =========================================================

// 1. GET ALL / VIEW DATA TEAM TARGET
const getTeamTarget = async (req, res) => {
    try {
        const { rDept_ID, id, nama_team } = req.query;
        const pool = await poolPromise;
        const request = pool.request();

        let query = `
            SELECT 
                id,
                nama_team,
                jml_org,
                keterangan,
                rDept_ID,
                created_at,
                updated_at
            FROM dbo.plan_ppc_tlsi_jml_tgt
            WHERE 1=1
        `;

        if (rDept_ID) {
            query += ` AND rDept_ID = @rDept_ID`;
            request.input('rDept_ID', sql.Int, parseInt(rDept_ID));
        }

        if (id) {
            query += ` AND id = @id`;
            request.input('id', sql.Int, parseInt(id));
        }

        if (nama_team) {
            query += ` AND nama_team = @nama_team`;
            request.input('nama_team', sql.VarChar(100), nama_team);
        }

        query += ` ORDER BY id DESC`;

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
            rDept_ID 
        } = req.body;

        if (!nama_team) {
            return res.status(400).json({ success: false, message: "nama_team wajib diisi!" });
        }

        const pool = await poolPromise;

        // Cek apakah nama_team sudah terdaftar (jika nama_team bersifat unik)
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
            .input('rDept_ID', sql.Int, rDept_ID ? parseInt(rDept_ID) : null)
            .query(`
                INSERT INTO dbo.plan_ppc_tlsi_jml_tgt 
                    (nama_team, jml_org, keterangan, rDept_ID, created_at)
                VALUES 
                    (@nama_team, @jml_org, @keterangan, @rDept_ID, GETDATE());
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
            id, // Gunakan id sebagai acuan update
            nama_team, 
            jml_org, 
            keterangan, 
            rDept_ID 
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
            .input('rDept_ID', sql.Int, rDept_ID ? parseInt(rDept_ID) : null)
            .query(`
                UPDATE dbo.plan_ppc_tlsi_jml_tgt
                SET 
                    nama_team = @nama_team,
                    jml_org = @jml_org,
                    keterangan = @keterangan,
                    rDept_ID = @rDept_ID,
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
        const { id } = req.params; // Menggunakan ID record

        if (!id) {
            return res.status(400).json({ success: false, message: "id wajib diisi!" });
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
        res.status(500).json({ success: false, message: err.message });
    }
};


module.exports = { 
    triggerSyncTargetPlan, getTargetPlan, updateQty, viewTarget, viewTargetOrderqty, 
    getTeamTarget, createTeamTarget, updateTeamTarget, deleteTeamTarget
};