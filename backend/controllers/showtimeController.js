// controllers/showtimeController.js
// Public + admin showtime logic (routes decide which is which).
//
// Naming note: the DB table is SCREENING (see database/schema.sql), but the
// product/API vocabulary everywhere else (frontend, task briefs) is
// "showtime". We alias screening_id AS showtime_id in every query so the API
// speaks "showtime" consistently, even though the underlying table is
// SCREENING. (This also sidesteps the bug in movieController.deleteMovie,
// which queries a nonexistent `SHOWTIME` table — worth fixing separately.)

const pool = require("../config/database");
const { randomUUID } = require("node:crypto");
const {
	createRescheduleNotifier,
	sameSchedule,
} = require("../services/rescheduleNotificationService");
const { notificationAdmin } = require("../utils/notificationAuth");
const { isSeniorFreeScreening } = require("../utils/seniorFreeTicket");

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}(:\d{2})?$/;
const VALID_STATUSES = ["scheduled", "cancelled", "completed"];

// Base query: one row per showtime, with cinema/branch info joined in so the
// frontend doesn't need a second round trip just to label the cinema.
const SHOWTIME_SELECT = `
  SELECT
    s.screening_id AS showtime_id,
    s.movie_id,
    s.cinema_id,
    s.show_date,
    s.show_time,
    s.total_seats,
    s.booked_seats,
    s.status,
    c.branch_id,
    c.cinema_num,
    b.branch_name
  FROM SCREENING s
  JOIN CINEMA c ON c.cinema_id = s.cinema_id
  JOIN BRANCH b ON b.branch_id = c.branch_id
`;

// seniorFreeTicket: true when the showtime is part of the Monday/Tuesday first-screening
// senior promo. The Checkout page uses it to offer the "I live in Taguig City" checkbox;
// the booking endpoint decides the real price again on its own.
const formatShowtime = (row) => ({
	...row,
	seatsAvailable: row.total_seats - row.booked_seats,
	seniorFreeTicket: isSeniorFreeScreening({
		showDate: row.show_date,
		showTime: row.show_time,
		cinemaNum: row.cinema_num,
	}),
});

const isPositiveInt = (value) =>
	Number.isInteger(Number(value)) && Number(value) > 0;

// Admin identity comes only from the verified login token (req.auth, set by
// the authenticate middleware), never from the request body or URL.
// Returns { userId, branchId } or sends 401/403 and returns null.
const requireBranchAdmin = (req, res) => {
	if (!req.auth) {
		res.status(401).json({
			success: false,
			message: "Please log in as an admin.",
		});
		return null;
	}
	const admin = notificationAdmin(req);
	if (!admin) {
		res.status(403).json({
			success: false,
			message: "Admin access required.",
		});
		return null;
	}
	return admin;
};

const WRONG_BRANCH = {
	success: false,
	message: "That cinema or showtime belongs to another branch.",
};

// GET /api/showtimes?movieId=&cinemaId=&date=
const getAllShowtimes = async (req, res) => {
	const { movieId, cinemaId, date } = req.query;
	const conditions = ["s.deleted_at IS NULL"];
	const params = [];

	if (movieId !== undefined) {
		if (!isPositiveInt(movieId)) {
			return res.status(400).json({
				success: false,
				message: "movieId must be a positive integer.",
			});
		}
		conditions.push("s.movie_id = ?");
		params.push(Number(movieId));
	}

	if (cinemaId !== undefined) {
		if (!isPositiveInt(cinemaId)) {
			return res.status(400).json({
				success: false,
				message: "cinemaId must be a positive integer.",
			});
		}
		conditions.push("s.cinema_id = ?");
		params.push(Number(cinemaId));
	}

	if (date !== undefined) {
		if (!DATE_RE.test(date)) {
			return res.status(400).json({
				success: false,
				message: "date must be in YYYY-MM-DD format.",
			});
		}
		conditions.push("s.show_date = ?");
		params.push(date);
	}

	const where = `WHERE ${conditions.join(" AND ")}`;

	try {
		const [rows] = await pool.query(
			`${SHOWTIME_SELECT} ${where} ORDER BY s.show_date, s.show_time`,
			params,
		);
		return res
			.status(200)
			.json({ success: true, showtimes: rows.map(formatShowtime) });
	} catch (error) {
		console.error("getAllShowtimes error:", error);
		return res
			.status(500)
			.json({ success: false, message: "Failed to fetch showtimes." });
	}
};

// GET /api/movies/:id/showtimes
// Powers the (not-yet-wired) Showtime Selection page — built now per spec so
// Frontend has a real endpoint ready when they get to it.
const getShowtimesForMovie = async (req, res) => {
	const movieId = Number(req.params.id);
	if (!Number.isInteger(movieId) || movieId <= 0) {
		return res
			.status(400)
			.json({ success: false, message: "Invalid movie ID." });
	}

	try {
		const [movieRows] = await pool.query(
			"SELECT movie_id FROM MOVIE WHERE movie_id = ? AND deleted_at IS NULL",
			[movieId],
		);
		if (movieRows.length === 0) {
			return res
				.status(404)
				.json({ success: false, message: "Movie not found." });
		}

		const [rows] = await pool.query(
			`${SHOWTIME_SELECT} WHERE s.movie_id = ? AND s.deleted_at IS NULL ORDER BY s.show_date, s.show_time`,
			[movieId],
		);
		return res.status(200).json({
			success: true,
			movieId,
			showtimes: rows.map(formatShowtime),
		});
	} catch (error) {
		console.error("getShowtimesForMovie error:", error);
		return res.status(500).json({
			success: false,
			message: "Failed to fetch showtimes for movie.",
		});
	}
};

// POST /api/admin/showtimes  ("Add Showtime")
const createShowtime = async (req, res) => {
	const admin = requireBranchAdmin(req, res);
	if (!admin) return;
	const { movieId, cinemaId, showDate, showTime, totalSeats, status } =
		req.body;

	if (
		!isPositiveInt(movieId) ||
		!isPositiveInt(cinemaId) ||
		!isPositiveInt(totalSeats)
	) {
		return res.status(400).json({
			success: false,
			message:
				"movieId, cinemaId, and totalSeats are required and must be positive integers.",
		});
	}
	if (!DATE_RE.test(showDate || "")) {
		return res.status(400).json({
			success: false,
			message: "showDate must be in YYYY-MM-DD format.",
		});
	}
	if (!TIME_RE.test(showTime || "")) {
		return res.status(400).json({
			success: false,
			message: "showTime must be in HH:MM or HH:MM:SS format.",
		});
	}
	const finalStatus = status || "scheduled";
	if (!VALID_STATUSES.includes(finalStatus)) {
		return res.status(400).json({
			success: false,
			message: `status must be one of: ${VALID_STATUSES.join(", ")}.`,
		});
	}

	try {
		const [movieRows] = await pool.query(
			"SELECT movie_id FROM MOVIE WHERE movie_id = ? AND deleted_at IS NULL",
			[movieId],
		);
		if (movieRows.length === 0) {
			return res
				.status(400)
				.json({ success: false, message: "Movie does not exist." });
		}
		const [cinemaRows] = await pool.query(
			"SELECT cinema_id, branch_id FROM CINEMA WHERE cinema_id = ?",
			[cinemaId],
		);
		if (cinemaRows.length === 0) {
			return res
				.status(400)
				.json({ success: false, message: "Cinema does not exist." });
		}
		if (Number(cinemaRows[0].branch_id) !== admin.branchId) {
			return res.status(403).json(WRONG_BRANCH);
		}

		// Guard against double-booking the same cinema at the same date/time.
		// Soft-deleted showtimes are gone as far as admins can see, so they never block.
		const [conflicts] = await pool.query(
			"SELECT screening_id FROM SCREENING WHERE cinema_id = ? AND show_date = ? AND show_time = ? AND deleted_at IS NULL",
			[cinemaId, showDate, showTime],
		);
		if (conflicts.length > 0) {
			return res.status(409).json({
				success: false,
				message:
					"This cinema already has a showtime scheduled at that date and time.",
			});
		}

		const [result] = await pool.query(
			`INSERT INTO SCREENING (movie_id, cinema_id, show_date, show_time, total_seats, booked_seats, status)
       VALUES (?, ?, ?, ?, ?, 0, ?)`,
			[movieId, cinemaId, showDate, showTime, totalSeats, finalStatus],
		);

		const [rows] = await pool.query(
			`${SHOWTIME_SELECT} WHERE s.screening_id = ?`,
			[result.insertId],
		);
		return res.status(201).json({
			success: true,
			message: "Showtime created.",
			showtime: formatShowtime(rows[0]),
		});
	} catch (error) {
		console.error("createShowtime error:", error);
		return res
			.status(500)
			.json({ success: false, message: "Failed to create showtime." });
	}
};

// PUT /api/admin/showtimes/:id  ("Reschedule" — date/time/cinema only)
const createUpdateShowtime =
	({ db = pool, notifier = createRescheduleNotifier() } = {}) =>
	async (req, res) => {
		const admin = requireBranchAdmin(req, res);
		if (!admin) return;
		const id = Number(req.params.id);
		if (!Number.isInteger(id) || id <= 0) {
			return res
				.status(400)
				.json({ success: false, message: "Invalid showtime ID." });
		}

		const { cinemaId, showDate, showTime } = req.body;
		if (!isPositiveInt(cinemaId)) {
			return res.status(400).json({
				success: false,
				message: "cinemaId is required and must be a positive integer.",
			});
		}
		if (!DATE_RE.test(showDate || "")) {
			return res.status(400).json({
				success: false,
				message: "showDate must be in YYYY-MM-DD format.",
			});
		}
		if (!TIME_RE.test(showTime || "")) {
			return res.status(400).json({
				success: false,
				message: "showTime must be in HH:MM or HH:MM:SS format.",
			});
		}

		let conn;
		let committed = false;
		try {
			conn = await db.getConnection();
			await conn.beginTransaction();
			// Lock the schedule before comparing it, so concurrent identical requests
			// cannot each produce a separate notification event.
			const [existing] = await conn.query(
				`${SHOWTIME_SELECT} WHERE s.screening_id = ? FOR UPDATE`,
				[id],
			);
			if (existing.length === 0) {
				await conn.rollback();
				return res
					.status(404)
					.json({ success: false, message: "Showtime not found." });
			}
			if (Number(existing[0].branch_id) !== admin.branchId) {
				await conn.rollback();
				return res.status(403).json(WRONG_BRANCH);
			}

			const [cinemaRows] = await conn.query(
				`SELECT c.cinema_id, c.cinema_num, c.branch_id, b.branch_name
       FROM CINEMA c JOIN BRANCH b ON b.branch_id = c.branch_id WHERE c.cinema_id = ?`,
				[cinemaId],
			);
			if (cinemaRows.length === 0) {
				await conn.rollback();
				return res.status(400).json({
					success: false,
					message: "Cinema does not exist.",
				});
			}

			if (Number(cinemaRows[0].branch_id) !== admin.branchId) {
				await conn.rollback();
				return res.status(403).json(WRONG_BRANCH);
			}

			const previous = existing[0];
			const nextTime =
				showTime.length === 5 ? `${showTime}:00` : showTime;
			const updated = {
				...previous,
				cinema_id: Number(cinemaId),
				show_date: showDate,
				show_time: nextTime,
				cinema_num: cinemaRows[0].cinema_num,
				branch_id: cinemaRows[0].branch_id,
				branch_name: cinemaRows[0].branch_name,
			};
			if (sameSchedule(previous, updated)) {
				await conn.rollback();
				return res.status(200).json({
					success: true,
					message: "Showtime unchanged.",
					showtime: formatShowtime(previous),
					notification: { status: "unchanged", sent: 0 },
				});
			}

			const [conflicts] = await conn.query(
				"SELECT screening_id FROM SCREENING WHERE cinema_id = ? AND show_date = ? AND show_time = ? AND screening_id != ? AND deleted_at IS NULL",
				[cinemaId, showDate, showTime, id],
			);
			if (conflicts.length > 0) {
				await conn.rollback();
				return res.status(409).json({
					success: false,
					message:
						"This cinema already has a showtime scheduled at that date and time.",
				});
			}

			let prepared;
			try {
				// Capture a pre-update recipient snapshot. Checkout does not yet lock
				// the screening on its initial read, so in-flight bookings remain a
				// Backend Team concurrency dependency before live delivery.
				prepared = await notifier.prepare({
					connection: conn,
					eventId: randomUUID(),
					screeningId: id,
					previous,
					updated,
					admin: notificationAdmin(req),
				});
			} catch {
				console.error("Reschedule notification preparation failed.");
				prepared = { status: "preparation_failed", sent: 0 };
			}

			await conn.query(
				"UPDATE SCREENING SET cinema_id = ?, show_date = ?, show_time = ? WHERE screening_id = ?",
				[cinemaId, showDate, showTime, id],
			);
			await conn.commit();
			committed = true;
			const completedConnection = conn;
			conn = null;
			try {
				completedConnection.release();
			} catch {
				console.error(
					"Showtime connection release failed after commit.",
				);
			}

			let notification;
			try {
				// req.auth is set by the authenticate middleware from the login token.
				notification = await notifier.notify({
					prepared,
					committed: true,
				});
			} catch {
				// A committed schedule change must stay successful even if mail fails.
				console.error(
					"Reschedule notification delivery failed after schedule commit.",
				);
				notification = { status: "failed", sent: 0 };
			}
			return res.status(200).json({
				success: true,
				message: "Showtime rescheduled.",
				showtime: formatShowtime(updated),
				notification,
			});
		} catch (error) {
			if (conn && !committed) {
				try {
					await conn.rollback();
				} catch {
					/* connection may already be lost */
				}
			}
			console.error("updateShowtime error:", error);
			return res.status(500).json({
				success: false,
				message: "Failed to reschedule showtime.",
			});
		} finally {
			conn?.release();
		}
	};
const updateShowtime = createUpdateShowtime();

// DELETE /api/admin/showtimes/:id
// Soft-deletes the showtime (sets deleted_at) unless it has active (non-cancelled)
// bookings for a current/upcoming screening. Bookings on past showtimes or
// cancelled bookings do not block deletion, and historical rows stay intact.
const deleteShowtime = async (req, res) => {
	const admin = requireBranchAdmin(req, res);
	if (!admin) return;
	const id = Number(req.params.id);
	if (!Number.isInteger(id) || id <= 0) {
		return res
			.status(400)
			.json({ success: false, message: "Invalid showtime ID." });
	}

	let conn;
	try {
		conn = await pool.getConnection();
		await conn.beginTransaction();

		const [existing] = await conn.query(
			`SELECT s.screening_id, s.booked_seats, s.deleted_at, c.branch_id
       FROM SCREENING s JOIN CINEMA c ON c.cinema_id = s.cinema_id
       WHERE s.screening_id = ? FOR UPDATE`,
			[id],
		);
		if (existing.length === 0 || existing[0].deleted_at !== null) {
			await conn.rollback();
			return res
				.status(404)
				.json({ success: false, message: "Showtime not found." });
		}
		if (Number(existing[0].branch_id) !== admin.branchId) {
			await conn.rollback();
			return res.status(403).json(WRONG_BRANCH);
		}

		const [activeBookings] = await conn.query(
			`SELECT COUNT(*) AS active_count
       FROM TICKET t
       JOIN TOTAL_PURCHASE p ON p.purchase_id = t.purchase_id
       JOIN SCREENING s ON s.screening_id = t.screening_id
       WHERE t.screening_id = ?
         AND p.status <> 'cancelled'
         AND TIMESTAMP(s.show_date, s.show_time) >= NOW()`,
			[id],
		);

		if (Number(activeBookings[0].active_count) > 0) {
			await conn.rollback();
			return res.status(409).json({
				success: false,
				message: "Cannot delete a showtime that has active bookings.",
			});
		}

		await conn.query(
			"UPDATE SCREENING SET deleted_at = NOW() WHERE screening_id = ?",
			[id],
		);

		await conn.commit();
		return res
			.status(200)
			.json({ success: true, message: "Showtime deleted." });
	} catch (error) {
		if (conn) {
			try {
				await conn.rollback();
			} catch {
				/* ignore */
			}
		}
		console.error("deleteShowtime error:", error);
		return res
			.status(500)
			.json({ success: false, message: "Failed to delete showtime." });
	} finally {
		conn?.release();
	}
};

module.exports = {
	getAllShowtimes,
	getShowtimesForMovie,
	createShowtime,
	updateShowtime,
	createUpdateShowtime,
	deleteShowtime,
};
