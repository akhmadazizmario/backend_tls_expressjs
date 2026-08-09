const express = require('express');
const router = express.Router();
const ctrl = require('../../controllers/uac/userPageAccessController');

// HANYA ADMIN
router.get('/matrix', ctrl.getUserPageMatrix);
router.post('/update', ctrl.updateAccess);
router.post('/mass-update', ctrl.massUpdate);

module.exports = router;
