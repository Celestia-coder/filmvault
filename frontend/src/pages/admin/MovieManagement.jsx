// Admin movie management. Route: /admin/movies

import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { clearUser } from "../../api/session.js";
import { getToken } from "../../api/authToken.js";
import { getAdminSession } from "../../api/admin.js";
import { getYouTubeEmbedUrl } from "../../utils/youtube.js";
import "../../styles/MovieManagement.css";

import AdminSidebar from "../../components/AdminSidebar";

import navMovie from "../../assets/images/dashboard/nav-movie.svg";

// Fixed options used by the form.
const GENRE_OPTIONS = [
	"Action",
	"Adventure",
	"Animation",
	"Comedy",
	"Drama",
	"Fantasy",
	"Horror",
	"Romance",
	"Science Fiction",
	"Thriller",
];
const LANGUAGE_OPTIONS = ["English", "Filipino", "Korean", "Japanese"];

const STATUS_LABELS = {
	"now-showing": "Now Showing",
	upcoming: "Upcoming",
	ended: "Ended",
};

const STATUS_OPTIONS = [
	{ value: "all", label: "All Statuses" },
	{ value: "now-showing", label: "Now Showing" },
	{ value: "upcoming", label: "Upcoming" },
	{ value: "ended", label: "Ended" },
];

const RATING_OPTIONS = ["G", "PG", "PG-13", "R-13", "R-18"];

// Must match the posterUpload limit and allowed types on the backend.
const MAX_POSTER_BYTES = 5 * 1024 * 1024;
const POSTER_TYPES = ["image/jpeg", "image/png", "image/webp"];

const EMPTY_FORM = {
	posterPreview: null, // what the form shows: an existing URL or a temporary blob preview
	posterFile: null, // the newly picked file, only set when the admin picks one
	title: "",
	synopsis: "",
	director: "",
	releaseDate: "",
	genres: [],
	cast: [],
	language: LANGUAGE_OPTIONS[0],
	rating: "PG",
	durationMinutes: "",
	status: "now-showing",
	price: "",
	trailerUrl: "",
};

// Backend API base URL. When the site is hosted, set VITE_API_URL (e.g.
// https://filmvault-api.onrender.com) in the frontend host's settings; without it
// the local backend is used.
const API_URL = (
	import.meta.env.VITE_API_URL ?? "http://localhost:5000"
).replace(/\/+$/, "");

// Login token for the admin-only endpoints (the backend checks it).
function authHeaders() {
	const token = getToken();
	return token ? { Authorization: `Bearer ${token}` } : {};
}

// Frees the temporary browser preview URL created by URL.createObjectURL.
function revokeIfBlob(url) {
	if (url && url.startsWith("blob:")) URL.revokeObjectURL(url);
}

// Sends the poster file to the backend, which stores it on Cloudinary.
// Returns the permanent image URL.
async function uploadPoster(file) {
	const body = new FormData();
	body.append("image", file); // must match posterUpload.single("image") on the backend

	// Do NOT set Content-Type here: the browser adds the multipart boundary itself.
	const res = await fetch(`${API_URL}/api/upload/poster`, {
		method: "POST",
		headers: authHeaders(), // no Content-Type: the browser sets the multipart one
		body,
	});

	let data = {};
	try {
		data = await res.json();
	} catch {
		// response was not JSON, handled below
	}
	if (!res.ok || !data.url) {
		throw new Error(data.message || "Poster upload failed.");
	}
	return data.url;
}

// The backend says e.g. "Cannot delete this movie yet: upcoming showtimes remain
// at Venice McKinley (1). Ask that branch to remove them first." Shown to the
// admin as a shorter, plainer sentence. Any other message is shown unchanged.
function friendlyDeleteMessage(message) {
	const fallback = message || "Failed to delete movie.";
	const listed = /remain at (.+?)\.\s+Ask/i.exec(fallback)?.[1];
	if (!listed) return fallback;

	const branches = [...listed.matchAll(/([^,(]+?)\s*\((\d+)\)/g)].map(
		(match) => ({ name: match[1].trim(), count: Number(match[2]) }),
	);
	if (branches.length === 0) return fallback;

	if (branches.length === 1) {
		const { name, count } = branches[0];
		return count === 1
			? `${name} still has 1 upcoming showtime for this movie. Ask that branch to remove it first, then try again.`
			: `${name} still has ${count} upcoming showtimes for this movie. Ask that branch to remove them first, then try again.`;
	}

	const list = branches
		.map(({ name, count }) => `${name} (${count})`)
		.join(", ");
	return `These branches still have upcoming showtimes for this movie: ${list}. Ask them to remove these first, then try again.`;
}

// Converts the backend's DB column names to the camelCase used in this file.
function normalizeMovie(row) {
	return {
		id: row.movie_id,
		title: row.title,
		synopsis: row.synopsis ?? "",
		director: row.director,
		releaseDate: row.release_date ?? "",
		rating: row.age_rating ?? "PG",
		durationMinutes: row.duration,
		language: row.language ?? LANGUAGE_OPTIONS[0],
		genres: row.genres ?? [],
		cast: row.cast ?? [],
		price: row.base_price,
		status: row.status,
		trailerUrl: row.trailer_url ?? "",
		poster: row.poster,
		createdByBranchId: row.created_by_branch_id ?? null,
		createdByBranchName: row.created_by_branch_name ?? null,
	};
}

const IconSearch = () => (
	<svg
		width="18"
		height="18"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		strokeWidth="1.8"
		strokeLinecap="round"
		strokeLinejoin="round"
		aria-hidden="true"
	>
		<circle cx="11" cy="11" r="7" />
		<path d="m21 21-4.3-4.3" />
	</svg>
);

const IconPlus = () => (
	<svg
		width="16"
		height="16"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		strokeWidth="2.5"
		strokeLinecap="round"
		aria-hidden="true"
	>
		<path d="M12 5v14M5 12h14" />
	</svg>
);

const IconClock = () => (
	<svg
		width="14"
		height="14"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		strokeWidth="1.8"
		strokeLinecap="round"
		strokeLinejoin="round"
		aria-hidden="true"
	>
		<circle cx="12" cy="12" r="9" />
		<path d="M12 7v5l3 3" />
	</svg>
);

const IconLanguage = () => (
	<svg
		width="14"
		height="14"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		strokeWidth="1.8"
		strokeLinecap="round"
		strokeLinejoin="round"
		aria-hidden="true"
	>
		<circle cx="12" cy="12" r="9" />
		<path d="M3 12h18M12 3c2.5 2.6 3.8 5.8 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.8-3.8-9s1.3-6.4 3.8-9Z" />
	</svg>
);

const IconEdit = () => (
	<svg
		width="18"
		height="18"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		strokeWidth="1.8"
		strokeLinecap="round"
		strokeLinejoin="round"
		aria-hidden="true"
	>
		<path d="M12 20h9" />
		<path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
	</svg>
);

const IconTrash = () => (
	<svg
		width="18"
		height="18"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		strokeWidth="1.8"
		strokeLinecap="round"
		strokeLinejoin="round"
		aria-hidden="true"
	>
		<path d="M3 6h18" />
		<path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6" />
		<path d="M10 11v6M14 11v6" />
	</svg>
);

const IconChevron = ({ open }) => (
	<svg
		width="14"
		height="14"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		strokeWidth="2.5"
		strokeLinecap="round"
		strokeLinejoin="round"
		aria-hidden="true"
		className={
			open
				? "dropdown-chevron dropdown-chevron--open"
				: "dropdown-chevron"
		}
	>
		<path d="M6 9l6 6 6-6" />
	</svg>
);

const IconCheck = () => (
	<svg
		width="16"
		height="16"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		strokeWidth="2.5"
		strokeLinecap="round"
		strokeLinejoin="round"
		aria-hidden="true"
	>
		<path d="M20 6L9 17l-5-5" />
	</svg>
);

const IconImagePlaceholder = () => (
	<svg
		width="28"
		height="28"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		strokeWidth="1.6"
		strokeLinecap="round"
		strokeLinejoin="round"
		aria-hidden="true"
	>
		<rect x="3" y="3" width="18" height="18" rx="2" />
		<circle cx="9" cy="9" r="2" />
		<path d="m21 15-5-5L5 21" />
	</svg>
);

const IconUpload = () => (
	<svg
		width="14"
		height="14"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		strokeWidth="2"
		strokeLinecap="round"
		strokeLinejoin="round"
		aria-hidden="true"
	>
		<path d="M12 3v12" />
		<path d="m7 8 5-5 5 5" />
		<path d="M5 21h14" />
	</svg>
);

const IconAlertTriangle = () => (
	<svg
		width="40"
		height="40"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		strokeWidth="1.8"
		strokeLinecap="round"
		strokeLinejoin="round"
		aria-hidden="true"
	>
		<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
		<line x1="12" y1="9" x2="12" y2="13" />
		<line x1="12" y1="17" x2="12.01" y2="17" />
	</svg>
);

// Custom dropdown. Same pattern as Schedule Management, kept local to this file.
function Dropdown({ options, value, onChange, ariaLabel }) {
	const [isOpen, setIsOpen] = useState(false);
	const containerRef = useRef(null);

	useEffect(() => {
		if (!isOpen) return undefined;

		const handleClickOutside = (event) => {
			if (
				containerRef.current &&
				!containerRef.current.contains(event.target)
			) {
				setIsOpen(false);
			}
		};
		const handleKeyDown = (event) => {
			if (event.key === "Escape") setIsOpen(false);
		};

		document.addEventListener("mousedown", handleClickOutside);
		document.addEventListener("keydown", handleKeyDown);
		return () => {
			document.removeEventListener("mousedown", handleClickOutside);
			document.removeEventListener("keydown", handleKeyDown);
		};
	}, [isOpen]);

	const selected =
		options.find((option) => option.value === value) ?? options[0];

	return (
		<div className="dropdown" ref={containerRef}>
			<button
				type="button"
				className="dropdown-trigger"
				aria-haspopup="listbox"
				aria-expanded={isOpen}
				aria-label={ariaLabel}
				onClick={() => setIsOpen((open) => !open)}
			>
				<span className="dropdown-trigger-label">{selected.label}</span>
				<IconChevron open={isOpen} />
			</button>

			{isOpen && (
				<ul className="dropdown-menu" role="listbox">
					{options.map((option) => (
						<li
							key={option.value}
							role="option"
							aria-selected={option.value === value}
						>
							<button
								type="button"
								className="dropdown-option"
								onClick={() => {
									onChange(option.value);
									setIsOpen(false);
								}}
							>
								<span>{option.label}</span>
								{option.value === value && <IconCheck />}
							</button>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}

// Poster on the movie card. Shows a placeholder if the URL is empty or fails to load.
function PosterImage({ src, title }) {
	const [failed, setFailed] = useState(false);

	// Try again when the movie gets a new poster URL (e.g. after an edit).
	useEffect(() => {
		setFailed(false);
	}, [src]);

	if (!src || failed) {
		return (
			<div
				className="admin-movie-poster admin-movie-poster--fallback"
				role="img"
				aria-label={`${title} poster unavailable`}
			>
				<IconImagePlaceholder />
				<span>No poster</span>
			</div>
		);
	}

	return (
		<img
			className="admin-movie-poster"
			src={src}
			alt={`${title} poster`}
			onError={() => setFailed(true)}
		/>
	);
}

function toggleGenre(list, genre) {
	return list.includes(genre)
		? list.filter((g) => g !== genre)
		: [...list, genre];
}

function MovieManagement() {
	// Movies are shared, but only the branch that added one can edit/delete it.
	const adminBranchId = getAdminSession()?.branchId ?? null;
	const navigate = useNavigate();
	const [movies, setMovies] = useState([]);
	const [loadError, setLoadError] = useState("");
	const [search, setSearch] = useState("");
	const [statusFilter, setStatusFilter] = useState("all");
	const [genreFilter, setGenreFilter] = useState("all");

	const [view, setView] = useState("list"); // "list" | "form"
	const [formMode, setFormMode] = useState("add"); // "add" | "edit"
	const [editingId, setEditingId] = useState(null);
	const [form, setForm] = useState(EMPTY_FORM);

	const [posterError, setPosterError] = useState(""); // wrong type, too large, or upload failed
	const [posterRequiredError, setPosterRequiredError] = useState(""); // no poster
	const [genreError, setGenreError] = useState("");
	const [trailerError, setTrailerError] = useState("");
	const [castInput, setCastInput] = useState(""); // name being typed
	const posterInputRef = useRef(null);

	const [isSaving, setIsSaving] = useState(false); // whole save in progress
	const [isUploadingPoster, setIsUploadingPoster] = useState(false); // poster upload in progress
	const [previewBroken, setPreviewBroken] = useState(false); // form preview image failed to load

	const [deletingId, setDeletingId] = useState(null);

	// Popup for errors (replaces the browser's alert box): { title, message } or null.
	const [notice, setNotice] = useState(null);
	const showNotice = (title, message) => setNotice({ title, message });

	// Esc closes the popup.
	useEffect(() => {
		if (!notice) return undefined;
		const handleKeyDown = (event) => {
			if (event.key === "Escape") setNotice(null);
		};
		document.addEventListener("keydown", handleKeyDown);
		return () => document.removeEventListener("keydown", handleKeyDown);
	}, [notice]);

	// A new (or removed) preview gets a fresh chance to load.
	useEffect(() => {
		setPreviewBroken(false);
	}, [form.posterPreview]);

	// Loads all movies from the backend.
	const fetchMovies = async () => {
		try {
			const res = await fetch(`${API_URL}/api/movies`);
			const data = await res.json();
			if (!data.success) {
				throw new Error(data.message || "Failed to load movies.");
			}
			setMovies(data.movies.map(normalizeMovie));
			setLoadError("");
		} catch (err) {
			console.error("fetchMovies error:", err);
			setLoadError("Could not load movies from the server.");
		}
	};

	useEffect(() => {
		fetchMovies();
	}, []);

	const genreOptions = useMemo(() => {
		const unique = new Set();
		movies.forEach((movie) =>
			movie.genres.forEach((genre) => unique.add(genre)),
		);
		return [
			{ value: "all", label: "All Genres" },
			...Array.from(unique).map((genre) => ({
				value: genre,
				label: genre,
			})),
		];
	}, [movies]);

	const filteredMovies = movies.filter((movie) => {
		const query = search.trim().toLowerCase();
		const matchesSearch =
			!query ||
			movie.title.toLowerCase().includes(query) ||
			movie.director.toLowerCase().includes(query);
		const matchesStatus =
			statusFilter === "all" || movie.status === statusFilter;
		const matchesGenre =
			genreFilter === "all" || movie.genres.includes(genreFilter);
		return matchesSearch && matchesStatus && matchesGenre;
	});

	const openAddForm = () => {
		setForm(EMPTY_FORM);
		setPosterError("");
		setPosterRequiredError("");
		setGenreError("");
		setTrailerError("");
		setCastInput("");
		setFormMode("add");
		setEditingId(null);
		setView("form");
	};

	const openEditForm = (movie) => {
		setForm({
			posterPreview: movie.poster,
			posterFile: null,
			title: movie.title,
			synopsis: movie.synopsis,
			director: movie.director,
			releaseDate: movie.releaseDate,
			genres: movie.genres,
			cast: movie.cast,
			language: movie.language,
			rating: movie.rating,
			durationMinutes: String(movie.durationMinutes),
			status: movie.status,
			price: String(movie.price),
			trailerUrl: movie.trailerUrl,
		});
		setPosterError("");
		setPosterRequiredError("");
		setGenreError("");
		setTrailerError("");
		setCastInput("");
		setFormMode("edit");
		setEditingId(movie.id);
		setView("form");
	};

	const closeForm = () => {
		revokeIfBlob(form.posterPreview);
		setView("list");
		setEditingId(null);
	};

	// Checks the file in the browser and shows a preview.
	// The file is only uploaded when the admin saves the form.
	const handlePosterChange = (event) => {
		const file = event.target.files?.[0];
		event.target.value = ""; // lets the same file be picked again
		if (!file) return;

		if (!POSTER_TYPES.includes(file.type)) {
			setPosterError("Poster must be a JPG, PNG or WebP file.");
			return;
		}
		if (file.size > MAX_POSTER_BYTES) {
			setPosterError("Poster must be 5MB or smaller.");
			return;
		}

		setPosterError("");
		setPosterRequiredError("");
		revokeIfBlob(form.posterPreview);
		const previewUrl = URL.createObjectURL(file); // preview only, never saved
		setForm((prev) => ({
			...prev,
			posterFile: file,
			posterPreview: previewUrl,
		}));
	};

	const handlePosterRemove = () => {
		revokeIfBlob(form.posterPreview);
		setForm((prev) => ({ ...prev, posterFile: null, posterPreview: null }));
		setPosterError("");
	};

	// Adds a cast name as a tag. Skips empty names and duplicates.
	const addCastMember = () => {
		const name = castInput.trim();
		if (!name) return;
		setForm((prev) =>
			prev.cast.some((c) => c.toLowerCase() === name.toLowerCase())
				? prev
				: { ...prev, cast: [...prev.cast, name] },
		);
		setCastInput("");
	};

	const removeCastMember = (name) => {
		setForm((prev) => ({
			...prev,
			cast: prev.cast.filter((c) => c !== name),
		}));
	};

	const handleCastKeyDown = (event) => {
		if (event.key === "Enter" || event.key === ",") {
			event.preventDefault(); // stops Enter from submitting the whole form
			addCastMember();
		}
	};

	const handleFormSubmit = async (event) => {
		event.preventDefault();
		if (isSaving) return; // blocks double clicks

		if (form.genres.length === 0) {
			setGenreError("Select at least one genre.");
			return;
		}
		setGenreError("");

		// The trailer is optional, but if filled in it must be a YouTube video link.
		const trailerUrl = form.trailerUrl.trim();
		if (trailerUrl && !getYouTubeEmbedUrl(trailerUrl)) {
			setTrailerError("Enter a valid YouTube video link.");
			return;
		}
		setTrailerError("");

		if (
			!form.title ||
			!form.director ||
			!form.durationMinutes ||
			!form.price
		)
			return;

		// Include a cast name that was typed but not added yet.
		const pendingName = castInput.trim();
		const cast =
			pendingName &&
			!form.cast.some(
				(c) => c.toLowerCase() === pendingName.toLowerCase(),
			)
				? [...form.cast, pendingName]
				: form.cast;

		setIsSaving(true);
		try {
			// A newly picked file is uploaded first. If the poster was not
			// changed (edit mode), the existing poster URL is sent back as is.
			let posterUrl = form.posterPreview;
			if (form.posterFile) {
				setIsUploadingPoster(true);
				try {
					posterUrl = await uploadPoster(form.posterFile);
				} catch (err) {
					console.error("uploadPoster error:", err);
					setPosterError(
						err.message === "Failed to fetch"
							? "Couldn't reach the server. Check your connection and try again."
							: err.message ||
									"Poster upload failed. Please try again.",
					);
					return; // stay on the form so the admin can retry
				} finally {
					setIsUploadingPoster(false);
				}
			}
			setPosterError("");

			const payload = {
				title: form.title,
				synopsis: form.synopsis,
				director: form.director,
				releaseDate: form.releaseDate,
				genres: form.genres,
				cast,
				language: form.language,
				ageRating: form.rating,
				duration: Number(form.durationMinutes),
				status: form.status,
				price: Number(form.price),
				trailerUrl,
				poster: posterUrl, // permanent Cloudinary URL, saved in the database
			};

			const url =
				formMode === "add"
					? `${API_URL}/api/admin/movies`
					: `${API_URL}/api/admin/movies/${editingId}`;
			const method = formMode === "add" ? "POST" : "PUT";

			const res = await fetch(url, {
				method,
				headers: {
					"Content-Type": "application/json",
					...authHeaders(),
				},
				body: JSON.stringify(payload),
			});
			const data = await res.json();

			if (!data.success) {
				showNotice(
					"Couldn't save the movie",
					data.message || "Failed to save movie.",
				);
				return;
			}

			await fetchMovies(); // reload so the list matches the database
			closeForm();

			// A new Now Showing movie can't be booked without a showtime, so go
			// straight to Schedule Management with Add Showtime open for it.
			if (
				formMode === "add" &&
				payload.status === "now-showing" &&
				data.movie?.movieId
			) {
				navigate("/admin/schedule", {
					state: { addShowtimeForMovieId: data.movie.movieId },
				});
			}
		} catch (err) {
			console.error("handleFormSubmit error:", err);
			showNotice(
				"Something went wrong",
				"Something went wrong while saving the movie. Please try again.",
			);
		} finally {
			setIsSaving(false);
		}
	};

	const handleDeleteConfirm = async () => {
		try {
			const res = await fetch(
				`${API_URL}/api/admin/movies/${deletingId}`,
				{ method: "DELETE", headers: authHeaders() },
			);
			const data = await res.json();

			if (!data.success) {
				showNotice(
					"Can't delete this movie",
					friendlyDeleteMessage(data.message),
				);
				return;
			}

			await fetchMovies();
		} catch (err) {
			console.error("handleDeleteConfirm error:", err);
			showNotice(
				"Something went wrong",
				"Something went wrong while deleting the movie. Please try again.",
			);
		} finally {
			setDeletingId(null);
		}
	};

	const deletingMovie =
		deletingId !== null
			? movies.find((movie) => movie.id === deletingId)
			: null;

	return (
		<div className="admin-dashboard">
			<AdminSidebar />

			<div className="admin-main">
				<header className="admin-header">
					<h1 className="admin-title">
						<img src={navMovie} alt="" />
						<span>
							Movie <em>Management</em>
						</span>
					</h1>
					<Link to="/" className="admin-logout" onClick={clearUser}>
						Log Out
					</Link>
				</header>

				{loadError && <p className="movie-empty">{loadError}</p>}

				{view === "list" ? (
					<>
						<section className="movie-toolbar" aria-label="Filters">
							<div className="movie-search">
								<IconSearch />
								<input
									type="text"
									placeholder="Search by title or director....."
									value={search}
									onChange={(event) =>
										setSearch(event.target.value)
									}
								/>
							</div>

							<Dropdown
								options={STATUS_OPTIONS}
								value={statusFilter}
								onChange={setStatusFilter}
								ariaLabel="Filter by status"
							/>
							<Dropdown
								options={genreOptions}
								value={genreFilter}
								onChange={setGenreFilter}
								ariaLabel="Filter by genre"
							/>

							<button
								type="button"
								className="add-movie-btn"
								onClick={openAddForm}
							>
								<IconPlus />
								Add New Movie
							</button>
						</section>

						<p className="movie-count">
							{filteredMovies.length} of {movies.length}
						</p>

						{filteredMovies.length === 0 ? (
							<p className="movie-empty">
								No movies match this filter.
							</p>
						) : (
							<div className="admin-movie-grid">
								{filteredMovies.map((movie) => (
									<article
										className="admin-movie-card"
										key={movie.id}
									>
										<span
											className={`status-badge status-badge--${movie.status}`}
										>
											{STATUS_LABELS[movie.status]}
										</span>

										<div className="admin-movie-card-body">
											<PosterImage
												src={movie.poster}
												title={movie.title}
											/>

											<div className="admin-movie-info">
												<p className="admin-movie-title">
													{movie.title}{" "}
													<span className="admin-rating-badge">
														{movie.rating}
													</span>
												</p>
												<p className="movie-director">
													Dir. {movie.director}
												</p>

												<div className="movie-meta">
													<span>
														<IconClock />
														{movie.durationMinutes}m
													</span>
													<span>
														<IconLanguage />
														{movie.language}
													</span>
												</div>

												<div className="movie-genres">
													{movie.genres.map(
														(genre) => (
															<span
																className="genre-tag"
																key={genre}
															>
																{genre}
															</span>
														),
													)}
												</div>
											</div>
										</div>

										<div className="admin-movie-card-footer">
											<p className="movie-price">
												₱ {movie.price}
											</p>
											{movie.createdByBranchId ===
											adminBranchId ? (
												<div className="movie-row-actions">
													<button
														type="button"
														className="movie-edit-btn"
														onClick={() =>
															openEditForm(movie)
														}
														aria-label={`Edit ${movie.title}`}
													>
														<IconEdit />
													</button>
													<button
														type="button"
														className="movie-edit-btn movie-edit-btn--danger"
														onClick={() =>
															setDeletingId(
																movie.id,
															)
														}
														aria-label={`Delete ${movie.title}`}
													>
														<IconTrash />
													</button>
												</div>
											) : (
												<span
													className="movie-owner-note"
													style={{
														opacity: 0.6,
														fontSize: "0.8rem",
													}}
												>
													Added by{" "}
													{movie.createdByBranchName ??
														"another branch"}
												</span>
											)}
										</div>
									</article>
								))}
							</div>
						)}
					</>
				) : (
					<form className="movie-form" onSubmit={handleFormSubmit}>
						<div className="movie-form-header">
							<div>
								<h2>
									{formMode === "add"
										? "Add Movie"
										: "Edit Movie"}
								</h2>
								<p className="movie-form-subtitle">
									{formMode === "add"
										? "Fill in film details to add it to the catalog"
										: "Update the details of this film"}
								</p>
							</div>
							<div className="movie-form-actions">
								<button
									type="button"
									className="form-btn form-btn--ghost"
									onClick={closeForm}
									disabled={isSaving}
								>
									Cancel
								</button>
								<button
									type="submit"
									className="form-btn form-btn--primary"
									disabled={isSaving}
								>
									{isUploadingPoster
										? "Uploading poster..."
										: isSaving
											? "Saving..."
											: formMode === "add"
												? "Add Movie"
												: "Save Changes"}
								</button>
							</div>
						</div>

						<div className="poster-upload">
							<div className="poster-box">
								{form.posterPreview && !previewBroken ? (
									<img
										src={form.posterPreview}
										alt=""
										onError={() => setPreviewBroken(true)}
									/>
								) : (
									<div className="poster-placeholder">
										<IconImagePlaceholder />
										<span>
											{form.posterPreview
												? "Image failed to load"
												: "No poster"}
										</span>
									</div>
								)}
								{isUploadingPoster && (
									<div className="poster-loading">
										Uploading...
									</div>
								)}
							</div>

							<div className="poster-controls">
								<div className="label-container">
									<p className="poster-label">Poster Image</p>
									<span className="red-asterisk">*</span>
								</div>
								<div className="poster-buttons">
									<button
										type="button"
										className="poster-replace-btn"
										onClick={() =>
											posterInputRef.current?.click()
										}
										disabled={isSaving}
									>
										<IconUpload />
										Replace
									</button>
									<button
										type="button"
										className="poster-remove-btn"
										onClick={handlePosterRemove}
										disabled={isSaving}
									>
										Remove
									</button>
								</div>
								<input
									ref={posterInputRef}
									type="file"
									accept="image/png, image/jpeg, image/webp"
									className="poster-file-input"
									onChange={handlePosterChange}
								/>
								<p className="poster-hint">
									JPG, PNG or WebP, max 5MB.
								</p>
								{posterError && (
									<p className="poster-error">
										{posterError}
									</p>
								)}
								{posterRequiredError && (
									<p className="poster-error">
										{posterRequiredError}
									</p>
								)}
							</div>
						</div>

						<div className="form-grid">
							<div className="form-col">
								<label className="form-field">
									<div className="label-container">
										<p>Title</p>
										<span className="red-asterisk">*</span>
									</div>
									<input
										type="text"
										required
										value={form.title}
										onChange={(event) =>
											setForm((prev) => ({
												...prev,
												title: event.target.value,
											}))
										}
									/>
								</label>

								<label className="form-field">
									<div className="label-container">
										<p>Synopsis</p>
										<span className="red-asterisk">*</span>
									</div>
									<textarea
										required
										rows={4}
										value={form.synopsis}
										onChange={(event) =>
											setForm((prev) => ({
												...prev,
												synopsis: event.target.value,
											}))
										}
									/>
								</label>

								<div className="form-field-row">
									<label className="form-field">
										<div className="label-container">
											<p>Director</p>
											<span className="red-asterisk">
												*
											</span>
										</div>
										<input
											type="text"
											required
											value={form.director}
											onChange={(event) =>
												setForm((prev) => ({
													...prev,
													director:
														event.target.value,
												}))
											}
										/>
									</label>

									<label className="form-field">
										<div className="label-container">
											<p>Release Date</p>
											<span className="red-asterisk">
												*
											</span>
										</div>
										<input
											required
											type="date"
											value={form.releaseDate}
											onChange={(event) =>
												setForm((prev) => ({
													...prev,
													releaseDate:
														event.target.value,
												}))
											}
										/>
									</label>
								</div>

								<div className="form-field">
									<span>Cast</span>
									<div className="cast-input-row">
										<input
											type="text"
											// placeholder="Type a name, then press Enter"
											value={castInput}
											onChange={(event) =>
												setCastInput(event.target.value)
											}
											onKeyDown={handleCastKeyDown}
										/>
										<button
											type="button"
											className="cast-add-btn"
											onClick={addCastMember}
										>
											Add
										</button>
									</div>
									{form.cast.length > 0 && (
										<div className="cast-tags">
											{form.cast.map((name) => (
												<span
													className="cast-tag"
													key={name}
												>
													{name}
													<button
														type="button"
														aria-label={`Remove ${name}`}
														onClick={() =>
															removeCastMember(
																name,
															)
														}
													>
														×
													</button>
												</span>
											))}
										</div>
									)}
								</div>

								<div className="form-field-row">
									<div className="form-field">
										<div className="label-container">
											<p>Genres</p>
											<span className="red-asterisk">
												*
											</span>
										</div>
										<div className="genre-picker">
											{GENRE_OPTIONS.map((genre) => {
												const isSelected =
													form.genres.includes(genre);
												return (
													<button
														key={genre}
														type="button"
														className={`genre-chip${isSelected ? " genre-chip--selected" : ""}`}
														onClick={() => {
															setForm((prev) => ({
																...prev,
																genres: toggleGenre(
																	prev.genres,
																	genre,
																),
															}));
															setGenreError("");
														}}
													>
														{genre}
													</button>
												);
											})}
										</div>
										{genreError && (
											<p className="genre-error">
												{genreError}
											</p>
										)}
									</div>

									<div className="form-field">
										<span>Language</span>
										<Dropdown
											options={LANGUAGE_OPTIONS.map(
												(lang) => ({
													value: lang,
													label: lang,
												}),
											)}
											value={form.language}
											onChange={(language) =>
												setForm((prev) => ({
													...prev,
													language,
												}))
											}
											ariaLabel="Language"
										/>
									</div>
								</div>
							</div>

							<div className="form-col">
								<div className="form-field-row">
									<div className="form-field">
										<span>MTRCB Rating</span>
										<Dropdown
											options={RATING_OPTIONS.map(
												(rating) => ({
													value: rating,
													label: rating,
												}),
											)}
											value={form.rating}
											onChange={(rating) =>
												setForm((prev) => ({
													...prev,
													rating,
												}))
											}
											ariaLabel="MTRCB Rating"
										/>
									</div>

									<label className="form-field">
										<div className="label-container">
											<p>Duration (min.)</p>
											<span className="red-asterisk">
												*
											</span>
										</div>
										<input
											type="number"
											min="1"
											required
											value={form.durationMinutes}
											onChange={(event) =>
												setForm((prev) => ({
													...prev,
													durationMinutes:
														event.target.value,
												}))
											}
										/>
									</label>
								</div>

								<div className="form-field-row">
									<div className="form-field">
										<span>Status</span>
										<Dropdown
											options={STATUS_OPTIONS.filter(
												(option) =>
													option.value !== "all",
											)}
											value={form.status}
											onChange={(status) =>
												setForm((prev) => ({
													...prev,
													status,
												}))
											}
											ariaLabel="Status"
										/>
									</div>

									<label className="form-field">
										<div className="label-container">
											<p>Base Price (₱)</p>
											<span className="red-asterisk">
												*
											</span>
										</div>
										<input
											type="number"
											min="0"
											required
											value={form.price}
											onChange={(event) =>
												setForm((prev) => ({
													...prev,
													price: event.target.value,
												}))
											}
										/>
									</label>
								</div>

								<label className="form-field">
									<span>Trailer URL</span>
									<input
										type="url"
										placeholder="https://youtube.com/watch?v=..."
										value={form.trailerUrl}
										onChange={(event) =>
											setForm((prev) => ({
												...prev,
												trailerUrl: event.target.value,
											}))
										}
									/>
									{trailerError && (
										<p className="genre-error">
											{trailerError}
										</p>
									)}
								</label>
							</div>
						</div>
					</form>
				)}
			</div>

			{deletingMovie && (
				<div
					className="delete-modal-overlay"
					role="dialog"
					aria-modal="true"
					aria-labelledby="delete-movie-title"
				>
					<div className="delete-modal-card">
						<div className="delete-modal-icon">
							<IconAlertTriangle />
						</div>
						<p
							id="delete-movie-title"
							className="delete-modal-question"
						>
							Are you sure you want to delete this movie?
						</p>
						<div className="delete-modal-actions">
							<button
								type="button"
								className="delete-modal-btn delete-modal-btn--yes"
								onClick={handleDeleteConfirm}
							>
								Yes
							</button>
							<button
								type="button"
								className="delete-modal-btn delete-modal-btn--no"
								onClick={() => setDeletingId(null)}
							>
								No
							</button>
						</div>
					</div>
				</div>
			)}

			{notice && (
				<div
					className="delete-modal-overlay notice-modal-overlay"
					role="alertdialog"
					aria-modal="true"
					aria-labelledby="notice-modal-title"
					aria-describedby="notice-modal-message"
					onClick={() => setNotice(null)}
				>
					<div
						className="delete-modal-card"
						onClick={(event) => event.stopPropagation()}
					>
						<div className="delete-modal-icon">
							<IconAlertTriangle />
						</div>
						<p
							id="notice-modal-title"
							className="delete-modal-question"
						>
							{notice.title}
						</p>
						<p
							id="notice-modal-message"
							className="notice-modal-message"
						>
							{notice.message}
						</p>
						<div className="delete-modal-actions">
							<button
								type="button"
								className="delete-modal-btn delete-modal-btn--ok"
								onClick={() => setNotice(null)}
								autoFocus
							>
								OK
							</button>
						</div>
					</div>
				</div>
			)}
		</div>
	);
}

export default MovieManagement;
