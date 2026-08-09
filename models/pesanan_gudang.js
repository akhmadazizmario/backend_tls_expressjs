'use strict';
module.exports = (sequelize, DataTypes) => {
  const PesananGudang = sequelize.define('PesananGudang', {
    gudang_id: DataTypes.INTEGER,
    peminta: DataTypes.STRING,
    dept_peminta: DataTypes.STRING,
    qty: DataTypes.INTEGER,
    dibuat_oleh: DataTypes.STRING,
    status: {
      type: DataTypes.ENUM('pending', 'diproses', 'selesai', 'dibatalkan', 'return'),
      defaultValue: 'pending'
    }
  }, {
    tableName: 'pesanangudang',
    timestamps: true
  });

  PesananGudang.associate = function(models) {
    PesananGudang.belongsTo(models.Gudang, { foreignKey: 'gudang_id' });
  };

  return PesananGudang;
};
