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

// Form kadang mengirim foreign key kosong sebagai '' (bukan null/undefined) --
// mis. saat user pilih "Tambah Lokasi Baru" di form booking, tujuan_id dikirim
// sebagai ''. Kalau '' itu masuk ke kolom integer FK, MySQL memaksanya jadi 0,
// dan karena id=0 tidak pernah ada di tabel referensi, FK constraint langsung
// gagal (booking_ibfk_2). Normalisasi di sini: '' / undefined -> null.
function emptyToNull(value) {
  return value === '' || value === undefined ? null : value;
}

// Fungsi helper agar kode tidak berantakan
async function kirimEmailOtomatis(to, subject, htmlContent) {
  try {
    const fromName = process.env.GMAIL_FROM_NAME || 'Sistem Booking TLSI';
    const fromEmail = process.env.GMAIL_FROM_ADDRESS || process.env.GMAIL_USERNAME;

    await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to: to,
      subject: subject,
      html: htmlContent
    });
    console.log(`Email sukses terkirim ke: ${to}`);
  } catch (err) {
    console.error(`Gagal mengirim email ke ${to}:`, err.message);
  }
}

// ==================== EMAIL: FORMAT TANGGAL & TEMPLATE ====================

const NAMA_BULAN_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
];

// '2026-08-16' -> '16 Agu 2026'
function formatTglIndo(tglStr) {
  if (!tglStr) return '-';
  const [y, m, d] = String(tglStr).slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return tglStr;
  return `${d} ${NAMA_BULAN_ID[m - 1]} ${y}`;
}

// '09:00:00' / '09:00' -> '09.00'
function formatJamIndo(jamStr) {
  if (!jamStr) return '-';
  const [h, m] = String(jamStr).split(':');
  if (h === undefined || m === undefined) return jamStr;
  return `${h.padStart(2, '0')}.${m.padStart(2, '0')}`;
}

// '2026-08-16' + '09:00:00' -> '16 Agu 2026, 09.00 WIB'
function formatTglJamIndo(tglStr, jamStr) {
  if (!tglStr) return '-';
  return `${formatTglIndo(tglStr)}, ${formatJamIndo(jamStr)} WIB`;
}

// Susun baris tgl berangkat -> tgl kembali jadi 1-2 baris yang gampang dibaca.
// Kalau berangkat & kembali di HARI YANG SAMA, jam kembali cukup ditulis jamnya saja
// biar tidak mubazir nulis tanggal yang sama dua kali.
function formatRentangJadwal(tglBerangkat, jamBerangkat, tglKembali, jamKembali) {
  const berangkat = formatTglJamIndo(tglBerangkat, jamBerangkat);
  if (!tglKembali) return berangkat;

  if (tglKembali === tglBerangkat) {
    return `${berangkat} &ndash; ${formatJamIndo(jamKembali)} WIB (hari yang sama)`;
  }
  return `${berangkat} s/d ${formatTglJamIndo(tglKembali, jamKembali)}`;
}

// Baris detail di dalam kartu email, format label : value.
// value boleh null/undefined -> baris otomatis dilewati (tidak ditampilkan kosong).
function emailRow(label, value, opts = {}) {
  if (value === null || value === undefined || value === '') return '';
  const highlight = opts.highlight
    ? 'color:#0A63E0;font-weight:700;'
    : 'color:#1f2937;font-weight:600;';
  return `
    <tr>
      <td style="padding:7px 0;font-size:13px;color:#6b7280;width:150px;vertical-align:top;">${label}</td>
      <td style="padding:7px 0;font-size:13.5px;${highlight}vertical-align:top;">${value}</td>
    </tr>`;
}

// Template email utama - satu kartu putih di atas latar abu-abu, header berwarna
// sesuai jenis notifikasi, badge status, tabel detail, dan tombol CTA opsional.
// Didesain table-based + inline style supaya konsisten di Gmail/Outlook/Yahoo dsb.
function buildEmailTemplate({
  headerColor = '#0A63E0',
  badgeText,
  title,
  greeting,
  intro,
  rowsHtml,
  noteHtml,
  ctaText,
  ctaUrl,
  footerText = 'Email ini dikirim otomatis oleh Sistem Booking Mobil TLSI. Mohon tidak membalas email ini.'
}) {
  return `
  <div style="background:#F5F7FB;padding:28px 12px;font-family:'Segoe UI',Roboto,Arial,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;">
      <tr>
        <td style="background:${headerColor};border-radius:16px 16px 0 0;padding:22px 26px;">
          ${badgeText ? `<span style="display:inline-block;background:rgba(255,255,255,0.18);color:#ffffff;font-size:11px;font-weight:700;letter-spacing:.03em;padding:4px 10px;border-radius:20px;margin-bottom:10px;">${badgeText}</span><br/>` : ''}
          <span style="color:#ffffff;font-size:18px;font-weight:700;">${title}</span>
        </td>
      </tr>
      <tr>
        <td style="background:#ffffff;padding:24px 26px;border-left:1px solid #e5e7eb;border-right:1px solid #e5e7eb;">
          ${greeting ? `<p style="margin:0 0 10px;font-size:14px;color:#1f2937;">${greeting}</p>` : ''}
          ${intro ? `<p style="margin:0 0 16px;font-size:13.5px;color:#4b5563;line-height:1.6;">${intro}</p>` : ''}
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F9FAFC;border-radius:10px;padding:14px 16px;border:1px solid #eef0f4;">
            ${rowsHtml}
          </table>
          ${noteHtml ? `<div style="margin-top:16px;padding:12px 14px;background:#FFF8E6;border-left:3px solid #F5A623;border-radius:8px;font-size:12.5px;color:#7a5b00;line-height:1.55;">${noteHtml}</div>` : ''}
          ${ctaText && ctaUrl ? `
          <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:20px;">
            <tr><td style="border-radius:8px;background:${headerColor};">
              <a href="${ctaUrl}" target="_blank" style="display:inline-block;padding:11px 22px;font-size:13.5px;font-weight:600;color:#ffffff;text-decoration:none;">${ctaText}</a>
            </td></tr>
          </table>` : ''}
        </td>
      </tr>
      <tr>
        <td style="background:#ffffff;border-radius:0 0 16px 16px;padding:16px 26px 22px;border:1px solid #e5e7eb;border-top:none;">
          <p style="margin:0;font-size:11px;color:#9ca3af;line-height:1.5;">${footerText}</p>
        </td>
      </tr>
    </table>
  </div>`;
}

// ============================================================================

// Jeda istirahat wajib antar perjalanan untuk mobil & driver yang sama.
// Setelah JEDA_ISTIRAHAT_JAM berlalu dari waktu kembali booking sebelumnya,
// mobil/driver tersebut boleh dibooking dan bertugas lagi.
const JEDA_ISTIRAHAT_JAM = 1;

async function checkScheduleConflict(startDateTimeStr, endDateTimeStr, excludeBookingId = null) {
  const startDate = new Date(startDateTimeStr);
  const endDate = new Date(endDateTimeStr);
  const endDateWithBuffer = new Date(endDate.getTime() + JEDA_ISTIRAHAT_JAM * 60 * 60 * 1000);
  
  const startStr = startDate.toISOString().slice(0, 19).replace('T', ' ');
  const endWithBufferStr = endDateWithBuffer.toISOString().slice(0, 19).replace('T', ' ');

  const where = {
    status_booking: {
      [Op.notIn]: ['Cancelled', 'Rejected', 'Draft']
    },
    [Op.and]: [
      sequelize.literal(`CONCAT(tgl_berangkat, ' ', jam_berangkat) < '${endWithBufferStr}'`),
      sequelize.literal(`DATE_ADD(CONCAT(IFNULL(tgl_kembali, tgl_berangkat), ' ', IFNULL(jam_kembali, '23:59:59')), INTERVAL ${JEDA_ISTIRAHAT_JAM} HOUR) > '${startStr}'`)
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

// Format Date jadi 'YYYY-MM-DD' dan 'HH:mm:ss' pakai waktu LOKAL server (bukan UTC),
// dipakai untuk menyamakan tgl_kembali/jam_kembali dengan jam nyata saat security
// checkpoint-in. Asumsinya server berjalan di timezone Asia/Jakarta (WIB) — samakan
// dengan TZ server kalau berbeda.
function formatTanggalLokal(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
function formatJamLokal(date) {
  const h = String(date.getHours()).padStart(2, '0');
  const mnt = String(date.getMinutes()).padStart(2, '0');
  const s = String(date.getSeconds()).padStart(2, '0');
  return `${h}:${mnt}:${s}`;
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
        { model: User, as: 'driver', attributes: ['id', 'name'] },
        { model: BookingAttachment, as: 'attachments', separate: true }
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

  async getByKode(req, res) {
    try {
      const kodeBooking = String(req.params.kode_booking || '').trim();
      if (!kodeBooking) {
        return res.status(400).json({ success: false, message: 'kode_booking wajib diisi' });
      }

      const booking = await Booking.findOne({
        where: { kode_booking: kodeBooking },
        include: FULL_INCLUDE
      });

      if (!booking) {
        return res.status(404).json({
          success: false,
          message: `Booking dengan kode "${kodeBooking}" tidak ditemukan. Pastikan barcode belum rusak/salah scan.`
        });
      }

      return res.status(200).json({ success: true, data: booking });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // GET /booking/:id/surat-jalan
  async getSuratJalan(req, res) {
    try {
      // 1. Ambil data booking beserta relasi lengkapnya (menggunakan FULL_INCLUDE yang sudah ada)
      const booking = await Booking.findByPk(req.params.id, { 
        include: [
          { model: sequelize.models.MobilTls, as: 'mobil' },
          { model: sequelize.models.DaftarTempatTujuan, as: 'master_tujuan' },
          { model: sequelize.models.User, as: 'pemohon', attributes: ['id', 'name', 'nopegawai', 'dept', 'jabatan'] },
          { model: sequelize.models.User, as: 'driver', attributes: ['id', 'name', 'nopegawai', 'dept'] },
          { model: sequelize.models.User, as: 'manager_approver', attributes: ['id', 'name', 'jabatan'] } // Untuk TTD Disetujui Bos
        ] 
      });

      if (!booking) {
        return res.status(404).json({ success: false, message: 'Booking tidak ditemukan' });
      }

      // 2. Pastikan status booking sudah memenuhi syarat (Ready / In Transit / Completed)
      const validStatuses = ['Ready', 'In Transit', 'Completed'];
      if (!validStatuses.includes(booking.status_booking)) {
        return res.status(400).json({ 
          success: false, 
          message: `Surat jalan belum dapat dicetak. Status saat ini: ${booking.status_booking}` 
        });
      }

      // 3. Tentukan Tujuan
      const tujuanNama = booking.master_tujuan ? booking.master_tujuan.nama_lokasi : booking.lokasi_tujuan_custom;

      // 4. Deteksi Jenis Surat (Area Tegal vs Luar Kota)
      // Logika sederhana: Jika tujuan mengandung kata "Tegal" (case-insensitive), maka Dalam Kota.
      const isLuarKota = tujuanNama && !tujuanNama.toLowerCase().includes('tegal');
      const jenisSurat = isLuarKota ? 'TUGAS LUAR KOTA' : 'SURAT JALAN KENDARAAN';

      // 5. Susun data untuk dikirim ke Frontend (atau PDF generator)
      // status_booking ikut dikirim supaya frontend tahu apakah perjalanan
      // sudah benar-benar Completed atau belum. jam/tgl kembali HANYA
      // ditampilkan kalau statusnya sudah Completed -- kalau belum, dikosongin
      // (biar diisi manual di kertas), meskipun tgl_kembali/jam_kembali di
      // database sudah terisi (misal cuma perkiraan awal booking).
      const sudahCompleted = booking.status_booking === 'Completed';
      const dataSurat = {
        jenis_surat: jenisSurat,
        status_booking: booking.status_booking,
        nik: booking.driver?.nopegawai || '-',
        nama: booking.driver?.name || '-',
        bagian: booking.driver?.dept || '-',
        berangkat: `${booking.tgl_berangkat} ${booking.jam_berangkat} WIB`,
        kembali: (sudahCompleted && booking.tgl_kembali && booking.jam_kembali) ? `${booking.tgl_kembali} ${booking.jam_kembali} WIB` : '',
        tujuan: tujuanNama || '-',
        keperluan: booking.remark || '-',
        no_kendaraan: booking.mobil?.plat_nomor || '-',
        // Kolom TTD
        ttd_disetujui: booking.manager_approver?.name || '(................)', 
        ttd_diberi_tugas: booking.driver?.name || '(................)',
        ttd_memberi_tugas: booking.pemohon?.name || '(................)'
      };

      return res.status(200).json({ 
        success: true, 
        data: dataSurat 
      });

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

      let finalTujuanId = emptyToNull(tujuan_id);
      let finalLokasiTujuanCustom = lokasi_tujuan_custom;

      // 1. Auto-create untuk Lokasi Tujuan
      if (!finalTujuanId && lokasi_tujuan_custom) {
        const [newTujuan] = await DaftarTempatTujuan.findOrCreate({
          where: { nama_lokasi: lokasi_tujuan_custom },
          defaults: { nama_lokasi: lokasi_tujuan_custom }
        });
        finalTujuanId = newTujuan.id;
        finalLokasiTujuanCustom = null; // Karena sudah jadi master data, custom dikosongkan
      }

      // 2. Auto-create untuk Lokasi Asal (Keberangkatan)
      if (dari_lokasi) {
        await DaftarTempatTujuan.findOrCreate({
          where: { nama_lokasi: dari_lokasi },
          defaults: { nama_lokasi: dari_lokasi }
        });
      }

      const startStr = `${tgl_berangkat} ${jam_berangkat}:00`;
      let endStr = '';
      // Untuk Sekali Jalan, waktu kembali TIDAK diminta dari user (form
      // menyembunyikannya) karena sering kali driver masih di luar kota dan
      // belum tahu pasti jam pulang. Waktu kembali otomatis disamakan dulu
      // dengan tanggal & jam berangkat, lalu nanti driver yang update lewat
      // app (PATCH /booking/:id/return-time) begitu perjalanan berjalan.
      let tglKembaliFinal = tgl_kembali;
      let jamKembaliFinal = jam_kembali;

      if (jenis_perjalanan === 'Sekali Jalan') {
        tglKembaliFinal = tgl_berangkat;
        jamKembaliFinal = jam_berangkat;
        endStr = `${tglKembaliFinal} ${jamKembaliFinal}:00`;
      } else {
        if (!tgl_kembali || !jam_kembali) {
          return res.status(400).json({
            success: false,
            message: 'Tanggal dan Jam kembali wajib diisi untuk jenis perjalanan PP dan Terjadwal'
          });
        }
        endStr = `${tgl_kembali} ${jam_kembali}:00`;

        // Patokannya WAKTU (datetime lengkap: tanggal + jam), bukan cuma tanggal.
        // Jadi PP/Terjadwal boleh pulang di hari yang SAMA (mis. berangkat pagi,
        // pulang sore) — yang penting jam kembalinya setelah jam berangkat.
        // Kalau cuma tanggalnya yang dibandingkan, PP sehari jadi selalu ditolak.
        if (new Date(endStr) <= new Date(startStr)) {
          return res.status(400).json({
            success: false,
            message: `Waktu kembali (${tgl_kembali} ${jam_kembali}) harus setelah waktu berangkat (${tgl_berangkat} ${jam_berangkat}). Boleh di hari yang sama, asalkan jam kembalinya lebih siang/malam dari jam berangkat.`
          });
        }
      }

      const conflict = await checkScheduleConflict(startStr, endStr);
      if (conflict) {
        return res.status(409).json({
          success: false,
          message: `Jadwal bentrok! Tanggal & jam yang Anda pilih beririsan dengan Booking (${conflict.kode_booking}) pada ${conflict.tgl_berangkat} ${conflict.jam_berangkat}. Driver memerlukan jeda istirahat minimal ${JEDA_ISTIRAHAT_JAM} jam antar perjalanan.`
        });
      }

      // const booking = await Booking.create({
      //   kode_booking: generateKodeBooking(),
      //   user_id, jenis_perjalanan, dari_lokasi, tujuan_id: emptyToNull(tujuan_id), lokasi_tujuan_custom,
      //   tgl_berangkat, jam_berangkat, tgl_kembali: tglKembaliFinal, jam_kembali: jamKembaliFinal, maps,
      //   jumlah_org, daftar_penumpang, remark, kategori_biaya, nominal_kasbon,
      //   status_booking: 'Waiting GA'
      // });

      const booking = await Booking.create({
        kode_booking: generateKodeBooking(),
        user_id, jenis_perjalanan, dari_lokasi, 
        tujuan_id: finalTujuanId, // Gunakan ID yang sudah di-generate/ditemukan
        lokasi_tujuan_custom: finalLokasiTujuanCustom, 
        tgl_berangkat, jam_berangkat, tgl_kembali: tglKembaliFinal, jam_kembali: jamKembaliFinal, maps,
        jumlah_org, daftar_penumpang, remark, kategori_biaya, nominal_kasbon,
        status_booking: 'Waiting GA'
      });

      const pemesan = await User.findByPk(user_id);
      if (pemesan && pemesan.email) {
        const emailTujuan = [pemesan.email, 'teguh.p@tlsi.co.id', 'aziz.m@tlsi.co.id'];
        const subject = `Booking Baru: ${booking.kode_booking} Menunggu Approval`;

        const tujuanNama = lokasi_tujuan_custom || '(lihat detail di sistem)';
        const rowsHtml = [
          emailRow('Kode Booking', booking.kode_booking, { highlight: true }),
          emailRow('Pemohon', `${pemesan.name}${pemesan.dept ? ` &middot; ${pemesan.dept}` : ''}`),
          emailRow('Jenis Perjalanan', jenis_perjalanan),
          emailRow('Rute', `${dari_lokasi || '-'} &rarr; ${tujuanNama}`),
          emailRow('Jadwal', formatRentangJadwal(tgl_berangkat, jam_berangkat, tglKembaliFinal, jamKembaliFinal), { highlight: true }),
          emailRow('Jumlah Penumpang', jumlah_org),
          emailRow('Keperluan', remark)
        ].join('');

        const html = buildEmailTemplate({
          headerColor: '#0A63E0',
          badgeText: 'BOOKING BARU',
          title: 'Permintaan Perjalanan Baru',
          greeting: 'Halo Tim GA & Finance,',
          intro: `<strong>${pemesan.name}</strong> baru saja mengajukan booking mobil operasional. Mohon segera diproses persetujuannya di sistem.`,
          rowsHtml,
          noteHtml: 'Silakan buka aplikasi Booking Mobil TLSI untuk meninjau, menentukan mobil &amp; driver, lalu memberikan persetujuan.'
        });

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

      // Sama seperti create: Sekali Jalan tidak minta waktu kembali dari user,
      // otomatis disamakan dengan waktu berangkat dulu, nanti driver update
      // sendiri dari app setelah tahu jam pulang yang sebenarnya.
      let tglKembaliFinal = tgl_kembali;
      let jamKembaliFinal = jam_kembali;
      if (jenis_perjalanan === 'Sekali Jalan') {
        tglKembaliFinal = tgl_berangkat;
        jamKembaliFinal = jam_berangkat;
      } else if (tgl_berangkat && jam_berangkat && tglKembaliFinal && jamKembaliFinal) {
        // Sama seperti create: patokan datetime lengkap, boleh pulang hari yang sama.
        const startStr = `${tgl_berangkat} ${jam_berangkat}:00`;
        const endStr = `${tglKembaliFinal} ${jamKembaliFinal}:00`;
        if (new Date(endStr) <= new Date(startStr)) {
          return res.status(400).json({
            success: false,
            message: 'Waktu kembali harus setelah waktu berangkat. Boleh di hari yang sama, asalkan jam kembalinya lebih siang/malam dari jam berangkat.'
          });
        }
      }

      await booking.update({
        jenis_perjalanan, dari_lokasi, tujuan_id: emptyToNull(tujuan_id), lokasi_tujuan_custom,
        tgl_berangkat, jam_berangkat, tgl_kembali: tglKembaliFinal, jam_kembali: jamKembaliFinal, maps,
        jumlah_org, daftar_penumpang, remark, kategori_biaya, nominal_kasbon
      });

      return res.status(200).json({ success: true, data: booking });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // PATCH /booking/:id/return-time
  // Dipakai oleh Pemohon ATAU Driver untuk memperpanjang / memperpendek
  // tanggal & jam kembali (tgl_kembali, jam_kembali) dari booking yang sudah berjalan.
  async updateReturnTime(req, res) {
    try {
      const booking = await Booking.findByPk(req.params.id);
      if (!booking) return res.status(404).json({ success: false, message: 'Booking tidak ditemukan' });

      // Hanya booking yang masih aktif (belum selesai/batal) yang boleh diubah waktu kembalinya
      if (!['Ready', 'In Transit'].includes(booking.status_booking)) {
        return res.status(409).json({
          success: false,
          message: `Booking berstatus ${booking.status_booking} tidak bisa diubah waktu kembalinya.`
        });
      }

      const { tgl_kembali, jam_kembali, requested_by } = req.body;
      if (!tgl_kembali || !jam_kembali) {
        return res.status(400).json({ success: false, message: 'tgl_kembali dan jam_kembali wajib diisi' });
      }

      // Otorisasi sederhana: hanya pemohon booking ini atau driver yang ditugaskan yang boleh mengubah
      const requesterId = requested_by !== undefined ? Number(requested_by) : null;
      if (requesterId && booking.user_id !== requesterId && booking.driver_id !== requesterId) {
        return res.status(403).json({ success: false, message: 'Anda tidak berwenang mengubah waktu kembali booking ini' });
      }

      // Untuk Sekali Jalan, waktu kembali cuma bisa diubah oleh driver — pemohon
      // tidak tahu pasti kapan driver benar-benar akan kembali (bisa saja masih
      // di luar kota), jadi biar driver yang paling update yang menentukan.
      if (booking.jenis_perjalanan === 'Sekali Jalan' && requesterId && requesterId !== booking.driver_id) {
        return res.status(403).json({
          success: false,
          message: 'Untuk perjalanan Sekali Jalan, waktu kembali hanya bisa diubah oleh driver yang bertugas'
        });
      }

      const startStr = `${booking.tgl_berangkat} ${booking.jam_berangkat}:00`;
      const endStr = `${tgl_kembali} ${jam_kembali}:00`;

      if (new Date(endStr) <= new Date(startStr)) {
        return res.status(400).json({
          success: false,
          message: `Waktu kembali baru (${tgl_kembali} ${jam_kembali}) harus setelah waktu berangkat (${booking.tgl_berangkat} ${booking.jam_berangkat})`
        });
      }

      // Pastikan waktu kembali baru tidak bentrok dengan jadwal mobil/driver lain (termasuk jeda istirahat)
      const conflict = await checkScheduleConflict(startStr, endStr, booking.id);
      if (conflict) {
        return res.status(409).json({
          success: false,
          message: `Perubahan waktu kembali bentrok dengan Booking (${conflict.kode_booking}) pada ${conflict.tgl_berangkat} ${conflict.jam_berangkat}. Driver memerlukan jeda istirahat minimal ${JEDA_ISTIRAHAT_JAM} jam antar perjalanan.`
        });
      }

      const tglKembaliLama = booking.tgl_kembali;
      const jamKembaliLama = booking.jam_kembali;

      await booking.update({ tgl_kembali, jam_kembali });

      // Ambil ulang beserta relasi (mobil, driver, pemohon, dll) supaya FE
      // yang menampilkan data ini tidak kehilangan info nested (jadi blank/strip).
      const bookingLengkap = await Booking.findByPk(booking.id, { include: FULL_INCLUDE });

      // Notifikasi ke driver & pemohon bahwa jadwal kembali berubah
      const pihakLain = requesterId === booking.driver_id ? booking.user_id : booking.driver_id;
      if (pihakLain) {
        sendPushToUser(
          pihakLain,
          'Waktu Kembali Diubah',
          `Waktu kembali ${booking.kode_booking} diubah menjadi ${tgl_kembali} ${jam_kembali} (sebelumnya ${tglKembaliLama || '-'} ${jamKembaliLama || '-'}).`,
          { type: 'return_time_updated', booking_id: String(booking.id), kode_booking: booking.kode_booking }
        );
      }

      return res.status(200).json({ success: true, data: bookingLengkap });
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
        // Ambil ulang data pemohon & tujuan supaya email driver berisi rincian lengkap
        // (nama pemohon, rute, jumlah penumpang, daftar penumpang, keperluan), bukan cuma tanggal.
        const [pemohonDriverEmail, tujuanDriverEmail] = await Promise.all([
          User.findByPk(booking.user_id, { attributes: ['id', 'name', 'dept'] }),
          booking.tujuan_id ? DaftarTempatTujuan.findByPk(booking.tujuan_id, { attributes: ['id', 'nama_lokasi'] }) : null
        ]);
        const tujuanNamaDriver = tujuanDriverEmail ? tujuanDriverEmail.nama_lokasi : (booking.lokasi_tujuan_custom || '(lihat detail di sistem)');

        const subject = `Tugas Perjalanan Baru: ${booking.kode_booking}`;
        const rowsHtml = [
          emailRow('Kode Booking', booking.kode_booking, { highlight: true }),
          emailRow('Pemohon', pemohonDriverEmail ? `${pemohonDriverEmail.name}${pemohonDriverEmail.dept ? ` &middot; ${pemohonDriverEmail.dept}` : ''}` : '-'),
          emailRow('Mobil Ditugaskan', `${mobil.nama_mobil} &middot; ${mobil.plat_nomor}`, { highlight: true }),
          emailRow('Jenis Perjalanan', booking.jenis_perjalanan),
          emailRow('Rute', `${booking.dari_lokasi || '-'} &rarr; ${tujuanNamaDriver}`),
          emailRow('Jadwal Berangkat', formatTglJamIndo(booking.tgl_berangkat, booking.jam_berangkat), { highlight: true }),
          emailRow(
            booking.jenis_perjalanan === 'Sekali Jalan' ? 'Jadwal Kembali' : 'Jadwal Kembali (estimasi)',
            booking.jenis_perjalanan === 'Sekali Jalan'
              ? 'Akan diisi driver setelah tahu jam pulang pasti'
              : formatTglJamIndo(booking.tgl_kembali, booking.jam_kembali)
          ),
          emailRow('Jumlah Penumpang', booking.jumlah_org),
          emailRow('Daftar Penumpang', booking.daftar_penumpang),
          emailRow('Keperluan', booking.remark)
        ].join('');

        const html = buildEmailTemplate({
          headerColor: '#0A63E0',
          badgeText: 'TUGAS PERJALANAN',
          title: 'Anda Ditugaskan untuk Perjalanan Ini',
          greeting: `Halo ${driver.name},`,
          intro: 'Tim GA telah menugaskan Anda untuk perjalanan berikut. Mohon cek detail di bawah dan pastikan Anda siap sesuai jadwal keberangkatan.',
          rowsHtml,
          noteHtml: booking.jenis_perjalanan === 'Sekali Jalan'
            ? 'Perjalanan ini bertipe <strong>Sekali Jalan</strong> &mdash; jam kembali belum ditentukan. Setelah tahu jam pulang pasti, silakan update dari aplikasi (menu Ubah Waktu Kembali).'
            : 'Pastikan Anda kembali sesuai jadwal di atas. Kalau ada perubahan, waktu kembali bisa diperbarui langsung dari aplikasi.',
          ctaText: 'Buka Aplikasi',
          ctaUrl: process.env.APP_DEEPLINK_URL || undefined
        });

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
        const [pemohonMgrEmail, tujuanMgrEmail, driverMgrEmail, mobilMgrEmail] = await Promise.all([
          User.findByPk(booking.user_id, { attributes: ['id', 'name', 'dept'] }),
          booking.tujuan_id ? DaftarTempatTujuan.findByPk(booking.tujuan_id, { attributes: ['id', 'nama_lokasi'] }) : null,
          booking.driver_id ? User.findByPk(booking.driver_id, { attributes: ['id', 'name'] }) : null,
          booking.mobil_id ? MobilTls.findByPk(booking.mobil_id, { attributes: ['id', 'nama_mobil', 'plat_nomor'] }) : null
        ]);
        const tujuanNamaMgr = tujuanMgrEmail ? tujuanMgrEmail.nama_lokasi : (booking.lokasi_tujuan_custom || '(lihat detail di sistem)');
        const nominalRupiah = `Rp ${Number(nominal_kasbon).toLocaleString('id-ID')}`;

        const subject = `Persetujuan Manager Dibutuhkan: ${booking.kode_booking}`;
        const rowsHtml = [
          emailRow('Kode Booking', booking.kode_booking, { highlight: true }),
          emailRow('Pemohon', pemohonMgrEmail ? `${pemohonMgrEmail.name}${pemohonMgrEmail.dept ? ` &middot; ${pemohonMgrEmail.dept}` : ''}` : '-'),
          emailRow('Driver', driverMgrEmail ? driverMgrEmail.name : '-'),
          emailRow('Mobil', mobilMgrEmail ? `${mobilMgrEmail.nama_mobil} &middot; ${mobilMgrEmail.plat_nomor}` : '-'),
          emailRow('Rute', `${booking.dari_lokasi || '-'} &rarr; ${tujuanNamaMgr}`),
          emailRow('Jadwal', formatRentangJadwal(booking.tgl_berangkat, booking.jam_berangkat, booking.tgl_kembali, booking.jam_kembali)),
          emailRow('Kategori Biaya', kategori_biaya),
          emailRow('Nominal Kasbon', nominalRupiah, { highlight: true })
        ].join('');

        const html = buildEmailTemplate({
          headerColor: '#7C3AED',
          badgeText: 'PERLU PERSETUJUAN',
          title: 'Persetujuan Manager Dibutuhkan',
          greeting: 'Halo Manager,',
          intro: `Perjalanan berikut telah disetujui oleh <strong>GA</strong> dan <strong>Finance</strong>, dan kini menunggu persetujuan final dari Anda.`,
          rowsHtml,
          ctaText: 'Buka Aplikasi',
          ctaUrl: process.env.APP_DEEPLINK_URL || undefined
        });

        kirimEmailOtomatis('teguh.p@tlsi.co.id', subject, html);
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
      // PERBAIKAN: Ambil ID dari req.params.mobilId ATAU req.params.id
      const mobilId = req.params.mobilId || req.params.id; 
      
      const last = await getLastCompletedKm(mobilId);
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

      // VALIDASI KETAT SECURITY: Cari data histori terakhir (BBM atau Keberangkatan)
      const lastFuelLog = await BookingFuelLog.findOne({
        where: { booking_id: booking.id },
        order: [['createdAt', 'DESC']], // Cari yang paling akhir di-input
        transaction: t
      });

      const kmPatokanTerakhir = lastFuelLog 
        ? Number(lastFuelLog.km_saat_isi) 
        : kmKeluarAwal;

      if (Number(km_masuk_manual) < kmPatokanTerakhir) {
        await t.rollback();
        const sumberPatokan = lastFuelLog ? 'catatan isi BBM terakhir' : 'catatan KM keluar';
        return res.status(400).json({ 
          success: false, 
          message: `KM masuk (${km_masuk_manual}) tidak boleh kurang dari ${kmPatokanTerakhir} (Berdasarkan ${sumberPatokan}).` 
        });
      }

      let estimasiBbmTerpakai = 0; 
      let sisaBbmAkhir = 0; 

      if (booking.mobil_id) {
        const mobil = await MobilTls.findByPk(booking.mobil_id, { transaction: t });
        
        if (mobil) {
          const rasioKml = Number(mobil.rasio_bbm_kml) > 0 ? Number(mobil.rasio_bbm_kml) : 10;
          
          // 1. Total BBM terpakai seluruh trip
          const totalJarakTrip = Number(km_masuk_manual) - kmKeluarAwal;
          estimasiBbmTerpakai = parseFloat((totalJarakTrip / rasioKml).toFixed(2));

          // 2. Potong bensin HANYA untuk jarak sisa (dari SPBU terakhir ke Pabrik)
          const jarakSisaPulang = Number(km_masuk_manual) - kmPatokanTerakhir;
          const bensinTerpakaiPulang = jarakSisaPulang / rasioKml;

          let sisaBaru = Number(mobil.sisa_bbm_liter) - bensinTerpakaiPulang;
          if (sisaBaru < 0) sisaBaru = 0;
          
          sisaBbmAkhir = parseFloat(sisaBaru.toFixed(2));

          await mobil.update({
            sisa_bbm_liter: sisaBbmAkhir,
            status: 'Tersedia'
          }, { transaction: t });
        }
      }

      const waktuMasukSekarang = new Date();
      const tglKembaliAktual = formatTanggalLokal(waktuMasukSekarang);
      const jamKembaliAktual = formatJamLokal(waktuMasukSekarang);

      await booking.update(
        { 
          security_in_id, 
          km_masuk_manual, 
          km_masuk_gps, 
          waktu_masuk: waktuMasukSekarang, 
          estimasi_bbm_terpakai: estimasiBbmTerpakai,
          sisa_bbm_akhir: sisaBbmAkhir,
          tgl_kembali: tglKembaliAktual,
          jam_kembali: jamKembaliAktual,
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

  

  // DELETE /booking/:id
  // Draft/Cancelled: hapus langsung (belum ada data turunan berarti).
  // Completed: boleh dihapus juga (misal dari halaman Settlement), tapi
  // harus bersih-bersih dulu data turunannya (settlement, nota BBM, stop,
  // lampiran) dalam satu transaksi supaya tidak nyangkut FK constraint.
  async remove(req, res) {
    const t = await sequelize.transaction();
    try {
      const booking = await Booking.findByPk(req.params.id, { transaction: t });
      if (!booking) {
        await t.rollback();
        return res.status(404).json({ success: false, message: 'Booking tidak ditemukan' });
      }

      const bolehDihapus = ['Draft', 'Cancelled', 'Completed'];
      if (!bolehDihapus.includes(booking.status_booking)) {
        await t.rollback();
        return res.status(409).json({
          success: false,
          message: 'Booking dengan status ini tidak bisa dihapus. Hanya Draft, Cancelled, atau Completed yang bisa dihapus.'
        });
      }

      if (booking.status_booking === 'Completed') {
        await BookingSettlement.destroy({ where: { booking_id: booking.id }, transaction: t });
        await BookingFuelLog.destroy({ where: { booking_id: booking.id }, transaction: t });
        await BookingStop.destroy({ where: { booking_id: booking.id }, transaction: t });
        await BookingAttachment.destroy({ where: { booking_id: booking.id }, transaction: t });
      }

      await booking.destroy({ transaction: t });
      await t.commit();

      return res.status(200).json({ success: true, message: 'Booking berhasil dihapus' });
    } catch (error) {
      await t.rollback();
      return res.status(500).json({ success: false, message: error.message });
    }
  }
};