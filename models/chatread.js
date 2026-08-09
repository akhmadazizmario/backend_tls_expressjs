'use strict';
const { Model } = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class ChatRead extends Model {
    static associate(models) {
      ChatRead.belongsTo(models.Chat, { foreignKey: 'chatId' });
      ChatRead.belongsTo(models.User, { foreignKey: 'userId' });
    }
  }
  ChatRead.init({
    chatId: DataTypes.INTEGER,
    userId: DataTypes.INTEGER,
    readAt: DataTypes.DATE
  }, {
    sequelize,
    modelName: 'ChatRead',
  });
  return ChatRead;
};
