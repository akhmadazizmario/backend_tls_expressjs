'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class ItemNoStok extends Model {
    static associate(models) {
      // Definisikan relasi di sini jika ada
    }
  }

  ItemNoStok.init({
    // Informasi Vendor & Pengiriman
    supplier: DataTypes.STRING,
    delivery: DataTypes.STRING,
    to: DataTypes.STRING,
    remark: DataTypes.TEXT,
    po_number: DataTypes.STRING,
    date: DataTypes.DATEONLY,
    npb: DataTypes.STRING,
    cust: DataTypes.STRING,

    // Detail Barang
    item_name: {
      type: DataTypes.STRING,
      allowNull: false
    },
    kategori: DataTypes.STRING, // Baru
    spesifikasi: DataTypes.TEXT,
    color: DataTypes.STRING,
    size: DataTypes.STRING,
    qty: {
      type: DataTypes.FLOAT,
      defaultValue: 0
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
    ongkir: {
      type: DataTypes.DECIMAL(15, 2),
      defaultValue: 0
    },
    unit: DataTypes.STRING,
    bank_name: DataTypes.STRING,    // Baru
    bank_account: DataTypes.STRING, // Baru

    // Termin & Logistik
    dly_date: DataTypes.DATEONLY,
    payment: DataTypes.STRING,
    ship_by: DataTypes.STRING,
    packing: DataTypes.STRING,

    // Standar Kualitas & Tambahan
    testing_standard: DataTypes.TEXT,
    color_standard: DataTypes.TEXT,
    memo: DataTypes.STRING,        // Baru
    other_remark: DataTypes.TEXT,

    // Status Transisi
    status: {
      type: DataTypes.ENUM('pending', 'stok', 'no_stok'),
      defaultValue: 'pending'
    },

    group_key: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'ID unik untuk grouping multiple items'
    },

    // Audit Fields
    createdBy: DataTypes.STRING,
    updatedBy: DataTypes.STRING,
    deletedAt: DataTypes.DATE
  }, {
    sequelize,
    modelName: 'ItemNoStok',
    tableName: 'ItemNoStoks',
    paranoid: true, 
    timestamps: true 
  });

  return ItemNoStok;
};