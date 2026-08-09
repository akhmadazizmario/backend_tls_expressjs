// 'use strict';
// module.exports = (sequelize, DataTypes) => {
//   const AparQuestionsTLS = sequelize.define('apar_questions_tls', {
//     pertanyaan: {
//       type: DataTypes.STRING,
//       allowNull: false
//     },
//     is_active: {
//       type: DataTypes.BOOLEAN,
//       defaultValue: true
//     }
//   }, {
//     tableName: 'apar_questions_tls'
//   });

//   AparQuestionsTLS.associate = function(models) {
//     AparQuestionsTLS.hasMany(models.apar_tls_check, {
//       foreignKey: 'question_id',
//       as: 'checks'
//     });
//   };

//   return AparQuestionsTLS;
// };


'use strict';

module.exports = (sequelize, DataTypes) => {
  const AparQuestionsTLS = sequelize.define(
    'apar_questions_tls',
    {
      pertanyaan: {
        type: DataTypes.STRING,
        allowNull: false
      },

      // boleh dibiarkan kalau masih dipakai untuk filter
      is_active: {
        type: DataTypes.BOOLEAN,
        defaultValue: true
      }
    },
    {
      tableName: 'apar_questions_tls',
      timestamps: true,
      paranoid: false // 🔴 PENTING: pastikan false
    }
  );

  AparQuestionsTLS.associate = function (models) {
    AparQuestionsTLS.hasMany(models.apar_tls_check, {
      foreignKey: 'question_id',
      as: 'checks',
      onDelete: 'CASCADE' // 🔥 sinkron dengan DB
    });
  };

  return AparQuestionsTLS;
};
