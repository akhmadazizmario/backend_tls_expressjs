'use strict';
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class Apar extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      // define association here
    }
  }
  Apar.init({
    kode_apar: DataTypes.STRING,
    lokasi: DataTypes.STRING,
    tanggal_kadaluarsa: DataTypes.DATE
  }, {
    sequelize,
    modelName: 'Apar',
  });
  return Apar;
};