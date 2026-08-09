const builder = require('xmlbuilder');
const xmlbuilder = require('xmlbuilder');
const sql = require('mssql');
const cron = require("node-cron");
const { poolPromise } = require("../../../config/mssql");

const getTargetPlan1 = async (req, res) => {
    try {
        const { rDept_ID, xMark } = req.query;
        const pool = await poolPromise;
        
        const request = pool.request()
            .input('rDept_ID', sql.Int, rDept_ID ? parseInt(rDept_ID) : null);

        const result = await request.execute('tls_view_target_plan_ppc_LinkingL_20260511');
        
        let data = result.recordset;

        if (xMark) {
            data = data.filter(item => item.xMark === xMark);
        }

        res.status(200).json(data);
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

const viewTarget1 = async (req, res) => {
    try {
        const { rDept_ID, xMark } = req.query;
        const pool = await poolPromise;
        
        const request = pool.request()
            .input('rDept_ID', sql.Int, rDept_ID ? parseInt(rDept_ID) : null);

        const result = await request.execute('tls_view_target_plan_ppc_LinkingL_20260511');
        
        let data = result.recordset;

        if (xMark) {
            data = data.filter(item => item.xMark === xMark);
        }

        res.status(200).json(data);
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

const viewTargetOrderqty1 = async (req, res) => {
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


// Controller
const updateQty1 = async (req, res) => {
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
                // Tambahan kolom startdatetime dan enddatetime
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


module.exports = {  getTargetPlan1, updateQty1, viewTarget1, viewTargetOrderqty1 };