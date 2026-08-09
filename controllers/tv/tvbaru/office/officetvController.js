const { sql, poolPromise } = require("../../../../config/mssql"); 

// ==========================================
// 1. GET LINKING WARNING OFFICE
// ==========================================
const getLinkingWarningoffice = async (req, res) => {
  try {
    const pool = await poolPromise;

    const today = new Date();
    today.setDate(today.getDate() - 1); 
    
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    const sDate = `${year}-${month}-${day}`; 

    const result = await pool.request()
      .input("sDate", sql.VarChar(10), sDate)
      .input("pDeptID", sql.Int, 10161)
      .execute("tlsCOBA1_test_sp_Target_Day_04022026");

    const dataMap = {};

    result.recordset
      .filter(row => {
        // ✅ Perbaikan Syntax: Menggunakan operator && secara benar
        const rateValid = Number(row.xTRealRate) < 50;
        const joinValid = Number(row.xJoinMonth) > 5;
        const hourValid = row.xHour !== null && row.xHour !== undefined; 
        
        return rateValid && joinValid && hourValid;
      })
      .forEach(row => {
        const key = row.xEmplCode;
        if (!dataMap[key]) {
          dataMap[key] = {
            xDeptName: row.xDeptName,
            xJoinDate: row.xJoinDate,
            xJoinMonth: row.xJoinMonth,
            xLine: row.xLine,
            xEmplCode: row.xEmplCode,
            xEmplName: row.xEmplName,
            xGroup: row.xGroup,
            xInfo: row.xInfo,
            xTRealRate: Number(row.xTRealRate)
          };
        }
      });

    const data = Object.values(dataMap).sort((a, b) => a.xTRealRate - b.xTRealRate);

    res.json({
      success: true,
      total: data.length,
      data
    });

  } catch (error) {
    console.error("Error getLinkingWarning:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

// ==========================================
// 2. GET SONTEX WARNING OFFICE
// ==========================================
const getSontexWarningoffice = async (req, res) => {
  try {
    const pool = await poolPromise;

    const today = new Date();
    const sDate = today.toISOString().slice(0, 10);
    const pDeptIDs = [10221];
    let allData = [];

    for (const deptId of pDeptIDs) {
      const result = await pool.request()
        .input("sDate", sql.VarChar(10), sDate)
        .input("pDeptID", sql.Int, deptId)
        .execute("tlsCOBA1_test_sp_Target_Day_04022026");

      allData = allData.concat(result.recordset);
    }

    const dataMap = {};

    allData
      .filter(row => {
        const isUnderRate = Number(row.xTRealRate) < 10;
        const isSSTLine = row.xLine && row.xLine.toUpperCase().includes('SST');
        const hourValid = row.xHour !== null && row.xHour !== undefined; // ✅ Cek anti null
        
        return isUnderRate && isSSTLine && hourValid;
      })
      .forEach(row => {
        const key = row.xEmplCode;
        if (!dataMap[key]) {
          dataMap[key] = {
            xDeptName: row.xDeptName,
            xJoinDate: row.xJoinDate,
            xJoinMonth: row.xJoinMonth,
            xLine: row.xLine,
            xEmplCode: row.xEmplCode,
            xEmplName: row.xEmplName,
            xGroup: row.xGroup,
            xInfo: row.xInfo,
            xTRealRate: Number(row.xTRealRate)
          };
        }
      });

    const data = Object.values(dataMap).sort((a, b) => a.xTRealRate - b.xTRealRate);

    res.json({
      success: true,
      total: data.length,
      data
    });

  } catch (error) {
    console.error("Error getSulamWarning:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};
const getSlide2Warningoffice = async (req, res) => {
  try {
    const pool = await poolPromise;

    let targetDate = req.query.pDate || req.body.pDate;

    if (!targetDate) {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1); 
      const yYear = yesterday.getFullYear();
      const yMonth = String(yesterday.getMonth() + 1).padStart(2, '0');
      const yDay = String(yesterday.getDate()).padStart(2, '0');
      targetDate = `${yYear}-${yMonth}-${yDay}`;
    }

    const mapRowData = (row, label) => ({
      xDeptLabel: label,
      xDeptName: row.xDeptName,
      xJoinDate: row.xJoinDate,
      xJoinMonth: row.xJoinMonth,
      xLine: row.xLine,
      xEmplCode: row.xEmplCode,
      xEmplName: row.xEmplName,
      xGroup: row.xGroup,
      xInfo: row.xInfo,
      xHour: row.xHour,
      xTRealRate: Number(row.xTRealRate)
    });

    const naturalSort = (a, b) => {
      const groupA = a.xGroup ? a.xGroup.toUpperCase() : '';
      const groupB = b.xGroup ? b.xGroup.toUpperCase() : '';
      return groupA.localeCompare(groupB, undefined, { numeric: true, sensitivity: 'base' });
    };

    // --- 3.1 DATA LINKING ---
    const resLinking = await pool.request()
      .input("sDate", sql.VarChar(10), targetDate)
      .input("pDeptID", sql.Int, 10161)
      .execute("tlsCOBA1_test_sp_Target_Day_04022026");

    const linkingMap = {};
    resLinking.recordset
      .filter(row => {
        const hourValid = row.xHour !== null && row.xHour !== undefined; 
        const rateValid = Number(row.xTRealRate) < 50;
        const joinValid = Number(row.xJoinMonth) > 4;
        const groupUpper = row.xGroup ? row.xGroup.toUpperCase() : '';
        const isTargetLine = groupUpper.includes('LINKING LINE A') || 
                             groupUpper.includes('LINKING LINE B') || 
                             groupUpper.includes('LINKING LINE C') || 
                             groupUpper.includes('LINKING LINE D');
        return hourValid && rateValid && joinValid && isTargetLine;
      })
      .forEach(row => {
        if (!linkingMap[row.xEmplCode]) {
          linkingMap[row.xEmplCode] = mapRowData(row, 'LINKING');
        }
      });

    // --- 3.2 DATA SONTEX ---
    const resSontex = await pool.request()
      .input("sDate", sql.VarChar(10), targetDate)
      .input("pDeptID", sql.Int, 10221)
      .execute("tlsCOBA1_test_sp_Target_Day_04022026");

    const sontexMap = {};
    resSontex.recordset
      .filter(row => {
        const hourValid = row.xHour !== null && row.xHour !== undefined; 
        const rateValid = Number(row.xTRealRate) < 50;
        const joinValid = Number(row.xJoinMonth) > 4;
        const lineUpper = row.xLine ? row.xLine.toUpperCase() : '';
        const groupUpper = row.xGroup ? row.xGroup.toUpperCase() : '';

        const isSoomSontex = lineUpper.includes('SST') && groupUpper.includes('SOOM SONTEX');
        const isSteam = lineUpper.includes('STEAM') && groupUpper.includes('STEAM');
        const isSewing = lineUpper.includes('SEWING') && groupUpper.includes('STICK');

        return hourValid && rateValid && joinValid && (isSoomSontex || isSteam || isSewing);
      })
      .forEach(row => {
        if (!sontexMap[row.xEmplCode]) {
          let subDeptLabel = 'SONTEX';
          const groupUpper = row.xGroup.toUpperCase();
          if (groupUpper.includes('SOOM SONTEX')) subDeptLabel = 'SONTEX';
          else if (groupUpper.includes('STEAM')) subDeptLabel = 'STEAM';
          else if (groupUpper.includes('STICK')) subDeptLabel = 'SEWING';

          sontexMap[row.xEmplCode] = mapRowData(row, subDeptLabel);
        }
      });

    // --- 3.3 DATA SEWING LO ---
    const resSewingLo = await pool.request()
      .input("sDate", sql.VarChar(10), targetDate)
      .input("pDeptID", sql.Int, 10264)
      .execute("tlsCOBA1_test_sp_Target_Day_04022026");

    const sewingLoMap = {};
    resSewingLo.recordset
      .filter(row => {
        const hourValid = row.xHour !== null && row.xHour !== undefined; 
        const rateValid = Number(row.xTRealRate) < 50;
        const joinValid = Number(row.xJoinMonth) > 4;
        const groupUpper = row.xGroup ? row.xGroup.toUpperCase() : '';
        const isTargetGroup = groupUpper.includes('L.O LINE A') || groupUpper.includes('L.O LINE B');
        return hourValid && rateValid && joinValid && isTargetGroup;
      })
      .forEach(row => {
        if (!sewingLoMap[row.xEmplCode]) {
          sewingLoMap[row.xEmplCode] = mapRowData(row, 'SEWING LO');
        }
      });

    // --- 3.4 DATA QC LAMPU ---
    const resQcLampu = await pool.request()
      .input("sDate", sql.VarChar(10), targetDate)
      .input("pDeptID", sql.Int, 10265)
      .execute("tlsCOBA1_test_sp_Target_Day_04022026");

    const qcLampuMap = {};
    resQcLampu.recordset
      .filter(row => {
        const hourValid = row.xHour !== null && row.xHour !== undefined; 
        const rateValid = Number(row.xTRealRate) < 50;
        const joinValid = Number(row.xJoinMonth) > 4;
        const groupUpper = row.xGroup ? row.xGroup.toUpperCase() : '';
        const isTargetGroup = groupUpper.includes('QC. LAMPU LINE A') || groupUpper.includes('QC. LAMPU LINE B');
        return hourValid && rateValid && joinValid && isTargetGroup;
      })
      .forEach(row => {
        if (!qcLampuMap[row.xEmplCode]) {
          qcLampuMap[row.xEmplCode] = mapRowData(row, 'QC LAMPU');
        }
      });

    // --- 3.5 DATA SULAM ---
    const resSulam = await pool.request()
      .input("sDate", sql.VarChar(10), targetDate)
      .input("pDeptID", sql.Int, 10266)
      .execute("tlsCOBA1_test_sp_Target_Day_04022026");

    const sulamMap = {};
    resSulam.recordset
      .filter(row => {
        const hourValid = row.xHour !== null && row.xHour !== undefined; 
        const rateValid = Number(row.xTRealRate) < 50;
        const joinValid = Number(row.xJoinMonth) > 4;
        const groupUpper = row.xGroup ? row.xGroup.toUpperCase() : '';
        const isTargetGroup = groupUpper.includes('SULAM LINE A') || groupUpper.includes('SULAM LINE B');
        return hourValid && rateValid && joinValid && isTargetGroup;
      })
      .forEach(row => {
        if (!sulamMap[row.xEmplCode]) {
          sulamMap[row.xEmplCode] = mapRowData(row, 'SULAM');
        }
      });

    // --- 3.6 MERGE & SORT DATA ---
    const finalLinking = Object.values(linkingMap).sort(naturalSort);
    const finalSontex = Object.values(sontexMap).sort(naturalSort);
    const finalSewingLo = Object.values(sewingLoMap).sort(naturalSort);
    const finalQcLampu = Object.values(qcLampuMap).sort(naturalSort);
    const finalSulam = Object.values(sulamMap).sort(naturalSort);

    const combinedData = [
      ...finalLinking, 
      ...finalSontex, 
      ...finalSewingLo, 
      ...finalQcLampu, 
      ...finalSulam
    ];

    res.json({
      success: true,
      activeDate: targetDate, 
      total: combinedData.length,
      data: combinedData
    });

  } catch (error) {
    console.error("Error getSlide2Warningoffice:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

// const getSlide2Warningoffice = async (req, res) => {
//   try {
//     const pool = await poolPromise;

//     // --- 1. SET UP TANGGAL KEMARIN (Untuk Linking) ---
//     const yesterday = new Date();
//     yesterday.setDate(yesterday.getDate() - 2); 
//     const yYear = yesterday.getFullYear();
//     const yMonth = String(yesterday.getMonth() + 1).padStart(2, '0');
//     const yDay = String(yesterday.getDate()).padStart(2, '0');
//     const linkingDate = `${yYear}-${yMonth}-${yDay}`; 

//     // --- 2. SET UP TANGGAL HARI INI (Untuk Sontex, Sewing LO, QC Lampu, Sulam) ---
//     const today = new Date();
//     const todayDate = today.toISOString().slice(0, 10);

//     // Fungsi pembantu pembentuk struktur objek data
//     const mapRowData = (row, label) => ({
//       xDeptLabel: label,
//       xDeptName: row.xDeptName,
//       xJoinDate: row.xJoinDate,
//       xJoinMonth: row.xJoinMonth,
//       xLine: row.xLine,
//       xEmplCode: row.xEmplCode,
//       xEmplName: row.xEmplName,
//       xGroup: row.xGroup,
//       xInfo: row.xInfo,
//       xTRealRate: Number(row.xTRealRate)
//     });

//     // Fungsi pembantu sort natural alfabet + angka (A01 - B30)
//     const naturalSort = (a, b) => {
//       const groupA = a.xGroup ? a.xGroup.toUpperCase() : '';
//       const groupB = b.xGroup ? b.xGroup.toUpperCase() : '';
//       return groupA.localeCompare(groupB, undefined, { numeric: true, sensitivity: 'base' });
//     };


//     // --- 3. AMBIL & FILTER DATA LINKING (Dept: 10161) ---
//     const resLinking = await pool.request()
//       .input("sDate", sql.VarChar(10), linkingDate)
//       .input("pDeptID", sql.Int, 10161)
//       .execute("tlsCOBA1_test_sp_Target_Day_04022026");

//     const linkingMap = {};
//     resLinking.recordset
//       .filter(row => {
//         const rateValid = Number(row.xTRealRate) < 50;
//         const joinValid = Number(row.xJoinMonth) > 4;
//         const groupUpper = row.xGroup ? row.xGroup.toUpperCase() : '';
//         const isTargetLine = groupUpper.includes('LINKING LINE A') || 
//                              groupUpper.includes('LINKING LINE B') || 
//                              groupUpper.includes('LINKING LINE C') || 
//                              groupUpper.includes('LINKING LINE D');
//         return rateValid && joinValid && isTargetLine;
//       })
//       .forEach(row => {
//         if (!linkingMap[row.xEmplCode]) {
//           linkingMap[row.xEmplCode] = mapRowData(row, 'LINKING');
//         }
//       });


//     // --- 4. AMBIL & FILTER DATA SONTEX (Dept: 10221) ---
//     const resSontex = await pool.request()
//       .input("sDate", sql.VarChar(10), todayDate)
//       .input("pDeptID", sql.Int, 10221)
//       .execute("tlsCOBA1_test_sp_Target_Day_04022026");

//     const sontexMap = {};
//     resSontex.recordset
//       .filter(row => {
//         const rateValid = Number(row.xTRealRate) < 50;
//         const joinValid = Number(row.xJoinMonth) > 4;
//         const lineUpper = row.xLine ? row.xLine.toUpperCase() : '';
//         const groupUpper = row.xGroup ? row.xGroup.toUpperCase() : '';

//         const isSoomSontex = lineUpper.includes('SST') && groupUpper.includes('SOOM SONTEX');
//         const isSteam = lineUpper.includes('STEAM') && groupUpper.includes('STEAM');
//         const isSewing = lineUpper.includes('SEWING') && groupUpper.includes('STICK');

//         return rateValid && joinValid && (isSoomSontex || isSteam || isSewing);
//       })
//       .forEach(row => {
//         if (!sontexMap[row.xEmplCode]) {
//           let subDeptLabel = 'SONTEX';
//           const groupUpper = row.xGroup.toUpperCase();
//           if (groupUpper.includes('SOOM SONTEX')) subDeptLabel = 'SONTEX';
//           else if (groupUpper.includes('STEAM')) subDeptLabel = 'STEAM';
//           else if (groupUpper.includes('STICK')) subDeptLabel = 'SEWING';

//           sontexMap[row.xEmplCode] = mapRowData(row, subDeptLabel);
//         }
//       });


//     // --- 5. AMBIL & FILTER DATA SEWING LO (Dept: 10264) ---
//     const resSewingLo = await pool.request()
//       .input("sDate", sql.VarChar(10), todayDate)
//       .input("pDeptID", sql.Int, 10264)
//       .execute("tlsCOBA1_test_sp_Target_Day_04022026");

//     const sewingLoMap = {};
//     resSewingLo.recordset
//       .filter(row => {
//         const rateValid = Number(row.xTRealRate) < 50;
//         const joinValid = Number(row.xJoinMonth) > 4;
//         const groupUpper = row.xGroup ? row.xGroup.toUpperCase() : '';
//         const isTargetGroup = groupUpper.includes('L.O LINE A') || groupUpper.includes('L.O LINE B');
//         return rateValid && joinValid && isTargetGroup;
//       })
//       .forEach(row => {
//         if (!sewingLoMap[row.xEmplCode]) {
//           sewingLoMap[row.xEmplCode] = mapRowData(row, 'SEWING LO');
//         }
//       });


//     // --- 6. AMBIL & FILTER DATA QC LAMPU (Dept: 10265) ---
//     const resQcLampu = await pool.request()
//       .input("sDate", sql.VarChar(10), todayDate)
//       .input("pDeptID", sql.Int, 10265)
//       .execute("tlsCOBA1_test_sp_Target_Day_04022026");

//     const qcLampuMap = {};
//     resQcLampu.recordset
//       .filter(row => {
//         const rateValid = Number(row.xTRealRate) < 50;
//         const joinValid = Number(row.xJoinMonth) > 4;
//         const groupUpper = row.xGroup ? row.xGroup.toUpperCase() : '';
//         const isTargetGroup = groupUpper.includes('QC. LAMPU LINE A') || groupUpper.includes('QC. LAMPU LINE B');
//         return rateValid && joinValid && isTargetGroup;
//       })
//       .forEach(row => {
//         if (!qcLampuMap[row.xEmplCode]) {
//           qcLampuMap[row.xEmplCode] = mapRowData(row, 'QC LAMPU');
//         }
//       });


//     // --- 7. AMBIL & FILTER DATA SULAM (Dept: 10266) ---
//     const resSulam = await pool.request()
//       .input("sDate", sql.VarChar(10), todayDate)
//       .input("pDeptID", sql.Int, 10266)
//       .execute("tlsCOBA1_test_sp_Target_Day_04022026");

//     const sulamMap = {};
//     resSulam.recordset
//       .filter(row => {
//         const rateValid = Number(row.xTRealRate) < 50;
//         const joinValid = Number(row.xJoinMonth) > 4;
//         const groupUpper = row.xGroup ? row.xGroup.toUpperCase() : '';
//         const isTargetGroup = groupUpper.includes('SULAM LINE A') || groupUpper.includes('SULAM LINE B');
//         return rateValid && joinValid && isTargetGroup;
//       })
//       .forEach(row => {
//         if (!sulamMap[row.xEmplCode]) {
//           sulamMap[row.xEmplCode] = mapRowData(row, 'SULAM');
//         }
//       });


//     // --- 8. URUTKAN DAN GABUNGKAN SEMUA BLOK DATA ---
//     const finalLinking = Object.values(linkingMap).sort(naturalSort);
//     const finalSontex = Object.values(sontexMap).sort(naturalSort);
//     const finalSewingLo = Object.values(sewingLoMap).sort(naturalSort);
//     const finalQcLampu = Object.values(qcLampuMap).sort(naturalSort);
//     const finalSulam = Object.values(sulamMap).sort(naturalSort);

//     // Penggabungan berurutan per kelompok blok departemen
//     const combinedData = [
//       ...finalLinking, 
//       ...finalSontex, 
//       ...finalSewingLo, 
//       ...finalQcLampu, 
//       ...finalSulam
//     ];

//     res.json({
//       success: true,
//       total: combinedData.length,
//       data: combinedData
//     });

//   } catch (error) {
//     console.error("Error getSlide2Warningoffice:", error);
//     res.status(500).json({
//       success: false,
//       message: "Internal Server Error"
//     });
//   }
// };

module.exports = { getLinkingWarningoffice, getSontexWarningoffice, getSlide2Warningoffice };