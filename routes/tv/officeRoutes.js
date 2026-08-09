const express = require('express');
const router = express.Router();
const controller = require('../../controllers/tv/OfficeController');

const {
  getJmlKaryawanOffice
} = require("../../controllers/tv/jmlKaryawanOfficeController");

// ================================
// OFFICE
// ================================
router.get("/jml-karyawan", getJmlKaryawanOffice);
// GET ALL
router.get("/laporan-office", controller.laporanOffice);
// idp lining
router.get("/idp-lining-office", controller.getIdpLiningOffice);


module.exports = router;
