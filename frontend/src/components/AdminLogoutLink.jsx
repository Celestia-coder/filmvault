// components/AdminLogoutLink.jsx
// The "Log Out" link in every admin page header. It keeps the same look
// (admin-logout class) but asks for confirmation before logging out.

import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { clearUser } from "../api/session.js";
import LogoutConfirm from "./LogoutConfirm";

function AdminLogoutLink() {
	const navigate = useNavigate();
	const [confirming, setConfirming] = useState(false);

	const handleConfirm = () => {
		clearUser();
		navigate("/");
	};

	return (
		<>
			<Link
				to="/"
				className="admin-logout"
				onClick={(event) => {
					event.preventDefault(); // don't leave the page until confirmed
					setConfirming(true);
				}}
			>
				Log Out
			</Link>
			<LogoutConfirm
				open={confirming}
				onConfirm={handleConfirm}
				onCancel={() => setConfirming(false)}
			/>
		</>
	);
}

export default AdminLogoutLink;
