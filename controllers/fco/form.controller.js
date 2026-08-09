const { Form, Question, Option, Response, Answer } = require('../../models');
const { Op } = require('sequelize');
const ExcelJS = require('exceljs');
const { sql, hrPoolPromise } = require("../../config/mssql3");

exports.getForms = async (req, res) => {
  try {
    const forms = await Form.findAll({
      order: [["createdAt", "DESC"]]
    });

    res.json(forms);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
};


/**
 * CREATE FORM + QUESTIONS + OPTIONS
 */
// exports.createForm = async (req, res) => {
//   try {
//     const { title, description, questions } = req.body;

//     if (!title || !questions) {
//       return res.status(400).json({ message: "Data tidak lengkap" });
//     }

//     const form = await Form.create({ title, description });

//     for (const q of questions) {
//       const question = await Question.create({
//         formId: form.id,
//         text: q.text,
//         type: q.type
//       });

//       if (q.options && q.options.length > 0) {
//         for (const opt of q.options) {
//           await Option.create({
//             questionId: question.id,
//             text: opt
//           });
//         }
//       }
//     }

//     res.json({
//       success: true,
//       form_id: form.id
//     });
//   } catch (err) {
//     console.error(err);
//     res.status(500).json({ message: "Server error" });
//   }
// };


exports.createForm = async (req, res) => {
  try {
    const { title, description, questions } = req.body;

    if (!title) {
      return res.status(400).json({ message: "Judul wajib diisi" });
    }

    const form = await Form.create({ title, description });

    /**
     * 🔒 PERTANYAAN WAJIB OTOMATIS
     * Pertanyaan pertama = NIK
     */
    const nikQuestion = await Question.create({
      formId: form.id,
      text: "NIK",
      type: "essay",
      is_required: true,
      is_system: true // optional (penanda pertanyaan sistem)
    });

    /**
     * Pertanyaan dari admin (lanjutan)
     */
    if (questions && questions.length > 0) {
      for (const q of questions) {
        const question = await Question.create({
          formId: form.id,
          text: q.text,
          type: q.type
        });

        if (q.options && q.options.length > 0) {
          for (const opt of q.options) {
            await Option.create({
              questionId: question.id,
              text: opt
            });
          }
        }
      }
    }

    res.json({
      success: true,
      form_id: form.id
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
};


/**
 * SUBMIT FORM
 */
exports.submitForm = async (req, res) => {
  try {
    const formId = Number(req.params.id);
    const { respondent_name, answers } = req.body;

    // ===============================
    // 1️⃣ VALIDASI AWAL
    // ===============================
    if (!Array.isArray(answers) || answers.length === 0) {
      return res.status(400).json({
        message: "Jawaban tidak boleh kosong."
      });
    }

    if (!respondent_name || !respondent_name.trim()) {
      return res.status(400).json({
        message: "Nama responden wajib diisi."
      });
    }

    // ===============================
    // 2️⃣ AMBIL PERTANYAAN NIK
    // ===============================
    const nikQuestion = await Question.findOne({
      where: {
        formId,
        text: "NIK"
      }
    });

    if (!nikQuestion) {
      return res.status(500).json({
        message: "Konfigurasi form bermasalah (pertanyaan NIK tidak ditemukan)."
      });
    }

    // ===============================
    // 3️⃣ AMBIL JAWABAN NIK
    // ===============================
    const nikAnswer = answers.find(
      a => Number(a.question_id) === nikQuestion.id
    );

    if (!nikAnswer || !nikAnswer.essay_answer?.trim()) {
      return res.status(400).json({
        message: "Nomor Induk Kepegawaian wajib diisi."
      });
    }

    const nik = nikAnswer.essay_answer.trim();

    // ===============================
    // 4️⃣ VALIDASI KE HRDB
    // ===============================
    const pool = await hrPoolPromise;
    const request = pool.request();
    request.input("NIK_INPUT", sql.NVarChar, nik);

    const sqlQuery = `
      SELECT TOP 1
        m.xNo   AS NIK_Karyawan,
        m.xName AS Nama_Karyawan
      FROM ht_empl m WITH(NOLOCK)
      INNER JOIN ht_empl_pact p WITH(NOLOCK) ON p.mID = m.sID
      WHERE
        m.xNo = @NIK_INPUT
        AND m.xDimis BETWEEN 1 AND 10
        AND p.xIsDef = 1
        AND (p.xEDate >= GETDATE() OR p.xIsLong = 1)
    `;

    const result = await request.query(sqlQuery);

    if (result.recordset.length === 0) {
      return res.status(403).json({
        message: "Nomor Induk Kepegawaian tidak valid atau karyawan tidak aktif."
      });
    }

    const namaHR = result.recordset[0].Nama_Karyawan;

    // ===============================
    // 5️⃣ VALIDASI NAMA vs HRDB
    // ===============================
    const normalize = str =>
      str.toLowerCase().replace(/\s+/g, " ").trim();

    if (normalize(respondent_name) !== normalize(namaHR)) {
      return res.status(403).json({
        message: "Nama tidak sesuai dengan Nomor Induk Kepegawaian yang dimasukkan."
      });
    }

    // ===============================
    // 6️⃣ CEK DUPLIKASI SUBMIT (INTI SOALMU)
    // ===============================
    const existingResponse = await Response.findOne({
      where: {
        formId,
        nik
      }
    });

    if (existingResponse) {
      return res.status(409).json({
        message:
          "Anda sudah pernah mengisi form ini. Setiap responden hanya dapat mengisi satu kali untuk form yang sama."
      });
    }

    // ===============================
    // 7️⃣ SIMPAN RESPONSE
    // ===============================
    const response = await Response.create({
      formId,
      nik,
      respondent_name: namaHR // pakai nama resmi HR
    });

    // ===============================
    // 8️⃣ SIMPAN JAWABAN
    // ===============================
    for (const a of answers) {
      await Answer.create({
        responseId: response.id,
        questionId: a.question_id,
        optionId: a.option_id || null,
        essay_answer: a.essay_answer || null
      });
    }

    // ===============================
    // 9️⃣ SUKSES
    // ===============================
    res.json({
      success: true,
      message: "Form berhasil dikirim.",
      nama: namaHR
    });

  } catch (err) {
    console.error("❌ SUBMIT FORM ERROR:", err);
    res.status(500).json({
      message: "Terjadi kesalahan pada server. Silakan coba kembali."
    });
  }
};


// exports.submitForm = async (req, res) => {
//   try {
//     const formId = req.params.id;
//     const { respondent_name, answers } = req.body;

//     if (!answers || answers.length === 0) {
//       return res.status(400).json({ message: "Jawaban kosong" });
//     }

//     const response = await Response.create({
//       formId,
//       respondent_name
//     });

//     for (const a of answers) {
//       await Answer.create({
//         responseId: response.id,
//         questionId: a.question_id,
//         optionId: a.option_id || null,
//         essay_answer: a.essay_answer || null
//       });
//     }

//     res.json({ success: true });
//   } catch (err) {
//     console.error(err);
//     res.status(500).json({ message: "Server error" });
//   }
// };





/**
 * GET RESULT (PERSENTASE) - FIXED SINKRON 820
 */
exports.getResult = async (req, res) => {
  try {
    const formId = req.params.id;

    // 1. Ambil Form
    const form = await Form.findByPk(formId);
    if (!form) {
      return res.status(404).json({ message: "Form tidak ditemukan" });
    }

    // 2. AMBIL ACUAN UTAMA DARI TABEL RESPONSE (Ini yang menjamin angka 820)
    const responses = await Response.findAll({
      where: { formId },
      attributes: ["id", "respondent_name", "nik"],
      order: [['id', 'ASC']] 
    });

    const totalActualRespondents = responses.length; // Angka ini akan jadi 820
    const respondents = responses.map(r => r.respondent_name || "Anonim");

    // 3. Ambil Pertanyaan dan Opsi
    const questions = await Question.findAll({
      where: { formId },
      include: [{ model: Option }]
    });

    const questionResults = [];

    for (const q of questions) {
      // Ambil semua jawaban untuk pertanyaan spesifik ini
      const allAnswersForThisQuestion = await Answer.findAll({
        where: { questionId: q.id },
        include: [{ model: Response, attributes: ["respondent_name"] }]
      });

      if (q.type === "essay") {
        questionResults.push({
          question: q.text,
          type: "essay",
          total: allAnswersForThisQuestion.length,
          answers: allAnswersForThisQuestion.map(a => ({
            name: a.Response?.respondent_name || "Anonim",
            answer: a.essay_answer || "(kosong)"
          }))
        });
      } else {
        const options = [];
        for (const opt of q.Options) {
          // Filter jawaban yang memilih opsi ini
          const filtered = allAnswersForThisQuestion.filter(a => a.optionId === opt.id);

          options.push({
            option: opt.text,
            count: filtered.length,
            // PERSENTASE: Dihitung dari total responden asli (820), bukan total jawaban masuk
            percentage: totalActualRespondents === 0 
              ? 0 
              : ((filtered.length / totalActualRespondents) * 100).toFixed(1),
            respondents: filtered.map(a => a.Response?.respondent_name || "Anonim")
          });
        }

        questionResults.push({
          question: q.text,
          type: q.type,
          // Total di sini adalah berapa orang yang menjawab pertanyaan ini
          total: allAnswersForThisQuestion.length, 
          options
        });
      }
    }

    // 4. Kirim Response ke Frontend
    res.json({
      title: form.title,
      description: form.description,
      totalRespondents: totalActualRespondents, // Tampilan Dashboard akan jadi 820
      respondents, // Daftar nama (820 nama)
      questions: questionResults
    });

  } catch (err) {
    console.error("GET RESULT ERROR:", err);
    res.status(500).json({ message: "Gagal mengambil hasil survey" });
  }
};


// exports.deleteForm = async (req, res) => {
//   await Form.destroy({ where: { id: req.params.id } });
//   res.json({ success: true });
// };
exports.deleteForm = async (req, res) => {
  try {
    const form = await Form.findByPk(req.params.id);

    if (!form) {
      return res.status(404).json({ message: "Form tidak ditemukan" });
    }

    await form.destroy(); // ⬅️ trigger CASCADE di DB

    res.json({ success: true });
  } catch (err) {
    console.error("DELETE FORM ERROR:", err);
    res.status(500).json({
      message: "Gagal menghapus form"
    });
  }
};


exports.getFormDetail = async (req, res) => {
  try {
    const formId = req.params.id;

    const form = await Form.findByPk(formId, {
      include: [
        {
          model: Question,
          include: [Option]
        }
      ]
    });

    if (!form) {
      return res.status(404).json({ message: "Form tidak ditemukan" });
    }

    res.json({
      id: form.id,
      title: form.title,
      description: form.description,
      questions: form.Questions.map(q => ({
        id: q.id,
        text: q.text,
        type: q.type,
        options: q.Options.map(o => ({
          id: o.id,
          text: o.text
        }))
      }))
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
};

exports.exportResultExcel = async (req, res) => {
  try {
    const formId = req.params.id;

    const form = await Form.findByPk(formId);
    if (!form) {
      return res.status(404).json({ message: 'Form tidak ditemukan' });
    }

    // Ambil semua pertanyaan
    const questions = await Question.findAll({
      where: { formId },
      order: [['id', 'ASC']]
    });

    // Ambil response + answer
    const responses = await Response.findAll({
      where: { formId },
      include: [
        {
          model: Answer,
          include: [{ model: Option }]
        }
      ],
      order: [['id', 'ASC']]
    });

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Hasil Survey');

    // ===============================
    // HEADER DINAMIS
    // ===============================
    const columns = [
      { header: 'No', key: 'no', width: 5 },
      { header: 'Responden', key: 'respondent', width: 25 }
    ];

    questions.forEach((q, index) => {
      columns.push({
        header: `Q${index + 1}: ${q.text}`,
        key: `q_${q.id}`,
        width: 40
      });
    });

    sheet.columns = columns;

    // ===============================
    // ISI DATA
    // ===============================
    let no = 1;

    responses.forEach(r => {
      const row = {
        no: no++,
        respondent: r.respondent_name || 'Anonim'
      };

      // default kosong
      questions.forEach(q => {
        row[`q_${q.id}`] = '';
      });

      // isi jawaban
      r.Answers.forEach(a => {
        row[`q_${a.questionId}`] =
          a.essay_answer ||
          a.Option?.text ||
          '';
      });

      sheet.addRow(row);
    });

    // Style header
    sheet.getRow(1).font = { bold: true };

    // Download
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="hasil-survey-${form.title}.xlsx"`
    );

    await workbook.xlsx.write(res);
    res.end();

  } catch (err) {
    console.error('EXPORT EXCEL ERROR:', err);
    res.status(500).json({ message: 'Gagal export excel' });
  }
};
