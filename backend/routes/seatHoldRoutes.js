// routes/seatHoldRoutes.js
// Customer-facing seat routes. (Admin seat routes are in seatRoutes.js.)
const express = require("express");
const router = express.Router();
const { getSeatMap, holdSeats } = require("../controllers/seatHoldController");
const requireLogin = require("../middleware/requireLogin");

// Public read (a logged-in user's own holds are marked using the login token)
router.get("/showtimes/:id/seats", getSeatMap);

// Used by a logged-in customer (not admin-only, so no /admin prefix).
// Login required: the seats are held for the user in the login token.
router.post("/showtimes/:id/seats/hold", requireLogin, holdSeats);

module.exports = router;
