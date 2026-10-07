'use strict';
const { BookingFuelLog, Booking, MobilTls, BookingSettlement, sequelize } = require('../../models');

// =========================================================================
// FUNGSI HELPER: SINKRONISASI TANGKI
// Merekam ulang isi tangki mobil dari awal berangkat hingga SPBU terakhir.
// =========================================================================
async function sinkronisasiTangkiMobil(booking, mobil_id, transaction) {
  if (!booking || !mobil_id) return;
  
  const mobil = await MobilTls.findByPk(mobil_id, { transaction });
  if (!mobil) return;

  const rasioKml = Number(mobil.rasio_bbm_kml) > 0 ? Number(mobil.rasio_bbm_kml) : 10;
  const maxTangki = Number(mobil.kapasitas_tangki);

  let currentKm = Number(booking.km_keluar_manual || 0);
  let currentTangki = Number(booking.sisa_bbm_awal || 0); 

  const logs = await BookingFuelLog.findAll({
    where: { booking_id: booking.id },
    order: [['createdAt', 'ASC']], // Diurutkan berdasarkan waktu pembuatan riil
    transaction
  });

  for (const log of logs) {
    let jarak = Number(log.km_saat_isi) - currentKm;
    if (jarak < 0) jarak = 0;

    const bensinTerbakar = jarak / rasioKml;

    currentTangki -= bensinTerbakar;
    if (currentTangki < 0) currentTangki = 0;

    currentTangki += Number(log.jumlah_liter);
    if (currentTangki > maxTangki) currentTangki = maxTangki;

    currentKm = Number(log.km_saat_isi);
  }

  await mobil.update({ sisa_bbm_liter: parseFloat(currentTangki.toFixed(2)) }, { transaction });
}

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
      if (jumlah_liter === undefined || total_biaya === undefined || km_saat_isi === undefined) {
        await t.rollback();
        return res.status(400).json({ success: false, message: 'jumlah_liter, total_biaya, dan km_saat_isi wajib diisi' });
      }

      const kmSaatIsi = Number(km_saat_isi);
      const kmBerangkat = Number(booking.km_keluar_manual || 0);

      // VALIDASI KETAT: Cari pengisian bensin TERAKHIR (berdasarkan urutan waktu input)
      const lastFuelLog = await BookingFuelLog.findOne({
        where: { booking_id: booking.id },
        order: [['createdAt', 'DESC']], 
        transaction: t
      });

      const kmPatokanSebelumnya = lastFuelLog 
        ? Number(lastFuelLog.km_saat_isi) 
        : kmBerangkat;

      if (kmSaatIsi < kmPatokanSebelumnya) {
        await t.rollback();
        const infoPatokan = lastFuelLog ? 'pengisian BBM terakhir' : 'keberangkatan';
        return res.status(400).json({ 
          success: false, 
          message: `Odometer salah! Angka KM tidak boleh kurang dari ${kmPatokanSebelumnya} (${infoPatokan}).` 
        });
      }

      const fuelLog = await BookingFuelLog.create({
        booking_id: booking.id,
        jumlah_liter,
        total_biaya,
        km_saat_isi: kmSaatIsi,
        kategori
      }, { transaction: t });

      await sinkronisasiTangkiMobil(booking, booking.mobil_id, t);

      await t.commit();
      return res.status(201).json({ success: true, data: fuelLog });
    } catch (error) {
      await t.rollback();
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // PUT /fuel-logs/:id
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
      const kmBaru = km_saat_isi !== undefined ? Number(km_saat_isi) : Number(fuelLog.km_saat_isi);

      // VALIDASI KETAT UPDATE: Pastikan KM baru tidak menabrak KM sebelum atau sesudahnya
      const allLogs = await BookingFuelLog.findAll({
        where: { booking_id: booking.id },
        order: [['createdAt', 'ASC']],
        transaction: t
      });

      const currentIndex = allLogs.findIndex(log => log.id === fuelLog.id);
      const prevLog = currentIndex > 0 ? allLogs[currentIndex - 1] : null;
      const nextLog = currentIndex < allLogs.length - 1 ? allLogs[currentIndex + 1] : null;

      const minKmAllowed = prevLog ? Number(prevLog.km_saat_isi) : Number(booking.km_keluar_manual || 0);
      const maxKmAllowed = nextLog ? Number(nextLog.km_saat_isi) : null;

      if (kmBaru < minKmAllowed) {
        await t.rollback();
        return res.status(400).json({ success: false, message: `KM tidak valid! Harus lebih besar dari ${minKmAllowed}.` });
      }
      if (maxKmAllowed !== null && kmBaru > maxKmAllowed) {
        await t.rollback();
        return res.status(400).json({ success: false, message: `KM tidak valid! Harus lebih kecil dari BBM berikutnya (${maxKmAllowed}).` });
      }

      const literBaru = jumlah_liter !== undefined ? Number(jumlah_liter) : Number(fuelLog.jumlah_liter);

      await fuelLog.update({ 
        jumlah_liter: literBaru, 
        total_biaya, 
        km_saat_isi: kmBaru, 
        kategori 
      }, { transaction: t });

      if (booking) await sinkronisasiTangkiMobil(booking, booking.mobil_id, t);

      await t.commit();
      return res.status(200).json({ success: true, data: fuelLog });
    } catch (error) {
      await t.rollback();
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // DELETE /fuel-logs/:id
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
        return res.status(409).json({ success: false, message: 'Tidak bisa menghapus nota BBM, settlement sudah dibuat' });
      }

      await fuelLog.destroy({ transaction: t });
      if (booking) await sinkronisasiTangkiMobil(booking, booking.mobil_id, t);

      await t.commit();
      return res.status(200).json({ success: true, message: 'Catatan BBM berhasil dihapus' });
    } catch (error) {
      await t.rollback();
      return res.status(500).json({ success: false, message: error.message });
    }
  }
};