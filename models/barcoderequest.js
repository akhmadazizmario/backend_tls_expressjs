'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class BarcodeRequest extends Model {
    static associate(models) {
      // contoh relasi ke tabel User (kalau ada model User)
      BarcodeRequest.belongsTo(models.User, { 
        foreignKey: 'requested_by', 
        as: 'requester'
      });
      BarcodeRequest.belongsTo(models.User, { 
        foreignKey: 'approved_by', 
        as: 'approver'
      });
    }
  }

  BarcodeRequest.init({
    requested_by: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    approved_by: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    detail: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    pesan_approve: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    status: {
    type: DataTypes.ENUM('dalam_proses', 'approve', 'dibatalkan', 'sedang_dikirim'),
    allowNull: false,
    defaultValue: 'dalam_proses',
  },
  gambar: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  }, {
    sequelize,
    modelName: 'BarcodeRequest',
    tableName: 'BarcodeRequests',
  });

  return BarcodeRequest;
};
