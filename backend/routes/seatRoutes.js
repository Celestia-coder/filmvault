// routes/seatRoutes.js
const express = require("express");
const router = express.Router();
const { getSeatMap, updateSeatStatus } = require("../controllers/seatController");
const requireAdmin = require("../middleware/requireAdmin");

// Admin only. The branch comes from the login token, not from the URL.
router.get("/admin/cinemas/:id/seat-map", requireAdmin, getSeatMap);
router.put("/admin/showtimes/:id/seats/:seatId", requireAdmin, updateSeatStatus);

module.exports = router;