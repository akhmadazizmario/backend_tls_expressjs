const express = require('express');
const router = express.Router();
const { syncDataKemarin } = require('../controllers/sinkronisasi/indexController');

// Endpoint untuk trigger manual: GET /api/sync-kemarin
router.get('/sync-kemarin', syncDataKemarin);

module.exports = router;