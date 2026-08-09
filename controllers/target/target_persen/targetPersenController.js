const { sql, poolPromise } = require("../../../config/mssql");

// const getReport = async (req, res) => {
//   try {
//     const { sDate, deptId, line } = req.query;
//     const pool = await poolPromise;
//     const reportDate = new Date(sDate);

//     // 1. Ambil data dari Stored Procedure
//     const result = await pool.request()
//       .input("sDate", sql.VarChar, sDate)
//       .input("pDeptID", sql.Int, deptId)
//       .execute("tlsCOBA1_test_sp_Target_Day_04022026");

//     let rawData = result.recordset;

//     if (!rawData || rawData.length === 0) {
//       return res.json({ matrix: {}, totalOperator: 0, joinCategories: [], uniqueLines: [] });
//     }

//     // 2. FILTER UTAMA (Validasi Jam dan Group)
//     rawData = rawData.filter(item => {
//       const hasHour = item.xHour !== null && item.xHour !== undefined && item.xHour !== "";
//       const groupName = (item.xGroup || "").toUpperCase().trim();
//       const isValidGroup = groupName !== "" && !groupName.includes("DP ASPENG") && !groupName.includes("TEAM TARGET");
//       return hasHour && isValidGroup;
//     });

//     // 3. AMBIL DAFTAR LINE UNIK
//     const uniqueGroups = [...new Set(rawData.map(item => {
//       let g = item.xGroup.trim();
//       return g.replace(/\s?\d+$/, '').replace(/[0-9]+$/, '').trim();
//     }))].filter(Boolean).sort();

//     // 4. FILTER BERDASARKAN PILIHAN LINE
//     let filteredData = rawData;
//     if (line && line !== "ALL" && line !== "") {
//       filteredData = rawData.filter(d => (d.xGroup || "").trim().startsWith(line));
//     }

//     // 5. AMBIL DATA OPERATOR UNIK (Satu EmplCode satu data)
//     const map = new Map();
//     const dataOrangUnik = [];
//     filteredData.forEach(item => {
//       if (!map.has(item.xEmplCode)) {
//         map.set(item.xEmplCode, true);
//         dataOrangUnik.push(item);
//       }
//     });

//     // 6. LOGIKA MASA KERJA
//     const getJoinCategory = (joinDateStr, dId) => {
//       if (!joinDateStr) return "NO DATE";
//       const joinDate = new Date(joinDateStr);
//       const diffTime = Math.abs(reportDate - joinDate);
//       const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
//       const diffWeeks = diffDays / 7;
//       const diffMonths = diffDays / 30.44;

//       const d = parseInt(dId);
//       if (d === 10161) {
//         if (diffMonths <= 1) return "0-1 Bulan";
//         if (diffMonths <= 2) return "1-2 Bulan";
//         if (diffMonths <= 3) return "2-3 Bulan";
//         if (diffMonths <= 4) return "3-4 Bulan";
//         if (diffMonths <= 5) return "4-5 Bulan";
//         if (diffMonths <= 6) return "5-6 Bulan";
//         if (diffMonths <= 7) return "6-7 Bulan";
//         if (diffMonths <= 8) return "7-8 Bulan";
//         return "> 8 Bulan";
//       }
//       return diffWeeks <= 2 ? "0-2 minggu" : diffWeeks <= 4 ? "3-4 minggu" : diffWeeks <= 8 ? "5-8 minggu" : diffWeeks <= 12 ? "9-12 minggu" : diffWeeks <= 16 ? "13-16 minggu" : diffWeeks <= 20 ? "17-20 minggu" : ">20 minggu";
//     };

//     // 7. HEADER KATEGORI (SINKRON DENGAN FRONTEND)
//     let joinCategories = [];
//     const dInt = parseInt(deptId);
//     if (dInt === 10161) {
//       joinCategories = ["0-1 Bulan", "1-2 Bulan", "2-3 Bulan", "3-4 Bulan", "4-5 Bulan", "5-6 Bulan", "6-7 Bulan", "7-8 Bulan", "> 8 Bulan"];
//     } else {
//       joinCategories = ["0-2 minggu", "3-4 minggu", "5-8 minggu", "9-12 minggu", "13-16 minggu", "17-20 minggu", ">20 minggu"];
//     }

//     const rateCategories = ["0-30", "31-50", "51-60", "61-70", "71-80", "81-90", "91-100", ">100"];

//     // 8. BUAT STRUKTUR MATRIX
//     const matrix = {};
//     joinCategories.forEach(j => {
//       matrix[j] = { total: 0 };
//       rateCategories.forEach(r => { matrix[j][r] = 0; });
//     });

//     // 9. ISI DATA (LOGIKA DESIMAL TERHADAP .5)
//     dataOrangUnik.forEach(d => {
//       const join = getJoinCategory(d.xJoinDate, deptId);
//       const r = d.xTRealRate || 0;
//       let rateCat = "";

//       if (r < 30.5) rateCat = "0-30";
//       else if (r < 50.5) rateCat = "31-50";
//       else if (r < 60.5) rateCat = "51-60";
//       else if (r < 70.5) rateCat = "61-70";
//       else if (r < 80.5) rateCat = "71-80";
//       else if (r < 90.5) rateCat = "81-90";
//       else if (r <= 100.5) rateCat = "91-100";
//       else rateCat = ">100";

//       if (matrix[join]) {
//         matrix[join][rateCat] += 1;
//         matrix[join].total += 1;
//       }
//     });

//     res.json({ matrix, totalOperator: dataOrangUnik.length, joinCategories, uniqueLines: uniqueGroups });

//   } catch (err) {
//     console.error("Error Report:", err);
//     res.status(500).json({ message: "Internal Server Error" });
//   }
// };

const getReport = async (req, res) => {
  try {
    const { sDate, deptId, line } = req.query;
    const pool = await poolPromise;

    // 1. Ambil data dari Stored Procedure
    const result = await pool.request()
      .input("sDate", sql.VarChar, sDate)
      .input("pDeptID", sql.Int, deptId)
      .execute("tlsCOBA1_test_sp_Target_Day_04022026");

    let rawData = result.recordset;

    if (!rawData || rawData.length === 0) {
      return res.json({ matrix: {}, totalOperator: 0, joinCategories: [], uniqueLines: [] });
    }

    // 2. FILTER UTAMA (Hanya ambil yang punya Jam dan Group Valid)
    rawData = rawData.filter(item => {
      const hasHour = item.xHour !== null && item.xHour !== undefined && item.xHour !== "";
      const groupName = (item.xGroup || "").toUpperCase().trim();
      const isValidGroup = groupName !== "" && !groupName.includes("DP ASPENG") && !groupName.includes("TEAM TARGET");
      return hasHour && isValidGroup;
    });

    // 3. AMBIL DAFTAR LINE UNIK (Untuk dropdown filter di frontend)
    const uniqueGroups = [...new Set(rawData.map(item => {
      let g = item.xGroup.trim();
      return g.replace(/\s?\d+$/, '').replace(/[0-9]+$/, '').trim();
    }))].filter(Boolean).sort();

    // 4. FILTER BERDASARKAN PILIHAN LINE
    let filteredData = rawData;
    if (line && line !== "ALL" && line !== "") {
      filteredData = rawData.filter(d => (d.xGroup || "").trim().startsWith(line));
    }

    // 5. AMBIL DATA OPERATOR UNIK (Satu NIK satu data saja)
    const map = new Map();
    const dataOrangUnik = [];
    filteredData.forEach(item => {
      if (!map.has(item.xEmplCode)) {
        map.set(item.xEmplCode, true);
        dataOrangUnik.push(item);
      }
    });

    // 6. HEADER KATEGORI (Definisi statis untuk Matrix)
    const dInt = parseInt(deptId);
    let joinCategories = [];
    if (dInt === 10161) { 
  joinCategories = ["0-1 Bulan", "1-2 Bulan", "2-3 Bulan", "3-4 Bulan", "4-5 Bulan", "5-6 Bulan", "6-7 Bulan", "7-8 Bulan", "> 8 Bulan"];
} 
else if (dInt === 10266) { // Khusus SULAM (Disepadankan 8 range)
  joinCategories = [
    "0-2 minggu", "3-4 minggu", "5-8 minggu", "9-12 minggu", 
    "13-16 minggu", "17-20 minggu", "21-24 minggu", ">24 minggu"
  ];
} 
else { // Selain Linking & Sulam
  joinCategories = [
    "0-2 minggu", "3-4 minggu", "5-8 minggu", "9-12 minggu", 
    "13-16 minggu", "17-20 minggu", ">20 minggu"
  ];
}

    const rateCategories = ["0-40", "41-50", "51-60", "61-70", "71-80", "81-90", "91-100", ">100"];

    // 7. BUAT STRUKTUR MATRIX KOSONG
    const matrix = {};
    joinCategories.forEach(j => {
      matrix[j] = { total: 0 };
      rateCategories.forEach(r => { matrix[j][r] = 0; });
    });

    // 8. ISI DATA MATRIX
    dataOrangUnik.forEach(d => {
      // --- A. Penentuan Kategori Masa Kerja ---
      let joinCat = "";
      if (dInt === 10161) {
        const m = d.xJoinMonth || 0;
        if (m > 8) {
          joinCat = "> 8 Bulan";
        } else if (m >= 1) {
          joinCat = `${m - 1}-${m} Bulan`; // Pastikan string ini sama dengan joinCategories di point 6
        } else {
          joinCat = "0-1 Bulan"; // Fallback jika m=0
        }
      }  else if (dInt === 10266) {
  const w = d.xJoinWeek || 0;

  if (w <= 2) joinCat = "0-2 minggu";
  else if (w <= 4) joinCat = "3-4 minggu";
  else if (w <= 8) joinCat = "5-8 minggu";
  else if (w <= 12) joinCat = "9-12 minggu";
  else if (w <= 16) joinCat = "13-16 minggu";
  else if (w <= 20) joinCat = "17-20 minggu";
  else if (w <= 24) joinCat = "21-24 minggu";
  else joinCat = ">24 minggu";

      } else {
        const w = d.xJoinWeek || 0;
        if (w <= 2) joinCat = "0-2 minggu";
        else if (w <= 4) joinCat = "3-4 minggu";
        else if (w <= 8) joinCat = "5-8 minggu";
        else if (w <= 12) joinCat = "9-12 minggu";
        else if (w <= 16) joinCat = "13-16 minggu";
        else if (w <= 20) joinCat = "17-20 minggu";
        else joinCat = ">20 minggu";
      }

      // --- B. Penentuan Kategori Rate (Mapping Angka ke Range) ---
      // const efficiency = parseFloat(d.xBTRealRate) || 0; 
      const efficiency = parseFloat(d.xBConvertRate) || 0;
      let rateCat = "";

      if (efficiency <= 40) rateCat = "0-40";
      else if (efficiency <= 50) rateCat = "41-50";
      else if (efficiency <= 60) rateCat = "51-60";
      else if (efficiency <= 70) rateCat = "61-70";
      else if (efficiency <= 80) rateCat = "71-80";
      else if (efficiency <= 90) rateCat = "81-90";
      else if (efficiency <= 100) rateCat = "91-100";
      else rateCat = ">100";

      // --- C. Masukkan ke Matrix ---
      if (matrix[joinCat]) {
        // Tambahkan ke kolom range yang sesuai
        matrix[joinCat][rateCat] += 1;
        // Tambahkan ke total baris tersebut
        matrix[joinCat].total += 1;
      }
    });

    // 9. Kirim Response
    res.json({ 
      matrix, 
      totalOperator: dataOrangUnik.length, 
      joinCategories, 
      uniqueLines: uniqueGroups 
    });

  } catch (err) {
    console.error("Error Report:", err);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

// const getReport = async (req, res) => {
//   try {
//     const { sDate, deptId, line } = req.query;
//     const pool = await poolPromise;
//     const reportDate = new Date(sDate);

//     // 1. Ambil data dari Stored Procedure
//     const result = await pool.request()
//       .input("sDate", sql.VarChar, sDate)
//       .input("pDeptID", sql.Int, deptId)
//       //.execute("tls_test_sp_Target_Day_04022026");
//       .execute("tlsCOBA1_test_sp_Target_Day_04022026");

//     let rawData = result.recordset;

//     if (!rawData || rawData.length === 0) {
//       return res.json({ matrix: {}, totalOperator: 0, joinCategories: [], produksiTotal: 0, uniqueLines: [] });
//     }

//     // 2. ✅ FILTER UTAMA: xHour valid & xGroup valid (Bukan null, DP ASPENG, atau TEAM TARGET)
//     rawData = rawData.filter(item => {
//       // Validasi Jam Kerja
//       const hasHour = item.xHour !== null && item.xHour !== undefined && item.xHour !== "";
      
//       // Validasi Group
//       const groupName = (item.xGroup || "").toUpperCase().trim();
//       const isValidGroup = 
//         groupName !== "" && 
//         !groupName.includes("DP ASPENG") && 
//         !groupName.includes("TEAM TARGET");

//       return hasHour && isValidGroup;
//     });

//     if (rawData.length === 0) {
//       return res.json({ matrix: {}, totalOperator: 0, joinCategories: [], produksiTotal: 0, uniqueLines: [] });
//     }

//     // 3. ✅ AMBIL DAFTAR LINE UNIK (Untuk Dropdown di UI)
//     const uniqueGroups = [...new Set(rawData.map(item => {
//       let g = item.xGroup.trim();
//       // Menghilangkan angka di akhir (misal: "LINE A 1" jadi "LINE A")
//       return g.replace(/\s?\d+$/, '').replace(/[0-9]+$/, '').trim();
//     }))].filter(Boolean).sort();

//     // 4. ✅ FILTER BERDASARKAN PILIHAN LINE (Jika ada filter dari user)
//     let filteredData = rawData;
//     if (line && line !== "ALL" && line !== "") {
//       filteredData = rawData.filter(d => (d.xGroup || "").trim().startsWith(line));
//     }

//     // 5. ✅ AMBIL DATA OPERATOR UNIK (Satu EmplCode satu data)
//     const map = new Map();
//     const dataOrangUnik = [];
//     filteredData.forEach(item => {
//       if (!map.has(item.xEmplCode)) {
//         map.set(item.xEmplCode, true);
//         dataOrangUnik.push(item);
//       }
//     });

//     // 6. ✅ LOGIKA DINAMIS MASA KERJA
//     const getJoinCategory = (joinDateStr, dId) => {
//       if (!joinDateStr) return "NO DATE";
//       const joinDate = new Date(joinDateStr);
//       const diffTime = Math.abs(reportDate - joinDate);
//       const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
//       const diffWeeks = diffDays / 7;
//       const diffMonths = diffDays / 30.44;

//       const d = parseInt(dId);
      
//       if (d === 10161) { // DEPT LINKING
//         if (diffMonths <= 1) return "0-1 Bulan";
//         if (diffMonths <= 2) return "1-2 Bulan";
//         if (diffMonths <= 3) return "2-3 Bulan";
//         if (diffMonths <= 4) return "3-4 Bulan";
//         if (diffMonths <= 5) return "4-5 Bulan";
//         if (diffMonths <= 6) return "5-6 Bulan";
//         if (diffMonths <= 7) return "6-7 Bulan";
//         if (diffMonths <= 8) return "7-8 Bulan";
//         return "> 8 Bulan";
//       }
      
//       if (d === 10266) { // DEPT SULAM
//         if (diffWeeks <= 2) return "0-2 minggu";
//         if (diffWeeks <= 4) return "3-4 minggu";
//         if (diffWeeks <= 8) return "5-8 minggu";
//         if (diffWeeks <= 12) return "9-12 minggu";
//         if (diffWeeks <= 16) return "13-16 minggu";
//         if (diffWeeks <= 20) return "17-20 minggu";
//         return ">20 minggu";
//         // if (diffMonths <= 2) return "1-2 bulan";
//         // if (diffMonths <= 3) return "2-3 bulan";
//         // if (diffMonths <= 6) return "3-6 bulan";
//         // return ">6 bulan";
//       }

//       // DEFAULT (DEPT LAIN)
//       if (diffWeeks <= 2) return "0-2 minggu";
//         if (diffWeeks <= 4) return "3-4 minggu";
//         if (diffWeeks <= 8) return "5-8 minggu";
//         if (diffWeeks <= 12) return "9-12 minggu";
//         if (diffWeeks <= 16) return "13-16 minggu";
//         if (diffWeeks <= 20) return "17-20 minggu";
//         return ">20 minggu";
//       // if (diffWeeks <= 2) return "0-2 minggu";
//       // if (diffWeeks <= 4) return "3-4 minggu";
//       // if (diffMonths <= 2) return "1-2 bulan";
//       // if (diffMonths <= 3) return "2-3 bulan";
//       // return ">3 bulan";
//     };

//     // 7. TENTUKAN HEADER KATEGORI UNTUK MATRIX
//     let joinCategories = [];
//     const dInt = parseInt(deptId);
//     if (dInt === 10161) {
//       joinCategories = ["0-1 Bulan", "1-2 Bulan", "2-3 Bulan", "3-4 Bulan", "4-5 Bulan", "5-6 Bulan", "6-7 Bulan", "7-8 Bulan", "> 8 Bulan"];
//     } else if (dInt === 10266) {
//       joinCategories = ["0-2 minggu", "3-4 minggu", "5-8 minggu", "9-12 minggu", "13-16 minggu", "17-20 minggu", ">20 minggu"];
//       // joinCategories = ["0-2 minggu", "1-2 bulan", "2-3 bulan", "3-6 bulan", ">6 bulan"];
//     } else {
//       // joinCategories = ["0-2 minggu", "3-4 minggu", "1-2 bulan", "2-3 bulan", ">3 bulan"];
//        joinCategories = ["0-2 minggu", "3-4 minggu", "5-8 minggu", "9-12 minggu", "13-16 minggu", "17-20 minggu", ">20 minggu"];
//     }

//     const rateCategories = ["0-30","30.5-50.49","51-60","61-70","71-80","81-90","91-100",">100"];

//     // 8. BUAT STRUKTUR MATRIX
//     const matrix = {};
//     joinCategories.forEach(j => {
//       matrix[j] = { total: 0 };
//       rateCategories.forEach(r => { matrix[j][r] = 0; });
//     });

//     // 9. ISI DATA KE DALAM MATRIX
//     dataOrangUnik.forEach(d => {
//       const join = getJoinCategory(d.xJoinDate, deptId);
//       const r = d.xTRealRate || 0;
//       let rateCat = "";

//       if (r < 30.5) rateCat = "0-30";
//       else if (r < 51) rateCat = "30.5-50.49";
//       else if (r < 61) rateCat = "51-60";
//       else if (r < 71) rateCat = "61-70";
//       else if (r < 81) rateCat = "71-80";
//       else if (r < 91) rateCat = "81-90";
//       else if (r <= 100) rateCat = "91-100";
//       else rateCat = ">100";

//       if (matrix[join]) {
//         matrix[join][rateCat] += 1;
//         matrix[join].total += 1;
//       }
//     });

//     // 10. KIRIM RESPON KE FRONTEND
//     res.json({
//       matrix, 
//       totalOperator: dataOrangUnik.length,
//       joinCategories,
//       uniqueLines: uniqueGroups 
//     });

//   } catch (err) {
//     console.error("Error Report:", err);
//     res.status(500).json({ message: "Internal Server Error" });
//   }
// };

const getReportEmployeeUnder50 = async (req, res) => {
  try {
    const { sDate, deptId, line } = req.query;
    const pool = await poolPromise;

    // 1. Eksekusi Stored Procedure
    const result = await pool.request()
      .input("sDate", sql.VarChar, sDate)
      .input("pDeptID", sql.Int, deptId)
      //.execute("tls_test_sp_Target_Day_04022026");
      .execute("tlsCOBA1_test_sp_Target_Day_04022026");

    let rawData = result.recordset;

    if (!rawData || rawData.length === 0) {
      return res.json({ success: true, data: [], total: 0 });
    }

    // 2. Filter Validasi & Cleaning (Menghapus data kosong atau grup yang tidak relevan)
    rawData = rawData.filter(item => {
      const hasHour = item.xHour !== null && item.xHour !== undefined && item.xHour !== "";
      const groupName = (item.xGroup || "").toUpperCase().trim();
      const isValidGroup = 
        groupName !== "" && 
        !groupName.includes("DP ASPENG") && 
        !groupName.includes("TEAM TARGET");

      return hasHour && isValidGroup;
    });

    // 3. Filter Berdasarkan Line (Jika user memilih line tertentu)
    if (line && line !== "ALL" && line !== "") {
      rawData = rawData.filter(d => (d.xGroup || "").trim().startsWith(line));
    }

    // 4. Mapping Data (Menghilangkan duplikasi EmplCode jika perlu)
    const employeeMap = new Map();

    rawData.forEach(item => {
      //const rate = item.xBTRealRate || 0;
      
      // Kita simpan semua, tanpa filter < 50 atau < 150
      if (!employeeMap.has(item.xEmplCode)) {
        employeeMap.set(item.xEmplCode, {
          emplCode: item.xEmplCode,
          emplName: item.xEmplName,
          group: item.xGroup,
          line: item.xLine,
          deptName: item.xDeptName,
          //realRate: rate, // Menampilkan rate asli apa adanya
          realRate: item.xBTRealRate,
          convertRate: item.xBConvertRate,
          //joinDate: item.xJoinDate,
          xJoinMonth: item.xJoinMonth,
          xJoinWeek: item.xJoinWeek,
          workName: item.xWorkName,
          qty: item.xQty,
          target: item.xTarget
        });
      }
    });

    // 5. Sorting (Opsional: Dari rate terkecil ke terbesar agar mudah dianalisis)
    const finalData = Array.from(employeeMap.values())
      .sort((a, b) => a.realRate - b.realRate);

    // 6. Kirim Respon
    res.json({
      success: true,
      total: finalData.length,
      data: finalData
    });

  } catch (err) {
    console.error("Error Get All Employee Rates:", err);
    res.status(500).json({ success: false, message: "Internal Server Error", error: err.message });
  }
};

const getReportEmployeeUnderMonth = async (req, res) => {
  try {
    // Menggunakan sBeginDate dan sEndDate untuk rentang bulan
    const { sBeginDate, sEndDate, deptId, line } = req.query;
    const pool = await poolPromise;

    // 1. Eksekusi Stored Procedure Monthly
    const result = await pool.request()
      .input("sBeginDate", sql.VarChar, sBeginDate)
      .input("sEndDate", sql.VarChar, sEndDate)
      .input("pDeptID", sql.Int, deptId)
      .execute("tlsCOBA1_test_sp_Target_Month_04022026"); // Menggunakan SP yang baru

    let rawData = result.recordset;

    if (!rawData || rawData.length === 0) {
      return res.json({ success: true, data: [], total: 0 });
    }

    // 2. Filter Validasi & Cleaning (Menghapus data kosong atau grup yang tidak relevan)
    rawData = rawData.filter(item => {
      const hasHour = item.xHour !== null && item.xHour !== undefined && item.xHour !== "";
      const groupName = (item.xGroup || "").toUpperCase().trim();
      const isValidGroup = 
        groupName !== "" && 
        !groupName.includes("DP ASPENG") && 
        !groupName.includes("TEAM TARGET");

      return hasHour && isValidGroup;
    });

    // 3. Filter Berdasarkan Line (Jika user memilih line tertentu)
    if (line && line !== "ALL" && line !== "") {
      rawData = rawData.filter(d => (d.xGroup || "").trim().startsWith(line));
    }

    // 4. Mapping Data (Menghilangkan duplikasi EmplCode jika perlu)
    const employeeMap = new Map();

    rawData.forEach(item => {
      //const rate = item.xBTRealRate || 0;
      
      // Kita simpan semua, tanpa filter < 50 atau < 150
      if (!employeeMap.has(item.xEmplCode)) {
        employeeMap.set(item.xEmplCode, {
          emplCode: item.xEmplCode,
          emplName: item.xEmplName,
          group: item.xGroup,
          line: item.xLine,
          deptName: item.xDeptName,
          //realRate: rate, // Menampilkan rate asli apa adanya
          realRate: item.xBTRealRate,
          convertRate: item.xBConvertRate,
          //joinDate: item.xJoinDate,
          xJoinMonth: item.xJoinMonth,
          xJoinWeek: item.xJoinWeek,
          workName: item.xWorkName,
          qty: item.xQty,
          target: item.xTarget
        });
      }
    });

    // 5. Sorting (Opsional: Dari rate terkecil ke terbesar agar mudah dianalisis)
    const finalData = Array.from(employeeMap.values())
      .sort((a, b) => a.realRate - b.realRate);

    // 6. Kirim Respon
    res.json({
      success: true,
      total: finalData.length,
      data: finalData
    });

  } catch (err) {
    console.error("Error Get All Employee Rates:", err);
    res.status(500).json({ success: false, message: "Internal Server Error", error: err.message });
  }
};

// Jangan lupa ekspor fungsinya
module.exports = { 
  getReport, 
  getReportEmployeeUnder50 ,
  getReportEmployeeUnderMonth
};
