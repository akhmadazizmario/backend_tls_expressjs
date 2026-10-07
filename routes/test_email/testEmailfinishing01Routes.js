const express = require("express");
const router = express.Router();
const multer = require("multer");
const transporter = require("../../config/gmail");

const upload = multer({
  storage: multer.memoryStorage()
});

router.post(
  "/send-summary-email",
  upload.array("files"),
  async (req, res) => {
    try {

      console.log("BODY:", req.body);
      console.log("FILES:", req.files);
      console.log("EMAIL:", process.env.GMAIL_FROM_ADDRESS);

      const txtPeriode = req.body.periode || "Semua Periode";

      if (!req.files || req.files.length === 0) {
        return res.status(400).json({
          success: false,
          message: "Tidak ada file yang diterima"
        });
      }

      await transporter.sendMail({
        from: `"REMINDER REPORT ALL FINISHING PT. TRI LESTARI SANDANG INDUSTRI - Finishing Report" <${process.env.GMAIL_FROM_ADDRESS}>`,

        //to: "aziz.m@tlsi.co.id",
        to: "langel@tlsi.co.id",

        // cc: [
        //   "aziz.m@tlsi.co.id"
        // ],

        cc: [
         "target@tlsi.co.id",
         "anggun.ppc@tlsi.co.id",
         "teguh.p@tlsi.co.id",
         "aziz.m@tlsi.co.id",
         "firda.ppc@tlsi.co.id",
         "adm.finishing@tlsi.co.id",
         "admfinishingb@tlsi.co.id",
         "andres.ppc@tlsi.co.id",
         "rizza.ppc@tlsi.co.id",
         "nendya.putra@tlsi.co.id"
        ],

        subject: `Finishing Production Report - ${txtPeriode}`,

        html: `
          <div style="font-family: Arial, sans-serif; font-size: 14px; color: #333;">
            
            <p>Hi,</p>

            <p>
              Please find attached the Finishing Production Report
              for <b>${txtPeriode}</b>.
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

        attachments: req.files.map(file => ({
          filename: file.originalname,
          content: file.buffer
        }))
      });

      res.json({
        success: true,
        message: "Email sent successfully",
        totalFiles: req.files.length
      });

    } catch (err) {

      console.error("=================================");
      console.error("ERROR ASLI:");
      console.error(err);
      console.error("=================================");

      res.status(500).json({
        success: false,
        message: err.message,
        stack: err.stack
      });
    }
  }
);

module.exports = router;

// const express = require("express");
// const router = express.Router();
// const multer = require("multer");
// const transporter = require("../../config/gmail");

// const upload = multer({
//   storage: multer.memoryStorage()
// });

// router.post(
//   "/send-summary-email",
//   upload.single("file"),
//   async (req, res) => {
//     try {

//       console.log("BODY:", req.body);
//       console.log("FILE:", req.file);
//       console.log("EMAIL:", process.env.GMAIL_FROM_ADDRESS);

//       // ============================================================
//       // AMBIL PERIODE DARI FRONTEND (Gunakan fallback jika undefined)
//       // ============================================================
//       const txtPeriode = req.body.periode || "Semua Periode";

//       await transporter.sendMail({
//         from: `"PT. TRI LESTARI SANDANG INDUSTRI - Finishing Report" <${process.env.GMAIL_FROM_ADDRESS}>`,

//         to: "teguh.p@tlsi.co.id",
//         //to: "langel@tlsi.co.id",
//         cc: [ "aziz.m@tlsi.co.id"],
//         //cc: [ "target@tlsi.co.id", "anggun.ppc@tlsi.co.id", "teguh.p@tlsi.co.id", "aziz.m@tlsi.co.id", "firda.ppc@tlsi.co.id", "adm.finishing@tlsi.co.id", "admfinishingb@tlsi.co.id", "andres.ppc@tlsi.co.id"],

//         // Menggunakan variabel txtPeriode yang baru
//         subject: `Finishing Production Report - ${txtPeriode}`,
//         html: `
//           <div style="font-family: Arial, sans-serif; font-size: 14px; color: #333;">
          
//             <p>Hi,</p>

//             <p>
//               Please find attached the Finishing Production Report 
//               for <b>${txtPeriode}</b>.
//             </p>

//             <p>
//               This report has been generated and sent automatically by the system.
//             </p>

//             <br/>

//             <p>
//               Best regards,<br/>
//               <b>Finishing Report</b><br/>
//               PT. TRI LESTARI SANDANG INDUSTRI
//             </p>

//           </div>
//         `,

//         attachments: [
//           {
//             filename: req.file.originalname,
//             content: req.file.buffer
//           }
//         ]
//       });

//       res.json({
//         success: true,
//         message: "Email sent successfully"
//       });

//     } catch (err) {

//       console.error("ERROR ASLI:");
//       console.error(err);

//       res.status(500).json({
//         success: false,
//         message: err.message,
//         stack: err.stack
//       });
//     }
//   }
// );

// module.exports = router;