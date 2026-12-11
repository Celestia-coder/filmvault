// middleware/uploadIdImage.js
// Local-disk ID photos on POST /api/bookings (multipart/form-data). Used when
// ID_STORAGE is not "cloud" (same fields as uploadIdImageCloud.js).
//
// One photo per discounted seat, sent as "idImage_<seatId>". The controller matches
// each file to its seat and rejects wrong field names.
//
// Files are stored in backend/private/id-uploads/ (NOT served by Express, git-ignored)
// under a random UUID name. The file type is decided by the file's first bytes, never
// by the type label the browser sends.
//
// Rejects, with a JSON error the Checkout page can show:
//   415 INVALID_FILE_TYPE  not really a JPG / PNG / WebP
//   413 FILE_TOO_LARGE     over 5 MB
//   400 INVALID_UPLOAD     too many files

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");

const UPLOAD_DIR = path.join(__dirname, "..", "private", "id-uploads");
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_FILES = 8; // one per seat, same as the booking limit

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// Saved under a random temporary name first; once the contents are checked it gets its
// real extension (see uploadIdImage below).
const upload = multer({
	storage: multer.diskStorage({
		destination: UPLOAD_DIR,
		filename: (req, file, cb) => cb(null, `${crypto.randomUUID()}.upload`),
	}),
	limits: { fileSize: MAX_BYTES, files: MAX_FILES },
});

// "jpg" | "png" | "webp" | null, from the file's first bytes.
const detectImageType = (filePath) => {
	const fd = fs.openSync(filePath, "r");
	const head = Buffer.alloc(12);
	try {
		fs.readSync(fd, head, 0, 12, 0);
	} finally {
		fs.closeSync(fd);
	}
	if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return "jpg";
	if (
		head
			.subarray(0, 8)
			.equals(
				Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
			)
	)
		return "png";
	if (
		head.subarray(0, 4).toString("ascii") === "RIFF" &&
		head.subarray(8, 12).toString("ascii") === "WEBP"
	)
		return "webp";
	return null;
};

const uploadIdImage = (req, res, next) => {
	upload.any()(req, res, (err) => {
		const reject = (status, code, message) =>
			res.status(status).json({ success: false, code, message });
		const discardAll = () =>
			(req.files ?? []).forEach((f) => fs.unlink(f.path, () => {}));

		if (err) {
			discardAll();
			if (err instanceof multer.MulterError) {
				if (err.code === "LIMIT_FILE_SIZE") {
					return reject(
						413,
						"FILE_TOO_LARGE",
						"The ID image is too large. The maximum size is 5 MB.",
					);
				}
				return reject(
					400,
					"INVALID_UPLOAD",
					"Too many files. Send one ID photo per discounted seat.",
				);
			}
			console.error("uploadIdImage error:", err);
			return reject(
				500,
				"UPLOAD_FAILED",
				"Failed to process the uploaded file.",
			);
		}

		const files = req.files ?? [];
		const kinds = files.map((f) => detectImageType(f.path));
		if (kinds.some((k) => !k)) {
			discardAll();
			return reject(
				415,
				"INVALID_FILE_TYPE",
				"That file isn't a valid JPG, PNG or WebP image.",
			);
		}
		// Give each file its real extension and tell the rest of the code the true type.
		files.forEach((file, i) => {
			const kind = kinds[i];
			const finalName = `${path.parse(file.filename).name}.${kind}`;
			const finalPath = path.join(UPLOAD_DIR, finalName);
			fs.renameSync(file.path, finalPath);
			file.filename = finalName;
			file.path = finalPath;
			file.mimetype = kind === "jpg" ? "image/jpeg" : `image/${kind}`;
		});

		return next();
	});
};

module.exports = { uploadIdImage, UPLOAD_DIR, MAX_BYTES };
