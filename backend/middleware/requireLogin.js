// middleware/requireLogin.js
// Blocks the request unless it carries a valid login token (req.auth is set by
// the authenticate middleware from the verified token and the current USER row).

function requireLogin(req, res, next) {
	if (!req.auth) {
		return res.status(401).json({
			success: false,
			code: "UNAUTHENTICATED",
			message: "Please log in to continue.",
		});
	}
	next();
}

module.exports = requireLogin;