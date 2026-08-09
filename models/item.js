'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Item extends Model {
    static associate(models) {
      // Relasi: Satu barang bisa memiliki banyak history permintaan
      this.hasMany(models.Request, {
        foreignKey: 'id_item',
        as: 'requests'
      });
    }
  }
  Item.init({
    factory: DataTypes.STRING,
    npb: DataTypes.STRING,
    po_number: DataTypes.STRING,
    bill_date: DataTypes.DATEONLY,
    in_date: DataTypes.DATEONLY,
    dokumen_bc: DataTypes.STRING,
    supplier: DataTypes.STRING,
    akses_code: DataTypes.STRING,
    kategori: DataTypes.STRING,
    item_name: {
      type: DataTypes.STRING,
      allowNull: false
    },
    // Keuangan & Perbankan
    price_per_pcs: {
      type: DataTypes.DECIMAL(15, 2),
      defaultValue: 0
    },
    amount: {
      type: DataTypes.DECIMAL(20, 2),
      defaultValue: 0
    },
    spesifikasi: DataTypes.TEXT,
    deskripsi: DataTypes.TEXT,
    brand: DataTypes.STRING,
    color: DataTypes.STRING,
    size: DataTypes.STRING,
    status_barang: {
      type: DataTypes.ENUM('Pending', 'Received'),
      defaultValue: 'Pending'
    },
    tgl_terima: {
      type: DataTypes.DATE,
      allowNull: true
    },
    qty_awal: {
      type: DataTypes.FLOAT,
      defaultValue: 0
    },
    stok_sekarang: {
      type: DataTypes.FLOAT,
      defaultValue: 0
    },
    max_qty: {
      type: DataTypes.FLOAT,
      defaultValue: 0,
      allowNull: true
    },
    min_qty: {
      type: DataTypes.FLOAT,
      defaultValue: 0,
      allowNull: true
    },
    unit: DataTypes.STRING,
    rak: DataTypes.STRING,
    rak_no: DataTypes.STRING,
    createdBy: DataTypes.STRING,
    updatedBy: DataTypes.STRING,
    deletedBy: DataTypes.STRING,
  }, {
    sequelize,
    modelName: 'Item',
    tableName: 'Items',
    paranoid: true, // Mengaktifkan Soft Delete (deletedAt)
  });
  return Item;
};