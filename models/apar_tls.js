'use strict';
module.exports = (sequelize, DataTypes) => {
  const AparTLS = sequelize.define('apar_tls', {
    kode_apar: {
      type: DataTypes.STRING,
      allowNull: false
    },
    kategori: {
      type: DataTypes.STRING,
      allowNull: false
    },
    tanggal_kadaluarsa: {
      type: DataTypes.DATE,
      allowNull: false
    },
    kondisi: {
      type: DataTypes.STRING,
      allowNull: true
    },
    riwayat_kerusakan: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    catatan: {
      type: DataTypes.TEXT,
      allowNull: true
    }
  }, {
    tableName: 'apar_tls'
  });

  AparTLS.associate = function(models) {
    AparTLS.hasMany(models.apar_tls_check, {
      foreignKey: 'apar_id',
      as: 'checks'
    });
  };

  return AparTLS;
};
