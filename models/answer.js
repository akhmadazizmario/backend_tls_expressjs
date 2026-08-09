'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Answer extends Model {
  static associate(models) {
    Answer.belongsTo(models.Response, { foreignKey: 'responseId' });
    Answer.belongsTo(models.Question, { foreignKey: 'questionId' });
    Answer.belongsTo(models.Option, { foreignKey: 'optionId' });
  }
}


  Answer.init(
    {
      responseId: {
        type: DataTypes.INTEGER,
        allowNull: false
      },
      questionId: {
        type: DataTypes.INTEGER,
        allowNull: false
      },
      optionId: {
        type: DataTypes.INTEGER,
        allowNull: true
      },
      essay_answer: {
        type: DataTypes.TEXT,
        allowNull: true
      }
    },
    {
      sequelize,
      modelName: 'Answer',
      tableName: 'answers'
    }
  );

  return Answer;
};
