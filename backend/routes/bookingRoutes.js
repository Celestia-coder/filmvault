// routes/bookingRoutes.js

// Admin booking routes. (Customer booking routes are in customerBookingRoutes.js.)
const express = require("express");
const router = express.Router();
const {
	getAdminBookings,
	cancelBooking,
	getBookingIdImages,
	getBookingIdImageFile,
} = require("../controllers/bookingController");
const requireAdmin = require("../middleware/requireAdmin");

// Admin only. The branch comes from the login token, not from the URL.
router.get("/admin/bookings", requireAdmin, getAdminBookings); // ?status=&date=&movieId=
router.patch("/admin/bookings/:id", requireAdmin, cancelBooking);
router.get("/admin/bookings/:id/id-images", requireAdmin, getBookingIdImages); // -> { images: [{ seat, url, ... }] }
router.get("/admin/bookings/:id/id-image", requireAdmin, getBookingIdImages); // older name, same response (also has `url`)
// No requireAdmin here on purpose: an <img> tag can't send the login header. The
// controller requires the short-lived signed link (?t=) that id-images hands out.
router.get("/admin/bookings/:id/id-image/file", getBookingIdImageFile);

module.exports = router;
