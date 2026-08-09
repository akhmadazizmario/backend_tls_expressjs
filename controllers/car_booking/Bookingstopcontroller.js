'use strict';
const { BookingStop, Booking } = require('../../models');
const { sendPushToUser } = require('../../utils/firebaseNotif');

module.exports = {
  // GET /booking/:bookingId/stops
  async getAllByBooking(req, res) {
    try {
      const data = await BookingStop.findAll({
        where: { booking_id: req.params.bookingId },
        order: [['urutan', 'ASC']]
      });
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // POST /booking/:bookingId/stops
  async create(req, res) {
    try {
      const booking = await Booking.findByPk(req.params.bookingId);
      if (!booking) return res.status(404).json({ success: false, message: 'Booking tidak ditemukan' });
      if (booking.status_booking !== 'In Transit') {
        return res.status(409).json({ success: false, message: 'Perhentian hanya bisa dicatat saat status In Transit' });
      }

      const { urutan, nama_lokasi, alasan_mampir, waktu_tiba, km_saat_mampir_manual, km_saat_mampir_gps, pengeluaran } = req.body;
      if (!urutan || !nama_lokasi) {
        return res.status(400).json({ success: false, message: 'urutan dan nama_lokasi wajib diisi' });
      }

      const stop = await BookingStop.create({
        booking_id: booking.id,
        urutan,
        nama_lokasi,
        alasan_mampir,
        waktu_tiba: waktu_tiba || new Date(),
        pengeluaran,
        km_saat_mampir_manual,
        km_saat_mampir_gps
      });

      // 🔔 Notif konfirmasi ke driver: perhentian berhasil dicatat (jadi ada jejak/riwayat
      // notifikasi di HP driver untuk tiap titik singgah sepanjang perjalanan)
      if (booking.driver_id) {
        sendPushToUser(
          booking.driver_id,
          'Perhentian Dicatat',
          `Mampir di "${nama_lokasi}" (${alasan_mampir || '-'}) berhasil dicatat untuk perjalanan ${booking.kode_booking}.`,
          { type: 'trip_stop', booking_id: String(booking.id), kode_booking: booking.kode_booking, stop_id: String(stop.id) }
        );
      }

      return res.status(201).json({ success: true, data: stop });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // PUT /stops/:id
  async update(req, res) {
    try {
      const stop = await BookingStop.findByPk(req.params.id);
      if (!stop) return res.status(404).json({ success: false, message: 'Data perhentian tidak ditemukan' });

      const { urutan, nama_lokasi, alasan_mampir, waktu_tiba, km_saat_mampir_manual, km_saat_mampir_gps, pengeluaran } = req.body;
      await stop.update({ urutan, nama_lokasi, alasan_mampir, waktu_tiba, km_saat_mampir_manual, km_saat_mampir_gps, pengeluaran });

      return res.status(200).json({ success: true, data: stop });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // DELETE /stops/:id
  async remove(req, res) {
    try {
      const stop = await BookingStop.findByPk(req.params.id);
      if (!stop) return res.status(404).json({ success: false, message: 'Data perhentian tidak ditemukan' });

      await stop.destroy();
      return res.status(200).json({ success: true, message: 'Perhentian berhasil dihapus' });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  }
};