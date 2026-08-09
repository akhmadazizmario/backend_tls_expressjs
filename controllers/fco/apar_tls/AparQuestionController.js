const { apar_questions_tls } = require('../../../models');


/**
 * GET all questions
 * GET /api/apartlsquestion
 */
exports.getAll = async (req, res) => {
  try {
    const data = await apar_questions_tls.findAll({
      order: [['id', 'ASC']]
    });

    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};


/**
 * CREATE question
 * POST /api/apar-questions
 */
exports.create = async (req, res) => {
  try {
    const { pertanyaan, is_active } = req.body;

    if (!pertanyaan) {
      return res.status(400).json({
        message: 'Pertanyaan wajib diisi'
      });
    }

    const data = await apar_questions_tls.create({
      pertanyaan,
      is_active: is_active ?? true
    });

    return res.status(201).json({
      message: 'Pertanyaan berhasil dibuat',
      data
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};


/**
 * UPDATE question
 * PUT /api/apar-questions/:id
 */
exports.update = async (req, res) => {
  try {
    const { id } = req.params;
    const { pertanyaan, is_active } = req.body;

    const question = await apar_questions_tls.findByPk(id);
    if (!question) {
      return res.status(404).json({
        message: 'Pertanyaan tidak ditemukan'
      });
    }

    await question.update({
      pertanyaan: pertanyaan ?? question.pertanyaan,
      is_active: is_active ?? question.is_active
    });

    return res.json({
      message: 'Pertanyaan berhasil diupdate',
      data: question
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};


/**
 * DELETE question
 * DELETE /api/apar-questions/:id
 */
exports.delete = async (req, res) => {
  try {
    const { id } = req.params;

    const question = await apar_questions_tls.findByPk(id);
    if (!question) {
      return res.status(404).json({
        message: 'Pertanyaan tidak ditemukan'
      });
    }

    // 🔥 HARD DELETE → DB akan cascade ke apar_tls_check
    await question.destroy();

    return res.json({
      message: 'Pertanyaan & data terkait berhasil dihapus'
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};
// exports.delete = async (req, res) => {
//   try {
//     const { id } = req.params;

//     const question = await apar_questions_tls.findByPk(id);
//     if (!question) {
//       return res.status(404).json({
//         message: 'Pertanyaan tidak ditemukan'
//       });
//     }

//     await question.destroy();

//     return res.json({
//       message: 'Pertanyaan berhasil dihapus'
//     });
//   } catch (err) {
//     console.error(err);
//     res.status(500).json({ message: 'Server error' });
//   }
// };
