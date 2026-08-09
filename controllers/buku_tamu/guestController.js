const { Guest } = require('../../models');
const puppeteer = require('puppeteer');
const { Op } = require('sequelize');
const dayjs = require("dayjs");

// ✅ CREATE TAMU
exports.createGuest = async (req, res) => {
  try {
    const { name, phone, email, alamat, keperluan, tanda_tangan } = req.body;

    // validasi sederhana
    if (!name || !phone || !keperluan) {
      return res.status(400).json({ message: 'Name, Phone, dan Keperluan wajib diisi.' });
    }

    const newGuest = await Guest.create({
      name,
      phone,
      email,
      alamat,
      keperluan,
      tanda_tangan
    });

    res.status(201).json({
      message: 'Data kamu berhasil terkirim ke Buku Tamu Perusahaan.',
      data: newGuest
    });
  } catch (error) {
    console.error('❌ Error createGuest:', error);
    res.status(500).json({ message: 'Terjadi kesalahan server.', error });
  }
};

// ✅ GET SEMUA TAMU
exports.getAllGuests = async (req, res) => {
  try {
    const guests = await Guest.findAll({
      order: [['createdAt', 'DESC']]
    });
    res.status(200).json(guests);
  } catch (error) {
    console.error('❌ Error getAllGuests:', error);
    res.status(500).json({ message: 'Terjadi kesalahan server.' });
  }
};

// ✅ DELETE TAMU BERDASARKAN ID
exports.deleteGuest = async (req, res) => {
  try {
    const { id } = req.params;

    const guest = await Guest.findByPk(id);
    if (!guest) {
      return res.status(404).json({ message: 'Data tamu tidak ditemukan.' });
    }

    await guest.destroy();

    res.status(200).json({ message: 'Data tamu berhasil dihapus.' });
  } catch (error) {
    console.error('❌ Error deleteGuest:', error);
    res.status(500).json({ message: 'Terjadi kesalahan server.' });
  }
};


exports.exportGuestPDF = async (req, res) => {
  try {
    let { startDate, endDate } = req.query;

    let whereCondition = {};

    if (startDate || endDate) {
      startDate = startDate ? new Date(startDate) : null;
      endDate = endDate ? new Date(endDate) : null;

      if (endDate) {
        endDate.setDate(endDate.getDate() + 1); 
      }

      whereCondition.createdAt = {
        ...(startDate && { [Op.gte]: startDate }),
        ...(endDate && { [Op.lt]: endDate }),
      };
    }
    // Ambil semua data guest
    const guests = await Guest.findAll({
      where: whereCondition,
      order: [["createdAt", "DESC"]],
    });

    // 🔹 TEMPLATE HTML UNTUK DICETAK
    const html = `
      <html>
        <head>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; }
            h2 { text-align: center; margin-bottom: 20px; }
            table { width: 100%; border-collapse: collapse; font-size: 12px; }
            th, td { border: 1px solid #333; padding: 8px; text-align: left; }
            th { background: #eee; }
          </style>
        </head>
        <body>
          <h2>Laporan Buku Tamu</h2>
          <table>
            <thead>
              <tr>
                <th>No</th>
                <th>Nama</th>
                <th>Phone</th>
                <th>Email</th>
                <th>Alamat</th>
                <th>Keperluan</th>
                <th>Kunjungan</th>
              </tr>
            </thead>
            <tbody>
              ${guests
                .map(
                  (g, i) => `
                <tr>
                  <td>${i + 1}</td>
                  <td>${g.name}</td>
                  <td>${g.phone || "-"}</td>
                  <td>${g.email || "-"}</td>
                  <td>${g.alamat || "-"}</td>
                  <td>${g.keperluan || "-"}</td>
                  <td>${dayjs(g.createdAt).format("DD/MM/YYYY HH:mm")}</td>
                </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </body>
      </html>
    `;

    // Launch Puppeteer
    const browser = await puppeteer.launch({
      headless: true,
      args: ["--no-sandbox", "--disable-setuid-userns-sandbox"],
    });

    const page = await browser.newPage();

    // Set HTML
    await page.setContent(html, {
      waitUntil: "networkidle0",
    });

    // Buat PDF
    const pdfBuffer = await page.pdf({
      format: "A4",
      printBackground: true,
      margin: {
        top: "20px",
        right: "20px",
        bottom: "20px",
        left: "20px",
      },
    });

    await browser.close();

    // Kirim sebagai file download
    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": "attachment; filename=buku_tamu.pdf",
      "Content-Length": pdfBuffer.length,
    });

    return res.send(pdfBuffer);
  } catch (err) {
    console.error("ERROR EXPORT PDF:", err);
    res.status(500).json({ message: err.message });
  }
};

exports.getGuestCount = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    const totalGuests = await Guest.count({
      where: {
        createdAt: {
          [Op.between]: [new Date(startDate), new Date(endDate)]
        }
      }
    });

    res.json({ totalGuests });
  } catch (err) {
    console.log("❌ Error count:", err);
    res.status(500).json({ message: "Server error" });
  }
};
