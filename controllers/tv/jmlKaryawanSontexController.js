const { JmlKaryawanSontex, sequelize } = require("../../models");
const { hrPoolPromise } = require("../../config/mssql3");
const cron = require("node-cron");
const { Op } = require("sequelize");

/* =====================================================
            HITUNG JUMLAH KARYAWAN SONTEX (NON STICK)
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

  return Number(result.recordset?.[0]?.total || 0);
}

/* =====================================================
          SYNC SNAPSHOT HARI INI (SAFE MODE)
===================================================== */
async function syncJmlKaryawanSontex() {
  const pool = await hrPoolPromise;
  const today = new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD

  // 1️⃣ hitung snapshot hari ini
  const totalToday = await fetchSontexCount(pool);

  // 🛡️ GUARD #1 — hasil tidak valid
  if (totalToday < 0) {
    console.warn("[SONTEX] Invalid total, skip sync (SAFE MODE)");
    return;
  }

  const transaction = await sequelize.transaction();

  try {
    // 2️⃣ UPSERT HARI INI
    await JmlKaryawanSontex.upsert(
      {
        xDate: today,
        qty: totalToday
      },
      { transaction }
    );

    // 3️⃣ SIMPAN DATA 30 HARI TERAKHIR
    const keepDates = [];
    for (let i = 0; i < 30; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      keepDates.push(d.toLocaleDateString("en-CA"));
    }

    // 🛡️ GUARD #2 — proteksi delete
    if (!keepDates.length) {
      console.warn("[SONTEX] keepDates empty, skip delete (SAFE MODE)");
      await transaction.commit();
      return;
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
    console.log(`[SONTEX] Sync OK | ${today} = ${totalToday}`);
  } catch (err) {
    await transaction.rollback();
    console.error("[SONTEX] Sync FAILED", err);
    throw err;
  }
}

/* =====================================================
            MYSQL DISTRIBUTED LOCK (AMAN PM2)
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
            CRON JOB (12 JAM SEKALI)      
===================================================== */
function startAutoSyncSontex() {
  // sync sekali saat server start
  runWithLock();

  // tiap 12 jam (00:00 & 12:00 WIB)
  cron.schedule(
    "0 */12 * * *",
    async () => {
      await runWithLock();
    },
    {
      timezone: "Asia/Jakarta"
    }
  );
}

module.exports = {
  startAutoSyncSontex
};
