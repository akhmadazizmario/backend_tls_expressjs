'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Request extends Model {
    static associate(models) {
      // Relasi: Setiap permintaan merujuk ke satu barang
      this.belongsTo(models.Item, {
        foreignKey: 'id_item',
        as: 'item'
      });
    }
  }
  Request.init({
    id_item: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    tgl_permintaan: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW
    },
    diminta_oleh: {
      type: DataTypes.STRING,
      allowNull: false
    },
    tgl_diperlukan: DataTypes.DATEONLY,
    untuk_Dept: DataTypes.STRING,
    lokasi_penggunaan: DataTypes.STRING,
    tujuan_penggunaan: DataTypes.TEXT,
    qty_diminta: {
      type: DataTypes.FLOAT,
      allowNull: false
    },
    status_approval: {
      type: DataTypes.ENUM('Pending', 'Approved', 'Rejected'),
      defaultValue: 'Pending'
    },
    approved_by: DataTypes.STRING,
    tgl_approval: DataTypes.DATE,
    catatan_admin: DataTypes.TEXT
  }, {
    sequelize,
    modelName: 'Request',
    tableName: 'Requests',
  });
  return Request;
};