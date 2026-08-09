'use strict';
const { Model } = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class Chat extends Model {
    static associate(models) {
      Chat.belongsTo(models.User, { as: 'sender', foreignKey: 'senderId' });
      Chat.belongsTo(models.User, { as: 'receiver', foreignKey: 'receiverId' });
      Chat.hasMany(models.ChatRead, { foreignKey: 'chatId' });
    }
  }
  Chat.init({
    senderId: DataTypes.INTEGER,
    receiverId: DataTypes.INTEGER,
    message: DataTypes.TEXT,
    fileUrl: DataTypes.STRING,
    replyTo: DataTypes.INTEGER,
    status: DataTypes.ENUM('sent', 'delivered', 'read')
  }, {
    sequelize,
    modelName: 'Chat',
  });
  return Chat;
};
