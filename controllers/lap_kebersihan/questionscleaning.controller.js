const { Questionscleaning, Categoriescleaning, sequelize } = require('../../models');

exports.create = async (req, res) => {
  const t = await sequelize.transaction(); // ✅ BENAR
  try {
    const { category_ids, questions } = req.body;

    if (!category_ids?.length || !questions?.length) {
      return res.status(400).json({ message: "Data tidak lengkap." });
    }

    const dataToInsert = [];

    questions.forEach((q) => {
      const trimmedQ = q.trim();
      if (trimmedQ !== "") {
        category_ids.forEach((catId) => {
          dataToInsert.push({
            category_id: parseInt(catId),
            question_text: trimmedQ,
            is_active: true
          });
        });
      }
    });

    await Questionscleaning.bulkCreate(dataToInsert, { transaction: t });

    await t.commit();

    return res.status(201).json({
      success: true,
      message: `${dataToInsert.length} data berhasil disimpan.`
    });

  } catch (error) {
    if (t) await t.rollback();
    console.error("LOG ERROR BACKEND:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Internal Server Error"
    });
  }
};

// 🔹 CREATE QUESTION
// exports.create = async (req, res) => {
//   try {
//     const { category_id, question_text } = req.body;

//     if (!question_text) {
//       return res.status(400).json({ message: 'Question text is required' });
//     }

//     const question = await Questionscleaning.create({
//       category_id,
//       question_text
//     });

//     res.status(201).json({
//       message: 'Question created successfully',
//       data: question
//     });

//   } catch (error) {
//     res.status(500).json({ error: error.message });
//   }
// };


// 🔹 GET ALL QUESTIONS
exports.findAll = async (req, res) => {
  try {
    const questions = await Questionscleaning.findAll({
      include: [
        {
          model: Categoriescleaning,
          as: 'category',
          attributes: ['id', 'name']
        }
      ],
      order: [['createdAt', 'DESC']]
    });

    res.json(questions);

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};


// 🔹 GET QUESTION BY ID
exports.findOne = async (req, res) => {
  try {
    const { id } = req.params;

    const question = await Questionscleaning.findByPk(id, {
      include: [
        {
          model: Categoriescleaning,
          as: 'category',
          attributes: ['id', 'name']
        }
      ]
    });

    if (!question) {
      return res.status(404).json({ message: 'Question not found' });
    }

    res.json(question);

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};


// 🔹 UPDATE QUESTION
exports.update = async (req, res) => {
  try {
    const { id } = req.params;
    const { category_id, question_text, is_active } = req.body;

    const question = await Questionscleaning.findByPk(id);

    if (!question) {
      return res.status(404).json({ message: 'Question not found' });
    }

    await question.update({
      category_id,
      question_text,
      is_active
    });

    res.json({
      message: 'Question updated successfully',
      data: question
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};


// 🔹 DELETE QUESTION (Hard Delete)
exports.delete = async (req, res) => {
  try {
    const { id } = req.params;

    const question = await Questionscleaning.findByPk(id);

    if (!question) {
      return res.status(404).json({ message: 'Question not found' });
    }

    await question.destroy();

    res.json({ message: 'Question deleted successfully' });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};