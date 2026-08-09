'use strict';
const { MobilTls, Booking, ServisKendaraan } = require('../../models');

module.exports = {
  // GET /mobil
  async getAll(req, res) {
    try {
      const { status } = req.query;
      const where = {};
      if (status) where.status = status;

      const data = await MobilTls.findAll({ where, order: [['nama_mobil', 'ASC']] });
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // GET /mobil/:id
  async getById(req, res) {
    try {
      const mobil = await MobilTls.findByPk(req.params.id, {
        include: [
          { model: ServisKendaraan, as: 'servis_history', separate: true, order: [['tgl_servis', 'DESC']] }
        ]
      });
      if (!mobil) return res.status(404).json({ success: false, message: 'Mobil tidak ditemukan' });
      return res.status(200).json({ success: true, data: mobil });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // POST /mobil
async create(req, res) {
  try {
    const { 
      nama_mobil, 
      jenis, 
      plat_nomor, 
      status, 
      cc_mesin, 
      kapasitas_tangki, 
      rasio_bbm_kml, 
      sisa_bbm_liter 
    } = req.body;

    let { kode_mobil } = req.body;

    // Validasi input wajib
    if (!nama_mobil || !jenis || !plat_nomor) {
      return res.status(400).json({ 
        success: false, 
        message: 'nama_mobil, jenis, dan plat_nomor wajib diisi' 
      });
    }

    // =========================================================================
    // GENERATE KODE MOBIL OTOMATIS JIKA KOSONG (Format: MBL-001, MBL-002, dst)
    // =========================================================================
    if (!kode_mobil) {
      const count = await MobilTls.count();
      const nextNumber = count + 1;
      kode_mobil = `MBL-${String(nextNumber).padStart(3, '0')}`;
    }

    const mobil = await MobilTls.create({ 
      kode_mobil, 
      nama_mobil, 
      jenis, 
      plat_nomor, 
      status: status || 'Tersedia',
      cc_mesin: cc_mesin || null,
      kapasitas_tangki: kapasitas_tangki !== undefined ? kapasitas_tangki : 45.00,
      rasio_bbm_kml: rasio_bbm_kml !== undefined ? rasio_bbm_kml : 10.00,
      sisa_bbm_liter: sisa_bbm_liter !== undefined ? sisa_bbm_liter : (kapasitas_tangki || 45.00)
    });

    return res.status(201).json({ success: true, data: mobil });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({ success: false, message: 'Kode mobil atau plat nomor sudah terdaftar' });
    }
    return res.status(500).json({ success: false, message: error.message });
  }
},

  // PUT /mobil/:id
  async update(req, res) {
    try {
      const mobil = await MobilTls.findByPk(req.params.id);
      if (!mobil) return res.status(404).json({ success: false, message: 'Mobil tidak ditemukan' });

      const { 
        kode_mobil, 
        nama_mobil, 
        jenis, 
        plat_nomor, 
        status, 
        cc_mesin, 
        kapasitas_tangki, 
        rasio_bbm_kml, 
        sisa_bbm_liter 
      } = req.body;

      await mobil.update({ 
        kode_mobil, 
        nama_mobil, 
        jenis, 
        plat_nomor, 
        status,
        cc_mesin,
        kapasitas_tangki,
        rasio_bbm_kml,
        sisa_bbm_liter
      });

      return res.status(200).json({ success: true, data: mobil });
    } catch (error) {
      if (error.name === 'SequelizeUniqueConstraintError') {
        return res.status(409).json({ success: false, message: 'Kode mobil atau plat nomor sudah terdaftar' });
      }
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // PATCH /mobil/:id/status
  async updateStatus(req, res) {
    try {
      const { status } = req.body;
      const validStatus = ['Tersedia', 'Dibooking', 'Dalam Perjalanan', 'Servis'];
      if (!validStatus.includes(status)) {
        return res.status(400).json({ success: false, message: `status harus salah satu dari: ${validStatus.join(', ')}` });
      }

      const mobil = await MobilTls.findByPk(req.params.id);
      if (!mobil) return res.status(404).json({ success: false, message: 'Mobil tidak ditemukan' });

      await mobil.update({ status });
      return res.status(200).json({ success: true, data: mobil });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // DELETE /mobil/:id
  async remove(req, res) {
    try {
      const mobil = await MobilTls.findByPk(req.params.id);
      if (!mobil) return res.status(404).json({ success: false, message: 'Mobil tidak ditemukan' });

      const activeBooking = await Booking.findOne({
        where: { mobil_id: mobil.id, status_booking: ['Ready', 'In Transit'] }
      });
      if (activeBooking) {
        return res.status(409).json({ success: false, message: 'Mobil masih memiliki booking aktif, tidak bisa dihapus' });
      }

      await mobil.destroy();
      return res.status(200).json({ success: true, message: 'Mobil berhasil dihapus' });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  }
};