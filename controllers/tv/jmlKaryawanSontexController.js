const { JmlKaryawanSontex, sequelize } = require("../../models");
const { hrPoolPromise } = require("../../config/mssql3");
const cron = require("node-cron");
const { Op } = require("sequelize");

/* =====================================================
   HITUNG JUMLAH KARYAWAN SOOM SONTEX (NON STICK)
   SNAPSHOT SAAT INI (UNTUK HARI INI SAJA)
===================================================== */
async function fetchSontexCount(pool) {
  const result = await pool.request().query(`
    SELECT COUNT(*) AS total
    FROM ht_empl AS m WITH (NOLOCK)
    INNER JOIN ht_empl_pact AS p WITH (NOLOCK) ON p.mID = m.sID
    WHERE
      m.xDimis BETWEEN 1 AND 10
      AND p.xIsDef = 1
      AND (p.xEDate >= GETDATE() OR p.xIsLong = 1)
      AND m.xGroup LIKE 'SOOM SONTEX %'
      AND m.xGroup NOT LIKE 'SOOM SONTEX STICK%'
  `);

  return Number(result.recordset[0]?.total || 0);
}

/* =====================================================
   SYNC DATA HARI INI SAJA
===================================================== */
async function syncJmlKaryawanSontex() {
  const pool = await hrPoolPromise;

  const today = new Date().toISOString().split("T")[0];

  // 1️⃣ hitung snapshot hari ini
  const totalToday = await fetchSontexCount(pool);

  const transaction = await sequelize.transaction();

  try {
    // 2️⃣ UPSERT HANYA 1 BARIS (HARI INI)
    await JmlKaryawanSontex.upsert(
      {
        xDate: today,
        qty: totalToday
      },
      { transaction }
    );

    // 3️⃣ JAGA DATA CUMA 8 HARI (ROLLING)
    const keepDates = [];
    for (let i = 0; i < 30; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      keepDates.push(d.toISOString().split("T")[0]);
    }

    await JmlKaryawanSontex.destroy({
      where: {
        xDate: {
          [Op.notIn]: keepDates
        }
      },
      transaction
    });

    await transaction.commit();
    console.log(`[SONTEX] Sync success | ${today} = ${totalToday}`);
  } catch (err) {
    await transaction.rollback();
    throw err;
  }
}

/* =====================================================
   DISTRIBUTED LOCK (AMAN PM2 / MULTI INSTANCE)
===================================================== */
async function runWithLock() {
  const [lock] = await sequelize.query(
    "SELECT GET_LOCK('jml_karyawan_sontex_sync', 5) AS locked"
  );

  if (!lock[0].locked) {
    console.log("[SONTEX] Lock active, skip");
    return;
  }

  try {
    console.log("[SONTEX] Start sync");
    await syncJmlKaryawanSontex();
    console.log("[SONTEX] Done sync");
  } catch (err) {
    console.error("[SONTEX ERROR]", err);
  } finally {
    await sequelize.query(
      "SELECT RELEASE_LOCK('jml_karyawan_sontex_sync')"
    );
  }
}

/* =====================================================
   CRON JAM 05:00 PAGI
===================================================== */
function startAutoSyncSontex() {
  // jalan sekali saat server start
  runWithLock();

  // setiap jam 05:00 pagi
  cron.schedule("0 5 * * *", async () => {
    await runWithLock();
  });
}

module.exports = {
  startAutoSyncSontex
};
