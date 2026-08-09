const express = require('express');
const router = express.Router();
const guestController = require('../../controllers/buku_tamu/guestController');

router.get("/export/pdf", guestController.exportGuestPDF);
router.get("/count", guestController.getGuestCount);

// CREATE
router.post('/', guestController.createGuest);

// GET ALL
router.get('/', guestController.getAllGuests);

// DELETE
router.delete('/:id', guestController.deleteGuest);

module.exports = router;
