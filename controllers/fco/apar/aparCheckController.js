const {
  AparCheck,
  AparCheckDetail,
  AparCheckAnswer,
  sequelize
} = require('../../../models');

// exports.createCheck = async (req, res) => {
//   const t = await sequelize.transaction();

//   try {
//     const { tanggal, user_id, items } = req.body;

//     const check = await AparCheck.create(
//       { tanggal, user_id },
//       { transaction: t }
//     );

//     for (const item of items) {
//       const detail = await AparCheckDetail.create({
//         apar_check_id: check.id,
//         apar_id: item.apar_id,
//         kondisi: item.kondisi,
//         kerusakan: item.kerusakan
//       }, { transaction: t });

//       if (item.answers?.length) {
//         await AparCheckAnswer.bulkCreate(
//           item.answers.map(a => ({
//             apar_check_detail_id: detail.id,
//             apar_question_id: a.question_id,
//             jawaban: a.jawaban
//           })),
//           { transaction: t }
//         );
//       }
//     }

//     await t.commit();
//     res.json({ message: 'Checklist APAR berhasil disimpan' });
//   } catch (err) {
//     await t.rollback();
//     res.status(500).json({ error: err.message });
//   }
// };


exports.createCheck = async (req, res) => {
  const t = await sequelize.transaction();

  try {
    const { tanggal, user_id, items } = req.body;

    // ===============================
    // 1️⃣ CEK APAKAH ADA APAR YANG SUDAH DI-CEK DI TANGGAL INI
    // ===============================
    for (const item of items) {
      const exists = await AparCheckDetail.findOne({
        include: [{
          model: AparCheck,
          where: { tanggal }
        }],
        where: {
          apar_id: item.apar_id
        },
        transaction: t
      });

      if (exists) {
        await t.rollback();
        return res.status(400).json({
          message: `APAR sudah dicek pada tanggal ${tanggal}. Silakan cek kembali besok.`
        });
      }
    }

    // ===============================
    // 2️⃣ BUAT HEADER CHECK
    // ===============================
    const check = await AparCheck.create(
      { tanggal, user_id },
      { transaction: t }
    );

    // ===============================
    // 3️⃣ SIMPAN DETAIL & JAWABAN
    // ===============================
    for (const item of items) {
      const detail = await AparCheckDetail.create({
        apar_check_id: check.id,
        apar_id: item.apar_id,
        kerusakan: item.kerusakan
      }, { transaction: t });

      if (item.answers?.length) {
        await AparCheckAnswer.bulkCreate(
          item.answers.map(a => ({
            apar_check_detail_id: detail.id,
            apar_question_id: a.question_id,
            jawaban: a.jawaban
          })),
          { transaction: t }
        );
      }
    }

    await t.commit();
    res.json({
      message: 'Checklist APAR berhasil disimpan'
    });

  } catch (err) {
    await t.rollback();
    res.status(500).json({ error: err.message });
  }
};


exports.getDailyRecap = async (req, res) => {
  try {
    const { start, end } = req.query;

    const data = await AparCheck.findAll({
      where: {
        tanggal: {
          [require('sequelize').Op.between]: [start, end]
        }
      },
      include: [{
        model: AparCheckDetail,
        attributes: ['kondisi']
      }]
    });

    const recap = data.map(d => ({
      tanggal: d.tanggal,
      total: d.AparCheckDetails.length,
      ok: d.AparCheckDetails.filter(x => x.kondisi === 'OK').length,
      not_ok: d.AparCheckDetails.filter(x => x.kondisi !== 'OK').length
    }));

    res.json(recap);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.deleteCheck = async (req, res) => {
  try {
    const { id } = req.params;

    await AparCheck.destroy({ where: { id } });

    res.json({ message: 'Rekap APAR berhasil dihapus' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
