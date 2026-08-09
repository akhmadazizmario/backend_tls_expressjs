// 'use strict';
// const { Model } = require('sequelize');
// module.exports = (sequelize, DataTypes) => {
//   class ComplainBuilding extends Model {
//     static associate(models) {
//       ComplainBuilding.belongsTo(models.User, { foreignKey: 'user_id', as: 'pelapor' });
//       ComplainBuilding.belongsTo(models.User, { foreignKey: 'worker_id', as: 'pekerja' });
//     }
//   }
//   ComplainBuilding.init({
//     user_id: DataTypes.INTEGER,
//     worker_id: DataTypes.INTEGER,
//     image1: DataTypes.STRING,
//     image2: DataTypes.STRING,
//     keluhan: DataTypes.TEXT,
//     kategori: DataTypes.ENUM('mess', 'building'),
//     status: DataTypes.ENUM('dalam_proses', 'review', 'ditolak', 'selesai', 'tidak_dikerjakan'),
//     deadline: DataTypes.DATE,
//     lokasi: DataTypes.STRING,
//   }, {
//     sequelize,
//     modelName: 'ComplainBuilding',
//     tableName: 'complain_buildings'
//   });
//   return ComplainBuilding;
// };


'use strict';
const { Model, DataTypes } = require('sequelize');
const moment = require('moment-timezone'); // Pastikan Anda sudah menginstal paket ini

module.exports = (sequelize, DataTypes) => {
  class ComplainBuilding extends Model {
    static associate(models) {
      ComplainBuilding.belongsTo(models.User, { foreignKey: 'user_id', as: 'pelapor' });
      ComplainBuilding.belongsTo(models.User, { foreignKey: 'worker_id', as: 'pekerja' });
    }
  }

  ComplainBuilding.init({
    user_id: DataTypes.INTEGER,
    worker_id: DataTypes.INTEGER,
    image1: DataTypes.STRING,
    image2: DataTypes.STRING,
    keluhan: DataTypes.TEXT,
    kategori: DataTypes.ENUM('mess', 'building'),
    status: DataTypes.ENUM('dalam_proses', 'review', 'ditolak', 'selesai', 'tidak_dikerjakan'),
    deadline: DataTypes.DATE,
    lokasi: DataTypes.STRING,
    createdAt: {
      type: DataTypes.DATE,
      get() {
        // Mengubah waktu dari UTC ke WIB saat data diambil
        const value = this.getDataValue('createdAt');
        return value ? moment.utc(value).tz('Asia/Jakarta').format('YYYY-MM-DD HH:mm:ss') : null;
      }
    },
    updatedAt: {
      type: DataTypes.DATE,
      get() {
        // Mengubah waktu dari UTC ke WIB saat data diambil
        const value = this.getDataValue('updatedAt');
        return value ? moment.utc(value).tz('Asia/Jakarta').format('YYYY-MM-DD HH:mm:ss') : null;
      }
    }
  }, {
    sequelize,
    modelName: 'ComplainBuilding',
    tableName: 'complain_buildings',
    // Gunakan hooks untuk memastikan waktu disimpan dalam WIB
    hooks: {
      beforeCreate: (complain, options) => {
        complain.createdAt = moment().tz('Asia/Jakarta').toDate();
        complain.updatedAt = moment().tz('Asia/Jakarta').toDate();
      },
      beforeUpdate: (complain, options) => {
        complain.updatedAt = moment().tz('Asia/Jakarta').toDate();
      }
    }
  });

  return ComplainBuilding;
};