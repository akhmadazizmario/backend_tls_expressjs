'use strict';
const { BookingSettlement, BookingFuelLog, BookingStop, Booking, MobilTls, sequelize, User } = require('../../models');
const transporter = require("../../config/email");

// Fallback kalau mobil belum pernah punya nota BBM sama sekali (mobil baru).
// Sesuaikan dengan harga Pertalite/Pertamax riil biar estimasi awal tidak meleset.
const HARGA_BBM_DEFAULT = 10000;

// Toleransi deviasi efisiensi aktual vs rating sebelum dianggap "Perlu Ditinjau".
// 20 artinya kalau efisiensi aktual meleset > 20% dari rating (boros ATAU
// tidak masuk akal terlalu irit / indikasi nota tidak wajar), difllag.
const TOLERANSI_DEVIASI_PERSEN = 20;

function hitungStatusSelisih(selisih) {
  if (Number(selisih) === 0) return 'Pas';
  if (Number(selisih) < 0) return 'Kurang/Nombok'; // biaya realistis > kasbon
  return 'Lebih/Return'; // kasbon > biaya realistis
}

function hitungStatusAudit(deviasiPersen) {
  if (deviasiPersen === null || deviasiPersen === undefined) return 'Belum Ada Data';
  return Math.abs(deviasiPersen) > TOLERANSI_DEVIASI_PERSEN ? 'Perlu Ditinjau' : 'Wajar';
}

// Harga rata-rata BBM/liter dari histori nota mobil ini (SEMUA booking mobil
// tsb, bukan cuma booking sekarang), fallback ke default kalau belum ada histori.
async function getHargaRata2BbmPerLiter(mobil_id, transaction) {
  if (!mobil_id) return HARGA_BBM_DEFAULT;

  const bookingIds = (await Booking.findAll({
    where: { mobil_id },
    attributes: ['id'],
    transaction
  })).map(b => b.id);

  if (!bookingIds.length) return HARGA_BBM_DEFAULT;

  const totalLiter = Number(
    await BookingFuelLog.sum('jumlah_liter', { where: { booking_id: bookingIds }, transaction }) || 0
  );
  const totalBiaya = Number(
    await BookingFuelLog.sum('total_biaya', { where: { booking_id: bookingIds }, transaction }) || 0
  );

  if (totalLiter > 0) return parseFloat((totalBiaya / totalLiter).toFixed(2));
  return HARGA_BBM_DEFAULT;
}

module.exports = {
  // GET /booking/:bookingId/settlement
  async getByBooking(req, res) {
    try {
      const settlement = await BookingSettlement.findOne({ where: { booking_id: req.params.bookingId } });
      if (!settlement) return res.status(404).json({ success: false, message: 'Settlement belum dibuat' });
      return res.status(200).json({ success: true, data: settlement });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // POST /booking/:bookingId/settlement/generate
  // Total biaya realistis = biaya BBM (real kalau isi sendiri, estimasi kalau
  // tidak isi) + pengeluaran stop-stop lain (tol/parkir/makan dkk).
  // Sekalian menghitung efisiensi aktual mobil utk audit (kalau ada nota BBM).
  // POST /booking/:bookingId/settlement/generate
async generate(req, res) {
  const t = await sequelize.transaction();
  try {
    const booking = await Booking.findByPk(req.params.bookingId, { transaction: t });
    if (!booking) {
      await t.rollback();
      return res.status(404).json({ success: false, message: 'Booking tidak ditemukan' });
    }
    if (booking.status_booking !== 'Completed') {
      await t.rollback();
      return res.status(409).json({ success: false, message: 'Settlement hanya bisa dibuat setelah booking Completed' });
    }

    const existing = await BookingSettlement.findOne({ where: { booking_id: booking.id }, transaction: t });
    if (existing) {
      await t.rollback();
      return res.status(409).json({ success: false, message: 'Settlement untuk booking ini sudah ada' });
    }

    // ---- 1. KM & BBM AWAL VS AKHIR (SNAPSHOT DEPARTURE & RETURN) ----
    const kmKeluar = Number(booking.km_keluar_manual || 0);
    const kmMasuk = Number(booking.km_masuk_manual || 0);
    const totalKm = Math.max(0, kmMasuk - kmKeluar);

    const sisaBbmAwal = Number(booking.sisa_bbm_awal || 0);   // Dari pos keluar
    const sisaBbmAkhir = Number(booking.sisa_bbm_akhir || 0); // Dari pos masuk

    let efisiensiRating = 10; // Default ratio 1:10
    if (booking.mobil_id) {
      const mobil = await MobilTls.findByPk(booking.mobil_id, { transaction: t });
      if (mobil && Number(mobil.rasio_bbm_kml) > 0) efisiensiRating = Number(mobil.rasio_bbm_kml);
    }

    // ---- 2. LITER TERPAKAI BERDASARKAN JARAK (ESTIMASI KONSUMSI) ----
    const estimasiLiterTerpakai = Number(booking.estimasi_bbm_terpakai || 0);

    // ---- 3. NOTA BBM YANG DIBELI DRIVER ----
    const totalLiterDibeli = Number(
      await BookingFuelLog.sum('jumlah_liter', { where: { booking_id: booking.id }, transaction: t }) || 0
    );
    const totalBiayaAktual = Number(
      await BookingFuelLog.sum('total_biaya', { where: { booking_id: booking.id }, transaction: t }) || 0
    );

    // ---- 4. DETEKSI ANOMALI & KECURANGAN BBM ----
    // Ex: Driver baru jalan <= 15 KM tapi klaim isi BBM > 10 Liter (Anomali Fulltank Jarak Pendek)
    let isAnomaliIsiBbm = false;
    let catatanAnomali = [];

    if (totalKm <= 15 && totalLiterDibeli > 10) {
      isAnomaliIsiBbm = true;
      catatanAnomali.push(`Pengisian ${totalLiterDibeli}L pada jarak sangat pendek (${totalKm} km).`);
    }

    // Ex: Neraca BBM tidak klop (Jumlah liter dibeli tidak sebanding dengan sisa tanki akhir)
    const teoretisSisaAkhir = sisaBbmAwal + totalLiterDibeli - estimasiLiterTerpakai;
    if (totalLiterDibeli > 0 && Math.abs(sisaBbmAkhir - teoretisSisaAkhir) > 5) {
      isAnomaliIsiBbm = true;
      catatanAnomali.push(`Indikasi ketidaksesuaian sisa BBM akhir dengan nota pengisian.`);
    }

    // ---- 5. STATUS AUDIT BBM ----
    let efisiensiAktual = null;
    let deviasiPersen = null;
    if (totalLiterDibeli > 0 && totalKm > 0) {
      efisiensiAktual = parseFloat((totalKm / totalLiterDibeli).toFixed(2));
      deviasiPersen = parseFloat((((efisiensiAktual - efisiensiRating) / efisiensiRating) * 100).toFixed(2));
    }

    let statusAuditBbm = hitungStatusAudit(deviasiPersen);
    if (isAnomaliIsiBbm) {
      statusAuditBbm = 'Perlu Ditinjau'; // Paksa status audit jadi warning
    }

    // ---- 6. KALKULASI FINANSIAL ----
    const hargaRata2 = await getHargaRata2BbmPerLiter(booking.mobil_id, t);
    const estimasiBiayaTersirat = parseFloat((estimasiLiterTerpakai * hargaRata2).toFixed(2));

    const biayaBbmUntukTotal = totalLiterDibeli > 0 ? totalBiayaAktual : estimasiBiayaTersirat;
    const totalBiayaStops = await BookingStop.sum('pengeluaran', { where: { booking_id: booking.id }, transaction: t }) || 0;
    const totalBiaya = Number(biayaBbmUntukTotal) + Number(totalBiayaStops);

    const nominalKasbon = Number(booking.nominal_kasbon) || 0;
    const selisih = nominalKasbon - totalBiaya;

    const settlement = await BookingSettlement.create({
      booking_id: booking.id,
      total_biaya_realistis: parseFloat(totalBiaya.toFixed(2)),
      nominal_kasbon_awal: nominalKasbon,
      selisih: parseFloat(selisih.toFixed(2)),
      status_selisih: hitungStatusSelisih(selisih),
      status_penyelesaian: 'Pending',

      total_km_tempuh: totalKm,
      estimasi_liter_terpakai: estimasiLiterTerpakai,
      efisiensi_rating_kml: efisiensiRating,
      total_liter_dibeli: parseFloat(totalLiterDibeli.toFixed(2)),
      total_biaya_bbm_aktual: parseFloat(totalBiayaAktual.toFixed(2)),
      harga_rata2_bbm_per_liter: hargaRata2,
      estimasi_biaya_bbm_tersirat: estimasiBiayaTersirat,
      efisiensi_aktual_kml: efisiensiAktual,
      deviasi_efisiensi_persen: deviasiPersen,
      status_audit_bbm: statusAuditBbm,
      catatan_anomali: catatanAnomali.join(' ') || null
    }, { transaction: t });

    await t.commit();

    // Cari email driver untuk dikirimkan laporan
      let driverEmail = '';
      if (booking.driver_id) {
        const { User } = require('../../models'); // Pastikan User di-import
        const driver = await User.findByPk(booking.driver_id);
        if (driver && driver.email) driverEmail = driver.email;
      }

      const emailTujuan = ['Ga@tlsi.co.id', 'finance@tlsi.co.id', 'manager@tlsi.co.id'];
      if (driverEmail) emailTujuan.push(driverEmail);

      const subject = `Laporan Settlement BBM & Kasbon: ${booking.kode_booking}`;
      const html = `
        <h3>Laporan Settlement Perjalanan Selesai Dibuat</h3>
        <p>Kode Booking: <strong>${booking.kode_booking}</strong></p>
        <p>Total Biaya Realistis: <strong>Rp ${totalBiaya}</strong></p>
        <p>Kasbon Awal: <strong>Rp ${nominalKasbon}</strong></p>
        <p>Status Selisih: <strong>${hitungStatusSelisih(selisih)} (Rp ${Math.abs(selisih)})</strong></p>
        <p>Mohon Finance segera memeriksa dan meninjau hasil audit sistem.</p>
      `;
      kirimEmailOtomatis(emailTujuan.join(', '), subject, html);
      // ------------------------------------


    return res.status(201).json({ success: true, data: settlement });
  } catch (error) {
    await t.rollback();
    return res.status(500).json({ success: false, message: error.message });
  }
},

  // PATCH /settlement/:id/selesaikan
  // body: { catatan }
  async selesaikan(req, res) {
    try {
      const settlement = await BookingSettlement.findByPk(req.params.id);
      if (!settlement) return res.status(404).json({ success: false, message: 'Settlement tidak ditemukan' });

      const { catatan } = req.body;
      await settlement.update({ status_penyelesaian: 'Completed', catatan });

      return res.status(200).json({ success: true, data: settlement });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  }
};