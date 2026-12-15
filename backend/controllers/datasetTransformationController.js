const db = require("../config/db");
const fs = require("fs");
const path = require("path");
const { parse } = require("csv-parse/sync");

// ============================================================
// NEXORA AI - DATA TRANSFORMATION AND ENCODING CONTROLLER
// ============================================================
// Supports:
// 1. Standardization (Z-score)
// 2. Min-Max Scaling
// 3. Log Transformation
// 4. One-Hot Encoding
// 5. Label Encoding
//
// Features:
// - Preserves the original uploaded dataset.
// - Reads the latest dataset version when available.
// - Saves each transformation as a new version.
// - Stores a transformation report.
// - Checks dataset ownership.
// ============================================================


// ============================================================
// HELPER FUNCTIONS
// ============================================================

function isMissing(value) {
    if (value === null || value === undefined) {
        return true;
    }

    const text = String(value).trim().toLowerCase();

    return [
        "",
        "null",
        "na",
        "n/a",
        "nan",
        "none",
        "missing",
        "-"
    ].includes(text);
}


function resolveStoredPath(storedPath) {
    if (!storedPath) {
        throw new Error("Dataset storage path not found.");
    }

    return path.isAbsolute(storedPath)
        ? storedPath
        : path.resolve(__dirname, "..", storedPath);
}


function csvEscape(value) {
    if (value === null || value === undefined) {
        return "";
    }

    const text = String(value);

    if (/[,"\r\n]/.test(text)) {
        return `"${text.replace(/"/g, '""')}"`;
    }

    return text;
}


function recordsToCsv(records, columns) {
    const header = columns
        .map(csvEscape)
        .join(",");

    const rows = records.map((row) =>
        columns
            .map((column) => csvEscape(row[column]))
            .join(",")
    );

    return [header, ...rows].join("\n");
}


function countMissing(records, columns) {
    let count = 0;

    for (const row of records) {
        for (const column of columns) {
            if (isMissing(row[column])) {
                count++;
            }
        }
    }

    return count;
}


function countDuplicates(records, columns) {
    const seen = new Set();
    let count = 0;

    for (const row of records) {
        const key = JSON.stringify(
            columns.map((column) => row[column] ?? "")
        );

        if (seen.has(key)) {
            count++;
        } else {
            seen.add(key);
        }
    }

    return count;
}


function uniqueColumnName(base, usedNames) {
    let name = base;
    let suffix = 2;

    while (usedNames.has(name)) {
        name = `${base}_${suffix}`;
        suffix++;
    }

    usedNames.add(name);

    return name;
}


function parseNumericColumn(records, column) {
    const parsed = [];

    for (let index = 0; index < records.length; index++) {
        const value = records[index][column];

        if (isMissing(value)) {
            parsed.push(null);
            continue;
        }

        const number = typeof value === "number"
            ? value
            : Number(
                String(value)
                    .replace(/,/g, "")
                    .trim()
            );

        if (!Number.isFinite(number)) {
            throw new Error(
                `Column "${column}" contains a non-numeric value at data row ${index + 1}.`
            );
        }

        parsed.push(number);
    }

    if (!parsed.some((value) => value !== null)) {
        throw new Error(
            `Column "${column}" has no valid numeric values.`
        );
    }

    return parsed;
}


// ============================================================
// NORMALIZE METHOD NAMES
// ============================================================

function normalizeMethod(method) {
    const aliases = {
        standard: "standardize",
        zscore: "standardize",
        standard_scaler: "standardize",

        min_max: "minmax",
        min_max_scaler: "minmax",

        log1p: "log",
        log_transform: "log",

        onehot: "one_hot",
        onehotencoding: "one_hot",
        one_hot_encoding: "one_hot",

        label: "label_encode",
        label_encoding: "label_encode"
    };

    const normalized = String(method || "")
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, "_");

    return aliases[normalized] || normalized;
}


// ============================================================
// VALIDATE REQUEST
// ============================================================

function validateRequest(body) {
    const transformations =
        body.transformations === undefined
            ? []
            : body.transformations;

    const encoding =
        body.encoding === undefined
            ? []
            : body.encoding;

    if (
        !Array.isArray(transformations) ||
        !Array.isArray(encoding)
    ) {
        throw new Error(
            '"transformations" and "encoding" must be arrays.'
        );
    }

    const numericMethods = [
        "standardize",
        "minmax",
        "log"
    ];

    const encodingMethods = [
        "one_hot",
        "label_encode"
    ];

    for (const item of transformations) {
        if (
            !item ||
            typeof item.column !== "string" ||
            !item.column.trim()
        ) {
            throw new Error(
                'Each transformation requires a non-empty "column".'
            );
        }

        const method = normalizeMethod(item.method);

        if (!numericMethods.includes(method)) {
            throw new Error(
                `Unsupported numeric transformation "${item.method}". Use standardize, minmax, or log.`
            );
        }
    }

    for (const item of encoding) {
        if (
            !item ||
            typeof item.column !== "string" ||
            !item.column.trim()
        ) {
            throw new Error(
                'Each encoding operation requires a non-empty "column".'
            );
        }

        const method = normalizeMethod(item.method);

        if (!encodingMethods.includes(method)) {
            throw new Error(
                `Unsupported encoding method "${item.method}". Use one_hot or label_encode.`
            );
        }
    }

    const allColumns = [
        ...transformations.map((item) => item.column),
        ...encoding.map((item) => item.column)
    ];

    if (new Set(allColumns).size !== allColumns.length) {
        throw new Error(
            "Each column can be transformed or encoded only once per request."
        );
    }

    if (
        transformations.length === 0 &&
        encoding.length === 0
    ) {
        throw new Error(
            "Provide at least one transformation or encoding operation."
        );
    }

    return {
        transformations,
        encoding
    };
}


// ============================================================
// GET DATASET BELONGING TO THE AUTHENTICATED USER
// ============================================================

async function getOwnedDataset(datasetId, userId) {
    const [rows] = await db.query(
        `SELECT *
         FROM datasets
         WHERE id = ?
           AND user_id = ?
         LIMIT 1`,
        [datasetId, userId]
    );

    return rows.length ? rows[0] : null;
}


// ============================================================
// GET LATEST DATASET VERSION
// ============================================================

async function getLatestInput(dataset, userId) {
    const [versions] = await db.query(
        `SELECT
            id,
            version_number,
            version_type,
            filename,
            storage_path
         FROM dataset_versions
         WHERE dataset_id = ?
           AND user_id = ?
         ORDER BY version_number DESC
         LIMIT 1`,
        [dataset.id, userId]
    );

    if (versions.length > 0) {
        const version = versions[0];

        return {
            path: resolveStoredPath(version.storage_path),

            sourceVersion: {
                id: version.id,
                version_number: version.version_number,
                version_type: version.version_type,
                filename: version.filename
            }
        };
    }

    return {
        path: resolveStoredPath(dataset.storage_path),

        sourceVersion: {
            id: null,
            version_number: null,
            version_type: "original",
            filename: dataset.original_filename
        }
    };
}


// ============================================================
// NUMERIC TRANSFORMATIONS
// ============================================================

function applyNumericTransformation(
    records,
    columns,
    operation
) {
    const column = operation.column;
    const method = normalizeMethod(operation.method);

    if (!columns.includes(column)) {
        throw new Error(
            `Column "${column}" was not found in the input dataset.`
        );
    }

    const values = parseNumericColumn(records, column);

    const validValues = values.filter(
        (value) => value !== null
    );

    let transformedValues = [];
    let parameters = {};


    // --------------------------------------------------------
    // STANDARDIZATION / Z-SCORE
    // z = (x - mean) / standard deviation
    // --------------------------------------------------------

    if (method === "standardize") {
        const mean = validValues.reduce(
            (sum, value) => sum + value,
            0
        ) / validValues.length;

        // Population standard deviation
        const variance = validValues.reduce(
            (sum, value) => sum + ((value - mean) ** 2),
            0
        ) / validValues.length;

        const standardDeviation = Math.sqrt(variance);

        transformedValues = values.map((value) => {
            if (value === null) {
                return "";
            }

            if (standardDeviation === 0) {
                return 0;
            }

            return (value - mean) / standardDeviation;
        });

        parameters = {
            mean,
            standard_deviation: standardDeviation,
            constant_column: standardDeviation === 0
        };
    }


    // --------------------------------------------------------
    // MIN-MAX SCALING
    // x_scaled = (x - min) / (max - min)
    // --------------------------------------------------------

    else if (method === "minmax") {
        const min = Math.min(...validValues);
        const max = Math.max(...validValues);

        transformedValues = values.map((value) => {
            if (value === null) {
                return "";
            }

            if (max === min) {
                return 0;
            }

            return (value - min) / (max - min);
        });

        parameters = {
            min,
            max,
            constant_column: max === min,
            output_range: [0, 1]
        };
    }


    // --------------------------------------------------------
    // LOG TRANSFORMATION
    // y = ln(1 + x)
    // --------------------------------------------------------

    else if (method === "log") {
        const negativeValues = validValues.filter(
            (value) => value < 0
        );

        if (negativeValues.length > 0) {
            throw new Error(
                `Log transformation requires non-negative values. Column "${column}" contains ${negativeValues.length} negative value(s).`
            );
        }

        transformedValues = values.map((value) => {
            if (value === null) {
                return "";
            }

            return Math.log1p(value);
        });

        parameters = {
            function: "ln(1 + x)",
            requires_non_negative_values: true
        };
    }


    // Apply transformed values to the records.
    records.forEach((row, index) => {
        const value = transformedValues[index];

        row[column] = value === ""
            ? ""
            : Number(value.toFixed(12));
    });

    return {
        column,
        method,
        parameters,
        values_transformed: validValues.length
    };
}


// ============================================================
// CATEGORICAL ENCODING
// ============================================================

function applyEncoding(
    records,
    columns,
    operation,
    usedNames
) {
    const column = operation.column;
    const method = normalizeMethod(operation.method);

    if (!columns.includes(column)) {
        throw new Error(
            `Column "${column}" was not found in the input dataset.`
        );
    }

    const categories = [];
    const categorySet = new Set();

    // Keep category order based on first appearance.
    for (const row of records) {
        const value = row[column];

        if (isMissing(value)) {
            continue;
        }

        const category = String(value);

        if (!categorySet.has(category)) {
            categorySet.add(category);
            categories.push(category);
        }
    }

    if (categories.length === 0) {
        throw new Error(
            `Column "${column}" has no non-missing categories to encode.`
        );
    }


    // --------------------------------------------------------
    // LABEL ENCODING
    // Example: red -> 0, blue -> 1, green -> 2
    // --------------------------------------------------------

    if (method === "label_encode") {
        const mapping = {};

        categories.forEach((category, index) => {
            mapping[category] = index;
        });

        records.forEach((row) => {
            if (isMissing(row[column])) {
                row[column] = "";
            } else {
                row[column] = mapping[String(row[column])];
            }
        });

        return {
            columns,

            operation: {
                column,
                method,
                category_count: categories.length,
                mapping,
                missing_values_preserved_as_empty: true
            }
        };
    }


    // --------------------------------------------------------
    // ONE-HOT ENCODING
    // Creates one binary column for each category.
    // --------------------------------------------------------

    const encodedColumns = categories.map((category) => {
        const safeCategory = category
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "_")
            .replace(/^_+|_+$/g, "") || "empty";

        return uniqueColumnName(
            `${column}_${safeCategory}`,
            usedNames
        );
    });

    records.forEach((row) => {
        const originalValue = row[column];

        categories.forEach((category, index) => {
            row[encodedColumns[index]] = isMissing(originalValue)
                ? ""
                : (
                    String(originalValue) === category
                        ? 1
                        : 0
                );
        });

        // Replace the original categorical column.
        delete row[column];
    });

    const columnIndex = columns.indexOf(column);

    const nextColumns = [
        ...columns.slice(0, columnIndex),
        ...encodedColumns,
        ...columns.slice(columnIndex + 1)
    ];

    return {
        columns: nextColumns,

        operation: {
            column,
            method,
            categories,
            encoded_columns: encodedColumns,
            category_count: categories.length,
            missing_values_preserved_as_empty: true
        }
    };
}


// ============================================================
// MAIN TRANSFORMATION CONTROLLER
// POST /api/preprocessing/:id/transform
// ============================================================

exports.transformDataset = async (req, res) => {
    let outputPath = null;
    let reportPath = null;

    try {
        // ----------------------------------------------------
        // 1. Authentication
        // ----------------------------------------------------

        if (!req.user || !req.user.id) {
            return res.status(401).json({
                success: false,
                message: "Authentication required."
            });
        }

        const datasetId = Number(req.params.id);

        if (
            !Number.isInteger(datasetId) ||
            datasetId <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "A valid dataset ID is required."
            });
        }


        // ----------------------------------------------------
        // 2. Verify dataset ownership
        // ----------------------------------------------------

        const dataset = await getOwnedDataset(
            datasetId,
            req.user.id
        );

        if (!dataset) {
            return res.status(404).json({
                success: false,
                message: "Dataset not found."
            });
        }

        if (
            String(dataset.file_type).toLowerCase() !== "csv"
        ) {
            return res.status(400).json({
                success: false,
                message: "Transformations currently support CSV datasets only."
            });
        }


        // ----------------------------------------------------
        // 3. Validate requested operations
        // ----------------------------------------------------

        const { transformations, encoding } =
            validateRequest(req.body || {});


        // ----------------------------------------------------
        // 4. Load the latest dataset version
        // ----------------------------------------------------

        const input = await getLatestInput(
            dataset,
            req.user.id
        );

        if (!fs.existsSync(input.path)) {
            return res.status(404).json({
                success: false,
                message: "The latest input dataset file was not found.",
                input_filename: input.sourceVersion.filename
            });
        }

        const csvContent = fs.readFileSync(
            input.path,
            "utf8"
        );

        const parsedRecords = parse(csvContent, {
            columns: true,
            skip_empty_lines: true,
            bom: true,
            trim: false,
            relax_column_count: true
        });

        if (parsedRecords.length === 0) {
            return res.status(400).json({
                success: false,
                message: "The input dataset has no data rows."
            });
        }


        // ----------------------------------------------------
        // 5. Prepare working data
        // ----------------------------------------------------

        let columns = Object.keys(parsedRecords[0]);

        const originalColumns = [...columns];

        const workingRecords = parsedRecords.map(
            (record) => ({ ...record })
        );

        const usedNames = new Set(columns);

        const transformationResults = [];
        const encodingResults = [];


        // ----------------------------------------------------
        // 6. Apply numeric transformations
        // ----------------------------------------------------

        for (const operation of transformations) {
            const result = applyNumericTransformation(
                workingRecords,
                columns,
                operation
            );

            transformationResults.push(result);
        }


        // ----------------------------------------------------
        // 7. Apply categorical encoding
        // ----------------------------------------------------

        for (const operation of encoding) {
            const result = applyEncoding(
                workingRecords,
                columns,
                operation,
                usedNames
            );

            columns = result.columns;

            encodingResults.push(result.operation);
        }


        // ----------------------------------------------------
        // 8. Generate output CSV
        // ----------------------------------------------------

        const csvOutput = recordsToCsv(
            workingRecords,
            columns
        );

        const sourcePath = input.path;

        const directory = path.dirname(sourcePath);

        const extension = path.extname(sourcePath) || ".csv";

        const baseName = path.basename(
            sourcePath,
            extension
        );


        // ----------------------------------------------------
        // 9. Allocate the next version number
        // ----------------------------------------------------

        const [versionRows] = await db.query(
            `SELECT COALESCE(MAX(version_number), 0) + 1
                    AS next_version
             FROM dataset_versions
             WHERE dataset_id = ?
               AND user_id = ?`,
            [datasetId, req.user.id]
        );

        const versionNumber = Number(
            versionRows[0].next_version
        );


        // ----------------------------------------------------
        // 10. Create versioned output filenames
        // ----------------------------------------------------

        outputPath = path.join(
            directory,
            `${baseName}-v${versionNumber}-transformed${extension}`
        );

        reportPath = path.join(
            directory,
            `${baseName}-v${versionNumber}-transformation-report.json`
        );


        // ----------------------------------------------------
        // 11. Save transformed CSV
        // ----------------------------------------------------

        fs.writeFileSync(
            outputPath,
            csvOutput,
            "utf8"
        );


        // ----------------------------------------------------
        // 12. Build transformation report
        // ----------------------------------------------------

        const report = {
            dataset_id: datasetId,
            user_id: Number(req.user.id),

            version_type: "transformed",
            version_number: versionNumber,

            source_version: input.sourceVersion,

            output_filename: path.basename(outputPath),

            created_at: new Date().toISOString(),

            row_count: workingRecords.length,

            original_columns: originalColumns,
            output_columns: columns,

            transformations: transformationResults,
            encodings: encodingResults
        };


        // ----------------------------------------------------
        // 13. Calculate output quality information
        // ----------------------------------------------------

        const fileStats = fs.statSync(outputPath);

        const missingValues = countMissing(
            workingRecords,
            columns
        );

        const duplicateRows = countDuplicates(
            workingRecords,
            columns
        );

        report.missing_values = missingValues;
        report.duplicate_rows = duplicateRows;

        fs.writeFileSync(
            reportPath,
            JSON.stringify(report, null, 2),
            "utf8"
        );


        // ----------------------------------------------------
        // 14. Register version in MySQL
        // ----------------------------------------------------

        const [insertResult] = await db.query(
            `INSERT INTO dataset_versions (
                dataset_id,
                user_id,
                version_number,
                version_type,
                filename,
                storage_path,
                file_size,
                row_count,
                column_count,
                missing_values,
                duplicate_rows,
                processing_report
            )
            VALUES (?, ?, ?, 'transformed', ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                datasetId,
                req.user.id,
                versionNumber,
                path.basename(outputPath),
                outputPath,
                fileStats.size,
                workingRecords.length,
                columns.length,
                missingValues,
                duplicateRows,
                JSON.stringify(report)
            ]
        );


        // ----------------------------------------------------
        // 15. Return successful response
        // ----------------------------------------------------

        return res.status(200).json({
            success: true,

            message:
                "Dataset transformations and encoding completed successfully.",

            dataset: {
                id: dataset.id,
                name: dataset.name,
                original_filename: dataset.original_filename
            },

            result: {
                version_id: insertResult.insertId,
                version_number: versionNumber,
                version_type: "transformed",

                source_version: input.sourceVersion,

                processed_filename: path.basename(outputPath),
                report_filename: path.basename(reportPath),

                row_count: workingRecords.length,

                original_column_count: originalColumns.length,
                output_column_count: columns.length,

                missing_values: missingValues,
                duplicate_rows: duplicateRows,

                transformations: transformationResults,
                encodings: encodingResults
            }
        });

    } catch (error) {
        // Remove incomplete files if the operation fails.
        if (outputPath && fs.existsSync(outputPath)) {
            try {
                fs.unlinkSync(outputPath);
            } catch (_) {}
        }

        if (reportPath && fs.existsSync(reportPath)) {
            try {
                fs.unlinkSync(reportPath);
            } catch (_) {}
        }

        const isClientError =
            /not found|non-numeric|requires non-negative|Unsupported|must be arrays|requires a non-empty|only once|at least one|no valid numeric|no non-missing|valid dataset ID|was not found/i
                .test(error.message);

        const status = isClientError ? 400 : 500;

        console.error(
            "Transform dataset error:",
            error
        );

        return res.status(status).json({
            success: false,
            message: "Dataset transformation failed.",
            error: error.message
        });
    }
};