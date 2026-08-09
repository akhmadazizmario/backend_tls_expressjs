// userController.js
const { User, sequelize } = require('../models'); // Asumsikan Anda mengekspos sequelize
const { Op } = require('sequelize'); // <-- Tambahkan baris ini
const puppeteer = require('puppeteer');

const fs = require('fs');
const path = require('path');
const { search } = require('../routes/auth');

const logoPath = path.resolve(__dirname, '../public/images/logo.jpg');
const logoBase64 = fs.readFileSync(logoPath, { encoding: 'base64' });
const firebaseAdmin = require('firebase-admin');

// Create new user
// exports.createUser = async (req, res) => {
//   try {
//     const { name, nopegawai, password, email, phone, image, dept, jabatan } = req.body;

//     const user = await User.create({
//       name,
//       nopegawai,
//       password,
//       email,
//       phone,
//       image,
//       dept,
//       jabatan
//     });
//     res.status(201).json({ message: 'User created successfully', user });
//   } catch (err) {
//     console.error(err);
//     res.status(500).json({ error: 'Failed to create user' });
//   }
// };

exports.createUser = async (req, res) => {
  try {
    const { name, nopegawai, password, email, phone, image, dept, jabatan } = req.body;

    // 🔎 Cek apakah nopegawai sudah ada
    const existingUser = await User.findOne({ where: { nopegawai } });
    if (existingUser) {
      return res.status(400).json({
        error: `No Pegawai ${nopegawai} sudah terdaftar.`,
      });
    }

    // ✅ Buat user baru
    const user = await User.create({
      name,
      nopegawai,
      password,
      email,
      phone,
      image,
      dept,
      jabatan,
    });

    res.status(201).json({ message: 'User created successfully', user });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create user' });
  }
};



// Get all users
// exports.getUsers = async (req, res) => {
//   try {
//     const users = await User.findAll();
//     res.json(users);
//   } catch (err) {
//     res.status(500).json({ error: 'Failed to fetch users' });
//   }
// };
exports.getUsers = async (req, res) => {
  try {
    let { page, limit, search } = req.query; // Tambahkan search
    page = parseInt(page) || 1; 
    limit = parseInt(limit) || 100000;
    
    const offset = (page - 1) * limit;

    const where = {};
    if (search) {
      // Menambahkan pencarian berdasarkan nama, email, atau nopegawai
      where[Op.or] = [
        { name: { [Op.like]: `%${search}%` } },
        { email: { [Op.like]: `%${search}%` } },
        { nopegawai: { [Op.like]: `%${search}%` } }
      ];
    }
    
    const { count, rows } = await User.findAndCountAll({
      where,
      limit,
      offset,
      order: [['createdAt', 'DESC']]
    });

    res.json({
      data: rows,
      pagination: {
        total: count,
        totalPages: Math.ceil(count / limit),
        currentPage: page,
        perPage: limit
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Get single user by ID
exports.getUserById = async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch user' });
  }
};

// Update user
exports.updateUser = async (req, res) => {
  try {
    const { name, nopegawai, password, email, phone, image, dept, jabatan } = req.body;
    const user = await User.findByPk(req.params.id);

    if (!user) return res.status(404).json({ error: 'User not found' });

    await user.update({
      name,
      nopegawai,
      password, // akan otomatis di-hash oleh hook beforeUpdate
      email,
      phone,
      image,
      dept,
      jabatan
    });

    res.json({ message: 'User updated successfully', user });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update user' });
  }
};

// Delete user
exports.deleteUser = async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id);

    if (!user) return res.status(404).json({ error: 'User not found' });

    await user.destroy();
    res.json({ message: 'User deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete user' });
  }
};

exports.searchUsers = async (req, res) => {
    try {
      const { q } = req.query; // contoh: ?q=john
      const users = await User.findAll({
        where: {
          name: { [require('sequelize').Op.like]: `%${q}%` }
        },
        attributes: ['id', 'name', 'email', 'phone', 'image']
      });
      res.json(users);
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: 'Error searching users' });
    }
};

exports.getAllUsers = async (req, res) => {
  try {
    const currentUserId = req.user.id; // ID pengguna yang sedang login dari token
    const users = await User.findAll({
      attributes: ['id', 'name', 'image'], // Hanya ambil data yang diperlukan
      where: {
        id: {
          [Op.ne]: currentUserId, // Op.ne berarti "not equal" atau tidak sama dengan
        },
      },
    });

    return res.status(200).json(users);
  } catch (error) {
    console.error("🔥 Error getting all users:", error);
    return res.status(500).json({ message: 'Error getting all users', error: error.message });
  }
};

exports.saveFcmToken = async (req, res) => {
    try {
        const userId = req.user.id;
        const { token } = req.body;
        
        console.log(`Received request to save FCM token for user ${userId}. Token: ${token}`);

        // Validasi token yang diterima
        if (!token || typeof token !== 'string') {
            console.log(`Token is invalid or null for user ${userId}. Token: ${token}`);
            return res.status(400).json({ message: 'Invalid token provided.' });
        }

        // Cari pengguna berdasarkan ID dari token otentikasi
        const user = await User.findByPk(userId);
        if (!user) {
            console.log(`User not found with ID: ${userId}`);
            return res.status(404).json({ message: 'User not found.' });
        }

        // Periksa apakah token sudah sama, untuk menghindari pembaruan yang tidak perlu
        if (user.fcm_token === token) {
            console.log(`Token for user ${userId} is already up-to-date. No changes needed.`);
            return res.status(200).json({ message: 'FCM token is already up-to-date.' });
        }

        // Coba simpan token ke database
        user.fcm_token = token;
        
        // --- TAMBAHKAN BARIS INI ---
        await user.save();
        // --- END OF TAMBAHKAN BARIS INI ---
        
        console.log(`FCM Token for user ${userId} saved successfully.`);

        // Kirim notifikasi sukses sebagai konfirmasi
        const message = {
            notification: {
                title: 'Login Berhasil 🎉',
                body: `Anda telah berhasil login di perangkat ini.`
            },
            token: token
        };
        
        try {
            await firebaseAdmin.messaging().send(message);
            console.log('Successfully sent login success notification.');
        } catch (error) {
            console.error('Failed to send login success notification:', error);
        }

        res.status(200).json({ message: 'FCM token saved successfully.' });

    } catch (err) {
        console.error('FATAL ERROR during FCM token save:', err.message);
        res.status(500).json({ message: 'Failed to save FCM token.', error: err.message });
    }
};