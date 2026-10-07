'use strict';
const router = require('express').Router();

const mobilTlsController = require('../../controllers/car_booking/mobilTlsController');
const daftarTempatTujuanController = require('../../controllers/car_booking/daftarTempatTujuanController');
const servisKendaraanController = require('../../controllers/car_booking/servisKendaraanController');
const bookingController = require('../../controllers/car_booking/Bookingcontroller');
const bookingStopController = require('../../controllers/car_booking/bookingStopController');
const bookingAttachmentController = require('../../controllers/car_booking/bookingAttachmentController');
const bookingFuelLogController = require('../../controllers/car_booking/bookingFuelLogController');
const bookingSettlementController = require('../../controllers/car_booking/bookingSettlementController');
const uploadCarbook = require('../../middleware/uploadCarbook'); // sesuaikan jumlah '../' dengan lokasi folder routes kamu

/* =========================================================
 * MASTER DATA: MOBIL TLS
 * ========================================================= */
router.get('/mobil', mobilTlsController.getAll);
router.get('/mobil/:id', mobilTlsController.getById);
router.post('/mobil', mobilTlsController.create);
router.put('/mobil/:id', mobilTlsController.update);
router.patch('/mobil/:id/status', mobilTlsController.updateStatus);
router.delete('/mobil/:id', mobilTlsController.remove);

/* =========================================================
 * MASTER DATA: DAFTAR TEMPAT TUJUAN
 * ========================================================= */
router.get('/tujuan', daftarTempatTujuanController.getAll);
router.get('/tujuan/:id', daftarTempatTujuanController.getById);
router.post('/tujuan', daftarTempatTujuanController.create);
router.put('/tujuan/:id', daftarTempatTujuanController.update);
router.delete('/tujuan/:id', daftarTempatTujuanController.remove);

/* =========================================================
 * SERVIS KENDARAAN
 * ========================================================= */
router.get('/servis', servisKendaraanController.getAll);
router.get('/servis/:id', servisKendaraanController.getById);
router.post('/servis', servisKendaraanController.create);
router.put('/servis/:id', servisKendaraanController.update);
router.patch('/servis/:id/selesai', servisKendaraanController.selesai);
router.delete('/servis/:id', servisKendaraanController.remove);

/* =========================================================
 * BOOKING - CORE & WORKFLOW APPROVAL
 * ========================================================= */
router.get('/booking', bookingController.getAll);
router.get('/booking/:id', bookingController.getById);
router.get('/booking/by-kode/:kode_booking', bookingController.getByKode);
router.get('/booking/:id/surat-jalan', bookingController.getSuratJalan);
router.post('/booking', bookingController.create);
router.put('/booking/:id', bookingController.update);
router.delete('/booking/:id', bookingController.remove);

router.patch('/booking/:id/cancel', bookingController.cancel);
router.patch('/booking/:id/ga-approval', bookingController.gaApproval);
router.patch('/booking/:id/finance-approval', bookingController.financeApproval);
router.patch('/booking/:id/manager-approval', bookingController.managerApproval);
router.patch('/booking/:id/checkpoint-out', bookingController.checkpointOut);
router.patch('/booking/:id/checkpoint-in', bookingController.checkpointIn);
router.patch('/booking/:id/driver-payout', bookingController.driverPayout);
router.patch('/booking/:id/return-time', bookingController.updateReturnTime);

/* =========================================================
 * BOOKING STOPS (perhentian selama perjalanan)
 * ========================================================= */
router.get('/booking/:bookingId/stops', bookingStopController.getAllByBooking);
router.post('/booking/:bookingId/stops', bookingStopController.create);
router.put('/stops/:id', bookingStopController.update);
router.delete('/stops/:id', bookingStopController.remove);

/* =========================================================
 * BOOKING ATTACHMENTS (foto bukti)
 * ========================================================= */
router.get('/booking/:bookingId/attachments', bookingAttachmentController.getAllByBooking);
router.post( '/booking/:bookingId/attachments', uploadCarbook.array('foto', 10), bookingAttachmentController.create);
router.delete('/attachments/:id', bookingAttachmentController.remove);

/* =========================================================
 * BOOKING FUEL LOGS (catatan isi BBM)
 * ========================================================= */
router.get('/booking/:bookingId/fuel-logs', bookingFuelLogController.getAllByBooking);
router.post('/booking/:bookingId/fuel-logs', bookingFuelLogController.create);
router.put('/fuel-logs/:id', bookingFuelLogController.update);
router.delete('/fuel-logs/:id', bookingFuelLogController.remove);

/* =========================================================
 * BOOKING SETTLEMENT (penyelesaian biaya vs kasbon)
 * ========================================================= */
router.get('/booking/:bookingId/settlement', bookingSettlementController.getByBooking);
router.post('/booking/:bookingId/settlement/generate', bookingSettlementController.generate);
router.patch('/settlement/:id/selesaikan', bookingSettlementController.selesaikan);
router.delete('/settlement/:id', bookingSettlementController.hapus);

module.exports = router;