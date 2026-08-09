const express = require('express');
const router = express.Router();

const itemController = require('../../controllers/gudang/itemController');
const stockController = require('../../controllers/gudang/stokItemController');
const memoController = require('../../controllers/gudang/memoController');

// =========================
// 🔹 MASTER DATA
// =========================
router.get('/history', itemController.getHistory);
router.get('/categories', itemController.getUniqueCategories);

// =========================
// 🔹 MEMO
// =========================
router.post('/creatememo', memoController.createMemo);
router.post('/creatememoltx', memoController.createMemotoLeetex);
router.get('/listmemo', memoController.getAllMemos);

// =========================
// 🔹 EXPORT
// =========================
router.get('/export-date', itemController.exportInDate);

// =========================
// 🔹 STOCK
// =========================
router.get('/stock/summary', stockController.getSummary);
router.get('/stock/export', stockController.exportExcel);

// =========================
// 🔹 ACTION KHUSUS
// =========================
router.put('/receive/:id', itemController.receiveItem); // 🔥 FIX DISINI
router.get('/export-npb/:npb', itemController.exportNPB);

// =========================
// 🔹 CRUD
// =========================
router.post('/', itemController.create);
// =========================
// 🔹 NPB GABUNGAN (BY TANGGAL TERIMA)
// ==================================
router.get('/received-by-date', itemController.getReceivedByDate);
router.post('/export-npb-multiple', itemController.exportNPBMulti);

router.get('/', itemController.getAll);
router.put('/:id', itemController.update);
router.delete('/:id', itemController.delete);

// ⚠️ TARUH PALING BAWAH
router.get('/:id', itemController.getById);

module.exports = router;