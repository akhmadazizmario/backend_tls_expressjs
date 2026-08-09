const db = require('../models');
// const Complain = db.Complain;
// const Department = db.Department;
const { Complain, Department, User } = require('../models');
const path = require('path');
const fs = require('fs');

const { Op } = require("sequelize");
const firebaseAdmin = require('firebase-admin');

// GET all complains with department name
// exports.getAllComplains = async (req, res) => {
//   try {
//     const complains = await Complain.findAll({
//       include: [{ model: Department, as: 'department', attributes: ['name_dept'] }]
//     });
//     res.json(complains);
//   } catch (err) {
//     res.status(500).json({ message: err.message });
//   }
// };
// controllers/complainController.js

exports.getAllComplains = async (req, res) => {
  try {
    const complains = await Complain.findAll({
      include: [
        {
          model: Department,
          as: 'department',
          attributes: ['id', 'name_dept'] // hanya ambil kolom yang dibutuhkan
        }
      ], 
      order: [['created_at', 'DESC']]
    });
    res.json(complains);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};


// GET complains with status pending
// GET complains with status pending
exports.getPendingComplains = async (req, res) => {
  try {
    const complains = await Complain.findAll({
      where: { status: 'pending' },
      include: [
        { model: Department, as: 'department', attributes: ['name_dept'] }
      ],
      order: [['created_at', 'DESC']] // urutkan dari terbaru ke lama
    });

    res.json(complains);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};


// CREATE complain
// exports.createComplain = async (req, res) => {
//   try {
//     const { department_id, idp, detail, status } = req.body;
//     let file_barcode = req.file ? req.file.filename : null;

//     const complain = await Complain.create({
//       department_id,
//       idp,
//       detail,
//       status,
//       file_barcode
//     });
//     res.status(201).json(complain);
//   } catch (err) {
//     res.status(500).json({ message: err.message });
//   }
// };

// exports.createComplain = async (req, res) => {
//   try {
//     const { department_id, idp, detail } = req.body;
//     const file_barcode = req.file ? req.file.filename : null;

//     const complain = await Complain.create({
//       department_id,
//       idp,
//       detail,
//       file_barcode,
//       status: 'pending' // status otomatis
//     });

//     // Ambil lagi dengan include department
//     const newComplain = await Complain.findOne({
//       where: { id: complain.id },
//       include: [
//         {
//           model: Department,
//           as: 'department',
//           attributes: ['id', 'name_dept']
//         }
//       ]
//     });

//     res.status(201).json(newComplain);
//   } catch (err) {
//     res.status(500).json({ error: err.message });
//   }
// };
exports.createComplain = async (req, res) => {
  try {
    const { department_id, idp, detail } = req.body;
    //const file_barcode = req.file ? req.file.filename : null;
    const file_barcode = req.file ? `/uploads/komplenerp/${req.file.filename}` : null;

    const complain = await Complain.create({
      department_id,
      idp,
      detail,
      file_barcode,
      status: 'pending'
    });

    const newComplain = await Complain.findOne({
      where: { id: complain.id },
      include: [
        {
          model: Department,
          as: 'department',
          attributes: ['id', 'name_dept']
        }
      ]
    });

    // kirim realtime ke semua client
    req.app.get('io').emit('complain:new', newComplain);

    res.status(201).json(newComplain);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};




// GET complain by ID
exports.getComplainById = async (req, res) => {
  try {
    const complain = await Complain.findByPk(req.params.id, {
      include: [{ model: Department, as: 'department', attributes: ['name_dept'] }]
    });
    if (!complain) return res.status(404).json({ message: "Complain not found" });
    res.json(complain);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// UPDATE complain
exports.updateComplain = async (req, res) => {
  try {
    const { department_id, idp, detail, status } = req.body; // ambil status juga
    const complain = await Complain.findByPk(req.params.id);
    if (!complain) return res.status(404).json({ message: "Complain not found" });

    if (req.file) {
      if (complain.file_barcode) {
        const oldPath = path.join(__dirname, '../uploads', complain.file_barcode);
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      }
      complain.file_barcode = req.file.filename;
    }

    complain.department_id = department_id ?? complain.department_id;
    complain.idp = idp ?? complain.idp;
    complain.detail = detail ?? complain.detail;
    complain.status = status ?? complain.status; // pastikan status diambil dari body

    await complain.save();
    res.json(complain);
  } catch (err) {
    console.error(err);  // tambahkan log error
    res.status(500).json({ message: err.message });
  }
};


// DELETE complain
// exports.deleteComplain = async (req, res) => {
//   try {
//     const complain = await Complain.findByPk(req.params.id);
//     if (!complain) return res.status(404).json({ message: "Complain not found" });

//     if (complain.file_barcode) {
//       const filePath = path.join(__dirname, '../uploads', complain.file_barcode);
//       if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
//     }

//     await complain.destroy();
//     res.json({ message: "Complain deleted" });
//   } catch (err) {
//     res.status(500).json({ message: err.message });
//   }
// };

exports.deleteComplain = async (req, res) => {
  try {
    const complain = await Complain.findByPk(req.params.id);
    if (!complain) return res.status(404).json({ message: "Complain not found" });
       // cek apakah ada dokumen tambahan
           if (complain.file_barcode) {
             const filePath = path.join(__dirname, "..", complain.file_barcode); 
             // sesuaikan dengan folder upload kamu
       
             // hapus file kalau ada
             if (fs.existsSync(filePath)) {
               fs.unlinkSync(filePath);
               console.log(`File ${filePath} dihapus`);
             }
           }

    await complain.destroy();

    // Emit event realtime kalau io ada
    if (req.app.locals.io) {
      req.app.locals.io.emit('complain:deleted', complain.id);
    }

    res.json({ message: "Complain deleted" });
  } catch (err) {
    console.error('Error delete complain:', err);
    res.status(500).json({ message: err.message || 'Internal Server Error' });
  }
};


// di controller complainController.js
exports.getPendingCount = async (req, res) => {
  try {
    const count = await Complain.count({ where: { status: 'pending' } });
    res.json({ pendingCount: count });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};



///////// FLUTTER //////////////

exports.getComplainFlutter = async (req, res) => {
  try {
    const complains = await Complain.findAll({
      include: [
        {
          model: Department,
          as: 'department',
          attributes: ['id', 'name_dept']
        }
      ],
      order: [['created_at', 'DESC']]
    });
    res.json(complains);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};


// complain.controller.js

//Membuat keluhan baru (tanpa file, dengan autentikasi)
exports.createComplainFlutter = async (req, res) => {
  try {
    // Anda bisa mendapatkan ID pengguna dari token yang di-decode oleh authMiddleware
    // const userId = req.user.id; 

    const { department_id, idp, detail } = req.body;

    // Pastikan semua input yang diperlukan ada
    if (!department_id || !idp || !detail) {
      return res.status(400).json({ error: 'department_id, idp, and detail are required.' });
    }

    const complain = await Complain.create({
      department_id,
      idp,
      detail,
      file_barcode: null, // Karena Flutter tidak mengirim file, nilainya null
      status: 'pending'
    });

    const newComplain = await Complain.findOne({
      where: { id: complain.id },
      include: [
        {
          model: Department,
          as: 'department',
          attributes: ['id', 'name_dept']
        }
      ]
    });

    // Kirim notifikasi realtime (jika diperlukan)
    // req.app.get('io').emit('complain:new', newComplain);

    res.status(201).json(newComplain);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// controllers/complainFlutterController.js
