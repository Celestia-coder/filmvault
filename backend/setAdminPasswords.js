// setAdminPasswords.js
// Sets NEW passwords for the three seeded admin accounts (and removes nothing else)
// on the database named in your terminal's environment variables, never your .env.
//
// Run from the backend folder after setting DB_HOST/DB_PORT/DB_USER/DB_PASS/DB_SSL
// (and DB_NAME='filmvault') in that terminal, plus these three:
//   $env:ADMIN1_PASS='...'   admin@filmvault.com                (Vista Mall Taguig)
//   $env:ADMIN2_PASS='...'   admin.marketmarket@filmvault.com   (Market! Market!)
//   $env:ADMIN3_PASS='...'   admin.venice@filmvault.com         (Venice McKinley)
//   node setAdminPasswords.js

const bcrypt = require("bcryptjs");
const mysql = require("mysql2/promise");

// Reads the hosted database settings from ".env.hosted" (same format as .env) in the
// backend folder. Anything already set in the terminal wins. Your normal .env is
// never read here, so these scripts can't touch your local database by accident.
require("dotenv").config({ path: ".env.hosted" });

const ADMINS = [
	["admin@filmvault.com", "ADMIN1_PASS"],
	["admin.marketmarket@filmvault.com", "ADMIN2_PASS"],
	["admin.venice@filmvault.com", "ADMIN3_PASS"],
];

async function main() {
	for (const [, key] of ADMINS) {
		const value = process.env[key];
		if (!value || value.length < 10) {
			console.error(
				`Set ${key} to a password of at least 10 characters first.`,
			);
			process.exit(1);
		}
	}
	for (const key of ["DB_HOST", "DB_USER", "DB_PASS", "DB_NAME"]) {
		if (!process.env[key]) {
			console.error(`Missing ${key}. Set it in this terminal first.`);
			process.exit(1);
		}
	}

	const connection = await mysql.createConnection({
		host: process.env.DB_HOST,
		port: Number(process.env.DB_PORT) || 3306,
		user: process.env.DB_USER,
		password: process.env.DB_PASS,
		database: process.env.DB_NAME,
		ssl:
			process.env.DB_SSL === "true"
				? { minVersion: "TLSv1.2", rejectUnauthorized: true }
				: undefined,
	});
	console.log(`Connected to ${process.env.DB_HOST}`);

	try {
		for (const [email, key] of ADMINS) {
			const hash = await bcrypt.hash(process.env[key], 10);
			const [result] = await connection.query(
				"UPDATE `USER` SET password = ? WHERE email = ? AND role = 'admin'",
				[hash, email],
			);
			console.log(
				`${email}: ${result.affectedRows === 1 ? "password updated" : "NOT FOUND"}`,
			);
		}
	} finally {
		await connection.end();
	}
}

main().catch((err) => {
	console.error("FAILED:", err.message);
	process.exit(1);
});
