const express = require("express");
const router = express.Router();
const multer = require("multer");
const transporter = require("../../config/gmail");

const upload = multer({
  storage: multer.memoryStorage()
});

router.post(
  "/send-summary-email",
  upload.single("file"),
  async (req, res) => {
    try {

      console.log("BODY:", req.body);
      console.log("FILE:", req.file);
      console.log("EMAIL:", process.env.GMAIL_FROM_ADDRESS);

      // ============================================================
      // AMBIL PERIODE DARI FRONTEND (Gunakan fallback jika undefined)
      // ============================================================
      const txtPeriode = req.body.periode || "Semua Periode";

      await transporter.sendMail({
        from: `"REMINDER REPORT LINKING PT. TRI LESTARI SANDANG INDUSTRI - Linking Report" <${process.env.GMAIL_FROM_ADDRESS}>`,

        //to: "teguh.p@tlsi.co.id",
        to: "langel@tlsi.co.id",
        //cc: [ "aziz.m@tlsi.co.id"],
        cc: [ "target@tlsi.co.id", "anggun.ppc@tlsi.co.id", 
          "teguh.p@tlsi.co.id", "aziz.m@tlsi.co.id", 
          "firda.ppc@tlsi.co.id", "admlinkingc@tlsi.co.id", 
          "admlinkingd@tlsi.co.id", "admlinking@tlsi.co.id", 
          "andres.ppc@tlsi.co.id", "rizza.ppc@tlsi.co.id",
          "nendya.putra@tlsi.co.id"],

        // Menggunakan variabel txtPeriode yang baru
        subject: `Linking Production Report - ${txtPeriode}`,
        html: `
          <div style="font-family: Arial, sans-serif; font-size: 14px; color: #333;">
          
            <p>Hi,</p>

            <p>
              Please find attached the Linking Production Report 
              for <b>${txtPeriode}</b>.
            </p>

            <p>
              This report has been generated and sent automatically by the system.
            </p>

            <br/>

            <p>
              Best regards,<br/>
              <b>Linking Report</b><br/>
              PT. TRI LESTARI SANDANG INDUSTRI
            </p>

          </div>
        `,

        attachments: [
          {
            filename: req.file.originalname,
            content: req.file.buffer
          }
        ]
      });

      res.json({
        success: true,
        message: "Email sent successfully"
      });

    } catch (err) {

      console.error("ERROR ASLI:");
      console.error(err);

      res.status(500).json({
        success: false,
        message: err.message,
        stack: err.stack
      });
    }
  }
);

module.exports = router;