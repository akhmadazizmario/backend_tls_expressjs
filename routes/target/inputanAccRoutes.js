const express = require('express');
const router = express.Router();

const {
  getInputanAcc,
  getRiwayatXPO,
  createInputanAcc,
  updateInputanAcc,
  deleteInputanAcc,
} = require('../../controllers/target/inputanAccController');

// GET
router.get('/', getInputanAcc);

// RIWAYAT xPO
router.get("/riwayat/xpo", getRiwayatXPO);

// CREATE
router.post('/', createInputanAcc);

// UPDATE
router.put('/:id', updateInputanAcc);

// DELETE
router.delete('/:id', deleteInputanAcc);

module.exports = router;
