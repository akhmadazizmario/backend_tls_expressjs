'use strict';
const { BookingFuelLog, Booking, MobilTls, BookingSettlement, sequelize } = require('../../models');

module.exports = {
  async getAllByBooking(req, res) {
    try {
      const data = await BookingFuelLog.findAll({
        where: { booking_id: req.params.bookingId },
        order: [['createdAt', 'ASC']]
      });
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // POST /booking/:bookingId/fuel-logs
  async create(req, res) {
    const t = await sequelize.transaction();
    try {
      const booking = await Booking.findByPk(req.params.bookingId, { transaction: t });
      if (!booking) {
        await t.rollback();
        return res.status(404).json({ success: false, message: 'Booking tidak ditemukan' });
      }
      if (booking.status_booking !== 'In Transit') {
        await t.rollback();
        return res.status(409).json({ success: false, message: 'Catatan BBM hanya bisa ditambah saat status In Transit' });
      }

      const { kategori, jumlah_liter, total_biaya, km_saat_isi } = req.body;
      if (jumlah_liter === undefined || total_biaya === undefined) {
        await t.rollback();
        return res.status(400).json({ success: false, message: 'jumlah_liter dan total_biaya wajib diisi' });
      }

      // Create log pengisian BBM
      const fuelLog = await BookingFuelLog.create({
        booking_id: booking.id,
        jumlah_liter,
        total_biaya,
        km_saat_isi,
        kategori
      }, { transaction: t });

      // =========================================================================
      // TAMBAHKAN BBM KE TANGKI MOBIL SECARA REAL-TIME
      // =========================================================================
      if (booking.mobil_id) {
        const mobil = await MobilTls.findByPk(booking.mobil_id, { transaction: t });
        if (mobil) {
          let sisaTerbaru = Number(mobil.sisa_bbm_liter) + Number(jumlah_liter);
          const maxTangki = Number(mobil.kapasitas_tangki);

          // Batasi jika melebihi kapasitas fisik tangki
          if (sisaTerbaru > maxTangki) {
            sisaTerbaru = maxTangki;
          }

          await mobil.update({
            sisa_bbm_liter: parseFloat(sisaTerbaru.toFixed(2))
          }, { transaction: t });
        }
      }

      await t.commit();
      return res.status(201).json({ success: true, data: fuelLog });
    } catch (error) {
      await t.rollback();
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // PUT /fuel-logs/:id
  // Kalau jumlah_liter berubah, sisa BBM mobil disesuaikan pakai SELISIHnya
  // (bukan ditambah/dikurang mentah), supaya tetap akurat dibanding nilai lama.
  // Hanya boleh diedit selama booking masih In Transit & belum ada settlement,
  // supaya data yang sudah diaudit tidak bisa diam-diam berubah.
  async update(req, res) {
    const t = await sequelize.transaction();
    try {
      const fuelLog = await BookingFuelLog.findByPk(req.params.id, { transaction: t });
      if (!fuelLog) {
        await t.rollback();
        return res.status(404).json({ success: false, message: 'Catatan BBM tidak ditemukan' });
      }

      const booking = await Booking.findByPk(fuelLog.booking_id, { transaction: t });
      if (booking && booking.status_booking !== 'In Transit') {
        await t.rollback();
        return res.status(409).json({ success: false, message: 'Catatan BBM hanya bisa diubah selagi booking masih In Transit' });
      }
      const existingSettlement = booking
        ? await BookingSettlement.findOne({ where: { booking_id: booking.id }, transaction: t })
        : null;
      if (existingSettlement) {
        await t.rollback();
        return res.status(409).json({ success: false, message: 'Tidak bisa mengubah nota BBM, settlement booking ini sudah dibuat' });
      }

      const { jumlah_liter, total_biaya, km_saat_isi, kategori } = req.body;
      const literLama = Number(fuelLog.jumlah_liter);
      const literBaru = jumlah_liter !== undefined ? Number(jumlah_liter) : literLama;
      const selisihLiter = literBaru - literLama;

      await fuelLog.update({ jumlah_liter: literBaru, total_biaya, km_saat_isi, kategori }, { transaction: t });

      // Sesuaikan tangki mobil sebesar selisih liter (bisa nambah atau ngurang)
      if (booking?.mobil_id && selisihLiter !== 0) {
        const mobil = await MobilTls.findByPk(booking.mobil_id, { transaction: t });
        if (mobil) {
          const maxTangki = Number(mobil.kapasitas_tangki);
          let sisaBaru = Number(mobil.sisa_bbm_liter) + selisihLiter;
          if (sisaBaru > maxTangki) sisaBaru = maxTangki;
          if (sisaBaru < 0) sisaBaru = 0;
          await mobil.update({ sisa_bbm_liter: parseFloat(sisaBaru.toFixed(2)) }, { transaction: t });
        }
      }

      await t.commit();
      return res.status(200).json({ success: true, data: fuelLog });
    } catch (error) {
      await t.rollback();
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // DELETE /fuel-logs/:id
  // Liter yang sudah terlanjur masuk hitungan tangki mobil dikurangi balik
  // saat notanya dihapus, dan tidak boleh dihapus kalau settlement sudah ada.
  async remove(req, res) {
    const t = await sequelize.transaction();
    try {
      const fuelLog = await BookingFuelLog.findByPk(req.params.id, { transaction: t });
      if (!fuelLog) {
        await t.rollback();
        return res.status(404).json({ success: false, message: 'Catatan BBM tidak ditemukan' });
      }

      const booking = await Booking.findByPk(fuelLog.booking_id, { transaction: t });
      if (booking && booking.status_booking !== 'In Transit') {
        await t.rollback();
        return res.status(409).json({ success: false, message: 'Catatan BBM hanya bisa dihapus selagi booking masih In Transit' });
      }
      const existingSettlement = booking
        ? await BookingSettlement.findOne({ where: { booking_id: booking.id }, transaction: t })
        : null;
      if (existingSettlement) {
        await t.rollback();
        return res.status(409).json({ success: false, message: 'Tidak bisa menghapus nota BBM, settlement booking ini sudah dibuat' });
      }

      if (booking?.mobil_id) {
        const mobil = await MobilTls.findByPk(booking.mobil_id, { transaction: t });
        if (mobil) {
          let sisaBaru = Number(mobil.sisa_bbm_liter) - Number(fuelLog.jumlah_liter);
          if (sisaBaru < 0) sisaBaru = 0;
          await mobil.update({ sisa_bbm_liter: parseFloat(sisaBaru.toFixed(2)) }, { transaction: t });
        }
      }

      await fuelLog.destroy({ transaction: t });
      await t.commit();
      return res.status(200).json({ success: true, message: 'Catatan BBM berhasil dihapus' });
    } catch (error) {
      await t.rollback();
      return res.status(500).json({ success: false, message: error.message });
    }
  }
};