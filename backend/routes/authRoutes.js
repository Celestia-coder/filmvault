// routes/authRoutes.js
const express = require("express");
const router = express.Router();
const {
	register,
	sendRegisterOtp,
	login,
	googleAuth,
	forgotPassword,
	resetPassword,
	getProfile,
	updateProfile,
} = require("../controllers/authController");
const requireLogin = require("../middleware/requireLogin");
const rateLimit = require("../middleware/rateLimit");

// Per-visitor (IP) limits against password guessing and email spam. They are
// generous for real people. A successful login doesn't count towards its limit.
const MINUTES = 60 * 1000;
// Counted per visitor AND per email, so someone guessing one account's password
// doesn't lock everybody else (e.g. a whole school network) out of logging in.
const loginLimit = rateLimit({
	windowMs: 15 * MINUTES,
	max: 10,
	keyPrefix: "login:",
	keyFn: (req) =>
		String(req.body?.email ?? "")
			.trim()
			.toLowerCase(),
	skipSuccessful: true,
	message: "Too many failed login attempts. Please try again in {wait}.",
});
// Safety net per visitor across all emails (stops one person trying many accounts).
const loginIpLimit = rateLimit({
	windowMs: 15 * MINUTES,
	max: 60,
	keyPrefix: "login-ip:",
	skipSuccessful: true,
	message: "Too many failed login attempts. Please try again in {wait}.",
});
const googleLimit = rateLimit({
	windowMs: 15 * MINUTES,
	max: 30,
	keyPrefix: "google:",
	message: "Too many sign-in attempts. Please try again in {wait}.",
});
const otpEmailLimit = rateLimit({
	windowMs: 60 * MINUTES,
	max: 10,
	keyPrefix: "otp-email:",
	message: "Too many verification codes requested. Please try again later.",
});
const registerLimit = rateLimit({
	windowMs: 60 * MINUTES,
	max: 15,
	keyPrefix: "register:",
	message: "Too many sign-up attempts. Please try again later.",
});
const resetLimit = rateLimit({
	windowMs: 15 * MINUTES,
	max: 10,
	keyPrefix: "reset:",
	message: "Too many attempts. Please try again in {wait}.",
});

router.post("/register/send-otp", otpEmailLimit, sendRegisterOtp);
router.post("/register", registerLimit, register);
router.post("/login", loginIpLimit, loginLimit, login);
router.post("/google", googleLimit, googleAuth);
router.post("/forgot-password", otpEmailLimit, forgotPassword);
router.post("/reset-password", resetLimit, resetPassword);
// Login required: the profile is always the logged-in user's own.
router.get("/profile", requireLogin, getProfile);
router.put("/profile", requireLogin, updateProfile);

module.exports = router;
