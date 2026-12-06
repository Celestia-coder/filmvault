// middleware/rateLimit.js
// A small in-memory rate limiter (no extra packages). Each client IP gets
// `max` requests per `windowMs`; after that the request is answered with 429
// until the window resets.
//
//   const limit = require("../middleware/rateLimit");
//   router.post("/something", limit({ windowMs: 60 * 60 * 1000, max: 10 }), handler);
//
// The counters live in this server process, so they reset when the server
// restarts and are not shared between several server copies. That is fine for a
// single Render/Railway service; use a shared store (e.g. Redis) if you ever run more.
//
// IP address: behind a host's proxy (Render, Railway, ...) Express only sees the
// real visitor IP when "trust proxy" is on (server.js sets it from TRUST_PROXY).
// Without it every visitor looks like the proxy and would share one limit.

function rateLimit({
	windowMs,
	max,
	message = "Too many requests. Please try again later.",
	keyPrefix = "",
	skipSuccessful = false, // true: only failed requests (status 400+) count
	keyFn = null, // optional: (req) => extra text added to the key (e.g. the email being tried)
} = {}) {
	const hits = new Map(); // key -> { count, resetAt }

	// Drop expired entries now and then so the map can't grow forever.
	const sweeper = setInterval(
		() => {
			const now = Date.now();
			for (const [key, entry] of hits) {
				if (entry.resetAt <= now) hits.delete(key);
			}
		},
		Math.max(windowMs, 60 * 1000),
	);
	sweeper.unref(); // never keep the server alive just for this

	return function limiter(req, res, next) {
		const now = Date.now();
		const key = `${keyPrefix}${req.ip}${keyFn ? `|${keyFn(req)}` : ""}`;
		let entry = hits.get(key);
		if (!entry || entry.resetAt <= now) {
			entry = { count: 0, resetAt: now + windowMs };
			hits.set(key, entry);
		}
		entry.count += 1;
		if (skipSuccessful) {
			res.on("finish", () => {
				if (res.statusCode < 400 && entry.count > 0) entry.count -= 1;
			});
		}

		if (entry.count > max) {
			const retryAfter = Math.max(
				1,
				Math.ceil((entry.resetAt - now) / 1000),
			);
			res.set("Retry-After", String(retryAfter));
			// "{wait}" in the message becomes the real wait, e.g. "12 minutes".
			const minutes = Math.ceil(retryAfter / 60);
			const wait = minutes <= 1 ? "1 minute" : `${minutes} minutes`;
			return res.status(429).json({
				success: false,
				code: "RATE_LIMITED",
				message: message.replace("{wait}", wait),
				retryAfter,
			});
		}
		next();
	};
}

module.exports = rateLimit;
