const {
  apar_tls_check,
  apar_questions_tls,
  apar_tls,
  sequelize
} = require('../../../models');

const { Op, fn, col } = require('sequelize');
const ExcelJS = require("exceljs");
const dayjs = require("dayjs");
const puppeteer = require('puppeteer');

const fs = require('fs');
const path = require('path');

/**
 * POST /api/apar-check
 * body:
 * {
 *   apar_id: 1,
 *   tanggal: "2026-01-09",
 *   answers: [
 *     { question_id: 1, jawaban: true },
 *     { question_id: 2, jawaban: false }
 *   ]
 * }
 */
exports.create = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { apar_id, tanggal, answers } = req.body;

    if (!apar_id || !tanggal || !Array.isArray(answers)) {
      return res.status(400).json({
        message: 'Data checklist tidak lengkap'
      });
    }

    // 🔐 VALIDASI: 1 APAR 1x cek per hari
    const exists = await apar_tls_check.findOne({
      where: { apar_id, tanggal }
    });

    if (exists) {
      return res.status(400).json({
        message: 'APAR ini sudah dicek pada tanggal tersebut'
      });
    }

    // 🔁 Insert bulk
    for (const item of answers) {
      await apar_tls_check.create({
        apar_id,
        question_id: item.question_id,
        tanggal,
        jawaban: item.jawaban
      }, { transaction: t });
    }

    await t.commit();

    res.status(201).json({
      message: 'Checklist APAR berhasil disimpan'
    });
  } catch (err) {
    await t.rollback();
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

/**
 * GET /api/apar-check/:apar_id/:tanggal
 */
exports.detail = async (req, res) => {
  try {
    const { apar_id, tanggal } = req.params;

    const data = await apar_tls_check.findAll({
      where: { apar_id, tanggal },
      include: [
        {
          model: apar_questions_tls,
          as: 'question',
          attributes: ['pertanyaan']
        }
      ]
    });

    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};


/**
 * GET /api/apar-check/rekap?bulan=1&tahun=2026
 */
exports.rekapBulanan = async (req, res) => {
  try {
    const { bulan, tahun } = req.query;

    if (!bulan || !tahun) {
      return res.status(400).json({
        message: 'Bulan dan tahun wajib diisi'
      });
    }

    const data = await apar_tls_check.findAll({
      attributes: [
        'apar_id',
        [fn('COUNT', fn('DISTINCT', col('apar_tls_check.tanggal'))), 'total_hari_cek'],
        [fn('COUNT', col('apar_tls_check.id')), 'total_pertanyaan'],
        [fn('SUM', col('apar_tls_check.jawaban')), 'total_ok']
      ],
      include: [{
        model: apar_tls,
        as: 'apar',
        attributes: ['id', 'kode_apar', 'kategori']
      }],
      where: {
        [Op.and]: [
          sequelize.where(fn('MONTH', col('apar_tls_check.tanggal')), Op.eq, bulan),
          sequelize.where(fn('YEAR', col('apar_tls_check.tanggal')), Op.eq, tahun)
        ]
      },
      group: ['apar_id', 'apar.id']
    });

    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};



/**
 * DELETE /api/apartlscheck/:apar_id/:tanggal
 * hapus seluruh checklist APAR di tanggal tersebut
 */
exports.deleteByAparTanggal = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { apar_id, tanggal } = req.params;

    const count = await apar_tls_check.count({
      where: { apar_id, tanggal }
    });

    if (count === 0) {
      return res.status(404).json({
        message: 'Data checklist tidak ditemukan'
      });
    }

    await apar_tls_check.destroy({
      where: { apar_id, tanggal },
      transaction: t
    });

    await t.commit();

    res.json({
      message: 'Checklist berhasil dihapus, silakan input ulang'
    });
  } catch (err) {
    await t.rollback();
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

/**
 * GET /api/apartlscheck/rekap-harian?tanggal=2026-01-09
 */
exports.rekapHarian = async (req, res) => {
  try {
    const { tanggal } = req.query;

    const data = await apar_tls_check.findAll({
      where: tanggal ? { tanggal } : {},
      include: [
        {
          model: apar_tls,
          as: 'apar',
          attributes: ['kode_apar']
        },
        {
          model: apar_questions_tls,
          as: 'question',
          attributes: ['pertanyaan']
        }
      ],
      order: [
        ['tanggal', 'ASC'],
        ['apar_id', 'ASC']
      ]
    });

    // 🔄 Group per APAR + tanggal
    const result = {};
    data.forEach(d => {
      const key = `${d.apar_id}_${d.tanggal}`;
      if (!result[key]) {
        result[key] = {
          apar_id: d.apar_id,
          kode_apar: d.apar.kode_apar,
          tanggal: d.tanggal,
          answers: []
        };
      }

      result[key].answers.push({
        pertanyaan: d.question.pertanyaan,
        jawaban: d.jawaban
      });
    });

    res.json(Object.values(result));
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.exportExcel = async (req, res) => {
  try {
    const { tanggal } = req.query;

    const data = await apar_tls_check.findAll({
      where: tanggal ? { tanggal } : {},
      include: [
        { model: apar_tls, as: 'apar', attributes: ['kode_apar'] },
        { model: apar_questions_tls, as: 'question', attributes: ['pertanyaan'] }
      ],
      order: [['tanggal', 'ASC']]
    });

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Rekap APAR');

    sheet.columns = [
      { header: 'Kode APAR', key: 'kode_apar', width: 15 },
      { header: 'Tanggal', key: 'tanggal', width: 15 },
      { header: 'Pertanyaan', key: 'pertanyaan', width: 40 },
      { header: 'Jawaban', key: 'jawaban', width: 15 }
    ];

    data.forEach(d => {
      sheet.addRow({
        kode_apar: d.apar.kode_apar,
        tanggal: dayjs(d.tanggal).format('YYYY-MM-DD'),
        pertanyaan: d.question.pertanyaan,
        jawaban: d.jawaban ? 'OK' : 'TIDAK'
      });
    });

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=Rekap_APAR_${tanggal || 'ALL'}.xlsx`
    );

    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Gagal export Excel' });
  }
};

exports.exportPDF = async (req, res) => {
  try {
    const { tanggal } = req.query;

    const data = await apar_tls_check.findAll({
      where: tanggal ? { tanggal } : {},
      include: [
        { model: apar_tls, as: 'apar', attributes: ['kode_apar'] },
        { model: apar_questions_tls, as: 'question', attributes: ['pertanyaan'] }
      ]
    });

    let html = `
      <h2>Rekap Checklist APAR</h2>
      <p>Tanggal: ${tanggal || 'Semua'}</p>
      <table border="1" cellspacing="0" cellpadding="6" width="100%">
        <tr>
          <th>Kode APAR</th>
          <th>Tanggal</th>
          <th>Pertanyaan</th>
          <th>Jawaban</th>
        </tr>
    `;

    data.forEach(d => {
      html += `
        <tr>
          <td>${d.apar.kode_apar}</td>
          <td>${dayjs(d.tanggal).format('YYYY-MM-DD')}</td>
          <td>${d.question.pertanyaan}</td>
          <td>${d.jawaban ? 'OK' : 'TIDAK'}</td>
        </tr>
      `;
    });

    html += `</table>`;

    const browser = await puppeteer.launch();
    const page = await browser.newPage();
    await page.setContent(html);
    const buffer = await page.pdf({ format: 'A4', landscape: true });

    await browser.close();

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=Rekap_APAR_${tanggal || 'ALL'}.pdf`
    );

    res.end(buffer);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Gagal export PDF' });
  }
};


///////////////////////////////////////////////////////////////////////

/**
 * 🔹 GET info APAR (header halaman QR)
 * GET /api/apar/:apar_id/info
 */
exports.getAparInfo = async (req, res) => {
  try {
    const { apar_id } = req.params;

    const apar = await apar_tls.findByPk(apar_id);

    if (!apar) {
      return res.status(404).json({ message: 'APAR tidak ditemukan' });
    }

    res.json(apar);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

/**
 * 🔹 GET tanggal terakhir dicek
 * GET /api/apar/:apar_id/last-check
 */
exports.getLastCheckDate = async (req, res) => {
  try {
    const { apar_id } = req.params;

    const lastCheck = await apar_tls_check.findOne({
      where: { apar_id },
      attributes: ['tanggal'],
      order: [['tanggal', 'DESC']]
    });

    res.json({
      last_tanggal: lastCheck ? lastCheck.tanggal : null
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

/**
 * 🔹 GET list tanggal checklist (dropdown filter)
 * GET /api/apar/:apar_id/check-dates
 */
exports.getCheckDates = async (req, res) => {
  try {
    const { apar_id } = req.params;

    const dates = await apar_tls_check.findAll({
      where: { apar_id },
      attributes: [
        [fn('DISTINCT', col('tanggal')), 'tanggal']
      ],
      order: [['tanggal', 'DESC']]
    });

    res.json(dates.map(d => d.tanggal));
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

/**
 * GET /api/apar/:apar_id/rekap/:tanggal
 */
exports.getRekapByTanggal = async (req, res) => {
  try {
    const { apar_id, tanggal } = req.params;

    const data = await apar_tls_check.findAll({
      where: { apar_id, tanggal },
      include: [
        {
          model: apar_tls,
          as: 'apar',
          attributes: ['kode_apar']
        },
        {
          model: apar_questions_tls,
          as: 'question',
          attributes: ['pertanyaan']
        }
      ],
      order: [['id', 'ASC']]
    });

    if (data.length === 0) {
      return res.json({
        apar_id,
        kode_apar: null,
        tanggal,
        answers: []
      });
    }

    res.json({
      apar_id,
      kode_apar: data[0].apar.kode_apar,
      tanggal,
      answers: data.map(d => ({
        pertanyaan: d.question.pertanyaan,
        jawaban: d.jawaban
      }))
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};
