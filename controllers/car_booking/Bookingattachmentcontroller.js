'use strict';
const { BookingAttachment, Booking } = require('../../models');

const KATEGORI_VALID = [
  'Kondisi_Awal', 'KM_Keluar', 'Perhentian', 'Nota_BBM', 'KM_Masuk', 'Kondisi_Akhir', 'Bukti_Transfer'
];

module.exports = {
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
  // NOTE: req.body.file_path diisi dari hasil upload (mis. multer) sebelum masuk sini
  async create(req, res) {
    try {
      const booking = await Booking.findByPk(req.params.bookingId);
      if (!booking) return res.status(404).json({ success: false, message: 'Booking tidak ditemukan' });

      const { kategori_foto, file_path, keterangan } = req.body;
      if (!kategori_foto || !file_path) {
        return res.status(400).json({ success: false, message: 'kategori_foto dan file_path wajib diisi' });
      }
      if (!KATEGORI_VALID.includes(kategori_foto)) {
        return res.status(400).json({ success: false, message: `kategori_foto harus salah satu dari: ${KATEGORI_VALID.join(', ')}` });
      }

      const attachment = await BookingAttachment.create({
        booking_id: booking.id,
        kategori_foto,
        file_path,
        keterangan
      });

      return res.status(201).json({ success: true, data: attachment });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // DELETE /attachments/:id
  async remove(req, res) {
    try {
      const attachment = await BookingAttachment.findByPk(req.params.id);
      if (!attachment) return res.status(404).json({ success: false, message: 'Lampiran tidak ditemukan' });

      await attachment.destroy();
      return res.status(200).json({ success: true, message: 'Lampiran berhasil dihapus' });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  }
};