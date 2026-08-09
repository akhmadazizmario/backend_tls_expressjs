const { Sequelize, BarangIT, PesananBarangIT, User } = require("../models");
const { Op } = require("sequelize");
const firebaseAdmin = require('firebase-admin'); // Pastikan Anda sudah menginisialisasinya di app.js

const puppeteer = require('puppeteer');
const ExcelJS = require('exceljs');

const dayjs = require('dayjs');
const ejs = require('ejs');
const fs = require('fs');
const path = require('path');

function parseDateRange(req) {
  const from = req.query.from ? dayjs(req.query.from).startOf('day').toDate() : null;
  const to = req.query.to ? dayjs(req.query.to).endOf('day').toDate() : null;
  return { from, to };
}

// GET list pesanan (optional filter by status / user)
exports.getAll = async (req, res) => {
  try {
    const { status, user_id, page = 1, limit = 100000 } = req.query;
    const where = {};
    if (status) where.status = status;
    if (user_id) where.user_id = user_id;

    const offset = (parseInt(page) - 1) * parseInt(limit);

    const result = await PesananBarangIT.findAndCountAll({
      where,
      limit: parseInt(limit),
      offset: offset,
      include: [
        { model: BarangIT, as: "barang", attributes: ["id", "nama_barang"] },
        { model: User, as: "user", attributes: ["id", "name", "dept"] } // Pastikan dept ikut di-include
      ],
      order: [["createdAt", "DESC"]],
    });

    res.json({
      totalItems: result.count,
      totalPages: Math.ceil(result.count / parseInt(limit)),
      currentPage: parseInt(page),
      data: result.rows,
    });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

/**
 * CREATE pesanan:
 * - Siapa pun boleh pesan
 * - qty barang berkurang (atomic, pakai transaksi)
 */
exports.create = async (req, res) => {
  const t = await PesananBarangIT.sequelize.transaction();
  try {
    const { barang_id, qty } = req.body;
    if (!barang_id || !qty) return res.status(400).json({ message: "barang_id & qty wajib" });

    const barang = await BarangIT.findByPk(barang_id, { transaction: t, lock: t.LOCK.UPDATE });
    if (!barang) {
      await t.rollback();
      return res.status(404).json({ message: "Barang tidak ditemukan" });
    }

    if (barang.qty < qty) {
      await t.rollback();
      return res.status(400).json({ message: "Stok tidak mencukupi" });
    }

    // kurangi stok
    barang.qty = barang.qty - Number(qty);
    await barang.save({ transaction: t });

    const pesanan = await PesananBarangIT.create(
      {
        barang_id: barang.id,
        user_id: String(req.user.id),
        nama_barang: barang.nama_barang,
        qty: Number(qty),
        status: "menunggu",
        tgl_pesanan: new Date(),
      },
      { transaction: t }
    );

    await t.commit();

    // === Bagian Notifikasi Push (CREATE) ===
    try {
      // 1. Notifikasi ke Dept. IT
      const itUsers = await User.findAll({
        attributes: ['fcm_token'],
        where: {
          dept: 'IT',
          fcm_token: { [Op.ne]: null }
        }
      });
      const itTokens = itUsers.map(user => user.fcm_token);

      if (itTokens.length > 0) {
        const messagePayload = {
          notification: {
            title: `Pesanan Baru: ${pesanan.nama_barang} 🔔`,
            body: `Ada pesanan baru dari ${req.user.name} sebanyak ${pesanan.qty} unit.`,
          },
          data: {
            pesananId: pesanan.id.toString(),
            page: 'pesanan_detail'
          }
        };
        await firebaseAdmin.messaging().sendEachForMulticast({
          ...messagePayload,
          tokens: itTokens
        });
        console.log(`Notifikasi pesanan baru ke IT berhasil.`);
      }

      // 2. Notifikasi ke Pemesan (User yang membuat pesanan)
      const pemesan = await User.findByPk(pesanan.user_id, {
        attributes: ['fcm_token', 'name']
      });
      if (pemesan && pemesan.fcm_token) {
        const messagePemesan = {
          notification: {
            title: `Pesanan Anda Berhasil Dibuat ✅`,
            body: `Pesanan ${pesanan.nama_barang} (${pesanan.qty} unit) sedang menunggu diproses oleh tim IT.`,
          },
          token: pemesan.fcm_token,
          data: {
            pesananId: pesanan.id.toString(),
            page: 'pesanan_detail'
          }
        };
        await firebaseAdmin.messaging().send(messagePemesan);
        console.log(`Notifikasi ke pemesan ${pemesan.name} berhasil.`);
      }

    } catch (e) {
      console.error('Gagal mengirim notifikasi:', e);
    }
    // === Akhir Logika Notifikasi ===

    res.status(201).json(pesanan);
  } catch (e) {
    await t.rollback();
    res.status(500).json({ message: e.message });
  }
};

/**
 * UPDATE status pesanan
 */
exports.update = async (req, res) => {
  const t = await PesananBarangIT.sequelize.transaction();
  try {
    const { id } = req.params;
    const { status } = req.body;
    if (!status) {
      await t.rollback();
      return res.status(400).json({ message: "status wajib" });
    }

    const pesanan = await PesananBarangIT.findByPk(id, { transaction: t, lock: t.LOCK.UPDATE });
    if (!pesanan) {
      await t.rollback();
      return res.status(404).json({ message: "Pesanan tidak ditemukan" });
    }

    const isOwner = String(pesanan.user_id) === String(req.user.id);
    const isIT = String(req.user.dept || "").toUpperCase() === "IT";
    const oldStatus = pesanan.status;

    if (!isOwner && !isIT) {
      await t.rollback();
      return res.status(403).json({ message: "Anda tidak punya akses" });
    }

    const needReturnStock =
      status === "dibatalkan" && !["dibatalkan", "selesai"].includes(pesanan.status);

    if (needReturnStock) {
      const barang = await BarangIT.findByPk(pesanan.barang_id, {
        transaction: t,
        lock: t.LOCK.UPDATE,
      });
      if (!barang) {
        await t.rollback();
        return res.status(404).json({ message: "Barang tidak ditemukan saat pengembalian stok" });
      }
      barang.qty = barang.qty + pesanan.qty;
      await barang.save({ transaction: t });
    }

    pesanan.status = status;
    await pesanan.save({ transaction: t });

    await t.commit();

    // === Bagian Notifikasi Push (UPDATE) ===
    try {
      // Notifikasi ke si Pemesan
      const pemesan = await User.findByPk(pesanan.user_id, {
        attributes: ['fcm_token']
      });
      if (pemesan && pemesan.fcm_token) {
        const messagePemesan = {
          notification: {
            title: `Status Pesanan Anda Diperbarui ✅`,
            body: `Pesanan ${pesanan.nama_barang} Anda kini berstatus: ${status.toUpperCase()}`,
          },
          token: pemesan.fcm_token,
        };
        await firebaseAdmin.messaging().send(messagePemesan);
        console.log(`Notifikasi ke pemesan ${pesanan.user_id} berhasil.`);
      }

      // Notifikasi ke Dept. IT jika pemesan membatalkan
      if (isOwner && status === "dibatalkan") {
        const itUsers = await User.findAll({
          attributes: ['fcm_token'],
          where: {
            dept: 'IT',
            fcm_token: { [Op.ne]: null }
          }
        });
        const itTokens = itUsers.map(user => user.fcm_token);

        if (itTokens.length > 0) {
          const messageIT = {
            notification: {
              title: `Pesanan Dibatalkan ❌`,
              body: `Pesanan ${pesanan.nama_barang} telah dibatalkan oleh ${req.user.name}.`,
            },
            data: {
              pesananId: pesanan.id.toString(),
              page: 'pesanan_detail'
            }
          };
          await firebaseAdmin.messaging().sendEachForMulticast({
            ...messageIT,
            tokens: itTokens
          });
          console.log(`Notifikasi pembatalan ke IT berhasil.`);
        }
      }
    } catch (e) {
      console.error('Gagal mengirim notifikasi:', e);
    }
    // === Akhir Logika Notifikasi ===

    res.json(pesanan);
  } catch (e) {
    await t.rollback();
    res.status(500).json({ message: e.message });
  }
};


/////////////////////////// web //////////////////

exports.generatePesananPdf = async (req, res) => {
  const io = req.app.get('io');
  try {
    const { from, to } = parseDateRange(req);
    const where = {};

    if (from && to) {
      where.createdAt = { [Op.between]: [from, to] };
    }

    const rows = await PesananBarangIT.findAll({
      where,
      include: [
        { model: User, as: 'user', attributes: ['id', 'name', 'email'] },
        { model: BarangIT, as: 'barang', attributes: ['id', 'nama_barang'] }
      ],
      order: [['createdAt', 'DESC']]
    });

    const templatePath = path.join(__dirname, '..', 'templates', 'report_pesanan_it_template.ejs');
    const html = await ejs.renderFile(templatePath, { rows, from: req.query.from, to: req.query.to, dayjs });

    const ts = Date.now();
    const filename = `report-pesanan-it-${ts}.pdf`;

    const browser = await puppeteer.launch({ args: ['--no-sandbox', '--disable-setuid-sandbox'] });
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0' });

    if (io) io.emit('report:progress', { step: 'rendering_html' });

    const pdfBuffer = await page.pdf({ format: 'A4', printBackground: true });
    await browser.close();

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(pdfBuffer);

    if (io) io.emit('report:progress', { step: 'pdf_streamed' });

  } catch (err) {
    console.error('PDF generation error:', err);
    res.status(500).json({ message: 'Failed to generate PDF', error: err.message });
  }
};

/**
 * GENERATE EXCEL
 */
exports.generatePesananExcel = async (req, res) => {
  try {
    const { from, to } = parseDateRange(req);
    const where = {};

    if (from && to) {
      where.createdAt = { [Op.between]: [from, to] };
    }

    const rows = await PesananBarangIT.findAll({
      where,
      include: [
        { model: User, as: 'user', attributes: ['id', 'name', 'email'] },
        { model: BarangIT, as: 'barang', attributes: ['id', 'nama_barang'] }
      ],
      order: [['createdAt', 'DESC']]
    });

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Laporan Pesanan IT');

    // Menentukan header kolom
    worksheet.columns = [
      { header: 'No.', key: 'no', width: 5 },
      { header: 'Tanggal Pesanan', key: 'tgl', width: 25 },
      { header: 'Pemesan', key: 'pemesan', width: 30 },
      { header: 'Nama Barang', key: 'nama_barang', width: 30 },
      { header: 'Qty', key: 'qty', width: 10 },
      { header: 'Status', key: 'status', width: 15 },
    ];

    // Mengisi data dari database
    rows.forEach((row, index) => {
      worksheet.addRow({
        no: index + 1,
        tgl: dayjs(row.createdAt).format('DD/MM/YYYY HH:mm:ss'),
        pemesan: row.user?.name || '-',
        nama_barang: row.nama_barang,
        qty: row.qty,
        status: row.status,
      });
    });

    // Menentukan nama file
    const ts = Date.now();
    const filename = `report-pesanan-it-${ts}.xlsx`;

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    await workbook.xlsx.write(res);
    res.end();

  } catch (err) {
    console.error('Excel generation error:', err);
    res.status(500).json({ message: 'Failed to generate Excel file', error: err.message });
  }
};


exports.getPesananReport = async (req, res) => {
  try {
    const { from, to, status, user_id } = req.query;
    const where = {};
    
    // Tambahkan filter tanggal jika ada
    const dateRange = parseDateRange(req);
    if (dateRange.from && dateRange.to) {
      where.createdAt = { [Op.between]: [dateRange.from, dateRange.to] };
    }

    // Tambahkan filter status atau user jika ada
    if (status) where.status = status;
    if (user_id) where.user_id = user_id;

    const rows = await PesananBarangIT.findAll({
      where,
      include: [
        { model: BarangIT, as: "barang", attributes: ["id", "nama_barang"] },
        { model: User, as: "user", attributes: ["id", "name", "dept"] }
      ],
      order: [["createdAt", "DESC"]],
    });

    res.json({ data: rows });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};