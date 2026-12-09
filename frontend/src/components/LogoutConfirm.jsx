// components/LogoutConfirm.jsx
// "Are you sure you want to log out?" popup, shared by the customer Profile page
// and every admin page (through AdminLogoutLink). It looks the same as the delete
// popup in Movie Management. It only asks; the page that uses it decides what
// happens on Yes.

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import "../styles/LogoutConfirm.css";

function LogoutConfirm({ open, onConfirm, onCancel }) {
	const noButtonRef = useRef(null);
	const onCancelRef = useRef(onCancel);
	onCancelRef.current = onCancel;

	// While open: focus the safe button (No) and let Esc close the popup.
	useEffect(() => {
		if (!open) return undefined;
		noButtonRef.current?.focus();
		const handleKeyDown = (event) => {
			if (event.key === "Escape") onCancelRef.current();
		};
		document.addEventListener("keydown", handleKeyDown);
		return () => document.removeEventListener("keydown", handleKeyDown);
	}, [open]);

	if (!open) return null;

	return createPortal(
		<div
			className="logout-confirm-overlay"
			role="alertdialog"
			aria-modal="true"
			aria-labelledby="logout-confirm-title"
			onClick={onCancel}
		>
			<div
				className="logout-confirm-card"
				onClick={(event) => event.stopPropagation()}
			>
				<div className="logout-confirm-icon" aria-hidden="true">
					<svg
						width="40"
						height="40"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						strokeWidth="1.8"
						strokeLinecap="round"
						strokeLinejoin="round"
					>
						<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
						<line x1="12" y1="9" x2="12" y2="13" />
						<line x1="12" y1="17" x2="12.01" y2="17" />
					</svg>
				</div>
				<p id="logout-confirm-title" className="logout-confirm-question">
					Are you sure you want to log out?
				</p>
				<div className="logout-confirm-actions">
					<button
						type="button"
						className="logout-confirm-btn logout-confirm-btn--yes"
						onClick={onConfirm}
					>
						Yes
					</button>
					<button
						type="button"
						className="logout-confirm-btn logout-confirm-btn--no"
						onClick={onCancel}
						ref={noButtonRef}
					>
						No
					</button>
				</div>
			</div>
		</div>,
		document.body,
	);
}

export default LogoutConfirm;