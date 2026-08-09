'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Option extends Model {
  static associate(models) {
    Option.belongsTo(models.Question, { foreignKey: 'questionId' });
    Option.hasMany(models.Answer, { foreignKey: 'optionId' });
  }
}


  Option.init(
    {
      questionId: {
        type: DataTypes.INTEGER,
        allowNull: false
      },
      text: {
        type: DataTypes.STRING,
        allowNull: false
      }
    },
    {
      sequelize,
      modelName: 'Option',
      tableName: 'options'
    }
  );

  return Option;
};
