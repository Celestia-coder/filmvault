// loadSql.js
// Runs one or more .sql files against the database named in your terminal's
// environment variables (NOT your .env file), so it never touches your local
// database by accident.
//
// Run it from the backend folder (it needs the backend's node_modules):
//   node loadSql.js upd_schema.sql upd_seed.sql
//
// Needs DB_HOST, DB_USER, DB_PASS in the terminal; DB_PORT (default 3306);
// DB_SSL=true for TiDB Cloud.

const fs = require("fs");
const mysql = require("mysql2/promise");

// Reads the hosted database settings from ".env.hosted" (same format as .env) in the
// backend folder. Anything already set in the terminal wins. Your normal .env is
// never read here, so these scripts can't touch your local database by accident.
require("dotenv").config({ path: ".env.hosted" });

async function main() {
	const files = process.argv.slice(2);
	if (files.length === 0) {
		console.error("Usage: node loadSql.js <file.sql> [more.sql ...]");
		process.exit(1);
	}
	for (const key of ["DB_HOST", "DB_USER", "DB_PASS"]) {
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
		multipleStatements: true,
		ssl:
			process.env.DB_SSL === "true"
				? { minVersion: "TLSv1.2", rejectUnauthorized: true }
				: undefined,
	});
	console.log(`Connected to ${process.env.DB_HOST}`);

	try {
		for (const file of files) {
			const sql = fs.readFileSync(file, "utf8");
			console.log(`Running ${file} ...`);
			const [results] = await connection.query(sql);
			// The seed ends with two COUNT(*) checks: show them.
			const counts = (Array.isArray(results) ? results : [])
				.filter(
					(r) =>
						(Array.isArray(r) &&
							r.length === 1 &&
							"seats" in r[0]) ||
						(Array.isArray(r) &&
							r.length === 1 &&
							"seatbookings" in r[0]),
				)
				.map((r) => r[0]);
			for (const row of counts)
				console.log("  check:", JSON.stringify(row));
			console.log(`Done: ${file}`);
		}
	} finally {
		await connection.end();
	}
}

main().catch((err) => {
	console.error("FAILED:", err.message);
	process.exit(1);
});
