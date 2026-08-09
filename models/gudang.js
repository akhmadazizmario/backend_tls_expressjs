'use strict';
module.exports = (sequelize, DataTypes) => {
  const Gudang = sequelize.define('Gudang', {
    nama_barang: {
      type: DataTypes.STRING,
      allowNull: false
    },
    qty: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0
    },
    satuan: {
      type: DataTypes.STRING,
      allowNull: true
    },
    // 🟢 TAMBAH KOLOM GAMBAR
    gambar: { 
      type: DataTypes.STRING, // Menyimpan path atau URL gambar
      allowNull: true
    }
  }, {
    tableName: 'gudang',
    timestamps: true
  });

  Gudang.associate = function(models) {
    // Relasi ke PesananGudang
    Gudang.hasMany(models.PesananGudang, { foreignKey: 'gudang_id' });
  };

  return Gudang;
};
