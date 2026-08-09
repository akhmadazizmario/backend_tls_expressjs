'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Pelamar extends Model {
    static associate(models) {
      // Relasi: Pelamar milik 1 Loker
      Pelamar.belongsTo(models.Loker, {
        foreignKey: 'lokerId',
        as: 'loker'
      });
    }
  }

  Pelamar.init({
    lokerId: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    nama_lengkap: {
      type: DataTypes.STRING,
      allowNull: false
    },
    email: {
      type: DataTypes.STRING,
      allowNull: false
    },
    no_hp: DataTypes.STRING,
    nik: DataTypes.STRING,
    jenis_kelamin: {
      type: DataTypes.ENUM('Laki-laki', 'Perempuan')
    },
    tempat_lahir: DataTypes.STRING,
    tanggal_lahir: DataTypes.DATEONLY,
    alamat: DataTypes.TEXT,
    posisi: DataTypes.STRING,
    jenjang_pendidikan: DataTypes.STRING,
    nama_sekolah: DataTypes.STRING,
    jurusan: DataTypes.STRING,
    nilai_sekolah: DataTypes.STRING,
    dokumen_tambahan: DataTypes.STRING,
    tinggi_badan: DataTypes.FLOAT,
    berat_badan: DataTypes.FLOAT,

    // Tambahan field baru
    usia: DataTypes.INTEGER,
    kecamatan: DataTypes.STRING,
    kabupatenkota: DataTypes.STRING,
    provinsi: DataTypes.STRING,
    sumberinfoloker: DataTypes.STRING,

    // Kolom RT & RW Baru
    rt: DataTypes.STRING,
    rw: DataTypes.STRING,

    sumber_informasidua: DataTypes.STRING,
    pengalaman_kerja_tlsi: {
      type: DataTypes.ENUM('Ya', 'Tidak')
    },
    detail_pengalaman_tls: DataTypes.TEXT,

  }, {
    sequelize,
    modelName: 'Pelamar',
    tableName: 'Pelamar'
  });

  return Pelamar;
};
