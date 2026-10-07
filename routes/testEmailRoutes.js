const express = require("express");
const router = express.Router();
const multer = require("multer");
const transporter = require("../config/gmail");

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

      await transporter.sendMail({
        from: `"REMINDER SUMMARY REPORT FINISHING PT. TRI LESTARI SANDANG INDUSTRI - Finishing Report" <${process.env.GMAIL_FROM_ADDRESS}>`,

        //to: "teguh.p@tlsi.co.id",
        to: "langel@tlsi.co.id",
        //cc: [ "aziz.m@tlsi.co.id"],
        cc: [ "target@tlsi.co.id", "anggun.ppc@tlsi.co.id", "teguh.p@tlsi.co.id", "aziz.m@tlsi.co.id", "firda.ppc@tlsi.co.id", "adm.finishing@tlsi.co.id", "admfinishingb@tlsi.co.id", "rizza.ppc@tlsi.co.id", "nendya.putra@tlsi.co.id"],

        subject: `Finishing Production Summary Report - ${req.body.tanggal}`,
        html: `
          <div style="font-family: Arial, sans-serif; font-size: 14px; color: #333;">

            <p>Hi,</p>

            <p>
              Please find attached the Finishing Production Summary Report 
              for <b>${req.body.tanggal}</b>.
            </p>

            <p>
              This report has been generated and sent automatically by the system.
            </p>

            <br/>

            <p>
              Best regards,<br/>
              <b>Finishing Report</b><br/>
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