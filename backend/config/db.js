const mysql = require("mysql2");
require("dotenv").config();

const db = mysql
    .createPool({
        host: process.env.DB_HOST,
        port: Number(process.env.DB_PORT || 3306),
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD_B64 ? Buffer.from(process.env.DB_PASSWORD_B64,"base64").toString() : process.env.DB_PASSWORD,
        database: process.env.DB_NAME,

        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0,
    })
    .promise();

// Test Connection
db.getConnection()
    .then((connection) => {
        console.log("✅ MySQL Connected Successfully!");
        connection.release();
    })
    .catch((err) => {
        console.error("❌ MySQL Connection Failed!");
        console.error(err.message);
    });

module.exports = db;