const { JmlKaryawanLo, sequelize } = require("../../models");
const { hrPoolPromise } = require("../../config/mssql3");
const cron = require("node-cron");
const { Op } = require("sequelize");

/* =====================================================
   HITUNG JUMLAH KARYAWAN LO (SNAPSHOT)
===================================================== */
async function fetchLoCount(pool) {
  const result = await pool.request().query(`
    SELECT COUNT(*) AS total
    FROM ht_empl AS m WITH (NOLOCK)
    INNER JOIN ht_empl_pact AS p WITH (NOLOCK) ON p.mID = m.sID
    WHERE
      m.xDimis BETWEEN 1 AND 10
      AND p.xIsDef = 1
      AND (p.xEDate >= GETDATE() OR p.xIsLong = 1)
      AND m.xGroup LIKE 'L.O LINE %'
  `);

  return Number(result.recordset[0]?.total || 0);
}

/* =====================================================
   SYNC DATA HARI INI SAJA
===================================================== */
async function syncJmlKaryawanLo() {
  const pool = await hrPoolPromise;
  const today = new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD

  const totalToday = await fetchLoCount(pool);
  const transaction = await sequelize.transaction();

  try {
    // 🔹 UPSERT HANYA 1 BARIS (HARI INI)
    await JmlKaryawanLo.upsert(
      {
        xDate: today,
        qty: totalToday
      },
      { transaction }
    );

    // 🔹 SIMPAN DATA 8 HARI TERAKHIR SAJA
    const keepDates = [];
    for (let i = 0; i < 30; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      keepDates.push(d.toLocaleDateString("en-CA"));
    }

    await JmlKaryawanLo.destroy({
      where: {
        xDate: {
          [Op.notIn]: keepDates
        }
      },
      transaction
    });

    await transaction.commit();
    console.log(`[LO] Sync success | ${today} = ${totalToday}`);
  } catch (err) {
    await transaction.rollback();
    console.error("[LO] Sync failed", err);
    throw err;
  }
}

/* =====================================================
   DISTRIBUTED LOCK (AMAN PM2 / MULTI INSTANCE)
===================================================== */
async function runWithLock() {
  const [lock] = await sequelize.query(
    "SELECT GET_LOCK('jml_karyawan_lo_sync', 5) AS locked"
  );

  if (!lock[0].locked) {
    console.log("[LO] Lock active, skip");
    return;
  }

  try {
    await syncJmlKaryawanLo();
  } finally {
    await sequelize.query(
      "SELECT RELEASE_LOCK('jml_karyawan_lo_sync')"
    );
  }
}

/* =====================================================
   CRON JAM 05:00 PAGI
===================================================== */
function startAutoSyncLo() {
  // jalan sekali saat server start
  runWithLock();

  // tiap jam 05:00 pagi
  cron.schedule("0 5 * * *", async () => {
    await runWithLock();
  });
}

module.exports = {
  startAutoSyncLo
};
