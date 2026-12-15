const db = require("../config/db");
const fs = require("fs");
const path = require("path");
const { parse } = require("csv-parse/sync");

/*
=========================================================
 NEXORA AI
 GENERAL PURPOSE DATA PREPROCESSING CONTROLLER

 Workflow:

 Upload Dataset
      ↓
 Dataset Understanding
      ↓
 Data Preprocessing
      ↓
 Processed Dataset
      ↓
 Analytics
      ↓
 Visualization
      ↓
 Machine Learning

 IMPORTANT:
 - Original uploaded dataset is NEVER modified.
 - A separate processed CSV is created.
 - A preprocessing report is created.
=========================================================
*/


// =======================================================
// GET USER DATASET
// =======================================================

function getAuthenticatedUserId(req) {
    const userId = Number(
        req.user?.id ?? req.user?.userId
    );

    if (!Number.isSafeInteger(userId) || userId <= 0) {
        return null;
    }

    return userId;
}

async function getUserDataset(id, userId) {
    const [datasets] = await db.query(
        `
        SELECT *
        FROM datasets
        WHERE id = ?
        AND user_id = ?
        LIMIT 1
        `,
        [id, userId]
    );

    return datasets.length
        ? datasets[0]
        : null;
}


// =======================================================
// RESOLVE FILE PATH
// =======================================================

function resolveFilePath(storagePath) {
    if (!storagePath) {
        throw new Error(
            "Dataset storage path not found."
        );
    }

    let filePath = storagePath;

    if (!path.isAbsolute(filePath)) {
        filePath = path.resolve(
            __dirname,
            "..",
            filePath
        );
    }

    return filePath;
}


// =======================================================
// PROCESSED FILE PATH
// =======================================================

function getProcessedFilePath(filePath, versionNumber) {
    const directory = path.dirname(filePath);
    const extension = path.extname(filePath);
    const baseName = path.basename(filePath, extension);

    return path.join(
        directory,
        `${baseName}-v${versionNumber}-processed${extension}`
    );
}

function getLegacyProcessedFilePath(filePath) {
    const directory = path.dirname(filePath);
    const extension = path.extname(filePath);
    const baseName = path.basename(filePath, extension);

    return path.join(
        directory,
        `${baseName}-processed${extension}`
    );
}


// =======================================================
// REPORT FILE PATH
// =======================================================

function getReportFilePath(filePath, versionNumber) {
    const directory = path.dirname(filePath);
    const extension = path.extname(filePath);
    const baseName = path.basename(filePath, extension);

    return path.join(
        directory,
        `${baseName}-v${versionNumber}-preprocessing-report.json`
    );
}


// =======================================================
// MISSING VALUE DETECTION
// =======================================================

function isMissingValue(value) {
    if (value === null) {
        return true;
    }

    if (value === undefined) {
        return true;
    }

    if (typeof value === "string") {
        const normalized =
            value.trim().toLowerCase();

        return (
            normalized === "" ||
            normalized === "null" ||
            normalized === "na" ||
            normalized === "n/a" ||
            normalized === "nan" ||
            normalized === "none" ||
            normalized === "missing" ||
            normalized === "-"
        );
    }

    return false;
}


// =======================================================
// PARSE NUMERIC VALUE
// =======================================================

function parseNumeric(value) {
    if (isMissingValue(value)) {
        return null;
    }

    if (typeof value === "number") {
        return Number.isFinite(value)
            ? value
            : null;
    }

    const cleaned =
        String(value)
            .replace(/,/g, "")
            .replace(/%/g, "")
            .trim();

    if (cleaned === "") {
        return null;
    }

    const number = Number(cleaned);

    return Number.isFinite(number)
        ? number
        : null;
}


// =======================================================
// NORMALIZE COLUMN NAME
// =======================================================

function normalizeColumnName(name) {
    return String(name)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "")
        || "column";
}


// =======================================================
// CLEAN TEXT
// =======================================================

function cleanText(value) {
    if (isMissingValue(value)) {
        return "";
    }

    return String(value)
        .trim()
        .replace(/\s+/g, " ");
}


// =======================================================
// COUNT MISSING VALUES
// =======================================================

function countMissingValues(
    records,
    columns
) {
    let count = 0;

    for (const row of records) {
        for (const column of columns) {
            if (
                isMissingValue(
                    row[column]
                )
            ) {
                count++;
            }
        }
    }

    return count;
}


// =======================================================
// COUNT DUPLICATE ROWS
// =======================================================

function countDuplicateRows(
    records,
    columns
) {
    const seen = new Set();
    let duplicates = 0;

    for (const row of records) {
        const key = JSON.stringify(
            columns.map(column => row[column] ?? "")
        );

        if (seen.has(key)) {
            duplicates++;
        } else {
            seen.add(key);
        }
    }

    return duplicates;
}


// =======================================================
// DETECT COLUMN TYPE
// =======================================================

function detectColumnType(
    columnName,
    values
) {
    const validValues =
        values.filter(
            value =>
                !isMissingValue(value)
        );

    if (!validValues.length) {
        return "empty";
    }

    const lowerName =
        String(columnName)
            .toLowerCase();

    // ID detection
    if (
        lowerName === "id" ||
        lowerName.endsWith("_id") ||
        lowerName.includes("customer_id") ||
        lowerName.includes("user_id") ||
        lowerName.includes("product_id")
    ) {
        return "id";
    }

    // Date detection
    if (
        lowerName.includes("date") ||
        lowerName.includes("time") ||
        lowerName.includes("timestamp")
    ) {
        return "date";
    }

    // Numeric detection
    const numericCount =
        validValues.filter(
            value =>
                parseNumeric(value) !== null
        ).length;

    const numericRatio =
        numericCount /
        validValues.length;

    if (numericRatio >= 0.85) {
        return "numeric";
    }

    // Boolean detection
    const booleanValues =
        new Set(
            validValues.map(value =>
                String(value)
                    .trim()
                    .toLowerCase()
            )
        );

    const allBoolean =
        [...booleanValues].every(
            value =>
                [
                    "true",
                    "false",
                    "yes",
                    "no",
                    "0",
                    "1"
                ].includes(value)
        );

    if (allBoolean) {
        return "boolean";
    }

    // Categorical detection
    const uniqueCount =
        new Set(
            validValues.map(value =>
                String(value)
            )
        ).size;

    if (
        uniqueCount <=
        Math.max(
            20,
            validValues.length * 0.05
        )
    ) {
        return "categorical";
    }

    return "text";
}


// =======================================================
// OUTLIER DETECTION - IQR
// =======================================================

function detectOutliers(values) {
    const numbers =
        values
            .map(parseNumeric)
            .filter(
                value =>
                    value !== null
            )
            .sort(
                (a, b) => a - b
            );

    if (numbers.length < 4) {
        return {
            count: 0,
            lowerBound: null,
            upperBound: null,
        };
    }

    const q1Index =
        Math.floor(
            (numbers.length - 1) *
                0.25
        );

    const q3Index =
        Math.floor(
            (numbers.length - 1) *
                0.75
        );

    const q1 =
        numbers[q1Index];

    const q3 =
        numbers[q3Index];

    const iqr =
        q3 - q1;

    const lowerBound =
        q1 - 1.5 * iqr;

    const upperBound =
        q3 + 1.5 * iqr;

    const count =
        numbers.filter(
            value =>
                value < lowerBound ||
                value > upperBound
        ).length;

    return {
        count,
        lowerBound,
        upperBound,
        q1,
        q3,
        iqr,
    };
}


// =======================================================
// MEDIAN
// =======================================================

function calculateMedian(values) {
    const numbers =
        values
            .map(parseNumeric)
            .filter(
                value =>
                    value !== null
            )
            .sort(
                (a, b) => a - b
            );

    if (!numbers.length) {
        return null;
    }

    const middle =
        Math.floor(
            numbers.length / 2
        );

    if (
        numbers.length % 2 === 0
    ) {
        return (
            numbers[middle - 1] +
            numbers[middle]
        ) / 2;
    }

    return numbers[middle];
}


// =======================================================
// MEAN
// =======================================================

function calculateMean(values) {
    const numbers =
        values
            .map(parseNumeric)
            .filter(
                value =>
                    value !== null
            );

    if (!numbers.length) {
        return null;
    }

    return (
        numbers.reduce(
            (sum, value) =>
                sum + value,
            0
        ) / numbers.length
    );
}


// =======================================================
// MODE
// =======================================================

function calculateMode(values) {
    const valid =
        values.filter(
            value =>
                !isMissingValue(value)
        );

    if (!valid.length) {
        return null;
    }

    const counts = {};

    for (const value of valid) {
        const key =
            String(value);

        counts[key] =
            (counts[key] || 0) + 1;
    }

    let mode =
        String(valid[0]);

    let maxCount =
        counts[mode];

    for (const key of Object.keys(
        counts
    )) {
        if (
            counts[key] >
            maxCount
        ) {
            mode = key;
            maxCount =
                counts[key];
        }
    }

    return mode;
}

// =======================================================
// CONVERT RECORDS TO CSV
// =======================================================

function escapeCSV(value) {
    if (
        value === null ||
        value === undefined
    ) {
        return "";
    }

    const stringValue = String(value);

    if (
        stringValue.includes(",") ||
        stringValue.includes('"') ||
        stringValue.includes("\n") ||
        stringValue.includes("\r")
    ) {
        return `"${stringValue.replace(
            /"/g,
            '""'
        )}"`;
    }

    return stringValue;
}


function recordsToCSV(records, columns) {
    const header = columns
        .map(escapeCSV)
        .join(",");

    const rows = records.map(row =>
        columns
            .map(column =>
                escapeCSV(row[column])
            )
            .join(",")
    );

    return [
        header,
        ...rows,
    ].join("\n");
}


// =======================================================
// GET PREPROCESSING INFORMATION
// =======================================================

exports.getPreprocessingInfo = async (req, res) => {
    try {
        const userId = getAuthenticatedUserId(req);

        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Authenticated user information is missing.",
            });
        }

        const { id } = req.params;

        const dataset = await getUserDataset(id, userId);

        if (!dataset) {
            return res.status(404).json({
                success: false,
                message: "Dataset not found.",
                debug: {
                    dataset_id: id,
                    authenticated_user_id: userId,
                },
            });
        }

        if (
            String(dataset.file_type).toLowerCase() !== "csv"
        ) {
            return res.status(400).json({
                success: false,
                message: "Preprocessing currently supports CSV files only.",
            });
        }

        const filePath = resolveFilePath(dataset.storage_path);

        if (!fs.existsSync(filePath)) {
            return res.status(404).json({
                success: false,
                message: "Original dataset file not found.",
            });
        }

        const csvContent = fs.readFileSync(filePath, "utf8");

        const records = parse(csvContent, {
            columns: true,
            skip_empty_lines: true,
            bom: true,
            trim: false,
            relax_column_count: true,
        });

        const columns = records.length
            ? Object.keys(records[0])
            : [];

        const columnInfo = columns.map(column => {
            const values = records.map(row => row[column]);

            const detectedType = detectColumnType(
                column,
                values
            );

            const validValues = values.filter(
                value => !isMissingValue(value)
            );

            const uniqueValues = new Set(
                validValues.map(value => String(value))
            ).size;

            const outliers = detectedType === "numeric"
                ? detectOutliers(values)
                : {
                    count: 0,
                    lowerBound: null,
                    upperBound: null,
                };

            return {
                name: column,
                detected_type: detectedType,
                total_values: values.length,
                missing_values: values.filter(
                    isMissingValue
                ).length,
                unique_values: uniqueValues,
                outliers_detected: outliers.count,
                outlier_bounds: {
                    lower: outliers.lowerBound,
                    upper: outliers.upperBound,
                },
            };
        });

        const missingValues = countMissingValues(
            records,
            columns
        );

        const duplicateRows = countDuplicateRows(
            records,
            columns
        );

        return res.status(200).json({
            success: true,
            dataset: {
                id: dataset.id,
                name: dataset.name,
                original_filename: dataset.original_filename,
                file_type: dataset.file_type,
                row_count: records.length,
                column_count: columns.length,
                missing_values: missingValues,
                duplicate_rows: duplicateRows,
            },
            preprocessing: {missing_values:missingValues,duplicate_rows:duplicateRows,column_info:columnInfo},
            columns: columnInfo,
        });

    } catch (error) {
        console.error(
            "Get preprocessing information error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve preprocessing information.",
            error: error.message,
        });
    }
};

// =======================================================
// PREPROCESS DATASET
// =======================================================

exports.preprocessDataset = async (req, res) => {
    let processedFilePath = null;
    let reportFilePath = null;

    try {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message: "Authentication required.",
            });
        }

        const { id } = req.params;

        const dataset = await getUserDataset(
            id,
            req.user.id
        );

        if (!dataset) {
            return res.status(404).json({
                success: false,
                message: "Dataset not found.",
            });
        }

        if (
            String(dataset.file_type).toLowerCase() !== "csv"
        ) {
            return res.status(400).json({
                success: false,
                message: "Preprocessing currently supports CSV files only.",
            });
        }

        const filePath = resolveFilePath(
            dataset.storage_path
        );

        if (!fs.existsSync(filePath)) {
            return res.status(404).json({
                success: false,
                message: "Original dataset file not found.",
            });
        }

        const missingStrategy =
            req.body.missingStrategy || "auto";

        const removeDuplicates =
            req.body.removeDuplicates !== false;

        const normalizeText =
            req.body.normalizeText !== false;

        const detectOutliersOption =
            req.body.detectOutliers !== false;

        const emptyColumnAction =
            req.body.emptyColumnAction || "remove";

        const allowedMissingStrategies = [
            "auto",
            "none",
            "remove_rows",
            "mean",
            "median",
            "mode",
        ];

        if (
            !allowedMissingStrategies.includes(
                missingStrategy
            )
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid missingStrategy.",
                allowed_values: allowedMissingStrategies,
            });
        }

        if (
            !["remove", "keep"].includes(
                emptyColumnAction
            )
        ) {
            return res.status(400).json({
                success: false,
                message: "emptyColumnAction must be remove or keep.",
            });
        }

        const csvContent = fs.readFileSync(
            filePath,
            "utf8"
        );

        const originalRecords = parse(
            csvContent,
            {
                columns: true,
                skip_empty_lines: true,
                bom: true,
                trim: false,
                relax_column_count: true,
            }
        );

        if (!originalRecords.length) {
            return res.status(400).json({
                success: false,
                message: "The dataset is empty or contains no data rows.",
            });
        }

        const originalColumns = Object.keys(
            originalRecords[0]
        );

        if (!originalColumns.length) {
            return res.status(400).json({
                success: false,
                message: "The dataset contains no columns.",
            });
        }

        const before = {
            rows: originalRecords.length,
            columns: originalColumns.length,
            missing_values: countMissingValues(
                originalRecords,
                originalColumns
            ),
            duplicate_rows: countDuplicateRows(
                originalRecords,
                originalColumns
            ),
        };

        let records = originalRecords.map(
            row => ({ ...row })
        );

        let columns = [...originalColumns];

        const processingLog = [];

        const changes = {
            rows_removed: 0,
            columns_removed: 0,
            duplicates_removed: 0,
            missing_values_handled: 0,
            numeric_conversions: 0,
            empty_columns_removed: [],
            outliers_detected: {},
        };

        // ---------------------------------------------------
        // STEP 1: NORMALIZE COLUMN NAMES
        // ---------------------------------------------------

        const normalizedNames = new Map();
        const usedNames = new Set();

        for (const originalName of columns) {
            const baseName = normalizeColumnName(
                originalName
            );

            let normalizedName = baseName;
            let suffix = 2;

            while (usedNames.has(normalizedName)) {
                normalizedName = `${baseName}_${suffix}`;
                suffix++;
            }

            usedNames.add(normalizedName);

            normalizedNames.set(
                originalName,
                normalizedName
            );
        }

        records = records.map(row => {
            const normalizedRow = {};

            for (const originalName of columns) {
                const normalizedName =
                    normalizedNames.get(originalName);

                normalizedRow[normalizedName] =
                    row[originalName];
            }

            return normalizedRow;
        });

        columns = columns.map(
            name => normalizedNames.get(name)
        );

        processingLog.push({
            step: "normalize_column_names",
            message: "Column names normalized and made unique.",
            columns_processed: columns.length,
        });

        // ---------------------------------------------------
        // STEP 2: NORMALIZE TEXT
        // ---------------------------------------------------

        if (normalizeText) {
            records = records.map(row => {
                const cleanedRow = {};

                for (const column of columns) {
                    const value = row[column];

                    cleanedRow[column] =
                        typeof value === "string"
                            ? cleanText(value)
                            : value;
                }

                return cleanedRow;
            });

            processingLog.push({
                step: "normalize_text",
                message: "Whitespace normalized in string values.",
            });
        }

        // ---------------------------------------------------
        // STEP 3: DETECT INITIAL COLUMN TYPES
        // ---------------------------------------------------

        let columnTypes = {};

        for (const column of columns) {
            columnTypes[column] = detectColumnType(
                column,
                records.map(row => row[column])
            );
        }

        processingLog.push({
            step: "detect_column_types",
            message: "Column types detected.",
            types: { ...columnTypes },
        });

        // ---------------------------------------------------
        // STEP 4: REMOVE EMPTY COLUMNS
        // ---------------------------------------------------

        const emptyColumns = columns.filter(column =>
            records.every(
                row => isMissingValue(row[column])
            )
        );

        if (
            emptyColumnAction === "remove" &&
            emptyColumns.length
        ) {
            columns = columns.filter(
                column => !emptyColumns.includes(column)
            );

            records = records.map(row => {
                const cleanedRow = {};

                for (const column of columns) {
                    cleanedRow[column] = row[column];
                }

                return cleanedRow;
            });

            changes.columns_removed +=
                emptyColumns.length;

            changes.empty_columns_removed =
                [...emptyColumns];

            processingLog.push({
                step: "remove_empty_columns",
                message: "Completely empty columns removed.",
                columns_removed: emptyColumns,
            });
        } else {
            processingLog.push({
                step: "remove_empty_columns",
                message: emptyColumns.length
                    ? "Empty columns retained by configuration."
                    : "No completely empty columns found.",
                columns_found: emptyColumns,
            });
        }

        // ---------------------------------------------------
        // STEP 5: REMOVE DUPLICATE ROWS
        // ---------------------------------------------------

        if (removeDuplicates) {
            const seen = new Set();

            const uniqueRecords = [];

            for (const row of records) {
                const key = JSON.stringify(
                    columns.map(
                        column => row[column] ?? ""
                    )
                );

                if (seen.has(key)) {
                    changes.duplicates_removed++;
                } else {
                    seen.add(key);
                    uniqueRecords.push(row);
                }
            }

            records = uniqueRecords;

            processingLog.push({
                step: "remove_duplicates",
                message: "Duplicate rows removed.",
                duplicates_removed:
                    changes.duplicates_removed,
            });
        } else {
            processingLog.push({
                step: "remove_duplicates",
                message: "Duplicate removal disabled.",
            });
        }

        // ---------------------------------------------------
        // STEP 6: REDETECT COLUMN TYPES
        // ---------------------------------------------------

        columnTypes = {};

        for (const column of columns) {
            columnTypes[column] = detectColumnType(
                column,
                records.map(row => row[column])
            );
        }

        // ---------------------------------------------------
        // STEP 7: HANDLE MISSING VALUES
        // ---------------------------------------------------

        const missingBeforeImputation =
            countMissingValues(records, columns);

        if (
            missingStrategy === "remove_rows" &&
            missingBeforeImputation > 0
        ) {
            const rowsBefore = records.length;

            records = records.filter(row =>
                columns.every(
                    column =>
                        !isMissingValue(row[column])
                )
            );

            changes.rows_removed +=
                rowsBefore - records.length;

            changes.missing_values_handled +=
                missingBeforeImputation -
                countMissingValues(records, columns);

            processingLog.push({
                step: "handle_missing_values",
                strategy: "remove_rows",
                rows_removed:
                    rowsBefore - records.length,
            });
        } else if (
            ["auto", "mean", "median", "mode"].includes(
                missingStrategy
            ) &&
            missingBeforeImputation > 0
        ) {
            for (const column of columns) {
                const values = records.map(
                    row => row[column]
                );

                const missingCount = values.filter(
                    isMissingValue
                ).length;

                if (!missingCount) {
                    continue;
                }

                const type = columnTypes[column];

                let replacement = null;

                if (
                    missingStrategy === "mean" &&
                    type === "numeric"
                ) {
                    replacement = calculateMean(values);
                } else if (
                    missingStrategy === "median" &&
                    type === "numeric"
                ) {
                    replacement = calculateMedian(values);
                } else if (
                    missingStrategy === "mode"
                ) {
                    replacement = calculateMode(values);
                } else if (
                    missingStrategy === "auto"
                ) {
                    if (type === "numeric") {
                        replacement = calculateMedian(values);
                    } else if (
                        !["empty", "id"].includes(type)
                    ) {
                        replacement = calculateMode(values);
                    }
                }

                if (
                    replacement === null ||
                    replacement === undefined
                ) {
                    processingLog.push({
                        step: "handle_missing_values",
                        column,
                        strategy: missingStrategy,
                        message: "No valid imputation value was available.",
                        missing_values_left: missingCount,
                    });

                    continue;
                }

                for (const row of records) {
                    if (isMissingValue(row[column])) {
                        row[column] = replacement;
                        changes.missing_values_handled++;
                    }
                }

                processingLog.push({
                    step: "handle_missing_values",
                    column,
                    strategy: missingStrategy,
                    replacement,
                    values_imputed: missingCount,
                });
            }
        } else {
            processingLog.push({
                step: "handle_missing_values",
                strategy: missingStrategy,
                message: missingStrategy === "none"
                    ? "Missing-value imputation disabled."
                    : "No missing values required handling.",
            });
        }

        // ---------------------------------------------------
        // STEP 8: CONVERT NUMERIC VALUES
        // ---------------------------------------------------

        for (const column of columns) {
            if (columnTypes[column] !== "numeric") {
                continue;
            }

            for (const row of records) {
                if (isMissingValue(row[column])) {
                    row[column] = "";
                    continue;
                }

                const parsedValue =
                    parseNumeric(row[column]);

                if (parsedValue !== null) {
                    if (
                        typeof row[column] !== "number" ||
                        row[column] !== parsedValue
                    ) {
                        changes.numeric_conversions++;
                    }

                    row[column] = parsedValue;
                }
            }
        }

        processingLog.push({
            step: "convert_numeric_values",
            message: "Numeric columns converted to numeric values.",
            conversions: changes.numeric_conversions,
        });

        // ---------------------------------------------------
        // STEP 9: DETECT OUTLIERS
        // ---------------------------------------------------

        if (detectOutliersOption) {
            for (const column of columns) {
                if (columnTypes[column] !== "numeric") {
                    continue;
                }

                const result = detectOutliers(
                    records.map(row => row[column])
                );

                if (result.count > 0) {
                    changes.outliers_detected[column] =
                        result.count;
                }
            }

            processingLog.push({
                step: "detect_outliers",
                message: "Outliers detected and reported; no values were silently removed.",
                outliers: {
                    ...changes.outliers_detected,
                },
            });
        } else {
            processingLog.push({
                step: "detect_outliers",
                message: "Outlier detection disabled.",
            });
        }

        // ---------------------------------------------------
        // STEP 10: FINAL TEXT NORMALIZATION
        // ---------------------------------------------------

        records = records.map(row => {
            const finalRow = {};

            for (const column of columns) {
                const value = row[column];

                finalRow[column] =
                    typeof value === "string"
                        ? cleanText(value)
                        : value;
            }

            return finalRow;
        });

        // ---------------------------------------------------
        // STEP 11: FINAL VALIDATION
        // ---------------------------------------------------

        const after = {
            rows: records.length,
            columns: columns.length,
            missing_values: countMissingValues(
                records,
                columns
            ),
            duplicate_rows: countDuplicateRows(
                records,
                columns
            ),
        };

        const validation = {
            passed:
                after.missing_values === 0 &&
                after.duplicate_rows === 0,
            missing_values_remaining:
                after.missing_values,
            duplicate_rows_remaining:
                after.duplicate_rows,
            row_count: after.rows,
            column_count: after.columns,
        };

        processingLog.push({
            step: "validation",
            message: validation.passed
                ? "Processed dataset passed validation."
                : "Processed dataset needs review.",
            ...validation,
        });

        // ---------------------------------------------------
        // STEP 12: ALLOCATE VERSION NUMBER
        // ---------------------------------------------------

        const [versionRows] = await db.query(
            `
            SELECT COALESCE(
                MAX(version_number),
                0
            ) + 1 AS next_version
            FROM dataset_versions
            WHERE dataset_id = ?
            AND user_id = ?
            `,
            [
                id,
                req.user.id,
            ]
        );

        const versionNumber = Number(
            versionRows[0].next_version
        );

        processedFilePath =
            getProcessedFilePath(
                filePath,
                versionNumber
            );

        reportFilePath =
            getReportFilePath(
                filePath,
                versionNumber
            );

        // ---------------------------------------------------
        // STEP 13: SAVE PROCESSED CSV
        // ---------------------------------------------------

        const processedCSV = recordsToCSV(
            records,
            columns
        );

        fs.writeFileSync(
            processedFilePath,
            processedCSV,
            "utf8"
        );

        // ---------------------------------------------------
        // STEP 14: BUILD REPORT
        // ---------------------------------------------------

        const schemaBefore = originalColumns.map(
            column => ({
                name: column,
                detected_type: detectColumnType(
                    column,
                    originalRecords.map(
                        row => row[column]
                    )
                ),
            })
        );

        const schemaAfter = columns.map(
            column => ({
                name: column,
                detected_type: columnTypes[column],
            })
        );

        const report = {
            dataset_id: Number(id),
            user_id: Number(req.user.id),
            original_filename:
                dataset.original_filename,
            version_number: versionNumber,
            version_type: "cleaned",
            processed_filename:
                path.basename(processedFilePath),
            created_at: new Date().toISOString(),
            before,
            after,
            changes,
            schema_before: schemaBefore,
            schema_after: schemaAfter,
            imputation: {
                strategy: missingStrategy,
                values_handled:
                    changes.missing_values_handled,
            },
            processing_log: processingLog,
            validation,
        };

        fs.writeFileSync(
            reportFilePath,
            JSON.stringify(report, null, 2),
            "utf8"
        );

        // ---------------------------------------------------
        // STEP 15: REGISTER DATASET VERSION
        // ---------------------------------------------------

        const fileStats = fs.statSync(
            processedFilePath
        );

        const [insertResult] = await db.query(
            `
            INSERT INTO dataset_versions (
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
            VALUES (?, ?, ?, 'cleaned', ?, ?, ?, ?, ?, ?, ?, ?)
            `,
            [
                id,
                req.user.id,
                versionNumber,
                path.basename(processedFilePath),
                processedFilePath,
                fileStats.size,
                after.rows,
                after.columns,
                after.missing_values,
                after.duplicate_rows,
                JSON.stringify(report),
            ]
        );

        // ---------------------------------------------------
        // STEP 16: RETURN RESULT
        // ---------------------------------------------------

        return res.status(200).json({
            success: true,
            message: "Dataset preprocessing completed successfully.",
            dataset: {
                id: dataset.id,
                name: dataset.name,
                original_filename:
                    dataset.original_filename,
            },
            result: {
                version_id: insertResult.insertId,
                version_number: versionNumber,
                version_type: "cleaned",
                processed_filename:
                    path.basename(processedFilePath),
                report_filename:
                    path.basename(reportFilePath),
                before,
                after,
                changes,
                ...displayReport(report),
            },
            processing_log: processingLog,
        });
    } catch (error) {
        console.error(
            "Preprocess dataset error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Dataset preprocessing failed.",
            error: error.message,
        });
    }
};


// =======================================================
// GET LATEST PROCESSED DATASET
// =======================================================

exports.getProcessedDataset = async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message: "Authentication required.",
            });
        }

        const { id } = req.params;

        const dataset = await getUserDataset(
            id,
            req.user.id
        );

        if (!dataset) {
            return res.status(404).json({
                success: false,
                message: "Dataset not found.",
            });
        }

        const [versions] = await db.query(
            `
            SELECT
                id,
                version_number,
                version_type,
                filename,
                storage_path,
                file_size,
                row_count,
                column_count,
                missing_values,
                duplicate_rows,
                processing_report,
                created_at
            FROM dataset_versions
            WHERE dataset_id = ?
            AND user_id = ?
            ORDER BY version_number DESC
            LIMIT 1
            `,
            [
                id,
                req.user.id,
            ]
        );

        let version = null;
        let processedFilePath = null;

        if (versions.length > 0) {
            version = versions[0];

            processedFilePath =
                version.storage_path;

            if (
                !path.isAbsolute(
                    processedFilePath
                )
            ) {
                processedFilePath =
                    path.resolve(
                        __dirname,
                        "..",
                        processedFilePath
                    );
            }
        } else {
            // Compatibility with files created by the older controller.
            const originalFilePath =
                resolveFilePath(
                    dataset.storage_path
                );

            processedFilePath =
                getLegacyProcessedFilePath(
                    originalFilePath
                );
        }

        if (
            !processedFilePath ||
            !fs.existsSync(processedFilePath)
        ) {
            return res.status(404).json({
                success: false,
                message: "No processed dataset version was found. Preprocess the dataset first.",
            });
        }

        const csvContent = fs.readFileSync(
            processedFilePath,
            "utf8"
        );

        const records = parse(
            csvContent,
            {
                columns: true,
                skip_empty_lines: true,
                bom: true,
                trim: false,
                relax_column_count: true,
            }
        );

        const columns = records.length
            ? Object.keys(records[0])
            : [];

        const missingValues = countMissingValues(
            records,
            columns
        );

        const duplicateRows = countDuplicateRows(
            records,
            columns
        );

        return res.status(200).json({
            success: true,
            dataset: {
                id: dataset.id,
                name: dataset.name,
                original_filename:
                    dataset.original_filename,
                version_id: version
                    ? version.id
                    : null,
                version_number: version
                    ? version.version_number
                    : null,
                version_type: version
                    ? version.version_type
                    : null,
                version_created_at: version
                    ? version.created_at
                    : null,
                processed_filename:
                    path.basename(
                        processedFilePath
                    ),
                row_count: records.length,
                column_count: columns.length,
                missing_values: missingValues,
                duplicate_rows: duplicateRows,
                status:
                    missingValues === 0 &&
                    duplicateRows === 0
                        ? "clean"
                        : "needs_review",
            },
            processed: {rows:records.length,columns:columns.length,missing_values:missingValues,duplicate_rows:duplicateRows},
            saved_result: version?.version_type === "cleaned" ? displayReport(version.processing_report) : null,
            columns,
            records,
        });
    } catch (error) {
        console.error(
            "Get processed dataset error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve processed dataset.",
            error: error.message,
        });
    }
};

// Map the persisted and live reports to the same UI contract.
function displayReport(report) {
    if (typeof report === "string") {
        try { report = JSON.parse(report); } catch { return null; }
    }
    if (!report?.before || !report.after || !report.changes) return null;
    const {before,after,changes} = report;
    return {
        original_rows:before.rows, processed_rows:after.rows,
        original_columns:before.columns, processed_columns:after.columns,
        rows_removed:before.rows-after.rows, columns_removed:before.columns-after.columns,
        missing_values_before:before.missing_values, missing_values_after:after.missing_values,
        duplicate_rows_after:after.duplicate_rows,
        duplicates_removed:changes.duplicates_removed,
        missing_values_handled:changes.missing_values_handled,
        outliers_detected:Object.values(changes.outliers_detected || {}).reduce((a,b)=>a+Number(b),0),
        processed_file:report.processed_filename,
        version_number:report.version_number,
        validation:{...report.validation,missing_values:after.missing_values,duplicate_rows:after.duplicate_rows}
    };
}
