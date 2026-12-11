// routes/upload.js
// Image uploads to Cloudinary. Mounted at /api/upload (see server.js).

const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const cloudinary = require("../config/cloudinary");
const {
	posterUpload,
	profileUpload,
	checkRealImage,
} = require("../middleware/upload");
const requireAdmin = require("../middleware/requireAdmin");
const rateLimit = require("../middleware/rateLimit");

const router = express.Router();

// Upload limits per visitor (IP). Profile photos are uploaded at sign-up, before
// the account exists, so that route has to stay open to logged-out visitors; the
// limit (plus the type and 2 MB size checks) stops anyone from filling the
// Cloudinary storage. Posters are admin only, so their limit is looser.
const profileLimit = rateLimit({
	windowMs: 60 * 60 * 1000,
	max: 15,
	keyPrefix: "profile-upload:",
	message: "Too many photo uploads. Please try again in a while.",
});
const posterLimit = rateLimit({
	windowMs: 60 * 60 * 1000,
	max: 60,
	keyPrefix: "poster-upload:",
	message: "Too many poster uploads. Please try again in a while.",
});

// Offline demo backup (OFFLINE_MODE=true in the local .env only): save the image
// in backend/uploads instead of Cloudinary. server.js serves that folder.
const OFFLINE = process.env.OFFLINE_MODE === "true";
const EXT = {
	"image/jpeg": ".jpg",
	"image/png": ".png",
	"image/webp": ".webp",
};
const saveLocally = async (req, subfolder) => {
	const dir = path.join(__dirname, "..", "uploads", subfolder);
	await fs.promises.mkdir(dir, { recursive: true });
	const name = `${crypto.randomBytes(12).toString("hex")}${EXT[req.file.mimetype] ?? ".jpg"}`;
	await fs.promises.writeFile(path.join(dir, name), req.file.buffer);
	return `${req.protocol}://${req.get("host")}/uploads/${subfolder}/${name}`;
};

// Sends an in-memory file to Cloudinary and resolves with the upload result.
const uploadBuffer = (buffer, options) =>
	new Promise((resolve, reject) => {
		cloudinary.uploader
			.upload_stream(
				{ resource_type: "image", ...options },
				(err, result) => (err ? reject(err) : resolve(result)),
			)
			.end(buffer);
	});

// Poster (admin only; the login token is read by the global authenticate middleware)
router.post(
	"/poster",
	requireAdmin,
	posterLimit,
	posterUpload.single("image"),
	checkRealImage,
	async (req, res) => {
		try {
			if (OFFLINE)
				return res.json({ url: await saveLocally(req, "posters") });
			const result = await uploadBuffer(req.file.buffer, {
				folder: "filmvault/posters",
			});
			res.json({ url: result.secure_url });
		} catch (e) {
			console.error("Poster upload error:", e.message);
			res.status(500).json({
				message: "Upload failed. Please try again.",
			});
		}
	},
);

// Profile picture (open on purpose, see profileLimit above), cropped to a 400x400 square
router.post(
	"/profile",
	profileLimit,
	profileUpload.single("image"),
	checkRealImage,
	async (req, res) => {
		try {
			if (OFFLINE)
				return res.json({ url: await saveLocally(req, "profiles") });
			const result = await uploadBuffer(req.file.buffer, {
				folder: "filmvault/profiles",
				transformation: [
					{ width: 400, height: 400, crop: "fill", gravity: "face" },
				],
			});
			res.json({ url: result.secure_url });
		} catch (e) {
			console.error("Profile upload error:", e.message);
			res.status(500).json({
				message: "Upload failed. Please try again.",
			});
		}
	},
);

// Turns multer errors (file too large, wrong type) into clean JSON messages
// eslint-disable-next-line no-unused-vars
router.use((err, req, res, next) => {
	if (err.code === "LIMIT_FILE_SIZE") {
		return res.status(413).json({ message: "File is too large." });
	}
	res.status(400).json({ message: err.message || "Upload error." });
});

module.exports = router;
