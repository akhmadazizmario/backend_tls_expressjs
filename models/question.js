'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Question extends Model {
  static associate(models) {
    Question.belongsTo(models.Form, { foreignKey: 'formId' });
    Question.hasMany(models.Option, { foreignKey: 'questionId' });
    Question.hasMany(models.Answer, { foreignKey: 'questionId' });
  }
}


  Question.init(
    {
      formId: {
        type: DataTypes.INTEGER,
        allowNull: false
      },
      text: {
        type: DataTypes.STRING,
        allowNull: false
      },
      type: {
        type: DataTypes.ENUM('essay', 'single', 'multiple'),
        allowNull: false
      }
    },
    {
      sequelize,
      modelName: 'Question',
      tableName: 'questions'
    }
  );

  return Question;
};
