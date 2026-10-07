'use strict';
const { BookingAttachment, Booking } = require('../../models');

const KATEGORI_VALID = [
  'Kondisi_Awal', 'KM_Keluar', 'Perhentian', 'Nota_BBM', 'KM_Masuk', 'Kondisi_Akhir', 'Bukti_Transfer'
];

module.exports = {
  KATEGORI_VALID,

  // GET /booking/:bookingId/attachments
  async getAllByBooking(req, res) {
    try {
      const { kategori_foto } = req.query;
      const where = { booking_id: req.params.bookingId };
      if (kategori_foto) where.kategori_foto = kategori_foto;

      const data = await BookingAttachment.findAll({ where, order: [['createdAt', 'ASC']] });
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // POST /booking/:bookingId/attachments
  // CATATAN: route ini sekarang pakai multer (lihat middleware/uploadCarbook.js),
  // jadi request-nya multipart/form-data, BUKAN JSON lagi.
  // Field yang dikirim dari Flutter:
  //   - kategori_foto (text, wajib)
  //   - keterangan    (text, opsional)
  //   - foto          (file, bisa lebih dari satu, field name harus "foto")
  // Bisa upload beberapa foto sekaligus dalam satu kategori yang sama -> tiap foto
  // jadi 1 baris BookingAttachment.
  async create(req, res) {
    try {
      const booking = await Booking.findByPk(req.params.bookingId);
      if (!booking) return res.status(404).json({ success: false, message: 'Booking tidak ditemukan' });

      const { kategori_foto, keterangan } = req.body;
      if (!kategori_foto) {
        return res.status(400).json({ success: false, message: 'kategori_foto wajib diisi' });
      }
      if (!KATEGORI_VALID.includes(kategori_foto)) {
        return res.status(400).json({ success: false, message: `kategori_foto harus salah satu dari: ${KATEGORI_VALID.join(', ')}` });
      }
      if (!req.files || req.files.length === 0) {
        return res.status(400).json({ success: false, message: 'Minimal 1 foto wajib diupload' });
      }

      const attachments = await Promise.all(
        req.files.map((file) =>
          BookingAttachment.create({
            booking_id: booking.id,
            kategori_foto,
            file_path: `/uploads/carbook/${file.filename}`,
            keterangan
          })
        )
      );

      return res.status(201).json({ success: true, data: attachments });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // DELETE /attachments/:id
  async remove(req, res) {
    try {
      const attachment = await BookingAttachment.findByPk(req.params.id);
      if (!attachment) return res.status(404).json({ success: false, message: 'Lampiran tidak ditemukan' });

      // Hapus juga file fisiknya biar folder uploads/carbook gak numpuk sampah
      try {
        const fs = require('fs');
        const path = require('path');
        // attachment.file_path formatnya '/uploads/carbook/xxx.jpg' -> gabung ke process.cwd()
        const filePath = path.join(process.cwd(), attachment.file_path);
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } catch (fileErr) {
        console.error('Gagal hapus file fisik attachment:', fileErr.message);
      }

      await attachment.destroy();
      return res.status(200).json({ success: true, message: 'Lampiran berhasil dihapus' });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  }
};