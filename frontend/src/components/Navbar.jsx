// Navbar.jsx
// '../../components/Navbar';

import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import searchIcon from "../assets/images/icons/search-icon.png";
import profileIcon from "../assets/images/icons/profile-icon.png";
import { getUser } from "../api/session.js";
import "../styles/Navbar.css";

// Logged in = the login page saved a user (see api/session.js).
function isLoggedIn() {
	return Boolean(getUser());
}

function Navbar() {
	const navigate = useNavigate();
	const { pathname } = useLocation();
	const [searchParams] = useSearchParams();

	// Active movie search lives in the URL (/movies?title=...). The bar itself always
	// starts collapsed to the icon, including right after a search.
	const activeTitle =
		pathname === "/movies" ? (searchParams.get("title") ?? "") : "";
	const [searchOpen, setSearchOpen] = useState(false);
	const [searchValue, setSearchValue] = useState("");
	const searchInputRef = useRef(null);
	const searchWrapperRef = useRef(null);

	// Collapses the bar back to the icon. Only the × button (clearFilter = true)
	// also drops the active search so the grid shows every movie again.
	const closeSearch = useCallback(
		(clearFilter = false) => {
			setSearchOpen(false);
			setSearchValue("");
			if (clearFilter && activeTitle) navigate("/movies");
		},
		[activeTitle, navigate],
	);

	// Enter runs the search on the movies grid
	const handleSearchSubmit = (event) => {
		event.preventDefault();
		const title = searchValue.trim();
		navigate(
			title ? `/movies?title=${encodeURIComponent(title)}` : "/movies",
		);
		// Go back to the icon once the search has run
		setSearchOpen(false);
		setSearchValue("");
	};

	const handleSearchToggle = () => {
		if (searchOpen) {
			closeSearch();
		} else {
			setSearchOpen(true);
		}
	};

	const handleLogoClick = (event) => {
		event.preventDefault();
		navigate(isLoggedIn() ? "/movies" : "/");
	};

	// Autofocus the input the moment the search pill opens
	useEffect(() => {
		if (searchOpen) {
			searchInputRef.current?.focus();
		}
	}, [searchOpen]);

	// Click-outside-to-close — only listens for clicks, so scrolling
	// (up or down) never affects the open search bar.
	useEffect(() => {
		if (!searchOpen) return undefined;

		const handleClickOutside = (event) => {
			if (
				searchWrapperRef.current &&
				!searchWrapperRef.current.contains(event.target) &&
				!searchValue.trim()
			) {
				closeSearch();
			}
		};

		document.addEventListener("mousedown", handleClickOutside);
		return () => {
			document.removeEventListener("mousedown", handleClickOutside);
		};
	}, [searchOpen, searchValue, closeSearch]);

	return (
		<nav className="navbar">
			<a href="/" className="navbar-logo" onClick={handleLogoClick}>
				FILMVAULT
			</a>

			<div className="navbar-links">
				<Link to="/movies">Movies</Link>
				<Link to="/cinemas">Cinemas</Link>
				<Link to="/tickets">Tickets</Link>
			</div>

			<div className="navbar-icons">
				<div className="navbar-search-wrapper" ref={searchWrapperRef}>
					{searchOpen ? (
						<form
							className="navbar-search navbar-search--open"
							onSubmit={handleSearchSubmit}
						>
							<button
								type="button"
								className="navbar-search-icon-btn"
								aria-label="Close search"
								onClick={handleSearchToggle}
							>
								<img
									src={searchIcon}
									alt=""
									className="navbar-search-icon-img"
								/>
							</button>
							<input
								ref={searchInputRef}
								type="text"
								className="navbar-search-input"
								placeholder="Search movies"
								value={searchValue}
								onChange={(event) =>
									setSearchValue(event.target.value)
								}
							/>
							<button
								type="button"
								className="navbar-search-clear"
								aria-label="Clear search"
								onClick={() => closeSearch(true)}
							>
								×
							</button>
						</form>
					) : (
						<button
							type="button"
							className="icon-btn"
							aria-label="Search"
							onClick={handleSearchToggle}
						>
							<img src={searchIcon} alt="" className="icon-img" />
						</button>
					)}
				</div>

				<Link to="/profile" className="icon-btn" aria-label="Account">
					<img src={profileIcon} alt="" className="icon-img" />
				</Link>
			</div>
		</nav>
	);
}

export default Navbar;
