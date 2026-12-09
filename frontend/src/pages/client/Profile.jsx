import { useEffect, useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router";
import {
	User,
	ShieldCheck,
	Lock,
	CalendarDays,
	CreditCard,
	Eye,
	EyeOff,
	LogOut,
	UserPen,
	Camera,
} from "lucide-react";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import LogoutConfirm from "../../components/LogoutConfirm";
import { fetchProfile, saveProfile } from "../../api/auth.js";
import { clearUser, getUser, saveUser } from "../../api/session.js";
import {
	checkAvatarFile,
	uploadProfilePhoto,
} from "../../utils/uploadImage.js";
import heroBg from "../../assets/images/hero-bg.png";
import "../../styles/Profile.css";

const EMPTY_PASSWORDS = { current: "", next: "", confirm: "" };

/* ---------- Validation ---------- */

function validate(form, passwords) {
	const errors = {};

	if (!form.firstName.trim()) errors.firstName = "First name is required.";
	if (!form.lastName.trim()) errors.lastName = "Last name is required.";

	if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) {
		errors.email = "Enter a valid email address.";
	}

	if (!/^09\d{9}$/.test(form.phone.trim())) {
		errors.phone = "Use an 11-digit mobile number starting with 09.";
	}

	if (!/^[a-zA-Z0-9_]{3,}$/.test(form.username.trim())) {
		errors.username =
			"At least 3 characters: letters, numbers, underscore only.";
	}

	// Password fields are optional, but if the user fills any, all must be valid
	const wantsPasswordChange =
		passwords.current || passwords.next || passwords.confirm;
	if (wantsPasswordChange) {
		if (!passwords.current) errors.current = "Enter your current password.";
		if (passwords.next.length < 8)
			errors.next = "New password must be at least 8 characters.";
		if (passwords.confirm !== passwords.next)
			errors.confirm = "Passwords do not match.";
	}

	return errors;
}

/* ---------- Small reusable pieces ---------- */

/*
  One row of an info card.
  - View mode:  label + plain text (or `children`, e.g. the email link / status dot)
  - Edit mode:  label + input
  - locked:     shown in a greyed-out box with a lock icon in edit mode (cannot be edited)
*/
function InfoField({
	id,
	label,
	value,
	editing,
	onChange,
	error,
	locked = false,
	type = "text",
	autoComplete,
	maxLength,
	children,
}) {
	const isInput = editing && !locked;

	return (
		<div
			className={`profile-field ${editing ? "profile-field--edit" : "profile-field--view"}`}
		>
			{isInput ? (
				<label htmlFor={id} className="profile-field-label">
					{label}
				</label>
			) : (
				<span className="profile-field-label">{label}</span>
			)}

			{!editing && (
				<span className="profile-field-value">{children ?? value}</span>
			)}

			{editing && locked && (
				<div className="profile-field-control">
					<div className="profile-locked">
						<span className="profile-locked-value">
							{children ?? value}
						</span>
						<Lock
							size={16}
							className="profile-lock"
							aria-hidden="true"
						/>
						<span className="profile-sr-only">
							{label} cannot be edited
						</span>
					</div>
				</div>
			)}

			{isInput && (
				<div className="profile-field-control">
					<input
						id={id}
						type={type}
						value={value}
						onChange={onChange}
						autoComplete={autoComplete}
						maxLength={maxLength}
						aria-invalid={Boolean(error)}
						aria-describedby={error ? `${id}-error` : undefined}
					/>
					{error && (
						<p id={`${id}-error`} className="profile-error">
							{error}
						</p>
					)}
				</div>
			)}
		</div>
	);
}

function PasswordField({
	id,
	label,
	value,
	onChange,
	placeholder,
	autoComplete,
	error,
}) {
	const [visible, setVisible] = useState(false);

	return (
		<div className="profile-password-field">
			<label htmlFor={id}>{label}</label>
			<div className="profile-field-control">
				<input
					id={id}
					type={visible ? "text" : "password"}
					value={value}
					onChange={onChange}
					placeholder={placeholder}
					autoComplete={autoComplete}
					aria-invalid={Boolean(error)}
					aria-describedby={error ? `${id}-error` : undefined}
				/>
				<button
					type="button"
					className="profile-eye"
					onClick={() => setVisible((v) => !v)}
					aria-label={visible ? "Hide password" : "Show password"}
				>
					{visible ? <EyeOff size={18} /> : <Eye size={18} />}
				</button>
			</div>
			{error && (
				<p id={`${id}-error`} className="profile-error">
					{error}
				</p>
			)}
		</div>
	);
}

/* ---------- Profile view (loaded profile, view + edit) ---------- */

function ProfileView({ initialProfile }) {
	const navigate = useNavigate();
	const fileInputRef = useRef(null);

	const [profile, setProfile] = useState(initialProfile); // saved data (from the API)
	const [form, setForm] = useState(initialProfile); // draft while editing
	const [saving, setSaving] = useState(false);
	const [passwords, setPasswords] = useState(EMPTY_PASSWORDS);
	const [errors, setErrors] = useState({});
	const [editing, setEditing] = useState(false);
	const [notice, setNotice] = useState(""); // success message shown after saving
	const [confirmingLogout, setConfirmingLogout] = useState(false); // "Log out?" popup

	// Picked-but-not-saved profile picture: { file, preview }
	const [avatarDraft, setAvatarDraft] = useState(null);
	const [avatarError, setAvatarError] = useState("");
	const [avatarBroken, setAvatarBroken] = useState(false); // saved photo failed to load

	// A photo that is already on Cloudinary but whose profile save failed.
	// Reused on retry so the same file isn't uploaded twice: { file, url }
	const uploadedAvatar = useRef(null);

	// Hide the success message after a few seconds
	useEffect(() => {
		if (!notice) return;
		const timer = setTimeout(() => setNotice(""), 6000);
		return () => clearTimeout(timer);
	}, [notice]);

	// A new photo URL gets a fresh chance to load
	useEffect(() => {
		setAvatarBroken(false);
	}, [profile.avatarUrl, avatarDraft]);

	const setField = (key) => (e) =>
		setForm((f) => ({ ...f, [key]: e.target.value }));
	const setPassword = (key) => (e) =>
		setPasswords((p) => ({ ...p, [key]: e.target.value }));

	const discardAvatarDraft = () => {
		if (avatarDraft) URL.revokeObjectURL(avatarDraft.preview);
		uploadedAvatar.current = null;
		setAvatarDraft(null);
		setAvatarError("");
	};

	const handleAvatarChange = (e) => {
		const file = e.target.files?.[0];
		e.target.value = ""; // lets the user pick the same file again later
		if (!file) return;

		const problem = checkAvatarFile(file);
		if (problem) {
			setAvatarError(problem);
			return;
		}

		if (avatarDraft) URL.revokeObjectURL(avatarDraft.preview);
		uploadedAvatar.current = null;
		setAvatarError("");
		setAvatarDraft({ file, preview: URL.createObjectURL(file) });
	};

	const startEditing = () => {
		discardAvatarDraft();
		setForm(profile);
		setPasswords(EMPTY_PASSWORDS);
		setErrors({});
		setNotice("");
		setEditing(true);
	};

	const cancelEditing = () => {
		discardAvatarDraft();
		setForm(profile);
		setPasswords(EMPTY_PASSWORDS);
		setErrors({});
		setEditing(false);
	};

	const handleSave = async (e) => {
		e.preventDefault();
		if (saving) return;

		const found = validate(form, passwords);
		setErrors(found);
		if (Object.keys(found).length > 0) return;

		const passwordChanged = Boolean(passwords.next);
		const avatarChanged = Boolean(avatarDraft);
		const profileChanged = Object.keys(form).some(
			(key) => form[key] !== profile[key],
		);

		// Nothing to send: leave edit mode quietly
		if (!passwordChanged && !profileChanged && !avatarChanged) {
			setPasswords(EMPTY_PASSWORDS);
			setEditing(false);
			return;
		}

		setSaving(true);
		try {
			// 1. Upload the new photo first (kept in the form if it fails, so the user can retry)
			let avatarUrl;
			if (avatarDraft) {
				if (uploadedAvatar.current?.file === avatarDraft.file) {
					avatarUrl = uploadedAvatar.current.url;
				} else {
					try {
						avatarUrl = await uploadProfilePhoto(avatarDraft.file);
						uploadedAvatar.current = {
							file: avatarDraft.file,
							url: avatarUrl,
						};
					} catch (err) {
						setAvatarError(
							err.message === "Failed to fetch"
								? "Couldn't reach the server. Check your connection and try again."
								: err.message ||
										"Photo upload failed. Please try again.",
						);
						return;
					}
				}
			}

			// 2. Save the profile. avatarUrl is sent only when the photo changed.
			const saved = await saveProfile(profile.userId, {
				firstName: form.firstName.trim(),
				lastName: form.lastName.trim(),
				email: form.email.trim(),
				phone: form.phone.trim(),
				username: form.username.trim(),
				...(avatarUrl ? { avatarUrl } : {}),
				// Only sent when the user is changing their password
				...(passwordChanged
					? {
							currentPassword: passwords.current,
							newPassword: passwords.next,
						}
					: {}),
			});

			// Keep the browser session (used by the navbar, tickets, checkout) in step with the new details
			const sessionUser = getUser();
			if (sessionUser) {
				saveUser({
					...sessionUser,
					name: `${saved.firstName} ${saved.lastName}`.trim(),
					username: saved.username,
					email: saved.email,
				});
			}

			if (avatarDraft) URL.revokeObjectURL(avatarDraft.preview);
			uploadedAvatar.current = null;
			setProfile(saved); // includes the saved avatarUrl
			setAvatarDraft(null);
			setAvatarError("");
			setPasswords(EMPTY_PASSWORDS);
			setEditing(false);
			if (passwordChanged && (profileChanged || avatarChanged))
				setNotice("Your profile and password were updated.");
			else if (passwordChanged) setNotice("Your password was changed.");
			else setNotice("Your profile was updated.");
		} catch (err) {
			// The API names the field that failed (email taken, wrong current password...)
			if (err.data?.field === "avatar") setAvatarError(err.message);
			else if (err.data?.field)
				setErrors({ [err.data.field]: err.message });
			else setErrors({ form: err.message });
		} finally {
			setSaving(false);
		}
	};

	const handleLogout = () => {
		clearUser();
		navigate("/login", { replace: true });
	};

	const fullName = `${profile.firstName} ${profile.lastName}`;

	// While editing, inputs read from the draft; otherwise from saved data
	const current = editing ? form : profile;
	const avatarSrc =
		editing && avatarDraft ? avatarDraft.preview : profile.avatarUrl;

	return (
		<>
			<Navbar />
			<main className="profile-page">
				<form
					className="profile-container"
					onSubmit={handleSave}
					noValidate
				>
					{/* ---- Banner ---- */}
					<section
						className="profile-banner"
						aria-label="Profile summary"
						style={{ "--profile-banner-image": `url(${heroBg})` }}
					>
						<div className="profile-avatar-wrap">
							<div className="profile-avatar">
								{avatarSrc && !avatarBroken ? (
									<img
										src={avatarSrc}
										alt={`${fullName} profile photo`}
										onError={() => setAvatarBroken(true)}
									/>
								) : (
									<User
										fill="currentColor"
										strokeWidth={1.5}
										aria-hidden="true"
									/>
								)}
							</div>

							{saving && avatarDraft && (
								<div className="profile-avatar-loading">
									Uploading...
								</div>
							)}

							{editing && (
								<>
									<button
										type="button"
										className="profile-avatar-upload"
										onClick={() =>
											fileInputRef.current?.click()
										}
										disabled={saving}
										aria-label="Upload profile photo"
										title="Upload profile photo"
									>
										<Camera size={18} aria-hidden="true" />
									</button>
									<input
										ref={fileInputRef}
										type="file"
										accept="image/jpeg,image/png,image/webp"
										onChange={handleAvatarChange}
										hidden
									/>
								</>
							)}
						</div>

						<div className="profile-banner-info">
							<h1>{fullName}</h1>
							<p className="profile-role">FilmVault Member</p>
							{profile.memberSince && (
								<p className="profile-meta">
									<CalendarDays
										size={16}
										aria-hidden="true"
									/>{" "}
									Member Since {profile.memberSince}
								</p>
							)}
							<p className="profile-meta">
								<CreditCard size={16} aria-hidden="true" />{" "}
								Member ID: {profile.memberId}
							</p>
							{avatarError && (
								<p
									className="profile-avatar-error"
									role="alert"
								>
									{avatarError}
								</p>
							)}
						</div>

						{/* Each button has its own key so React never reuses the Edit
                button as the Save (submit) button */}
						<div className="profile-actions">
							{!editing ? (
								<>
									<button
										key="logout"
										type="button"
										className="profile-btn profile-btn--outline"
										onClick={() =>
											setConfirmingLogout(true)
										}
									>
										<LogOut size={18} aria-hidden="true" />{" "}
										Log Out
									</button>
									<button
										key="edit"
										type="button"
										className="profile-btn profile-btn--red"
										onClick={startEditing}
									>
										<UserPen size={18} aria-hidden="true" />{" "}
										Edit Profile
									</button>
								</>
							) : (
								<>
									<button
										key="cancel"
										type="button"
										className="profile-btn profile-btn--outline"
										onClick={cancelEditing}
										disabled={saving}
									>
										Cancel
									</button>
									<button
										key="save"
										type="submit"
										className="profile-btn profile-btn--green"
										disabled={saving}
									>
										{saving ? "Saving..." : "Save Changes"}
									</button>
								</>
							)}
						</div>
					</section>

					{notice && (
						<p className="profile-toast" role="status">
							{notice}
						</p>
					)}

					{errors.form && (
						<p className="profile-error" role="alert">
							{errors.form}
						</p>
					)}

					{/* ---- Info cards ---- */}
					<div className="profile-grid">
						<section
							className="profile-card"
							aria-labelledby="personal-title"
						>
							<h2
								id="personal-title"
								className="profile-card-title"
							>
								<User size={24} aria-hidden="true" /> Personal
								Information
							</h2>

							<InfoField
								id="firstName"
								label="First Name"
								value={current.firstName}
								editing={editing}
								onChange={setField("firstName")}
								error={errors.firstName}
								autoComplete="given-name"
							/>
							<InfoField
								id="lastName"
								label="Last Name"
								value={current.lastName}
								editing={editing}
								onChange={setField("lastName")}
								error={errors.lastName}
								autoComplete="family-name"
							/>
							<InfoField
								id="email"
								label="Email Address"
								type="email"
								value={current.email}
								editing={editing}
								onChange={setField("email")}
								error={errors.email}
								autoComplete="email"
							>
								<a
									href={`mailto:${profile.email}`}
									className="profile-link"
								>
									{profile.email}
								</a>
							</InfoField>
							<InfoField
								id="phone"
								label="Phone Number"
								type="tel"
								value={current.phone}
								editing={editing}
								onChange={setField("phone")}
								error={errors.phone}
								autoComplete="tel"
								maxLength={11}
							/>
						</section>

						<section
							className="profile-card"
							aria-labelledby="account-title"
						>
							<h2
								id="account-title"
								className="profile-card-title"
							>
								<ShieldCheck size={24} aria-hidden="true" />{" "}
								Account Information
							</h2>

							<InfoField
								id="username"
								label="Username"
								value={current.username}
								editing={editing}
								onChange={setField("username")}
								error={errors.username}
								autoComplete="username"
							/>
							<InfoField
								id="status"
								label="Status"
								value={profile.status}
								editing={editing}
								locked
							>
								<span className="profile-status">
									<span
										className="profile-status-dot"
										aria-hidden="true"
									/>
									{profile.status}
								</span>
							</InfoField>
							<InfoField
								id="totalBookings"
								label="Total Bookings"
								value={String(profile.totalBookings)}
								editing={editing}
								locked
							/>
							<InfoField
								id="activeReservations"
								label="Active Reservations"
								value={String(profile.activeReservations)}
								editing={editing}
								locked
							/>
						</section>
					</div>

					{/* ---- Change password (edit mode only) ---- */}
					{editing && (
						<section
							className="profile-card profile-card--wide"
							aria-labelledby="password-title"
						>
							<h2
								id="password-title"
								className="profile-card-title"
							>
								<Lock size={24} aria-hidden="true" /> Security
								&amp; Password
							</h2>
							<p className="profile-hint">
								Leave blank if you don't want to update your
								password.
							</p>

							<div className="profile-password-grid">
								<PasswordField
									id="currentPassword"
									label="Current Password"
									placeholder="Enter current password"
									autoComplete="current-password"
									value={passwords.current}
									onChange={setPassword("current")}
									error={errors.current}
								/>
								<PasswordField
									id="newPassword"
									label="New Password"
									placeholder="Enter new password"
									autoComplete="new-password"
									value={passwords.next}
									onChange={setPassword("next")}
									error={errors.next}
								/>
								<PasswordField
									id="confirmPassword"
									label="Confirm Password"
									placeholder="Confirm new password"
									autoComplete="new-password"
									value={passwords.confirm}
									onChange={setPassword("confirm")}
									error={errors.confirm}
								/>
							</div>
						</section>
					)}
				</form>
			</main>
			<Footer />
			<LogoutConfirm
				open={confirmingLogout}
				onConfirm={handleLogout}
				onCancel={() => setConfirmingLogout(false)}
			/>
		</>
	);
}

/* ---------- Page: needs a logged-in user, loads their profile from the API ---------- */

export default function Profile() {
	const navigate = useNavigate();
	const user = getUser();
	const userId = user?.userId;

	const [state, setState] = useState({
		status: "loading",
		profile: null,
		message: "",
	});
	const [attempt, setAttempt] = useState(0); // bump to re-run the request ("Try again")

	useEffect(() => {
		if (!userId) return undefined;
		const controller = new AbortController();

		fetchProfile(userId, controller.signal)
			.then((profile) =>
				setState({ status: "ready", profile, message: "" }),
			)
			.catch((err) => {
				if (err.name === "AbortError") return;
				// The saved login is never cleared automatically. A failed request (missing
				// route, server down, 404...) must not log the person out: show the problem
				// and let them retry, or log in again on purpose.
				setState({
					status: "error",
					profile: null,
					message:
						err.message ||
						(err.status
							? `Could not load your profile (error ${err.status}).`
							: "Unable to reach the server."),
				});
			});

		return () => controller.abort();
	}, [userId, attempt]);

	const retry = () => {
		setState({ status: "loading", profile: null, message: "" });
		setAttempt((n) => n + 1);
	};

	const loginAgain = () => {
		clearUser();
		navigate("/login", { replace: true, state: { from: "/profile" } });
	};

	// Not logged in: go to login, and come back here afterwards
	if (!userId) {
		return <Navigate to="/login" replace state={{ from: "/profile" }} />;
	}

	if (state.status === "ready")
		return <ProfileView initialProfile={state.profile} />;

	return (
		<>
			<Navbar />
			<main className="profile-page">
				<div className="profile-container">
					{state.status === "error" ? (
						<>
							<p className="profile-error" role="alert">
								{state.message}
							</p>
							<div className="profile-actions">
								<button
									type="button"
									className="profile-btn profile-btn--outline"
									onClick={loginAgain}
								>
									Log in again
								</button>
								<button
									type="button"
									className="profile-btn profile-btn--red"
									onClick={retry}
								>
									Try again
								</button>
							</div>
						</>
					) : (
						<p role="status">Loading your profile...</p>
					)}
				</div>
			</main>
			<Footer />
		</>
	);
}
