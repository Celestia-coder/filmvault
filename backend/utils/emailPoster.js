// Posters come from two trusted HTTPS hosts: TMDB's public image CDN (seeded
// movies) and our own Cloudinary account (movies added through the admin page).
// Local/bundled filenames have no verified HTTPS origin for email, so omit them.
const CLOUDINARY_POSTER_PATH =
	/^\/([A-Za-z0-9_-]+)\/image\/upload\/(?:[A-Za-z0-9_.,-]+\/)*[A-Za-z0-9._-]+\.(?:jpe?g|png|webp)$/i;

function emailPosterUrl(value) {
	if (typeof value !== "string" || value !== value.trim()) return undefined;
	try {
		const url = new URL(value);
		if (
			url.protocol !== "https:" ||
			url.username ||
			url.password ||
			url.port ||
			url.search ||
			url.hash
		)
			return undefined;

		if (url.hostname === "image.tmdb.org") {
			return /^\/t\/p\/[^/]+\/[A-Za-z0-9._-]+\.(?:jpe?g|png|webp)$/i.test(
				url.pathname,
			)
				? url.href
				: undefined;
		}

		if (url.hostname === "res.cloudinary.com") {
			const match = CLOUDINARY_POSTER_PATH.exec(url.pathname);
			if (!match) return undefined;
			// Only our own account, when its name is configured.
			const cloud = process.env.CLOUDINARY_CLOUD_NAME;
			if (cloud && match[1] !== cloud) return undefined;
			// Many mail apps can't show WebP, and the original can be huge.
			// Ask Cloudinary for a small JPG (2x the 90x135 slot in the email).
			url.pathname = url.pathname
				.replace(
					"/image/upload/",
					"/image/upload/f_jpg,w_180,h_270,c_fill/",
				)
				.replace(/\.(?:jpe?g|png|webp)$/i, ".jpg");
			return url.href;
		}
		return undefined;
	} catch {
		return undefined;
	}
}

module.exports = { emailPosterUrl };
