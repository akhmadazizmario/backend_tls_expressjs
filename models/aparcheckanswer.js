'use strict';
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class AparCheckAnswer extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      // define association here
      AparCheckAnswer.belongsTo(models.AparCheckDetail, {
  foreignKey: 'apar_check_detail_id',
  onDelete: 'CASCADE'
});

AparCheckAnswer.belongsTo(models.AparQuestion, {
  foreignKey: 'apar_question_id'
  // ❌ TANPA CASCADE
});

    }
  }
  AparCheckAnswer.init({
    apar_check_detail_id: DataTypes.INTEGER,
    apar_question_id: DataTypes.INTEGER,
    jawaban: DataTypes.STRING
  }, {
    sequelize,
    modelName: 'AparCheckAnswer',
  });
  return AparCheckAnswer;
};