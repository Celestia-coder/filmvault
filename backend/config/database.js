// config/database.js
// MySQL connection pool shared across the app.
//
// Local:  DB_HOST/DB_USER/DB_PASS/DB_NAME in .env (nothing else needed).
// Online: also set DB_PORT (e.g. 4000 for TiDB Cloud) and DB_SSL=true, because
//         hosted databases only accept encrypted connections.

const mysql = require("mysql2/promise");
require("dotenv").config();

// The app runs on Philippine time. Servers like Render run in UTC, so pin the
// time zone: dates read from / written to the database then match local use.
const TIME_ZONE = process.env.DB_TIMEZONE || "+08:00";

const pool = mysql.createPool({
	host: process.env.DB_HOST,
	port: Number(process.env.DB_PORT) || 3306,
	user: process.env.DB_USER,
	password: process.env.DB_PASS,
	database: process.env.DB_NAME,
	waitForConnections: true,
	connectionLimit: 10,
	dateStrings: ["DATE"],
	timezone: TIME_ZONE,
	enableKeepAlive: true,
	ssl:
		process.env.DB_SSL === "true"
			? { minVersion: "TLSv1.2", rejectUnauthorized: true }
			: undefined,
});

// Per-connection settings, so local MySQL and a hosted TiDB behave the same:
//  - time_zone: the database's own clock (NOW(), CURRENT_TIMESTAMP) uses the same zone.
//  - sql_mode: TiDB enforces ONLY_FULL_GROUP_BY more strictly than MySQL does and
//    rejects some GROUP BY queries MySQL accepts (like the admin bookings list).
//    Leaving that one rule out makes both databases accept the same queries.
pool.pool.on("connection", (connection) => {
	connection.query(
		`SET time_zone = '${TIME_ZONE}', sql_mode = 'STRICT_TRANS_TABLES,NO_ENGINE_SUBSTITUTION'`,
	);
});

module.exports = pool;
