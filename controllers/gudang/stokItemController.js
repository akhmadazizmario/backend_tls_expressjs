const { Item, Request, sequelize } = require('../../models');
const ExcelJS = require('exceljs');

module.exports = {

getSummary: async (req, res) => {
    try {
      const items = await Item.findAll({
        attributes: [
          'akses_code',
          'kategori',
          'item_name',
          'spesifikasi',
          'unit',

          // 🔥 AMBIL MIN & MAX QTY (1 nilai per akses_code menggunakan fungsi MAX)
          [sequelize.fn('MAX', sequelize.col('min_qty')), 'min_qty'],
          [sequelize.fn('MAX', sequelize.col('max_qty')), 'max_qty'],

          // Qty Awal pertama berdasarkan akses_code
          [
            sequelize.literal(`(
              SELECT i2.qty_awal 
              FROM Items AS i2 
              WHERE i2.akses_code = Item.akses_code
              ORDER BY i2.createdAt ASC 
              LIMIT 1
            )`),
            'qty_awal_pertama'
          ],

          // Total pemasukan
          [sequelize.fn('SUM', sequelize.col('qty_awal')), 'total_pemasukan'],

          // Total pemakaian
          [
            sequelize.literal(`(
              SELECT IFNULL(SUM(r.qty_diminta), 0)
              FROM Requests AS r
              JOIN Items AS i3 ON r.id_item = i3.id
              WHERE i3.akses_code = Item.akses_code
              AND r.status_approval = 'Approved'
            )`),
            'total_pemakaian'
          ],
        ],

        // 🔥 grouping sekarang pakai akses_code
        group: ['akses_code'],

        order: [['akses_code', 'ASC']]
      });

      // Hitung stok akhir
      const result = items.map(item => {
        const data = item.toJSON();
        
        // Memastikan tipe data berupa angka untuk hasil kalkulasi
        data.min_qty = parseFloat(data.min_qty) || 0;
        data.max_qty = parseFloat(data.max_qty) || 0;
        data.stok_akhir = data.total_pemasukan - data.total_pemakaian;
        
        return data;
      });

      return res.json(result);

    } catch (error) {
      return res.status(500).json({ message: error.message });
    }
  },

//   getSummary: async (req, res) => {
//   try {
//     const items = await Item.findAll({
//       attributes: [
//         'akses_code',
//         'kategori',
//         'item_name',
//         'spesifikasi',
//         'unit',

//         // Qty Awal pertama berdasarkan akses_code
//         [
//           sequelize.literal(`(
//             SELECT i2.qty_awal 
//             FROM Items AS i2 
//             WHERE i2.akses_code = Item.akses_code
//             ORDER BY i2.createdAt ASC 
//             LIMIT 1
//           )`),
//           'qty_awal_pertama'
//         ],

//         // Total pemasukan
//         [sequelize.fn('SUM', sequelize.col('qty_awal')), 'total_pemasukan'],

//         // Total pemakaian
//         [
//           sequelize.literal(`(
//             SELECT IFNULL(SUM(r.qty_diminta), 0)
//             FROM Requests AS r
//             JOIN Items AS i3 ON r.id_item = i3.id
//             WHERE i3.akses_code = Item.akses_code
//             AND r.status_approval = 'Approved'
//           )`),
//           'total_pemakaian'
//         ],
//       ],

//       // 🔥 grouping sekarang pakai akses_code
//       group: ['akses_code'],

//       order: [['akses_code', 'ASC']]
//     });

//     // Hitung stok akhir
//     const result = items.map(item => {
//       const data = item.toJSON();
//       data.stok_akhir = data.total_pemasukan - data.total_pemakaian;
//       return data;
//     });

//     return res.json(result);

//   } catch (error) {
//     return res.status(500).json({ message: error.message });
//   }
// },


// exportExcel: async (req, res) => {
//   try {
//     const { type } = req.query; // 'all' atau 'low'
//     const items = await Item.findAll({
//       attributes: [
//         'akses_code', 'kategori', 'item_name', 'spesifikasi', 'unit',
//         [sequelize.literal(`(SELECT i2.qty_awal FROM Items AS i2 WHERE i2.spesifikasi = Item.spesifikasi ORDER BY i2.createdAt ASC LIMIT 1)`), 'qty_awal_pertama'],
//         [sequelize.fn('SUM', sequelize.col('qty_awal')), 'total_pemasukan'],
//         [
//           sequelize.literal(`(
//             SELECT IFNULL(SUM(r.qty_diminta), 0)
//             FROM Requests AS r
//             JOIN Items AS i3 ON r.id_item = i3.id
//             WHERE i3.spesifikasi = Item.spesifikasi
//             AND r.status_approval = 'Approved'
//           )`),
//           'total_pemakaian'
//         ],
//       ],
//       group: ['spesifikasi'],
//       order: [['spesifikasi', 'ASC']]
//     });

//     const workbook = new ExcelJS.Workbook();
//     const worksheet = workbook.addWorksheet('Laporan Stok');

//     worksheet.columns = [
//       { header: 'Akses', key: 'akses_code', width: 15 },
//       { header: 'Kategori', key: 'kategori', width: 15 },
//       { header: 'Item Name', key: 'item_name', width: 30 },
//       { header: 'Spesifikasi', key: 'spesifikasi', width: 40 },
//       { header: 'Unit', key: 'unit', width: 10 },
//       { header: 'Pemasukan', key: 'total_pemasukan', width: 12 },
//       { header: 'Pemakaian', key: 'total_pemakaian', width: 12 },
//       { header: 'Stok Akhir', key: 'stok_akhir', width: 12 },
//     ];

//     items.forEach(item => {
//   const data = item.toJSON();
  
//   // 1. Pastikan perhitungan stok dilakukan
//   data.stok_akhir = data.total_pemasukan - data.total_pemakaian;

//   // 2. UBAH LOGIKA INI: Sesuaikan dengan Frontend (di bawah 5 = kritis)
//   const isLow = data.stok_akhir < 5; 

//   // 3. Logika Filter: Jika user minta 'low' tapi barang tidak low, jangan masukkan ke row
//   if (type === 'low' && !isLow) return;

//   const row = worksheet.addRow(data);
  
//   // Beri warna merah jika stok rendah di excel
//   if (isLow) {
//     // Memastikan warna merah muncul pada teks stok_akhir
//     row.getCell('stok_akhir').font = { color: { argb: 'FFFF0000' }, bold: true };
//   }
// });

//     res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
//     res.setHeader('Content-Disposition', `attachment; filename=Laporan_Stok.xlsx`);
    
//     // Gunakan await dan res.end() atau langsung kirim res
//     await workbook.xlsx.write(res);
//     return res.status(200).end(); 
//   } catch (error) {
//     console.error(error);
//     return res.status(500).json({ message: error.message });
//   }
// }

exportExcel: async (req, res) => {
  try {
    const { type } = req.query;

    const items = await Item.findAll({
      attributes: [
        'akses_code',
        'kategori',
        'item_name',
        'spesifikasi',
        'unit',

        // Qty awal pertama berdasarkan akses_code
        [
          sequelize.literal(`(
            SELECT i2.qty_awal 
            FROM Items AS i2 
            WHERE i2.akses_code = Item.akses_code 
            ORDER BY i2.createdAt ASC 
            LIMIT 1
          )`),
          'qty_awal_pertama'
        ],

        // Total pemasukan
        [sequelize.fn('SUM', sequelize.col('qty_awal')), 'total_pemasukan'],

        // Total pemakaian
        [
          sequelize.literal(`(
            SELECT IFNULL(SUM(r.qty_diminta), 0)
            FROM Requests AS r
            JOIN Items AS i3 ON r.id_item = i3.id
            WHERE i3.akses_code = Item.akses_code
            AND r.status_approval = 'Approved'
          )`),
          'total_pemakaian'
        ],
      ],

      // 🔥 FIX: pakai akses_code
      group: [
        'akses_code',
        'kategori',
        'item_name',
        'spesifikasi',
        'unit'
      ],

      order: [['akses_code', 'ASC']]
    });

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Laporan Stok');

    worksheet.columns = [
      { header: 'Akses', key: 'akses_code', width: 15 },
      { header: 'Kategori', key: 'kategori', width: 15 },
      { header: 'Item Name', key: 'item_name', width: 30 },
      { header: 'Spesifikasi', key: 'spesifikasi', width: 40 },
      { header: 'Unit', key: 'unit', width: 10 },
      { header: 'Pemasukan', key: 'total_pemasukan', width: 12 },
      { header: 'Pemakaian', key: 'total_pemakaian', width: 12 },
      { header: 'Stok Akhir', key: 'stok_akhir', width: 12 },
    ];

    items.forEach(item => {
      const data = item.toJSON();

      // Hitung stok akhir
      data.stok_akhir = data.total_pemasukan - data.total_pemakaian;

      const isLow = data.stok_akhir < 5;

      // Filter low stock
      if (type === 'low' && !isLow) return;

      const row = worksheet.addRow(data);

      if (isLow) {
        row.getCell('stok_akhir').font = {
          color: { argb: 'FFFF0000' },
          bold: true
        };
      }
    });

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );

    res.setHeader(
      'Content-Disposition',
      'attachment; filename=Laporan_Stok.xlsx'
    );

    await workbook.xlsx.write(res);
    return res.status(200).end();

  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
}
};