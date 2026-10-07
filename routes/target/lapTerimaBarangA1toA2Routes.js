const express = require("express");
const router = express.Router();

// const {
//     getQtyPenerimaanBarang
// } = require("../../controllers/target/lapTerimaBarangA1toA2");
const Controller = require("../../controllers/target/lapTerimaBarangA1toA2");

// GET
router.get("/penerimaan-barang", Controller.getQtyPenerimaanBarang);
router.get("/penerimaan-barang-qty", Controller.getQtyPenerimaanBarangExp);

router.get("/aksesoris", Controller.getAksesorisPerlengkapan);
router.get("/warehouse-gabungan", Controller.getQtyPenerimaanBarangGabungan);
router.get("/export-excel", Controller.exportExcelWarehouse);

module.exports = router;
