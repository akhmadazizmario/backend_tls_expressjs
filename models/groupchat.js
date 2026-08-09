'use strict';
const { Model } = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class GroupChat extends Model {
    static associate(models) {
      GroupChat.belongsTo(models.Group, { foreignKey: 'groupId' });
      GroupChat.belongsTo(models.User, { as: 'sender', foreignKey: 'senderId' });
      GroupChat.hasMany(models.GroupChatRead, { foreignKey: 'groupChatId' });
    }
  }
  GroupChat.init({
    groupId: DataTypes.INTEGER,
    senderId: DataTypes.INTEGER,
    message: DataTypes.TEXT,
    fileUrl: DataTypes.STRING,
    replyTo: DataTypes.INTEGER
  }, {
    sequelize,
    modelName: 'GroupChat',
  });
  return GroupChat;
};
