const express = require("express");
const router = express.Router();
const employeeController = require("../../controllers/pkwthrd/employeeController"); // Sesuaikan path controller Anda


router.get("/", employeeController.getEmployees);
// Route untuk sinkronisasi harian karyawan aktif & non-aktif
router.post("/sync", employeeController.syncEmployees);
// Route untuk update tanggal kontrak baru
router.put("/update-contract", employeeController.updateContractDates);

router.get("/karyawan/:xNO", employeeController.getEmployeeByNO);
router.put("/karyawan/:xNO/ttd", employeeController.updateEmployeeSignature);

// employeeRoutes.js — tambahan
router.get("/karyawan/:xNO/preview", employeeController.getContractPreview);
router.get("/view-file", employeeController.viewContractFile);
router.post("/karyawan/:xNO/submit", employeeController.submitSignedContract);

router.get("/download-all", employeeController.downloadAllContracts);

router.get("/export-excel", employeeController.exportSignedReportExcel)

module.exports = router;