const { sql, poolPromise } = require("../../config/mssql");
const { sql: sql2, poolPromise2 } = require("../../config/mssql2");
const ExcelJS = require("exceljs");
const dayjs = require("dayjs");

// ======================================================
// GET QTY PENERIMAAN BARANG PRODUKSI
// ======================================================

async function getQtyPenerimaanBarangGabungan(req, res) {
    try {
        const pool = await poolPromise;

        // 1. Ambil tanggal dari Query String (URL)
        // Contoh URL: /api/warehouse?beginDate=2026-01-01&endDate=2026-01-31
        const { beginDate, endDate } = req.query;

        // 2. Fallback ke hari ini jika user tidak memilih tanggal
        const today = new Date().toISOString().split('T')[0];
        const pBeginDate = beginDate || today;
        const pEndDate   = endDate   || today;

        /* ===============================
           2️⃣ EKSEKUSI SP MASTER (xPO)
        =============================== */
        const resultMaster = await pool.request()
            .input("pBeginDate", sql.DateTime, pBeginDate)
            .input("pEndDate", sql.DateTime, pEndDate)
            .input("pIsPO", sql.Int, 0) // Menyesuaikan parameter SP
            .input("pPO", sql.VarChar(50), null)
            .execute("tls_Sp_QTY_penerimaan_barang_prod_01302026");

        const masterData = resultMaster.recordset || [];

        // Ambil list xPO unik untuk filter data shipment
        const listXPO = masterData
            .map(r => r.xPO)
            .filter(x => x !== null && x !== "");

        if (listXPO.length === 0) {
            return res.json({
                status: "success",
                message: "Data tidak ditemukan pada rentang tanggal tersebut.",
                master: [],
                exp: []
            });
        }

        /* ===============================
           3️⃣ EKSEKUSI SP EXP (Shipment)
        =============================== */
        // Pastikan SP ini juga menerima parameter tanggal yang sama
        const resultExp = await pool.request()
            .input("pBeginDate", sql.DateTime, pBeginDate)
            .input("pEndDate", sql.DateTime, pEndDate)
            .execute("tls_Sp_penerimaan_barang_prod_01302026");

        const expData = resultExp.recordset || [];

        /* ===============================
           4️⃣ FILTERING & RESPONSE
        =============================== */
        // Filter data shipment hanya yang PO-nya ada di hasil masterData
        const expFiltered = expData.filter(r =>
            listXPO.includes(r["PO Number"])
        );

        res.json({
            status: "success",
            filter_used: { pBeginDate, pEndDate },
            total_master: masterData.length,
            total_exp: expFiltered.length,
            master: masterData,
            exp: expFiltered
        });

    } catch (err) {
        console.error("ERROR getQtyPenerimaanBarangGabungan :", err);
        res.status(500).json({
            status: "error",
            message: "Internal Server Error: " + err.message
        });
    }
}

// GET DATA AKSESORIS (DATABASE MSSQL2)
// ======================================================

async function getAksesorisPerlengkapan(req, res) {
    try {
        const pool = await poolPromise2;
        const { beginDate, endDate } = req.query;

        // Gunakan parameter dari URL, jika kosong pakai hari ini
        const pBeginDate = beginDate || new Date().toISOString().split('T')[0];
        const pEndDate   = endDate   || new Date().toISOString().split('T')[0];

        const query = `
            SELECT 
                a.sNumber, DATEADD(DAY, 1, a.tglkirim) AS xDate, a.xDate as tgl_kirim_leetex, b.idp, 
                b.idp as idp_po,
                b.kode_benang, b.yarn, 
                b.warna, b.kode_warna, b.lot, b.qty, b.xkategori
            FROM ltx_web_perlengkapan AS a
            INNER JOIN ltx_web_perlengkapan_item AS b ON a.sID = b.mid
            INNER JOIN mt_yarn AS ai ON ai.xCode = b.kode_benang
            INNER JOIN zt_customer AS c ON c.sID = b.rcust
            WHERE CAST(a.xDate AS DATE) BETWEEN @pBeginDate AND @pEndDate
            ORDER BY a.xDate DESC
        `;

        const result = await pool.request()
            .input("pBeginDate", sql2.Date, pBeginDate) // Gunakan sql2.Date agar formatnya cocok
            .input("pEndDate", sql2.Date, pEndDate)
            .query(query);

        res.json({
            status: "success",
            data: result.recordset
        });
    } catch (err) {
        res.status(500).json({ status: "error", message: err.message });
    }
}


////// tidak di pakai
async function getQtyPenerimaanBarang(req, res) {
    try {
        const pool = await poolPromise;

        // ambil query param (opsional)
        const {
            beginDate,
            endDate
        } = req.query;

        // default tanggal jika tidak dikirim
        const pBeginDate = beginDate || "2026-01-28";
        const pEndDate   = endDate   || "2026-12-28";

        const result = await pool.request()
            .input("pBeginDate", sql.DateTime, pBeginDate)
            .input("pEndDate", sql.DateTime, pEndDate)
            .execute("tls_Sp_QTY_penerimaan_barang_prod_01302026");

        res.json({
            status: "success",
            total: result.recordset.length,
            data: result.recordset
        });

    } catch (err) {
        console.error("ERROR getQtyPenerimaanBarang :", err);
        res.status(500).json({
            status: "error",
            message: err.message
        });
    }
}

async function getQtyPenerimaanBarangExp(req, res) {
    try {
        const pool = await poolPromise;

        // ambil query param (opsional)
        const {
            beginDate,
            endDate
        } = req.query;

        // default tanggal jika tidak dikirim
        const pBeginDate = beginDate || "2026-01-28";
        const pEndDate   = endDate   || "2026-12-28";

        const result = await pool.request()
            .input("pBeginDate", sql.DateTime, pBeginDate)
            .input("pEndDate", sql.DateTime, pEndDate)
            .execute("tls_Sp_penerimaan_barang_prod_01302026");

        res.json({
            status: "success",
            total: result.recordset.length,
            data: result.recordset
        });

    } catch (err) {
        console.error("ERROR getQtyPenerimaanBarangExp :", err);
        res.status(500).json({
            status: "error",
            message: err.message
        });
    }
}


async function exportExcelWarehouse(req, res) {
    try {
        const pool = await poolPromise;
        const { beginDate, endDate } = req.query;

        // 1. Sinkronisasi Tanggal (Sama dengan logic function utama)
        const todayStr = dayjs().format('YYYY-MM-DD');
        const pBeginDate = beginDate || todayStr;
        const pEndDate = endDate || todayStr;

        /* ===============================
           2. EKSEKUSI DATA (Master & Exp)
        =============================== */
        const [resultMaster, resultExp] = await Promise.all([
            pool.request()
                .input("pBeginDate", sql.DateTime, pBeginDate)
                .input("pEndDate", sql.DateTime, pEndDate)
                .input("pIsPO", sql.Int, 0)
                .input("pPO", sql.VarChar(50), null)
                .execute("tls_Sp_QTY_penerimaan_barang_prod_01302026"),
            pool.request()
                .input("pBeginDate", sql.DateTime, pBeginDate)
                .input("pEndDate", sql.DateTime, pEndDate)
                .execute("tls_Sp_penerimaan_barang_prod_01302026")
        ]);

        const masterData = resultMaster.recordset || [];
        const expData = resultExp.recordset || [];

        /* ===============================
           3. EKSEKUSI DATA ACC (Sesuai Filter Frontend)
        =============================== */
        let accData = [];
        try {
            // Kita tarik data ACC, filter xDate dilakukan di level kode agar fleksibel
            const resultAcc = await pool.request().query("SELECT xPO, kategori, qty, xDate FROM inputan_acc");
            accData = resultAcc.recordset || [];
        } catch (accErr) {
            console.warn("⚠️ Warning: Gagal ambil ACC. Lanjut tanpa data ACC.");
            accData = []; 
        }

        if (masterData.length === 0) {
            return res.status(404).send("Tidak ada data untuk diexport.");
        }

        /* ===============================
           4. SETUP EXCEL & LOGIC BULAN
        =============================== */
        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet("Warehouse Monitoring");
        
        const monthsName = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES'];
        const now = dayjs().startOf('day');
        const currentYear = now.year();
        const currentMonthIdx = now.month(); // 0-indexed

        // Sinkronisasi 7 Bulan (Frontend: slice(currentMonthIdx, currentMonthIdx + 7))
        const filteredMonths = [];
        for (let i = 0; i < 7; i++) {
            const target = now.add(i, 'month');
            filteredMonths.push({
                name: monthsName[target.month()],
                idx: target.month() + 1,
                year: target.year()
            });
        }

        let currentRow = 1;

        /* ===============================
           5. ITERASI DATA MASTER
        =============================== */
        for (const m of masterData) {
            const today = dayjs().startOf('day');
            const maxDate = today.add(7, 'month').date(1).startOf('day');

            // --- Logic getActiveRows (SAMA DENGAN VUE) ---
            const tempExpMap = [];
            // Sort data berdasarkan Ship Date (Sama dengan processData di Vue)
            const sortedExp = expData
                .filter(e => e["PO Number"] === m.xPO)
                .sort((a, b) => dayjs(a["Ship Date"]).unix() - dayjs(b["Ship Date"]).unix());

            sortedExp.forEach(e => {
                const sDate = dayjs(e["Ship Date"]).startOf('day');
                // Filter: >= Today DAN < maxDate (7 bulan)
                if ((sDate.isAfter(today) || sDate.isSame(today)) && sDate.isBefore(maxDate)) {
                    const exist = tempExpMap.find(x => dayjs(x["Ship Date"]).isSame(sDate, 'day'));
                    const qty = parseFloat(e["Order Qty"]) || 0;
                    if (exist) {
                        exist["Order Qty"] += qty;
                    } else {
                        tempExpMap.push({ ...e, "Order Qty": qty, shipDateObj: sDate });
                    }
                }
            });

            const activeShipments = tempExpMap.slice(0, 5);
            if (activeShipments.length === 0) continue; // PO yang tidak punya shipment aktif di web tidak di-export

            // --- RENDER HEADER CARD ---
            const startTable = currentRow;
            const hRow1 = worksheet.getRow(currentRow);
            hRow1.values = ["A1", "A2", "Total Qty + Toleransi", "Terima", "PO", "Delivery Exp", "Qty", "Planning Date", `KEBUTUHAN PERBULAN (${currentYear})` ];
            
            const hRow2 = worksheet.getRow(currentRow + 1);
            filteredMonths.forEach((fm, idx) => { hRow2.getCell(9 + idx).value = fm.name; });
            hRow2.getCell(16).value = "Panel";
            hRow2.getCell(17).value = "CBS Maker";

            // Header Styling & Merging
            [1,2,3,4,5,6,7,8,16,17].forEach(col => worksheet.mergeCells(currentRow, col, currentRow+1, col));
            worksheet.mergeCells(currentRow, 9, currentRow, 8 + filteredMonths.length);
            
            hRow1.eachCell(c => {
                c.fill = { type: 'pattern', pattern:'solid', fgColor:{argb:'FFE1F5FE'} };
                c.font = { bold: true, size: 9 };
                c.alignment = { vertical: 'middle', horizontal: 'center' };
            });
            hRow1.getCell(9).fill = { type: 'pattern', pattern:'solid', fgColor:{argb:'FF007BFF'} };
            hRow1.getCell(9).font = { color: { argb: 'FFFFFFFF' }, bold: true };

            currentRow += 2;
            const dataStartRow = currentRow;

            // --- RENDER SHIPMENT ROWS ---
            activeShipments.forEach((s, idx) => {
                const r = worksheet.getRow(currentRow);
                r.getCell(5).value = idx + 1;
                r.getCell(6).value = s.shipDateObj.format('DD MMM YY').toUpperCase();
                r.getCell(7).value = s["Order Qty"];
                r.getCell(8).value = s.shipDateObj.subtract(7, 'day').format('DD MMM YY').toUpperCase();
                r.getCell(8).font = { italic: true, size: 8 };
                currentRow++;
            });

            // --- MASTER DATA (KOLOM KIRI) ---
            const rowSpanCount = activeShipments.length + 3;
            [1, 2, 3, 4].forEach(col => {
                worksheet.mergeCells(dataStartRow, col, dataStartRow + rowSpanCount - 1, col);
                const cell = worksheet.getCell(dataStartRow, col);
                cell.alignment = { vertical: 'middle', horizontal: 'center' };
                cell.font = { bold: true };
            });
            worksheet.getCell(dataStartRow, 1).value = m.xPO;
            worksheet.getCell(dataStartRow, 2).value = m.xMark;
            worksheet.getCell(dataStartRow, 3).value = m.total_qty;
            worksheet.getCell(dataStartRow, 4).value = m.qty_akumulasi;

            // --- MONTHLY LOGIC (SAMA DENGAN getActiveMonthlyQty & Diff VUE) ---
            filteredMonths.forEach((fm, fmIdx) => {
                const colIdx = 9 + fmIdx;
                const qtyBulan = activeShipments
                    .filter(s => s.shipDateObj.month() + 1 === fm.idx && s.shipDateObj.year() === fm.year)
                    .reduce((sum, s) => sum + s["Order Qty"], 0);
                
                const totalSampaiBulanIni = activeShipments
                    .filter(s => s.shipDateObj.year() < fm.year || (s.shipDateObj.year() === fm.year && s.shipDateObj.month() + 1 <= fm.idx))
                    .reduce((sum, s) => sum + s["Order Qty"], 0);

                const diff = (m.qty_akumulasi || 0) - totalSampaiBulanIni;

                worksheet.mergeCells(dataStartRow, colIdx, dataStartRow + activeShipments.length - 1, colIdx);
                const cell = worksheet.getCell(dataStartRow, colIdx);

                if (qtyBulan > 0) {
                    cell.value = {
                        richText: [
                            { text: `${qtyBulan.toLocaleString('id-ID')}\n`, font: { size: 8, color: { argb: 'FF666666' } } },
                            { text: `${diff.toLocaleString('id-ID')}`, font: { bold: true, color: { argb: diff < 0 ? 'FFFF0000' : 'FF008000' } } }
                        ]
                    };
                } else {
                    cell.value = "-";
                }
                cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
            });

            // Panel & CBS Maker
            worksheet.mergeCells(dataStartRow, 16, dataStartRow + activeShipments.length - 1, 16);
            worksheet.getCell(dataStartRow, 16).value = m.panel || '-';
            worksheet.mergeCells(dataStartRow, 17, dataStartRow + activeShipments.length - 1, 17);
            worksheet.getCell(dataStartRow, 17).value = m.cbs_maker || '-';

            // --- ACC SECTION (SAMA DENGAN getAccQty VUE) ---
            const accBaseRow = dataStartRow + activeShipments.length;
            const rAccH = worksheet.getRow(accBaseRow);
            rAccH.getCell(5).value = "ACC";
            rAccH.getCell(12).value = "BENANG";
            worksheet.mergeCells(accBaseRow, 5, accBaseRow, 11);
            worksheet.mergeCells(accBaseRow, 12, accBaseRow, 13);
            
            [5, 12].forEach(c => {
                const cell = rAccH.getCell(c);
                cell.fill = { type: 'pattern', pattern:'solid', fgColor:{argb: c === 5 ? 'FF333333' : 'FF28A745'} };
                cell.font = { color: { argb: 'FFFFFFFF' }, bold: true };
                cell.alignment = { horizontal: 'center' };
            });

            const categories = ["Kerah", "Plaket", "Kerah+Plaket", "Kantong", "Rib Tangan", "Rib Badan", "Ruffle", "Linking", "ppThread"];
            categories.forEach((cat, idx) => {
                const col = 5 + idx;
                const cCell = worksheet.getRow(accBaseRow + 1).getCell(col);
                cCell.value = cat.toUpperCase();
                cCell.font = { size: 7, bold: true };
                cCell.alignment = { horizontal: 'center' };

                // FILTER ACC SAMA PERSIS DENGAN FRONTEND
                const totalAcc = accData.filter(d => {
                    const isSamePO = String(d.xPO) === String(m.xPO);
                    const isSameCat = d.kategori.toLowerCase() === cat.toLowerCase();
                    // FILTER TANGGAL xDate DI SINI
                    const dDate = dayjs(d.xDate).format('YYYY-MM-DD');
                    const isWithinDate = dDate >= pBeginDate && dDate <= pEndDate;
                    return isSamePO && isSameCat && isWithinDate;
                }).reduce((sum, item) => sum + (parseInt(item.qty) || 0), 0);

                const vCell = worksheet.getRow(accBaseRow + 2).getCell(col);
                vCell.value = totalAcc > 0 ? totalAcc : "-";
                vCell.font = { bold: true, color: { argb: idx < 7 ? 'FF007BFF' : 'FF28A745' } };
                vCell.alignment = { horizontal: 'center' };
            });

            // BORDERING
            for (let r = startTable; r <= accBaseRow + 2; r++) {
                for (let c = 1; c <= 17; c++) {
                    worksheet.getRow(r).getCell(c).border = {
                        top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' }
                    };
                }
            }
            currentRow = accBaseRow + 4; 
        }

        // Column Widths
        worksheet.columns.forEach((col, i) => {
            col.width = (i < 4) ? 15 : (i >= 8 && i <= 14) ? 10 : 12;
        });

        res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        res.setHeader("Content-Disposition", `attachment; filename=Warehouse_Report_${pBeginDate}.xlsx`);
        await workbook.xlsx.write(res);
        res.end();

    } catch (err) {
        console.error(err);
        res.status(500).send(err.message);
    }
}

module.exports = {
    getQtyPenerimaanBarangGabungan,
    getQtyPenerimaanBarang,
    getQtyPenerimaanBarangExp,
    getAksesorisPerlengkapan,
    exportExcelWarehouse
};
