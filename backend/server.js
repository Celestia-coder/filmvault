// server.js — entry point, starts the server

require("dotenv").config(); // must stay first so .env values are loaded before anything else
const express = require("express");
const cors = require("cors");
const path = require("path");

const authRoutes = require("./routes/authRoutes");
const movieRoutes = require("./routes/movieRoutes");
const showtimeRoutes = require("./routes/showtimeRoutes");
const searchRoutes = require("./routes/searchRoutes");
const bookingRoutes = require("./routes/bookingRoutes");
const seatRoutes = require("./routes/seatRoutes");
const seatHoldRoutes = require("./routes/seatHoldRoutes");
const customerBookingRoutes = require("./routes/customerBookingRoutes");
const snackRoutes = require("./routes/snackRoutes");
const uploadRoutes = require("./routes/upload");
const paymentRoutes = require("./routes/paymentRoutes");

const app = express();

const isProduction = process.env.NODE_ENV === "production";

/* ------------------------------ startup checks ----------------------------- */

// The login token secret must be long and private. A short one can be guessed.
const secret = process.env.AUTH_TOKEN_SECRET || "";
if (secret.length < 32) {
	const problem = secret
		? "AUTH_TOKEN_SECRET is shorter than 32 characters."
		: "AUTH_TOKEN_SECRET is not set.";
	if (isProduction) {
		console.error(
			`${problem} Refusing to start. Set a long random value in the host's environment settings.`,
		);
		process.exit(1);
	}
	console.warn(
		`WARNING: ${problem} Fine for local testing, but use a long random value (32+ characters) when hosting.`,
	);
}

/* ------------------------------ proxy + headers ---------------------------- */

app.disable("x-powered-by");

// Behind a host's proxy (Render, Railway, ...) Express only sees the visitor's
// real IP, and knows a request was https, when "trust proxy" is on. The rate
// limits and the ID photo links depend on that.
//   TRUST_PROXY=1 (or any number)  number of proxies in front of the server
//   TRUST_PROXY=0                  off
//   not set                        1 in production, off on your own computer
const trustProxy =
	process.env.TRUST_PROXY !== undefined
		? Number(process.env.TRUST_PROXY) || 0
		: isProduction
			? 1
			: 0;
app.set("trust proxy", trustProxy);

// Basic security headers. This server only sends JSON and images, so no
// content policy is needed here.
app.use((req, res, next) => {
	res.set({
		"X-Content-Type-Options": "nosniff",
		"X-Frame-Options": "DENY",
		"Referrer-Policy": "no-referrer",
	});
	if (req.secure) {
		res.set("Strict-Transport-Security", "max-age=15552000"); // 180 days, https only
	}
	next();
});

/* ---------------------------------- CORS ----------------------------------- */

// Which websites may call this API from a browser.
//   CORS_ORIGINS   comma-separated list, e.g. https://filmvault.vercel.app
//                  (set this on the host; no trailing slash)
// On your own computer (not production) localhost, 127.0.0.1 and home/school
// network addresses are allowed too, so the Vite dev server and testing the QR
// code from a phone keep working.
const allowedOrigins = (process.env.CORS_ORIGINS || "")
	.split(",")
	.map((o) => o.trim().replace(/\/$/, ""))
	.filter(Boolean);
const LOCAL_ORIGIN =
	/^https?:\/\/(localhost|127\.0\.0\.1|10(\.\d{1,3}){3}|192\.168(\.\d{1,3}){2}|172\.(1[6-9]|2\d|3[01])(\.\d{1,3}){2})(:\d+)?$/;

if (isProduction && allowedOrigins.length === 0) {
	console.warn(
		"WARNING: CORS_ORIGINS is not set, so the website will be blocked from calling this API. Set it to your frontend address.",
	);
}

app.use(
	cors({
		origin(origin, callback) {
			// No Origin header: not a browser page (curl, server-to-server). Allowed.
			if (!origin) return callback(null, true);
			if (allowedOrigins.includes(origin)) return callback(null, true);
			if (!isProduction && LOCAL_ORIGIN.test(origin))
				return callback(null, true);
			return callback(null, false); // browser blocks the response
		},
	}),
);

// Read JSON request bodies (req.body)
app.use(express.json());

// Offline demo backup only (OFFLINE_MODE=true in the local .env): uploaded profile
// photos and posters are saved in backend/uploads and served from here.
if (process.env.OFFLINE_MODE === "true") {
	app.use("/uploads", express.static(path.join(__dirname, "uploads")));
}

app.use(require("./middleware/authenticate"));

// Health check
app.get("/", (req, res) => {
	res.send("FilmVault backend server is running.");
});

// Auth: /api/auth/register, /api/auth/login
app.use("/api/auth", authRoutes);

// Search: must be mounted BEFORE movieRoutes, or GET /api/movies/search
// would match GET /movies/:id and treat "search" as a movie ID.
app.use("/api", searchRoutes);

// Movies: public (/api/movies) and admin (/api/admin/movies)
app.use("/api", movieRoutes);

// Showtimes: public (/api/showtimes, /api/movies/:id/showtimes) and admin (/api/admin/showtimes)
app.use("/api", showtimeRoutes);

// Admin bookings: /api/admin/bookings (list, cancel, view ID photo)
app.use("/api", bookingRoutes);

// Admin seats: seat map and Seat Inspector block/release
app.use("/api", seatRoutes);

// Customer seats: seat map for a showtime and temporary seat holds
app.use("/api", seatHoldRoutes);

// Customer bookings: POST /api/bookings (checkout, ID photo upload), GET /api/bookings, GET /api/bookings/:id
app.use("/api", customerBookingRoutes);

// Snacks: GET /api/snacks (food menu shown at Checkout)
app.use("/api", snackRoutes);

// Image uploads to Cloudinary: POST /api/upload/poster and /api/upload/profile.
// ID photos are not uploaded here; they go through POST /api/bookings.
app.use("/api/upload", uploadRoutes);

// Payments: Xendit invoice status (Checkout polls it)
app.use("/api", paymentRoutes);

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
	console.log(`Server is running on http://localhost:${PORT}`);
});
