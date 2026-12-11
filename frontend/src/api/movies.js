// api/movies.js
// All movie/showtime/branch requests live here, and so does the ONE place where
// the API's snake_case response is mapped to the shape the pages use.

export const placeholderPoster =
	"data:image/svg+xml," +
	encodeURIComponent(
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 450"><rect width="300" height="450" fill="#1c1c24"/><g fill="none" stroke="#6b6b7b" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"><rect x="105" y="170" width="90" height="70" rx="8"/><circle cx="130" cy="193" r="8"/><path d="M105 230l25-22 20 16 15-12 30 18"/></g><text x="150" y="285" fill="#8a8a9a" font-family="sans-serif" font-size="20" text-anchor="middle">No poster</text></svg>`,
	);
// import placeholderPoster from "../assets/images/movie-poster.webp";
import { getToken } from "./authToken.js";
import { clearUser } from "./session.js";

const API_BASE = import.meta.env.VITE_API_URL ?? "";

// Home/Movies only list these; "ended" movies stay out of the public grid.
export const PUBLIC_STATUSES = "now-showing,upcoming";

export const STATUS_LABELS = {
	"now-showing": "Now Showing",
	upcoming: "Coming Soon",
	ended: "Ended",
};

const RATING_LABELS = {
	G: "General Audiences",
	PG: "Parental Guidance",
	"PG-13": "Parents Strongly Cautioned",
	R: "Restricted",
	"R-13": "Restricted to 13 and above",
	"R-16": "Restricted to 16 and above",
	"R-18": "Restricted to 18 and above",
};

/* ------------------------------ errors + fetch ----------------------------- */

export class ApiError extends Error {
	constructor(message, status, data = null) {
		super(message);
		this.name = "ApiError";
		this.status = status; // 0 = network failure, otherwise the HTTP status
		this.data = data; // the parsed JSON body of an error response, if any
	}
}

// GET by default. Pass { method: "POST", body: {...} } to send JSON, or a
// FormData object to send a multipart upload (the browser sets the
// Content-Type and boundary itself, so we must NOT set it here).
// Exported so other api/ files (seats.js, ...) reuse the same error handling.
export async function request(
	path,
	{ signal, params, method = "GET", body } = {},
) {
	const query = new URLSearchParams(
		Object.entries(params ?? {}).filter(([, value]) => value),
	).toString();

	const init = { method, signal, headers: {} };
	const token = getToken();
	if (token) init.headers.Authorization = `Bearer ${token}`;
	if (body instanceof FormData) {
		// the browser sets the multipart Content-Type and boundary itself
		init.body = body;
	} else if (body !== undefined) {
		init.headers["Content-Type"] = "application/json";
		init.body = JSON.stringify(body);
	}

	let response;
	try {
		response = await fetch(
			`${API_BASE}${path}${query ? `?${query}` : ""}`,
			init,
		);
	} catch (error) {
		if (error.name === "AbortError") throw error;
		throw new ApiError(
			"Can't reach the server. Check your connection and try again.",
			0,
		);
	}

	const data = await response.json().catch(() => null);

	// A saved login that the server no longer accepts (the 8-hour login ran out):
	// forget it and go to the login page. Failed log-in attempts and field errors
	// (like a wrong current password) are 401s too, so they are left alone.
	if (
		response.status === 401 &&
		token &&
		!/^\/api\/auth\/(login|google|register|send-otp|forgot-password|reset-password)/.test(
			path,
		) &&
		!data?.field
	) {
		clearUser();
		const onLoginPage = /^\/(admin\/)?login\/?$/.test(
			window.location.pathname,
		);
		if (!onLoginPage) {
			window.location.assign(
				window.location.pathname.startsWith("/admin")
					? "/admin/login"
					: "/login",
			);
		}
	}

	if (!response.ok || data?.success === false) {
		throw new ApiError(
			data?.message || "Something went wrong.",
			response.status,
			data,
		);
	}
	return data;
}

/* --------------------------------- mappers --------------------------------- */

// Poster values in the DB are paths like "/images/foo.jpg". Match by filename
// against the images bundled in src/assets/images/movies; fall back to a placeholder.
const bundledPosters = import.meta.glob(
	"../assets/images/movies/*.{jpg,jpeg,png,webp}",
	{
		eager: true,
		import: "default",
	},
);
const postersByFilename = Object.fromEntries(
	Object.entries(bundledPosters).map(([path, url]) => [
		path.split("/").pop().toLowerCase(),
		url,
	]),
);

export function resolvePoster(poster) {
	if (!poster) return placeholderPoster;
	if (/^https?:\/\//i.test(poster)) return poster;
	// Offline demo: posters saved in frontend/public/posters (served by Vite, no internet needed).
	if (poster.startsWith("/posters/")) return poster;
	return (
		postersByFilename[poster.split("/").pop().toLowerCase()] ??
		placeholderPoster
	);
}

function formatRuntime(minutes) {
	const total = Number(minutes);
	if (!Number.isFinite(total) || total <= 0) return "TBA";
	const hours = Math.floor(total / 60);
	const mins = total % 60;
	if (hours === 0) return `${mins}m`;
	return mins === 0 ? `${hours}h` : `${hours}h ${mins}m`;
}

// Dates arrive as "YYYY-MM-DD" strings (backend uses dateStrings), so build the
// Date from parts to avoid a timezone shift.
export function formatDate(value) {
	if (!value) return "TBA";
	const [year, month, day] = value.split("-").map(Number);
	return new Date(year, month - 1, day).toLocaleDateString("en-US", {
		month: "short",
		day: "numeric",
		year: "numeric",
	});
}

export function formatTime(value) {
	const [hours, minutes] = value.split(":").map(Number);
	return `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${hours >= 12 ? "PM" : "AM"}`;
}

function mapMovie(raw) {
	const code = raw.age_rating || "NR";
	return {
		id: raw.movie_id,
		title: raw.title,
		synopsis: raw.synopsis ?? "",
		poster: resolvePoster(raw.poster),
		genres: Array.isArray(raw.genres) ? raw.genres : [],
		runtime: formatRuntime(raw.duration),
		releaseDate: formatDate(raw.release_date),
		director: raw.director || "TBA",
		rating: code,
		restriction: { code, label: RATING_LABELS[code] ?? "" },
		language: raw.language ?? "",
		price: Number(raw.base_price),
		status: raw.status,
		cast: Array.isArray(raw.cast) ? raw.cast : [],
		trailerUrl: raw.trailer_url ?? "",
	};
}

function mapShowtime(raw) {
	return {
		id: raw.showtime_id,
		branchId: raw.branch_id,
		branchName: raw.branch_name,
		cinemaId: raw.cinema_id,
		cinemaNum: raw.cinema_num,
		date: raw.show_date,
		time: raw.show_time,
		seatsAvailable: raw.seatsAvailable,
		status: raw.status,
		// Monday/Tuesday first screening of the senior promo (Taguig seniors watch free).
		seniorFreeTicket: Boolean(raw.seniorFreeTicket),
	};
}

/* -------------------------------- endpoints -------------------------------- */

// Home grid: GET /api/movies   (filters present -> GET /api/movies/search)
export async function fetchMovies({ title, genre, branch } = {}, signal) {
	const hasFilters = Boolean(title || genre || branch);
	const body = await request(
		hasFilters ? "/api/movies/search" : "/api/movies",
		{
			signal,
			params: { title, genre, branch, status: PUBLIC_STATUSES },
		},
	);
	return body.movies.map(mapMovie);
}

// Movie page: GET /api/movies/:id
export async function fetchMovie(id, signal) {
	const body = await request(`/api/movies/${id}`, { signal });
	return mapMovie(body.movie);
}

// Movie page: GET /api/movies/:id/showtimes  (each has seatsAvailable)
export async function fetchShowtimes(id, signal) {
	const body = await request(`/api/movies/${id}/showtimes`, { signal });
	return body.showtimes.map(mapShowtime);
}

// Branch filter options: GET /api/branches/search (no name = all branches)
export async function fetchBranches(signal) {
	const body = await request("/api/branches/search", { signal });
	return body.branches.map((branch) => branch.branch_name);
}
