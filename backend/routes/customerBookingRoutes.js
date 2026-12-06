// routes/customerBookingRoutes.js
// Customer booking routes. (Admin booking routes are in bookingRoutes.js.)
const express = require("express");
const router = express.Router();
const {
	createBooking,
	getUserBookings,
	getBookingById,
	verifyTicket,
} = require("../controllers/customerBookingController");
const requireLogin = require("../middleware/requireLogin");

// ID photo storage: ID_STORAGE=cloud uses Cloudinary (private), anything else uses local disk.
const useCloudIds =
	(process.env.ID_STORAGE || "").trim().toLowerCase() === "cloud";
const { uploadIdImage } = useCloudIds
	? require("../middleware/uploadIdImageCloud")
	: require("../middleware/uploadIdImage");
console.log(
	`ID photo storage: ${useCloudIds ? "Cloudinary (private)" : "local disk"}`,
);

// Login required. requireLogin runs BEFORE uploadIdImage so a visitor who isn't
// logged in can't push ID photos to storage. The user always comes from the token.
router.post("/bookings", requireLogin, uploadIdImage, createBooking); // multipart: optional "idImage_<seatId>" files
router.get("/bookings", requireLogin, getUserBookings);
router.get("/bookings/:id", requireLogin, getBookingById);
router.get("/tickets/verify/:token", verifyTicket); // public: opened by the e-ticket QR code

module.exports = router;
