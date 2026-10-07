const { User, Page, UserPageAccess, sequelize } = require('../../models');

exports.getUserPageMatrix = async (req, res) => {
  try {
    const users = await User.findAll({
      attributes: ['name', 'nopegawai'],
      order: [['name', 'ASC']]
    });

    const pages = await Page.findAll({
      attributes: ['id', 'code', 'name'],
      order: [['id', 'ASC']]
    });

    const access = await UserPageAccess.findAll({
      attributes: ['nopegawai', 'page_id', 'can_access']
    });

    const map = {};

    access.forEach(a => {
      if (a.nopegawai && a.page_id !== null) {
        map[`${a.nopegawai}_${a.page_id}`] = !!a.can_access;
      }
    });

    const result = users.map(u => ({
      name: u.name,
      nopegawai: u.nopegawai,
      pages: pages.map(p => ({
        page_id: p.id,
        code: p.code,
        allowed:
          map.hasOwnProperty(`${u.nopegawai}_${p.id}`)
            ? map[`${u.nopegawai}_${p.id}`]
            : false
      }))
    }));

    res.json({ pages, users: result });

  } catch (err) {
    console.error("USER PAGE MATRIX ERROR:", err);
    res.status(500).json({
      message: "Gagal load user page matrix",
      error: err.message
    });
  }
};


exports.updateAccess = async (req, res) => {
  const { nopegawai, page_id, can_access } = req.body;

  try {
    const existing = await UserPageAccess.findOne({
      where: { nopegawai, page_id }
    });

    if (existing) {
      await existing.update({ can_access });
    } else {
      await UserPageAccess.create({
        nopegawai,
        page_id,
        can_access
      });
    }

    // ===================================================
    // 🔥 KIRIM AKSES TERBARU VIA SOCKET.IO REALTIME
    // ===================================================
    const user = await User.findOne({ where: { nopegawai } });
    if (user) {
      const access = await UserPageAccess.findAll({
        where: { nopegawai, can_access: true },
        include: [{ model: Page, attributes: ['code'] }]
      });
      const pages = access.map(a => a.Page.code);

      const io = req.app.get('io');
      console.log(`[SOCKET UAC] Emitting ke room user_${user.id}:`, pages);
      io.to(`user_${user.id}`).emit('uac_updated', { pages });
    }

    res.json({ success: true });
  } catch (err) {
    console.error('UPDATE ACCESS ERROR:', err);
    res.status(500).json({ error: err.message });
  }
};

exports.massUpdate = async (req, res) => {
  const { nopegawai, can_access } = req.body;

  try {
    await sequelize.transaction(async (t) => {
      const allPages = await Page.findAll({ attributes: ['id'], transaction: t });
      const existingAccess = await UserPageAccess.findAll({ where: { nopegawai }, transaction: t });

      const accessMap = {};
      existingAccess.forEach(a => { accessMap[a.page_id] = a; });

      const bulkCreate = [];
      const bulkUpdate = [];

      for (const page of allPages) {
        const existing = accessMap[page.id];
        if (existing) {
          bulkUpdate.push(existing.update({ can_access }, { transaction: t }));
        } else {
          bulkCreate.push({
            nopegawai,
            page_id: page.id,
            can_access,
            createdAt: new Date(),
            updatedAt: new Date()
          });
        }
      }

      if (bulkCreate.length > 0) await UserPageAccess.bulkCreate(bulkCreate, { transaction: t });
      if (bulkUpdate.length > 0) await Promise.all(bulkUpdate);
    });

    // ===================================================
    // 🔥 KIRIM AKSES TERBARU VIA SOCKET.IO REALTIME
    // ===================================================
    const user = await User.findOne({ where: { nopegawai } });
    if (user) {
      const access = await UserPageAccess.findAll({
        where: { nopegawai, can_access: true },
        include: [{ model: Page, attributes: ['code'] }]
      });
      const pages = access.map(a => a.Page.code);

      const io = req.app.get('io');
      console.log(`[SOCKET UAC] Mass update emitting ke room user_${user.id}:`, pages);
      io.to(`user_${user.id}`).emit('uac_updated', { pages });
    }

    res.json({
      success: true,
      message: `Semua akses berhasil diubah menjadi ${can_access}`
    });

  } catch (err) {
    console.error('MASS UPDATE ERROR:', err);
    res.status(500).json({ error: err.message });
  }
};