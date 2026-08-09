const express = require('express');
const router = express.Router();
const komentarController = require('../../controllers/komentarkomplainit/komentarKomplainItController');
// const authMiddleware = require('../middleware/authMiddleware');

// GET semua komentar untuk 1 komplain
router.get('/:komplainId',  komentarController.listKomentar);

// POST komentar baru
router.post('/:komplainId', komentarController.tambahKomentar);

// DELETE komentar (opsional)
router.delete('/:id', komentarController.hapusKomentar);

module.exports = router;
