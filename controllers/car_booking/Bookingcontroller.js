'use strict';

const { Op } = require('sequelize');
const {
  Booking,
  MobilTls,
  DaftarTempatTujuan,
  BookingStop,
  BookingAttachment,
  BookingFuelLog,
  BookingSettlement,
  User,
  sequelize
} = require('../../models');
const { sendPushToUser } = require('../../utils/firebaseNotif');
const transporter = require("../../config/email");

const FULL_INCLUDE = [
  { model: MobilTls, as: 'mobil' },
  { model: DaftarTempatTujuan, as: 'master_tujuan' },
  { model: BookingStop, as: 'stops', separate: true, order: [['urutan', 'ASC']] },
  { model: BookingAttachment, as: 'attachments', separate: true },
  { model: BookingFuelLog, as: 'fuel_logs', separate: true },
  { model: BookingSettlement, as: 'settlement' },
  { model: User, as: 'pemohon', attributes: ['id', 'name', 'nopegawai', 'dept']},
  { model: User, as: 'driver', attributes: ['id', 'name']}
];

function generateKodeBooking() {
  const now = new Date();
  const ymd = now.toISOString().slice(0, 10).replace(/-/g, '');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `TLSI-${ymd}-${rand}`;
}

// Fungsi helper agar kode tidak berantakan
async function kirimEmailOtomatis(to, subject, htmlContent) {
  try {
    await transporter.sendMail({
      from: '"Sistem Booking TLSI" <no-reply@tlsi.co.id>',
      to: to,
      subject: subject,
      html: htmlContent
    });
    console.log(`Email sukses terkirim ke: ${to}`);
  } catch (err) {
    console.error(`Gagal mengirim email ke ${to}:`, err.message);
  }
}

async function checkScheduleConflict(startDateTimeStr, endDateTimeStr, excludeBookingId = null) {
  const startDate = new Date(startDateTimeStr);
  const endDate = new Date(endDateTimeStr);
  const endDateWithBuffer = new Date(endDate.getTime() + 3 * 60 * 60 * 1000);
  
  const startStr = startDate.toISOString().slice(0, 19).replace('T', ' ');
  const endWithBufferStr = endDateWithBuffer.toISOString().slice(0, 19).replace('T', ' ');

  const where = {
    status_booking: {
      [Op.notIn]: ['Cancelled', 'Rejected', 'Draft']
    },
    [Op.and]: [
      sequelize.literal(`CONCAT(tgl_berangkat, ' ', jam_berangkat) < '${endWithBufferStr}'`),
      sequelize.literal(`DATE_ADD(CONCAT(IFNULL(tgl_kembali, tgl_berangkat), ' ', IFNULL(jam_kembali, '23:59:59')), INTERVAL 3 HOUR) > '${startStr}'`)
    ]
  };

  if (excludeBookingId) {
    where.id = { [Op.ne]: excludeBookingId };
  }

  const conflictingBooking = await Booking.findOne({
    where,
    attributes: ['id', 'kode_booking', 'jenis_perjalanan', 'tgl_berangkat', 'jam_berangkat', 'tgl_kembali', 'jam_kembali']
  });

  return conflictingBooking;
}

async function getLastCompletedKm(mobil_id, excludeBookingId = null, transaction = null) {
  if (!mobil_id) return null;

  const where = {
    mobil_id,
    status_booking: 'Completed',
    km_masuk_manual: { [Op.ne]: null }
  };
  
  if (excludeBookingId) where.id = { [Op.ne]: excludeBookingId };

  const last = await Booking.findOne({
    where,
    order: [
      ['waktu_masuk', 'DESC'],
      ['updatedAt', 'DESC']
    ],
    attributes: ['id', 'kode_booking', 'km_masuk_manual', 'waktu_masuk', 'mobil_id'],
    transaction
  });
  
  return last;
}

async function checkMobilAvailability(mobil_id, startDateTime, endDateTime, excludeBookingId = null, transaction = null) {
  const where = {
    mobil_id,
    status_booking: {
      [Op.notIn]: ['Cancelled', 'Completed', 'Draft']
    },
    [Op.and]: [
      sequelize.literal(`CONCAT(tgl_berangkat, ' ', jam_berangkat) < '${endDateTime}'`),
      sequelize.literal(`CONCAT(IFNULL(tgl_kembali, tgl_berangkat), ' ', IFNULL(jam_kembali, '23:59:59')) > '${startDateTime}'`)
    ]
  };

  if (excludeBookingId) {
    where.id = { [Op.ne]: excludeBookingId };
  }

  const existingBooking = await Booking.findOne({ where, transaction });
  return !existingBooking;
}

module.exports = {
  async getAll(req, res) {
    try {
      const { status, user_id, mobil_id, driver_id, tgl_dari, tgl_sampai, with_finance } = req.query;
      const where = {};
      if (status) where.status_booking = status;
      if (user_id) where.user_id = user_id;
      if (mobil_id) where.mobil_id = mobil_id; 
      if (driver_id) where.driver_id = driver_id;
      if (tgl_dari && tgl_sampai) where.tgl_berangkat = { [Op.between]: [tgl_dari, tgl_sampai] };

      const include = [
        { model: MobilTls, as: 'mobil', attributes: ['id', 'nama_mobil', 'plat_nomor'] },
        { model: DaftarTempatTujuan, as: 'master_tujuan', attributes: ['id', 'nama_lokasi'] },
        { model: User, as: 'pemohon', attributes: ['id', 'name', 'nopegawai', 'dept'] },
        { model: User, as: 'driver', attributes: ['id', 'name'] }
      ];

      if (with_finance === '1' || with_finance === 'true') {
        include.push(
          { model: BookingStop, as: 'stops', separate: true, order: [['urutan', 'ASC']] },
          { model: BookingFuelLog, as: 'fuel_logs', separate: true },
          { model: BookingSettlement, as: 'settlement' }
        );
      }

      const data = await Booking.findAll({
        where,
        include,
        order: [['createdAt', 'DESC']]
      });
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async getById(req, res) {
    try {
      const booking = await Booking.findByPk(req.params.id, { include: FULL_INCLUDE });
      if (!booking) return res.status(404).json({ success: false, message: 'Booking tidak ditemukan' });
      return res.status(200).json({ success: true, data: booking });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async create(req, res) {
    try {
      const {
        user_id, jenis_perjalanan, dari_lokasi, tujuan_id, lokasi_tujuan_custom,
        tgl_berangkat, jam_berangkat, tgl_kembali, jam_kembali,
        jumlah_org, daftar_penumpang, remark, maps, kategori_biaya, nominal_kasbon
      } = req.body;

      const startStr = `${tgl_berangkat} ${jam_berangkat}:00`;
      let endStr = '';

      if (jenis_perjalanan === 'Sekali Jalan') {
        const endTgl = tgl_kembali || tgl_berangkat;
        const endJam = jam_kembali || '23:59:59';
        endStr = `${endTgl} ${endJam}`;
      } else {
        if (!tgl_kembali || !jam_kembali) {
          return res.status(400).json({
            success: false,
            message: 'Tanggal dan Jam kembali wajib diisi untuk jenis perjalanan PP dan Terjadwal'
          });
        }
        endStr = `${tgl_kembali} ${jam_kembali}:00`;
      }

      const conflict = await checkScheduleConflict(startStr, endStr);
      if (conflict) {
        return res.status(409).json({
          success: false,
          message: `Jadwal bentrok! Tanggal & jam yang Anda pilih beririsan dengan Booking (${conflict.kode_booking}) pada ${conflict.tgl_berangkat} ${conflict.jam_berangkat}. Driver memerlukan jeda istirahat minimal 3 jam antar perjalanan.`
        });
      }

      const booking = await Booking.create({
        kode_booking: generateKodeBooking(),
        user_id, jenis_perjalanan, dari_lokasi, tujuan_id, lokasi_tujuan_custom,
        tgl_berangkat, jam_berangkat, tgl_kembali, jam_kembali, maps,
        jumlah_org, daftar_penumpang, remark, kategori_biaya, nominal_kasbon,
        status_booking: 'Waiting GA'
      });

      const pemesan = await User.findByPk(user_id);
      if (pemesan && pemesan.email) {
        const emailTujuan = [pemesan.email, 'Ga@tlsi.co.id', 'finance@tlsi.co.id'];
        const subject = `Booking Baru: ${booking.kode_booking} Menunggu Approval`;
        const html = `
          <h3>Halo, ada permintaan perjalanan baru!</h3>
          <p>Pemohon: <strong>${pemesan.name}</strong></p>
          <p>Kode Booking: <strong>${booking.kode_booking}</strong></p>
          <p>Tgl Berangkat: ${tgl_berangkat} ${jam_berangkat}</p>
          <p>Mohon tim GA dan Finance untuk segera memproses tiket ini di sistem.</p>
        `;
        // Kirim asinkron tanpa await agar response API tidak lemot
        kirimEmailOtomatis(emailTujuan.join(', '), subject, html);
      }
      // ------------------------------------

      return res.status(201).json({ success: true, data: booking });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async update(req, res) {
    try {
      const booking = await Booking.findByPk(req.params.id);
      if (!booking) return res.status(404).json({ success: false, message: 'Booking tidak ditemukan' });

      if (!['Draft', 'Waiting GA'].includes(booking.status_booking)) {
        return res.status(409).json({ success: false, message: 'Booking sudah diproses, tidak bisa diedit' });
      }

      const {
        jenis_perjalanan, dari_lokasi, tujuan_id, lokasi_tujuan_custom,
        tgl_berangkat, jam_berangkat, tgl_kembali, jam_kembali, maps,
        jumlah_org, daftar_penumpang, remark, kategori_biaya, nominal_kasbon
      } = req.body;

      await booking.update({
        jenis_perjalanan, dari_lokasi, tujuan_id, lokasi_tujuan_custom,
        tgl_berangkat, jam_berangkat, tgl_kembali, jam_kembali, maps,
        jumlah_org, daftar_penumpang, remark, kategori_biaya, nominal_kasbon
      });

      return res.status(200).json({ success: true, data: booking });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async cancel(req, res) {
    try {
      const booking = await Booking.findByPk(req.params.id);
      if (!booking) return res.status(404).json({ success: false, message: 'Booking tidak ditemukan' });

      if (['In Transit', 'Completed', 'Cancelled'].includes(booking.status_booking)) {
        return res.status(409).json({ 
          success: false, 
          message: `Booking berstatus ${booking.status_booking} tidak dapat dibatalkan.` 
        });
      }

      await booking.update({ status_booking: 'Cancelled' });

      if (booking.mobil_id) {
        await MobilTls.update(
          { status: 'Tersedia' }, 
          { where: { id: booking.mobil_id } }
        );
      }

      return res.status(200).json({ success: true, message: 'Booking berhasil dibatalkan', data: booking });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // PATCH /booking/:id/ga-approval
  async gaApproval(req, res) {
    const t = await sequelize.transaction();
    try {
      const booking = await Booking.findByPk(req.params.id, { transaction: t });
      if (!booking) {
        await t.rollback();
        return res.status(404).json({ success: false, message: 'Booking tidak ditemukan' });
      }
      if (booking.status_booking !== 'Waiting GA') {
        await t.rollback();
        return res.status(409).json({ success: false, message: 'Booking tidak dalam status Waiting GA' });
      }

      // Menerima parameter next_step ('finance', 'manager', atau 'ready')
      const { ga_approver_id, keputusan, mobil_id, driver_id, next_step } = req.body;
      if (!['Approved', 'Rejected'].includes(keputusan)) {
        await t.rollback();
        return res.status(400).json({ success: false, message: "keputusan harus 'Approved' atau 'Rejected'" });
      }

      if (keputusan === 'Rejected') {
        await booking.update(
          { ga_approver_id, ga_approval_status: 'Rejected', status_booking: 'Cancelled' },
          { transaction: t }
        );
        await t.commit();
        return res.status(200).json({ success: true, data: booking });
      }

      const today = new Date().toISOString().slice(0, 10);
      const bookingDate = booking.tgl_berangkat;

      if (bookingDate > today) {
        await t.rollback();
        return res.status(422).json({
          success: false,
          message: `Booking ini terjadwal untuk tanggal ${bookingDate}. GA baru dapat menyetujui dan menentukan mobil/driver saat tanggal keberangkatan telah tiba.`
        });
      }

      if (!mobil_id || !driver_id) {
        await t.rollback();
        return res.status(400).json({ success: false, message: 'mobil_id dan driver_id wajib diisi saat approve' });
      }

      const mobil = await MobilTls.findByPk(mobil_id, { transaction: t });
      if (!mobil || mobil.status !== 'Tersedia') {
        await t.rollback();
        return res.status(409).json({ success: false, message: 'Mobil tidak tersedia atau sedang perbaikan/dibooking' });
      }

      const startDateTime = `${booking.tgl_berangkat} ${booking.jam_berangkat}`;
      const endTgl = booking.tgl_kembali || booking.tgl_berangkat;
      const endJam = booking.jam_kembali || '23:59:59';
      const endDateTime = `${endTgl} ${endJam}`;

      const isAvailable = await checkMobilAvailability(mobil_id, startDateTime, endDateTime, booking.id, t);
      if (!isAvailable) {
        await t.rollback();
        return res.status(409).json({
          success: false,
          message: 'Mobil sudah dibooking oleh pemohon lain pada jam tersebut'
        });
      }

      // MODIFIKASI STATUS SELANJUTNYA BERDASARKAN ALUR YANG DILIHAT DI FE
      let nextStatus = 'Waiting Finance'; // Default alur ke Finance
      if (next_step === 'manager') {
        nextStatus = 'Waiting Manager';
      } else if (next_step === 'ready') {
        nextStatus = 'Ready';
      }

      await booking.update(
        { ga_approver_id, ga_approval_status: 'Approved', mobil_id, driver_id, status_booking: nextStatus },
        { transaction: t }
      );

      await mobil.update({ status: 'Dibooking' }, { transaction: t });

      await t.commit();

      // ---- TAMBAHAN OTOMATISASI EMAIL ----
      const driver = await User.findByPk(driver_id);
      if (driver && driver.email) {
        const subject = `Tugas Perjalanan Baru: ${booking.kode_booking}`;
        const html = `
          <h3>Halo ${driver.name},</h3>
          <p>Anda telah ditugaskan oleh GA untuk perjalanan <strong>${booking.kode_booking}</strong>.</p>
          <p>Tgl Berangkat: ${booking.tgl_berangkat} ${booking.jam_berangkat}</p>
          <p>Silakan buka aplikasi untuk melihat rincian lokasi dan penumpang.</p>
        `;
        kirimEmailOtomatis(driver.email, subject, html);
      }
      // ------------------------------------

      sendPushToUser(
        driver_id,
        'Perjalanan Baru Ditugaskan',
        `Anda ditugaskan untuk perjalanan ${booking.kode_booking} pada ${booking.tgl_berangkat} ${booking.jam_berangkat}. Buka app untuk lihat detail.`,
        { type: 'booking_assigned', booking_id: String(booking.id), kode_booking: booking.kode_booking }
      );

      return res.status(200).json({ success: true, data: booking });
    } catch (error) {
      await t.rollback();
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // PATCH /booking/:id/finance-approval
  async financeApproval(req, res) {
    try {
      const booking = await Booking.findByPk(req.params.id);
      if (!booking) return res.status(404).json({ success: false, message: 'Booking tidak ditemukan' });
      if (booking.status_booking !== 'Waiting Finance') {
        return res.status(409).json({ success: false, message: 'Booking tidak dalam status Waiting Finance' });
      }

      const { finance_approver_id, keputusan, kategori_biaya, nominal_kasbon, skip_manager } = req.body;
      if (!['Approved', 'Rejected'].includes(keputusan)) {
        return res.status(400).json({ success: false, message: "keputusan harus 'Approved' atau 'Rejected'" });
      }
      if (keputusan === 'Approved' && (!kategori_biaya || nominal_kasbon === undefined)) {
        return res.status(400).json({ success: false, message: 'kategori_biaya dan nominal_kasbon wajib diisi saat approve' });
      }

      // MODIFIKASI ALUR: FINANCE BISA LANGSUNG KE READY (LEWATI MANAGER) JIKA skip_manager true
      const isSkipManager = skip_manager === true || skip_manager === 'true';
      let nextStatus = 'Cancelled';
      if (keputusan === 'Approved') {
        nextStatus = isSkipManager ? 'Ready' : 'Waiting Manager';
      }

      await booking.update({
        finance_approver_id,
        status_booking: nextStatus,
        ...(keputusan === 'Approved' ? { kategori_biaya, nominal_kasbon } : {}),
        ...(keputusan === 'Approved' && isSkipManager
          ? { manager_approval_status: 'Approved' }
          : {})
      });

      // ---- TAMBAHAN OTOMATISASI EMAIL ----
      if (keputusan === 'Approved' && nextStatus === 'Waiting Manager') {
        const subject = `Persetujuan Manager Dibutuhkan: ${booking.kode_booking}`;
        const html = `
          <h3>Halo Manager,</h3>
          <p>Perjalanan <strong>${booking.kode_booking}</strong> telah disetujui oleh GA dan Finance (Kasbon: Rp ${nominal_kasbon}).</p>
          <p>Menunggu *approval* final dari Anda di sistem.</p>
        `;
        kirimEmailOtomatis('manager@tlsi.co.id', subject, html);
      }
      // ------------------------------------

      return res.status(200).json({ success: true, data: booking });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // PATCH /booking/:id/manager-approval
  async managerApproval(req, res) {
    const t = await sequelize.transaction();
    try {
      const booking = await Booking.findByPk(req.params.id, { transaction: t });
      if (!booking) {
        await t.rollback();
        return res.status(404).json({ success: false, message: 'Booking tidak ditemukan' });
      }
      if (booking.status_booking !== 'Waiting Manager') {
        await t.rollback();
        return res.status(409).json({ success: false, message: 'Booking tidak dalam status Waiting Manager' });
      }

      const { manager_approver_id, keputusan } = req.body;
      if (!['Approved', 'Rejected'].includes(keputusan)) {
        await t.rollback();
        return res.status(400).json({ success: false, message: "keputusan harus 'Approved' atau 'Rejected'" });
      }

      if (keputusan === 'Rejected') {
        await booking.update(
          { manager_approver_id, manager_approval_status: 'Rejected', status_booking: 'Cancelled' },
          { transaction: t }
        );
        if (booking.mobil_id) {
          await MobilTls.update({ status: 'Tersedia' }, { where: { id: booking.mobil_id }, transaction: t });
        }
        await t.commit();
        return res.status(200).json({ success: true, data: booking });
      }

      // DARI MANAGER BARU JADI READY
      await booking.update(
        { manager_approver_id, manager_approval_status: 'Approved', status_booking: 'Ready' },
        { transaction: t }
      );

      await t.commit();
      return res.status(200).json({ success: true, data: booking });
    } catch (error) {
      await t.rollback();
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async lastKmByMobil(req, res) {
    try {
      const last = await getLastCompletedKm(req.params.mobilId);
      return res.status(200).json({
        success: true,
        data: last ? { km_terakhir: last.km_masuk_manual, kode_booking: last.kode_booking, waktu_masuk: last.waktu_masuk } : null
      });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async checkpointOut(req, res) {
    const t = await sequelize.transaction();
    try {
      const booking = await Booking.findByPk(req.params.id, { transaction: t });
      if (!booking) {
        await t.rollback();
        return res.status(404).json({ success: false, message: 'Booking tidak ditemukan' });
      }
      if (booking.status_booking !== 'Ready') {
        await t.rollback();
        return res.status(409).json({ success: false, message: 'Booking belum siap untuk checkpoint keluar' });
      }

      const { security_out_id, km_keluar_manual, km_keluar_gps } = req.body;
      if (!security_out_id || km_keluar_manual === undefined) {
        await t.rollback();
        return res.status(400).json({ success: false, message: 'security_out_id dan km_keluar_manual wajib diisi' });
      }

      if (booking.mobil_id) {
        const lastTrip = await getLastCompletedKm(booking.mobil_id, booking.id, t);
        if (lastTrip && Number(km_keluar_manual) < Number(lastTrip.km_masuk_manual)) {
          await t.rollback();
          return res.status(400).json({
            success: false,
            message: `KM keluar (${km_keluar_manual}) tidak boleh kurang dari KM terakhir mobil ini (${lastTrip.km_masuk_manual} km, dari booking ${lastTrip.kode_booking}).`
          });
        }
      }

      let sisaBbmAwal = 0;
      if (booking.mobil_id) {
        const mobil = await MobilTls.findByPk(booking.mobil_id, { transaction: t });
        if (mobil) sisaBbmAwal = mobil.sisa_bbm_liter;
      }

      await booking.update(
        { 
          security_out_id, 
          km_keluar_manual, 
          km_keluar_gps, 
          waktu_keluar: new Date(), 
          sisa_bbm_awal: sisaBbmAwal,
          status_booking: 'In Transit' 
        },
        { transaction: t }
      );

      if (booking.mobil_id) {
        await MobilTls.update({ status: 'Dalam Perjalanan' }, { where: { id: booking.mobil_id }, transaction: t });
      }

      await t.commit();

      if (booking.driver_id) {
        sendPushToUser(
          booking.driver_id,
          'Perjalanan Dimulai',
          `Mobil sudah tercatat keluar (KM ${km_keluar_manual}). Perjalanan ${booking.kode_booking} dimulai, hati-hati di jalan!`,
          { type: 'trip_started', booking_id: String(booking.id), kode_booking: booking.kode_booking }
        );
      }

      return res.status(200).json({ success: true, data: booking });
    } catch (error) {
      await t.rollback();
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async checkpointIn(req, res) {
    const t = await sequelize.transaction();
    try {
      const booking = await Booking.findByPk(req.params.id, { transaction: t });
      if (!booking) {
        await t.rollback();
        return res.status(404).json({ success: false, message: 'Booking tidak ditemukan' });
      }
      if (booking.status_booking !== 'In Transit') {
        await t.rollback();
        return res.status(409).json({ success: false, message: 'Booking tidak dalam perjalanan' });
      }

      const { security_in_id, km_masuk_manual, km_masuk_gps } = req.body;
      if (!security_in_id || km_masuk_manual === undefined) {
        await t.rollback();
        return res.status(400).json({ success: false, message: 'security_in_id dan km_masuk_manual wajib diisi' });
      }

      const kmKeluarAwal = Number(booking.km_keluar_manual || 0);
      if (booking.km_keluar_manual !== null && Number(km_masuk_manual) < kmKeluarAwal) {
        await t.rollback();
        return res.status(400).json({ 
          success: false, 
          message: `KM masuk (${km_masuk_manual}) tidak boleh kurang dari KM keluar saat berangkat (${kmKeluarAwal} km).` 
        });
      }

      let estimasiBbmTerpakai = 0;
      let sisaBbmAkhir = Number(booking.sisa_bbm_awal || 0);

      if (booking.mobil_id) {
        const mobil = await MobilTls.findByPk(booking.mobil_id, { transaction: t });
        
        if (mobil) {
          const deltaKm = Number(km_masuk_manual) - kmKeluarAwal;
          const rasioKml = Number(mobil.rasio_bbm_kml) > 0 ? Number(mobil.rasio_bbm_kml) : 10;
          
          estimasiBbmTerpakai = parseFloat((deltaKm / rasioKml).toFixed(2));

          let sisaBaru = Number(mobil.sisa_bbm_liter) - estimasiBbmTerpakai;
          if (sisaBaru < 0) sisaBaru = 0;
          sisaBbmAkhir = parseFloat(sisaBaru.toFixed(2));

          await mobil.update({
            sisa_bbm_liter: sisaBbmAkhir,
            status: 'Tersedia'
          }, { transaction: t });
        }
      }

      await booking.update(
        { 
          security_in_id, 
          km_masuk_manual, 
          km_masuk_gps, 
          waktu_masuk: new Date(), 
          estimasi_bbm_terpakai: estimasiBbmTerpakai,
          sisa_bbm_akhir: sisaBbmAkhir,
          status_booking: 'Completed' 
        },
        { transaction: t }
      );

      await t.commit();

      if (booking.driver_id) {
        sendPushToUser(
          booking.driver_id,
          'Perjalanan Selesai',
          `Mobil telah tercatat masuk (KM ${km_masuk_manual}). BBM terpakai est. ${estimasiBbmTerpakai}L. Perjalanan selesai!`,
          { type: 'trip_completed', booking_id: String(booking.id), kode_booking: booking.kode_booking }
        );
      }

      return res.status(200).json({ success: true, data: booking });
    } catch (error) {
      await t.rollback();
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async driverPayout(req, res) {
    try {
      const booking = await Booking.findByPk(req.params.id);
      if (!booking) return res.status(404).json({ success: false, message: 'Booking tidak ditemukan' });

      const { driver_payout_status } = req.body;
      if (!['Pending', 'Received'].includes(driver_payout_status)) {
        return res.status(400).json({ success: false, message: "driver_payout_status harus 'Pending' atau 'Received'" });
      }

      await booking.update({ driver_payout_status });
      return res.status(200).json({ success: true, data: booking });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async remove(req, res) {
    try {
      const booking = await Booking.findByPk(req.params.id);
      if (!booking) return res.status(404).json({ success: false, message: 'Booking tidak ditemukan' });

      if (!['Draft', 'Cancelled'].includes(booking.status_booking)) {
        return res.status(409).json({ success: false, message: 'Hanya booking Draft/Cancelled yang bisa dihapus' });
      }

      await booking.destroy();
      return res.status(200).json({ success: true, message: 'Booking berhasil dihapus' });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  }
};