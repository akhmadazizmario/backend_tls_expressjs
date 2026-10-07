'use strict';

const { Request, Item, sequelize } = require('../../models'); // Pastikan path model sesuai
const { Op } = require('sequelize');
const ExcelJS = require('exceljs');

class RequestController {
  
  // 1. Ambil semua data permintaan (dengan detail barang)
  static async getAllRequests(req, res) {
    try {
      const data = await Request.findAll({
        include: [{
          model: Item,
          as: 'item',
          attributes: ['item_name', 'stok_sekarang', 'unit', 'rak', 'spesifikasi']
        }],
        order: [['createdAt', 'DESC']]
      });
      res.status(200).json(data);
    } catch (error) {
      res.status(500).json({ message: 'Gagal mengambil data permintaan', error: error.message });
    }
  }

  // request
  static async createRequest(req, res) {
  const t = await sequelize.transaction(); // Gunakan transaksi agar data konsisten
  try {
    const { 
      item_name, // Kirim nama barang dari frontend
      spesifikasi, 
      diminta_oleh, 
      tgl_diperlukan, 
      untuk_Dept, 
      lokasi_penggunaan, 
      tujuan_penggunaan, 
      qty_diminta 
    } = req.body;

    let sisaKebutuhan = parseInt(qty_diminta);

    // 1. Cari semua item dengan nama & spek yang sama, urutkan dari yang paling lama (FIFO)
    const items = await Item.findAll({
      where: {
        item_name: item_name,
        spesifikasi: spesifikasi,
        stok_sekarang: { [Op.gt]: 0 } // Hanya yang ada stoknya
      },
      order: [['in_date', 'ASC']], // Kunci FIFO: Urutkan tanggal tertua
      transaction: t
    });

    if (items.length === 0) {
      throw new Error('Barang tidak ditemukan atau stok habis');
    }

    // Hitung total stok tersedia
    const totalStok = items.reduce((acc, curr) => acc + curr.stok_sekarang, 0);
    if (totalStok < sisaKebutuhan) {
      throw new Error(`Stok tidak mencukupi. Tersedia: ${totalStok}`);
    }

    const createdRequests = [];

    // 2. Iterasi item untuk mengambil qty secara bertahap
    for (const item of items) {
      if (sisaKebutuhan <= 0) break;

      let qtyYangDiambil = 0;
      if (item.stok_sekarang >= sisaKebutuhan) {
        // Jika stok di batch ini cukup untuk menutupi sisa kebutuhan
        qtyYangDiambil = sisaKebutuhan;
        sisaKebutuhan = 0;
      } else {
        // Jika stok di batch ini kurang, ambil semua yang ada
        qtyYangDiambil = item.stok_sekarang;
        sisaKebutuhan -= item.stok_sekarang;
      }

      // Buat record request untuk batch item ini
      const newReq = await Request.create({
        id_item: item.id, // ID spesifik batch (tgl 1, atau tgl 5, dst)
        diminta_oleh,
        tgl_diperlukan,
        untuk_Dept,
        lokasi_penggunaan,
        tujuan_penggunaan,
        qty_diminta: qtyYangDiambil,
        status_approval: 'Pending'
      }, { transaction: t });

      createdRequests.push(newReq);
    }

    await t.commit();
    res.status(201).json({ message: 'Permintaan berhasil diproses secara FIFO', data: createdRequests });

  } catch (error) {
    await t.rollback();
    res.status(400).json({ message: error.message });
  }
}

  // 2. Buat permintaan baru (Default status: Pending)
  // static async createRequest(req, res) {
  //   try {
  //     const { id_item, diminta_oleh, tgl_diperlukan, untuk_Dept, lokasi_penggunaan, tujuan_penggunaan, qty_diminta } = req.body;

  //     // Validasi: Cek apakah barang ada
  //     const item = await Item.findByPk(id_item);
  //     if (!item) return res.status(404).json({ message: 'Barang tidak ditemukan' });

  //     const newRequest = await Request.create({
  //       id_item,
  //       diminta_oleh,
  //       tgl_diperlukan,
  //       untuk_Dept,
  //       lokasi_penggunaan,
  //       tujuan_penggunaan,
  //       qty_diminta,
  //       status_approval: 'Pending'
  //     });

  //     res.status(201).json({ message: 'Permintaan berhasil dibuat', data: newRequest });
  //   } catch (error) {
  //     res.status(400).json({ message: 'Gagal membuat permintaan', error: error.message });
  //   }
  // }

  // 3. Update Status (Approval Logic)
  // static async updateStatus(req, res) {
  //   const t = await sequelize.transaction(); // Gunakan transaction agar data konsisten
  //   try {
  //     const { id } = req.params;
  //     const { status_approval, approved_by, catatan_admin } = req.body;

  //     const requestData = await Request.findByPk(id, { include: ['item'] });
  //     if (!requestData) return res.status(404).json({ message: 'Data permintaan tidak ditemukan' });

  //     // Jika status berubah menjadi Approved, potong stok barang
  //     if (status_approval === 'Approved' && requestData.status_approval !== 'Approved') {
  //       const item = await Item.findByPk(requestData.id_item);
        
  //       // Cek kecukupan stok
  //       if (item.stok_sekarang < requestData.qty_diminta) {
  //         return res.status(400).json({ message: `Stok tidak mencukupi. Stok saat ini: ${item.stok_sekarang}` });
  //       }

  //       // Kurangi stok barang
  //       await item.update({ 
  //         stok_sekarang: item.stok_sekarang - requestData.qty_diminta 
  //       }, { transaction: t });
  //     }

  //     // Update data request
  //     await requestData.update({
  //       status_approval,
  //       approved_by,
  //       catatan_admin,
  //       tgl_approval: status_approval !== 'Pending' ? new Date() : null
  //     }, { transaction: t });

  //     await t.commit();
  //     res.status(200).json({ message: `Status permintaan diperbarui menjadi ${status_approval}` });
  //   } catch (error) {
  //     await t.rollback();
  //     res.status(500).json({ message: 'Gagal update status', error: error.message });
  //   }
  // }

  // 3. Update Status (Approval Logic dengan Pengurangan Stok Berantai)
static async updateStatus(req, res) {
  const t = await sequelize.transaction();
  try {
    const { id } = req.params;
    const { status_approval, approved_by, catatan_admin } = req.body;

    const requestData = await Request.findByPk(id, { include: ['item'] });
    if (!requestData) return res.status(404).json({ message: 'Data permintaan tidak ditemukan' });

    // Cek jika status berubah menjadi Approved
    if (status_approval === 'Approved' && requestData.status_approval !== 'Approved') {
      const targetItem = requestData.item;
      let qtyNeeded = requestData.qty_diminta;

      // 1. Cari SEMUA item yang nama dan spesifikasinya sama, urutkan dari yang stoknya ada
      // Kita urutkan berdasarkan bill_date ASC (FIFO) agar barang lama keluar duluan
      const sameItems = await Item.findAll({
        where: {
          item_name: targetItem.item_name,
          spesifikasi: targetItem.spesifikasi,
          stok_sekarang: { [Op.gt]: 0 }
        },
        order: [['bill_date', 'ASC'], ['createdAt', 'ASC']],
        transaction: t
      });

      // 2. Hitung total stok tersedia dari semua item tersebut
      const totalStokTersedia = sameItems.reduce((acc, curr) => acc + curr.stok_sekarang, 0);

      if (totalStokTersedia < qtyNeeded) {
        await t.rollback();
        return res.status(400).json({ 
          message: `Total stok tidak mencukupi. Tersedia: ${totalStokTersedia}, Diminta: ${qtyNeeded}` 
        });
      }

      // 3. Mulai pemotongan berantai
      for (let item of sameItems) {
        if (qtyNeeded <= 0) break;

        if (item.stok_sekarang >= qtyNeeded) {
          // Jika stok item ini cukup untuk menutupi sisa permintaan
          await item.update({ 
            stok_sekarang: item.stok_sekarang - qtyNeeded 
          }, { transaction: t });
          qtyNeeded = 0;
        } else {
          // Jika stok item ini tidak cukup, habiskan stok item ini dan lanjut ke item berikutnya
          qtyNeeded -= item.stok_sekarang;
          await item.update({ 
            stok_sekarang: 0 
          }, { transaction: t });
        }
      }
    }

    // Update data request
    await requestData.update({
      status_approval,
      approved_by,
      catatan_admin,
      tgl_approval: status_approval !== 'Pending' ? new Date() : null
    }, { transaction: t });

    await t.commit();
    res.status(200).json({ message: `Status permintaan diperbarui menjadi ${status_approval}` });
  } catch (error) {
    await t.rollback();
    res.status(500).json({ message: 'Gagal update status', error: error.message });
  }
}

  // 4. Ambil satu data detail
  static async getRequestById(req, res) {
    try {
      const data = await Request.findByPk(req.params.id, { include: ['item'] });
      if (!data) return res.status(404).json({ message: 'Data tidak ditemukan' });
      res.status(200).json(data);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  // 5. Hapus Request (Hanya jika masih Pending/Rejected)
  static async deleteRequest(req, res) {
    try {
      const requestData = await Request.findByPk(req.params.id);
      if (!requestData) return res.status(404).json({ message: 'Data tidak ditemukan' });

      if (requestData.status_approval === 'Approved') {
        return res.status(400).json({ message: 'Tidak bisa menghapus permintaan yang sudah disetujui' });
      }

      await requestData.destroy();
      res.status(200).json({ message: 'Permintaan berhasil dihapus' });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

static async exportRequestExcel(req, res) {
    try {
      const { startDate, endDate } = req.query;

      let whereClause = {};
      if (startDate && endDate) {
        // Tambahkan jam agar mencakup seluruh hari terakhir
        whereClause.tgl_permintaan = {
          [Op.between]: [
            `${startDate} 00:00:00`, 
            `${endDate} 23:59:59`
          ]
        };
      }

      const data = await Request.findAll({
        where: whereClause,
        include: [{
          model: Item,
          as: 'item',
          attributes: ['item_name', 'unit', 'spesifikasi'] // [TAMBAH] spesifikasi di sini
        }],
        order: [['tgl_permintaan', 'ASC']]
      });

      // DEBUG: Cek di terminal apakah data ditemukan
      console.log(`Exporting ${data.length} rows for period ${startDate} to ${endDate}`);

      if (data.length === 0) {
          // Tetap kirim excel tapi isinya hanya header jika tidak ada data
          console.warn("No data found for the selected range");
      }

      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Data Penggunaan');

      // [UPDATE] Definisi kolom untuk Excel
      worksheet.columns = [
        { header: 'Tgl Permintaan', key: 'tgl_permintaan', width: 15 },
        { header: 'Nama Barang', key: 'item_name', width: 25 },
        { header: 'Spesifikasi', key: 'spesifikasi', width: 30 }, // [TAMBAH] Kolom Spesifikasi
        { header: 'Qty', key: 'qty_diminta', width: 10 },
        { header: 'Unit', key: 'unit', width: 10 },
        { header: 'Pemohon', key: 'diminta_oleh', width: 20 },
        { header: 'Departemen', key: 'untuk_Dept', width: 15 },
        { header: 'Tujuan', key: 'tujuan_penggunaan', width: 25 },
        { header: 'Status', key: 'status_approval', width: 15 },
        { header: 'Disetujui Oleh', key: 'approved_by', width: 20 }, // Sudah ada
        { header: 'Dibuat Pada', key: 'createdAt', width: 20 }, // [TAMBAH] Kolom CreatedAt
        { header: 'Diupdate Pada', key: 'updatedAt', width: 20 } // [TAMBAH] Kolom UpdatedAt
      ];

      data.forEach(item => {
        worksheet.addRow({
          // Format tanggal agar lebih rapi di excel
          tgl_permintaan: item.tgl_permintaan ? new Date(item.tgl_permintaan).toLocaleDateString('id-ID') : '-',
          item_name: item.item ? item.item.item_name : 'N/A',
          spesifikasi: item.item ? item.item.spesifikasi : '-', // [TAMBAH] Mapping spesifikasi
          qty_diminta: item.qty_diminta,
          unit: item.item ? item.item.unit : '',
          diminta_oleh: item.diminta_oleh,
          untuk_Dept: item.untuk_Dept,
          tujuan_penggunaan: item.tujuan_penggunaan,
          status_approval: item.status_approval,
          approved_by: item.approved_by || '-',
          createdAt: item.createdAt ? new Date(item.createdAt).toLocaleString('id-ID') : '-', // [TAMBAH] Mapping createdAt
          updatedAt: item.updatedAt ? new Date(item.updatedAt).toLocaleString('id-ID') : '-'  // [TAMBAH] Mapping updatedAt
        });
      });

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename=Laporan.xlsx`);

      await workbook.xlsx.write(res);
      res.end();

    } catch (error) {
      console.error("Export Error:", error);
      res.status(500).json({ message: 'Gagal export excel', error: error.message });
    }
  }
}

module.exports = RequestController;