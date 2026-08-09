'use strict';
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class AparCheck extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      // define association here
      AparCheck.hasMany(models.AparCheckDetail, {
  foreignKey: 'apar_check_id',
  onDelete: 'CASCADE'
});

    }
  }
  AparCheck.init({
    tanggal: DataTypes.DATE,
    user_id: DataTypes.INTEGER
  }, {
    sequelize,
    modelName: 'AparCheck',
  });
  return AparCheck;
};