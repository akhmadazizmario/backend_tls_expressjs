// 'use strict';
// module.exports = (sequelize, DataTypes) => {
//   const AparTLSCheck = sequelize.define('apar_tls_check', {
//     apar_id: {
//       type: DataTypes.INTEGER,
//       allowNull: false
//     },
//     question_id: {
//       type: DataTypes.INTEGER,
//       allowNull: false
//     },
//     tanggal: {
//       type: DataTypes.DATEONLY,
//       allowNull: false
//     },
//     jawaban: {
//       type: DataTypes.BOOLEAN,
//       allowNull: false
//     }
//   }, {
//     tableName: 'apar_tls_check'
//   });

//   AparTLSCheck.associate = function(models) {
//     AparTLSCheck.belongsTo(models.apar_tls, {
//       foreignKey: 'apar_id',
//       as: 'apar'
//     });

//     AparTLSCheck.belongsTo(models.apar_questions_tls, {
//       foreignKey: 'question_id',
//       as: 'question'
//     });
//   };

//   return AparTLSCheck;
// };

'use strict';

module.exports = (sequelize, DataTypes) => {
  const AparTLSCheck = sequelize.define(
    'apar_tls_check',
    {
      apar_id: {
        type: DataTypes.INTEGER,
        allowNull: false
      },
      question_id: {
        type: DataTypes.INTEGER,
        allowNull: false
      },
      tanggal: {
        type: DataTypes.DATEONLY,
        allowNull: false
      },
      jawaban: {
        type: DataTypes.BOOLEAN,
        allowNull: false
      }
    },
    {
      tableName: 'apar_tls_check',
      timestamps: true
    }
  );

  AparTLSCheck.associate = function (models) {
    AparTLSCheck.belongsTo(models.apar_tls, {
      foreignKey: 'apar_id',
      as: 'apar'
    });

    AparTLSCheck.belongsTo(models.apar_questions_tls, {
      foreignKey: 'question_id',
      as: 'question',
      onDelete: 'CASCADE'
    });
  };

  return AparTLSCheck;
};
