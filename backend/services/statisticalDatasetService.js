
const db = require("../config/db");
const fs = require("fs");
const path = require("path");
const { readDataset } = require("../core/data/dataReader");

function makeError(message, status = 400) {
    const error = new Error(message);
    error.status = status;
    return error;
}

async function getStatisticalDataset(datasetId, req) {
    const id = Number(datasetId);

    if (!Number.isInteger(id) || id <= 0) {
        throw makeError("A valid dataset ID is required.", 400);
    }

    if (!req.user || !req.user.id) {
        throw makeError("Authentication is required.", 401);
    }

    const [rows] = await db.query(
        `SELECT id, user_id, name, original_filename, storage_path, file_type
         FROM datasets
         WHERE id = ?
         LIMIT 1`,
        [id]
    );

    if (!rows || rows.length === 0) {
        throw makeError("Dataset not found.", 404);
    }

    const dataset = rows[0];

    if (
        !dataset.user_id ||
        Number(dataset.user_id) !== Number(req.user.id)
    ) {
        throw makeError(
            "You are not authorized to access this dataset.",
            403
        );
    }

    if (!dataset.storage_path) {
        throw makeError("Dataset storage path not found.", 404);
    }

    const storagePath = String(dataset.storage_path).trim();

    const possiblePaths = [
        storagePath,
        path.resolve(__dirname, "..", storagePath),
        path.resolve(process.cwd(), storagePath),
        path.join(
            __dirname,
            "..",
            "uploads",
            path.basename(storagePath)
        ),
        path.join(
            __dirname,
            "..",
            "uploads",
            "processed",
            path.basename(storagePath)
        ),
        path.join(
            __dirname,
            "..",
            "storage",
            path.basename(storagePath)
        ),
        path.join(
            __dirname,
            "..",
            "storage",
            "processed",
            path.basename(storagePath)
        )
    ];

    const resolvedPath = possiblePaths.find((filePath) => {
        try {
            return (
                path.isAbsolute(filePath) &&
                fs.existsSync(filePath) &&
                fs.statSync(filePath).isFile()
            );
        } catch {
            return false;
        }
    });

    if (!resolvedPath) {
        throw makeError(
            `Dataset file does not exist: ${storagePath}`,
            404
        );
    }

    let records;

    try {
        records = readDataset(resolvedPath);
    } catch (error) {
        throw makeError(
            `Unable to read dataset: ${error.message}`,
            400
        );
    }

    if (!Array.isArray(records) || records.length === 0) {
        throw makeError(
            "The dataset contains no readable records.",
            400
        );
    }

    return {
        dataset: {
            id: dataset.id,
            name: dataset.name,
            original_filename: dataset.original_filename,
            file_type: dataset.file_type,
            row_count: records.length,
            columns: Object.keys(records[0] || {})
        },
        records
    };
}

module.exports = {
    getStatisticalDataset
};
