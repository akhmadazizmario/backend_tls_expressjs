const { User, Page, UserPageAccess } = require('../models');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const JWT_SECRET = 'secret_key_anda'; // ganti dengan env variable yang aman

// exports.login = async (req, res) => {
//   const { nopegawai, password } = req.body;

//   if (!nopegawai || !password) {
//     return res.status(400).json({ message: 'NoPegawai dan Password harus diisi' });
//   }

//   try {
//     const user = await User.findOne({ where: { nopegawai } });
//     if (!user) return res.status(401).json({ message: 'User tidak ditemukan' });

//     const valid = await bcrypt.compare(password, user.password);
//     if (!valid) return res.status(401).json({ message: 'Password salah' });

//     const token = jwt.sign({ id: user.id, nopegawai: user.nopegawai, dept: user.dept, jabatan: user.jabatan, name: user.name }, JWT_SECRET, { expiresIn: '5y' });

//     // Set httpOnly cookie
//     res.cookie('token', token, {
//       httpOnly: true,
//       secure: process.env.NODE_ENV === 'production', // https only di production
//       // maxAge: 24 * 60 * 60 * 1000 // 1 hari
//       maxAge: 5 * 365 * 24 * 60 * 60 * 1000 // 5 tahun
//     });

//     return res.json({
//       message: 'Login berhasil',
//       token, 
//       user: {
//         id: user.id,
//         name: user.name,
//         nopegawai: user.nopegawai,
//         email: user.email,
//         phone: user.phone,
//         image: user.image,
//         dept: user.dept,
//         jabatan: user.jabatan
//       }
//     });

//   } catch (error) {
//     return res.status(500).json({ message: 'Server error', error });
//   }
// };


exports.login = async (req, res) => {
  const { nopegawai, password } = req.body;

  if (!nopegawai || !password) {
    return res.status(400).json({ message: 'NoPegawai dan Password harus diisi' });
  }

  try {
    const user = await User.findOne({ where: { nopegawai } });
    if (!user) {
      return res.status(401).json({ message: 'User tidak ditemukan' });
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return res.status(401).json({ message: 'Password salah' });
    }

    // 🔐 JWT
    const token = jwt.sign(
      {
        id: user.id,
        nopegawai: user.nopegawai,
        dept: user.dept,
        jabatan: user.jabatan,
        name: user.name
      },
      JWT_SECRET,
      { expiresIn: '5y' }
    );

    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      maxAge: 5 * 365 * 24 * 60 * 60 * 1000
    });

    // =========================
    // 🔥 AMBIL HAK AKSES (UAC)
    // =========================
    const access = await UserPageAccess.findAll({
      where: {
        nopegawai: user.nopegawai,
        can_access: true
      },
      include: [
        {
          model: Page,
          attributes: ['code']
        }
      ]
    });

    // hasil akhir: ["dashboard", "suratjalan", ...]
    const pages = access.map(a => a.Page.code);

    return res.json({
      message: 'Login berhasil',
      token,
      user: {
        id: user.id,
        name: user.name,
        nopegawai: user.nopegawai,
        email: user.email,
        phone: user.phone,
        image: user.image,
        dept: user.dept,
        jabatan: user.jabatan
      },
      pages // 🔥 INI KUNCI UTAMANYA
    });

  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Server error', error });
  }
};

exports.logout = (req, res) => {
  res.clearCookie('token');
  res.json({ message: 'Logout berhasil' });
};

exports.logout = (req, res) => {
  res.clearCookie('token');
  res.json({ message: 'Logout berhasil' });
};

exports.getMyAccess = async (req, res) => {
  try {
    const access = await UserPageAccess.findAll({
      where: {
        nopegawai: req.user.nopegawai,
        can_access: true
      },
      include: [{ model: Page, attributes: ['code'] }]
    });

    const pages = access.map(a => a.Page.code);
    return res.json({ pages });
  } catch (error) {
    return res.status(500).json({ message: 'Server error', error });
  }
};
