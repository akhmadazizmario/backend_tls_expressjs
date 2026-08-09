const express = require('express');
const router = express.Router();
const ChatController = require('../controllers/chatController');
const authMiddleware = require('../middleware/authMiddleware');

// Semua route chat harus pakai auth
router.get('/:userId', authMiddleware, ChatController.getChats);
router.post('/send', authMiddleware, ChatController.sendMessage);

// Gunakan rute ini untuk menandai semua pesan dalam percakapan sebagai sudah dibaca.
// Pastikan ini adalah satu-satunya rute PUT ke '/read'.
router.put('/read/:userId', authMiddleware, ChatController.markConversationAsRead);

router.get('/', authMiddleware, ChatController.getChatList);

// Fitur tambahan (biarkan tetap sama)
router.put('/:chatId/edit', authMiddleware, ChatController.editMessage);
router.delete('/:chatId', authMiddleware, ChatController.deleteMessage);
router.post('/:chatId/reply', authMiddleware, ChatController.replyMessage);

// Endpoint baru untuk mengunggah file dan mengirim pesan
router.post('/send-file', authMiddleware, ChatController.uploadChatFile.single('file'), ChatController.sendFileMessage);

module.exports = router;