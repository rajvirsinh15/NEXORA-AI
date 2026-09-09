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

function getProcessedFilePath(filePath) {
    const directory = path.dirname(filePath);
    const extension = path.extname(filePath);
    const baseName = path.basename(
        filePath,
        extension
    );

    return path.join(
        directory,
        `${baseName}-processed${extension}`
    );
}


// =======================================================
// REPORT FILE PATH
// =======================================================

function getReportFilePath(filePath) {
    const directory = path.dirname(filePath);
    const extension = path.extname(filePath);
    const baseName = path.basename(
        filePath,
        extension
    );

    return path.join(
        directory,
        `${baseName}-preprocessing-report.json`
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
        const key = columns
            .map(column =>
                String(
                    row[column] ?? ""
                )
            )
            .join("||");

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

    const stringValue =
        String(value);

    if (
        stringValue.includes(",") ||
        stringValue.includes('"') ||
        stringValue.includes("\n")
    ) {
        return `"${stringValue.replace(
            /"/g,
            '""'
        )}"`;
    }

    return stringValue;
}


function recordsToCSV(
    records,
    columns
) {
    const header =
        columns
            .map(escapeCSV)
            .join(",");

    const rows =
        records.map(row =>
            columns
                .map(column =>
                    escapeCSV(
                        row[column]
                    )
                )
                .join(",")
        );

    return [
        header,
        ...rows
    ].join("\n");
}


// =======================================================
// GET PREPROCESSING INFORMATION
// =======================================================

exports.getPreprocessingInfo =
    async (req, res) => {
        try {
            if (!req.user) {
                return res.status(401).json({
                    success: false,
                    message:
                        "Authentication required.",
                });
            }

            const { id } =
                req.params;

            const dataset =
                await getUserDataset(
                    id,
                    req.user.id
                );

            if (!dataset) {
                return res.status(404).json({
                    success: false,
                    message:
                        "Dataset not found.",
                });
            }

            const filePath =
                resolveFilePath(
                    dataset.storage_path
                );

            if (!fs.existsSync(filePath)) {
                return res.status(404).json({
                    success: false,
                    message:
                        "Dataset file does not exist.",
                });
            }

            const extension =
                path.extname(
                    filePath
                ).toLowerCase();

            if (extension !== ".csv") {
                return res.status(400).json({
                    success: false,
                    message:
                        "Preprocessing currently supports CSV files.",
                });
            }

            const content =
                fs.readFileSync(
                    filePath,
                    "utf8"
                );

            const records =
                parse(content, {
                    columns: true,
                    skip_empty_lines: true,
                    bom: true,
                    trim: false,
                    relax_column_count: true,
                });

            if (!records.length) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Dataset contains no rows.",
                });
            }

            const columns =
                Object.keys(
                    records[0]
                );

            const columnInfo =
                columns.map(
                    column => {
                        const values =
                            records.map(
                                row =>
                                    row[column]
                            );

                        const detectedType =
                            detectColumnType(
                                column,
                                values
                            );

                        const outliers =
                            detectedType ===
                            "numeric"
                                ? detectOutliers(
                                      values
                                  )
                                : {
                                      count: 0,
                                  };

                        return {
                            name: column,

                            detected_type:
                                detectedType,

                            missing_values:
                                values.filter(
                                    value =>
                                        isMissingValue(
                                            value
                                        )
                                ).length,

                            unique_values:
                                new Set(
                                    values.map(
                                        value =>
                                            String(
                                                value
                                            )
                                    )
                                ).size,

                            outliers_detected:
                                outliers.count,
                        };
                    }
                );

            const missingValues =
                countMissingValues(
                    records,
                    columns
                );

            const duplicateRows =
                countDuplicateRows(
                    records,
                    columns
                );

            return res.json({
                success: true,

                dataset: {
                    id: dataset.id,
                    name: dataset.name,
                    original_filename:
                        dataset.original_filename,
                    rows:
                        records.length,
                    columns:
                        columns.length,
                },

                preprocessing: {
                    missing_values:
                        missingValues,

                    duplicate_rows:
                        duplicateRows,

                    column_info:
                        columnInfo,
                },
            });
        } catch (error) {
            console.error(
                "GET PREPROCESSING INFO ERROR:",
                error
            );

            return res.status(500).json({
                success: false,
                message:
                    "Failed to load preprocessing information.",
                error:
                    error.message,
            });
        }
    };


// =======================================================
// PREPROCESS DATASET
// =======================================================

exports.preprocessDataset =
    async (req, res) => {
        try {
            if (!req.user) {
                return res.status(401).json({
                    success: false,
                    message:
                        "Authentication required.",
                });
            }

            const { id } =
                req.params;

            const body =
                req.body || {};

            const missingStrategy =
                body.missingStrategy ||
                "auto";

            const removeDuplicates =
                body.removeDuplicates !==
                false;

            const normalizeText =
                body.normalizeText !==
                false;

            const detectOutliersOption =
                body.detectOutliers !==
                false;

            const emptyColumnAction =
                body.emptyColumnAction ||
                "remove";

            const allowedStrategies = [
                "auto",
                "none",
                "remove_rows",
                "mean",
                "median",
                "mode",
            ];

            if (
                !allowedStrategies.includes(
                    missingStrategy
                )
            ) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Invalid missing value strategy.",
                });
            }

            if (
                ![
                    "remove",
                    "keep",
                ].includes(
                    emptyColumnAction
                )
            ) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Invalid empty column action.",
                });
            }

            const dataset =
                await getUserDataset(
                    id,
                    req.user.id
                );

            if (!dataset) {
                return res.status(404).json({
                    success: false,
                    message:
                        "Dataset not found.",
                });
            }

            const filePath =
                resolveFilePath(
                    dataset.storage_path
                );

            if (!fs.existsSync(filePath)) {
                return res.status(404).json({
                    success: false,
                    message:
                        "Dataset file does not exist.",
                });
            }

            const extension =
                path.extname(
                    filePath
                ).toLowerCase();

            if (extension !== ".csv") {
                return res.status(400).json({
                    success: false,
                    message:
                        "Preprocessing currently supports CSV files.",
                });
            }

            // ---------------------------------------------------
            // READ ORIGINAL DATASET
            // ---------------------------------------------------

            const content =
                fs.readFileSync(
                    filePath,
                    "utf8"
                );

            let records =
                parse(content, {
                    columns: true,
                    skip_empty_lines: true,
                    bom: true,
                    trim: false,
                    relax_column_count: true,
                });

            if (!records.length) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Dataset contains no rows.",
                });
            }

            // ---------------------------------------------------
            // ORIGINAL INFORMATION
            // ---------------------------------------------------

            const originalRows =
                records.length;

            let columns =
                Object.keys(
                    records[0]
                );

            const originalColumns =
                [...columns];

            const originalMissing =
                countMissingValues(
                    records,
                    columns
                );

            const originalDuplicates =
                countDuplicateRows(
                    records,
                    columns
                );

            const processingLog = [];

            // ---------------------------------------------------
            // STEP 1
            // NORMALIZE COLUMN NAMES
            // ---------------------------------------------------

            const normalizedColumnMap =
                {};

            columns =
                columns.map(
                    originalName => {
                        let normalized =
                            normalizeColumnName(
                                originalName
                            );

                        let base =
                            normalized;

                        let counter = 2;

                        while (
                            Object.values(
                                normalizedColumnMap
                            ).includes(
                                normalized
                            )
                        ) {
                            normalized =
                                `${base}_${counter}`;
                            counter++;
                        }

                        normalizedColumnMap[
                            originalName
                        ] = normalized;

                        return normalized;
                    }
                );

            records =
                records.map(row => {
                    const newRow = {};

                    originalColumns.forEach(
                        originalName => {
                            const normalized =
                                normalizedColumnMap[
                                    originalName
                                ];

                            newRow[
                                normalized
                            ] =
                                row[
                                    originalName
                                ];
                        }
                    );

                    return newRow;
                });

            processingLog.push({
                step:
                    "column_normalization",

                description:
                    "Column names were normalized for consistent downstream processing.",

                columns:
                    columns.length,
            });

            // ---------------------------------------------------
            // STEP 2
            // BASIC TEXT CLEANING
            // ---------------------------------------------------

            if (normalizeText) {
                records =
                    records.map(row => {
                        const updated =
                            {};

                        columns.forEach(
                            column => {
                                const value =
                                    row[column];

                                if (
                                    isMissingValue(
                                        value
                                    )
                                ) {
                                    updated[
                                        column
                                    ] = "";

                                    return;
                                }

                                updated[
                                    column
                                ] =
                                    cleanText(
                                        value
                                    );
                            }
                        );

                        return updated;
                    });

                processingLog.push({
                    step:
                        "text_cleaning",

                    description:
                        "Text values were trimmed and whitespace was normalized.",
                });
            }

            // ---------------------------------------------------
            // STEP 3
            // DETECT TYPES
            // ---------------------------------------------------

            let schema =
                columns.map(
                    column => {
                        const values =
                            records.map(
                                row =>
                                    row[column]
                            );

                        return {
                            name:
                                column,

                            detected_type:
                                detectColumnType(
                                    column,
                                    values
                                ),

                            missing_values:
                                values.filter(
                                    value =>
                                        isMissingValue(
                                            value
                                        )
                                ).length,

                            unique_values:
                                new Set(
                                    values.map(
                                        value =>
                                            String(
                                                value
                                            )
                                    )
                                ).size,
                        };
                    }
                );

            processingLog.push({
                step:
                    "type_detection",

                description:
                    "Column data types were detected automatically.",

                numeric_columns:
                    schema.filter(
                        item =>
                            item.detected_type ===
                            "numeric"
                    ).length,

                categorical_columns:
                    schema.filter(
                        item =>
                            item.detected_type ===
                            "categorical"
                    ).length,

                text_columns:
                    schema.filter(
                        item =>
                            item.detected_type ===
                            "text"
                    ).length,

                date_columns:
                    schema.filter(
                        item =>
                            item.detected_type ===
                            "date"
                    ).length,
            });

            // ---------------------------------------------------
            // STEP 4
            // EMPTY COLUMNS
            // ---------------------------------------------------

            const emptyColumns =
                columns.filter(
                    column =>
                        records.every(
                            row =>
                                isMissingValue(
                                    row[column]
                                )
                        )
                );

            if (
                emptyColumnAction ===
                    "remove" &&
                emptyColumns.length
            ) {
                columns =
                    columns.filter(
                        column =>
                            !emptyColumns.includes(
                                column
                            )
                    );

                records =
                    records.map(row => {
                        const updated =
                            {};

                        columns.forEach(
                            column => {
                                updated[
                                    column
                                ] =
                                    row[
                                        column
                                    ];
                            }
                        );

                        return updated;
                    });

                processingLog.push({
                    step:
                        "empty_column_removal",

                    description:
                        "Completely empty columns were removed.",

                    columns_removed:
                        emptyColumns,
                });
            } else {
                processingLog.push({
                    step:
                        "empty_column_check",

                    description:
                        "Completely empty columns were checked.",

                    columns_found:
                        emptyColumns,
                });
            }

            // ---------------------------------------------------
            // STEP 5
            // DUPLICATES
            // ---------------------------------------------------

            let duplicatesRemoved = 0;

            if (removeDuplicates) {
                const seen =
                    new Set();

                const uniqueRecords =
                    [];

                for (const row of records) {
                    const key =
                        columns
                            .map(
                                column =>
                                    String(
                                        row[
                                            column
                                        ] ??
                                            ""
                                    )
                            )
                            .join(
                                "||"
                            );

                    if (
                        seen.has(key)
                    ) {
                        duplicatesRemoved++;
                    } else {
                        seen.add(key);

                        uniqueRecords.push(
                            row
                        );
                    }
                }

                records =
                    uniqueRecords;

                processingLog.push({
                    step:
                        "duplicate_removal",

                    description:
                        "Duplicate rows were removed from the processed dataset.",

                    duplicates_removed:
                        duplicatesRemoved,
                });
            } else {
                processingLog.push({
                    step:
                        "duplicate_removal",

                    description:
                        "Duplicate removal was disabled.",

                    duplicates_removed:
                        0,
                });
            }

            // ---------------------------------------------------
            // STEP 6
            // RE-DETECT TYPES
            // ---------------------------------------------------

            schema =
                columns.map(
                    column => {
                        const values =
                            records.map(
                                row =>
                                    row[column]
                            );

                        return {
                            name:
                                column,

                            detected_type:
                                detectColumnType(
                                    column,
                                    values
                                ),

                            missing_values:
                                values.filter(
                                    value =>
                                        isMissingValue(
                                            value
                                        )
                                ).length,

                            unique_values:
                                new Set(
                                    values.map(
                                        value =>
                                            String(
                                                value
                                            )
                                    )
                                ).size,
                        };
                    }
                );

            // ---------------------------------------------------
            // STEP 7
            // MISSING VALUE IMPUTATION
            // ---------------------------------------------------

            let missingValuesHandled =
                0;

            const imputationReport = [];

            if (
                missingStrategy !==
                "none"
            ) {
                for (
                    const columnInfo
                    of schema
                ) {
                    const column =
                        columnInfo.name;

                    const type =
                        columnInfo.detected_type;

                    const values =
                        records.map(
                            row =>
                                row[column]
                        );

                    const missingCount =
                        values.filter(
                            value =>
                                isMissingValue(
                                    value
                                )
                        ).length;

                    if (
                        missingCount ===
                        0
                    ) {
                        continue;
                    }

                    let strategy =
                        missingStrategy;

                    // AUTO
                    if (
                        strategy ===
                        "auto"
                    ) {
                        if (
                            type ===
                            "numeric"
                        ) {
                            strategy =
                                "median";
                        } else {
                            strategy =
                                "mode";
                        }
                    }

                    // REMOVE ROWS
                    if (
                        strategy ===
                        "remove_rows"
                    ) {
                        const before =
                            records.length;

                        records =
                            records.filter(
                                row =>
                                    !isMissingValue(
                                        row[
                                            column
                                        ]
                                    )
                            );

                        const removed =
                            before -
                            records.length;

                        missingValuesHandled +=
                            missingCount;

                        imputationReport.push({
                            column,
                            strategy:
                                "remove_rows",
                            values_handled:
                                missingCount,
                            rows_removed:
                                removed,
                        });

                        continue;
                    }

                    let replacement =
                        null;

                    if (
                        strategy ===
                        "median"
                    ) {
                        replacement =
                            calculateMedian(
                                values
                            );
                    }

                    if (
                        strategy ===
                        "mean"
                    ) {
                        replacement =
                            calculateMean(
                                values
                            );
                    }

                    if (
                        strategy ===
                        "mode"
                    ) {
                        replacement =
                            calculateMode(
                                values
                            );
                    }

                    if (
                        replacement !==
                            null &&
                        replacement !==
                            undefined
                    ) {
                        records =
                            records.map(
                                row => {
                                    if (
                                        isMissingValue(
                                            row[
                                                column
                                            ]
                                        )
                                    ) {
                                        missingValuesHandled++;

                                        return {
                                            ...row,

                                            [column]:
                                                replacement,
                                        };
                                    }

                                    return row;
                                }
                            );

                        imputationReport.push({
                            column,

                            strategy,

                            replacement,

                            values_handled:
                                missingCount,
                        });
                    }
                }

                processingLog.push({
                    step:
                        "missing_value_imputation",

                    description:
                        "Missing values were handled using the selected strategy.",

                    strategy:
                        missingStrategy,

                    values_handled:
                        missingValuesHandled,
                });
            } else {
                processingLog.push({
                    step:
                        "missing_value_imputation",

                    description:
                        "Missing value handling was disabled.",

                    strategy:
                        "none",
                });
            }

            // ---------------------------------------------------
            // STEP 8
            // NUMERIC NORMALIZATION
            // ---------------------------------------------------

            let numericConversions =
                0;

            for (
                const columnInfo
                of schema
            ) {
                if (
                    columnInfo.detected_type !==
                    "numeric"
                ) {
                    continue;
                }

                const column =
                    columnInfo.name;

                records =
                    records.map(row => {
                        const value =
                            row[column];

                        if (
                            isMissingValue(
                                value
                            )
                        ) {
                            return row;
                        }

                        const numeric =
                            parseNumeric(
                                value
                            );

                        if (
                            numeric !==
                                null &&
                            String(
                                value
                            ) !==
                                String(
                                    numeric
                                )
                        ) {
                            numericConversions++;
                        }

                        if (
                            numeric !==
                            null
                        ) {
                            return {
                                ...row,

                                [column]:
                                    numeric,
                            };
                        }

                        return row;
                    });
            }

            processingLog.push({
                step:
                    "numeric_normalization",

                description:
                    "Recognized numeric values were normalized to numeric values.",

                conversions:
                    numericConversions,
            });

            // ---------------------------------------------------
            // STEP 9
            // OUTLIER DETECTION
            // ---------------------------------------------------

            const outlierReport = [];

            if (
                detectOutliersOption
            ) {
                for (
                    const columnInfo
                    of schema
                ) {
                    if (
                        columnInfo.detected_type !==
                        "numeric"
                    ) {
                        continue;
                    }

                    const column =
                        columnInfo.name;

                    const values =
                        records.map(
                            row =>
                                row[column]
                        );

                    const outliers =
                        detectOutliers(
                            values
                        );

                    if (
                        outliers.count >
                        0
                    ) {
                        outlierReport.push({
                            column,

                            count:
                                outliers.count,

                            lower_bound:
                                outliers.lowerBound,

                            upper_bound:
                                outliers.upperBound,

                            q1:
                                outliers.q1,

                            q3:
                                outliers.q3,

                            iqr:
                                outliers.iqr,
                        });
                    }
                }

                processingLog.push({
                    step:
                        "outlier_detection",

                    description:
                        "Numeric outliers were detected using the IQR method. Outliers were reported and not silently deleted.",

                    columns:
                        outlierReport,
                });
            } else {
                processingLog.push({
                    step:
                        "outlier_detection",

                    description:
                        "Outlier detection was disabled.",
                });
            }

            // ---------------------------------------------------
            // STEP 10
            // FINAL CLEANUP
            // ---------------------------------------------------

            records =
                records.map(row => {
                    const updated =
                        {};

                    columns.forEach(
                        column => {
                            let value =
                                row[column];

                            if (
                                typeof value ===
                                "string"
                            ) {
                                value =
                                    value.trim();
                            }

                            updated[
                                column
                            ] = value;
                        }
                    );

                    return updated;
                });

            // ---------------------------------------------------
            // STEP 11
            // FINAL VALIDATION
            // ---------------------------------------------------

            const finalMissingValues =
                countMissingValues(
                    records,
                    columns
                );

            const finalDuplicateRows =
                countDuplicateRows(
                    records,
                    columns
                );

            const unresolvedMissing =
                [];

            for (
                const column
                of columns
            ) {
                const count =
                    records.filter(
                        row =>
                            isMissingValue(
                                row[
                                    column
                                ]
                            )
                    ).length;

                if (
                    count > 0
                ) {
                    unresolvedMissing.push({
                        column,

                        missing_values:
                            count,
                    });
                }
            }

            // ---------------------------------------------------
            // FINAL SCHEMA
            // ---------------------------------------------------

            const finalSchema =
                columns.map(
                    column => {
                        const values =
                            records.map(
                                row =>
                                    row[column]
                            );

                        const type =
                            detectColumnType(
                                column,
                                values
                            );

                        const outliers =
                            type ===
                            "numeric"
                                ? detectOutliers(
                                      values
                                  )
                                : {
                                      count: 0,
                                  };

                        return {
                            name:
                                column,

                            detected_type:
                                type,

                            missing_values:
                                values.filter(
                                    value =>
                                        isMissingValue(
                                            value
                                        )
                                ).length,

                            unique_values:
                                new Set(
                                    values.map(
                                        value =>
                                            String(
                                                value
                                            )
                                    )
                                ).size,

                            outliers_detected:
                                outliers.count,
                        };
                    }
                );

            // ---------------------------------------------------
            // SAVE PROCESSED FILE
            // ---------------------------------------------------

            const processedFilePath =
                getProcessedFilePath(
                    filePath
                );

            const output =
                recordsToCSV(
                    records,
                    columns
                );

            fs.writeFileSync(
                processedFilePath,
                output,
                "utf8"
            );

            // ---------------------------------------------------
            // CREATE REPORT
            // ---------------------------------------------------

            const report = {
                dataset_id:
                    Number(id),

                original_filename:
                    dataset.original_filename,

                processed_filename:
                    path.basename(
                        processedFilePath
                    ),

                created_at:
                    new Date().toISOString(),

                before: {
                    rows:
                        originalRows,

                    columns:
                        originalColumns.length,

                    missing_values:
                        originalMissing,

                    duplicate_rows:
                        originalDuplicates,
                },

                after: {
                    rows:
                        records.length,

                    columns:
                        columns.length,

                    missing_values:
                        finalMissingValues,

                    duplicate_rows:
                        finalDuplicateRows,
                },

                changes: {
                    rows_removed:
                        originalRows -
                        records.length,

                    columns_removed:
                        originalColumns.length -
                        columns.length,

                    duplicates_removed:
                        duplicatesRemoved,

                    missing_values_handled:
                        missingValuesHandled,

                    numeric_conversions:
                        numericConversions,

                    empty_columns_removed:
                        emptyColumns.length,

                    outliers_detected:
                        outlierReport,
                },

                schema_before:
                    schema,

                schema_after:
                    finalSchema,

                imputation:
                    imputationReport,

                processing_log:
                    processingLog,

                validation: {
                    passed:
                        finalMissingValues ===
                            0 &&
                        finalDuplicateRows ===
                            0,

                    missing_values:
                        finalMissingValues,

                    duplicate_rows:
                        finalDuplicateRows,

                    unresolved_missing:
                        unresolvedMissing,
                },
            };

            const reportFilePath =
                getReportFilePath(
                    filePath
                );

            fs.writeFileSync(
                reportFilePath,
                JSON.stringify(
                    report,
                    null,
                    2
                ),
                "utf8"
            );

            // ---------------------------------------------------
            // UPDATE DATABASE
            // ---------------------------------------------------

            /*
             * IMPORTANT:
             *
             * Do NOT update datasets.status here.
             *
             * The MySQL status column in the current database
             * does not accept "preprocessing_completed".
             *
             * Only update row_count, column_count and updated_at.
             */

            await db.query(
                `
                UPDATE datasets
                SET
                    row_count = ?,
                    column_count = ?,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
                AND user_id = ?
                `,
                [
                    records.length,
                    columns.length,
                    id,
                    req.user.id,
                ]
            );

            // ---------------------------------------------------
            // FINAL RESPONSE
            // ---------------------------------------------------

            return res.json({
                success: true,

                message:
                    "Dataset preprocessing completed successfully.",

                result: {
                    dataset_id:
                        Number(id),

                    original_rows:
                        originalRows,

                    processed_rows:
                        records.length,

                    original_columns:
                        originalColumns.length,

                    processed_columns:
                        columns.length,

                    rows_removed:
                        originalRows -
                        records.length,

                    columns_removed:
                        originalColumns.length -
                        columns.length,

                    duplicates_removed:
                        duplicatesRemoved,

                    missing_values_before:
                        originalMissing,

                    missing_values_handled:
                        missingValuesHandled,

                    missing_values_after:
                        finalMissingValues,

                    duplicate_rows_after:
                        finalDuplicateRows,

                    outliers_detected:
                        outlierReport.reduce(
                            (
                                total,
                                item
                            ) =>
                                total +
                                item.count,
                            0
                        ),

                    schema:
                        finalSchema,

                    processed_file:
                        processedFilePath,

                    report_file:
                        reportFilePath,

                    validation:
                        report.validation,

                    processing_log:
                        report.processing_log,

                    changes:
                        report.changes,

                    before:
                        report.before,

                    after:
                        report.after,

                    status:
                        "preprocessing_completed",

                    next_step:
                        "analytics",
                },
            });

        } catch (error) {
            console.error(
                "========================================"
            );

            console.error(
                "❌ NEXORA PREPROCESSING ERROR"
            );

            console.error(
                "Message:",
                error?.message
            );

            console.error(
                "Code:",
                error?.code
            );

            console.error(
                "SQL Message:",
                error?.sqlMessage
            );

            console.error(
                "SQL State:",
                error?.sqlState
            );

            console.error(
                "Stack:",
                error?.stack
            );

            console.error(
                "========================================"
            );

            return res.status(500).json({
                success: false,

                message:
                    "Dataset preprocessing failed.",

                error:
                    error?.message ||
                    "Unknown preprocessing error.",

                code:
                    error?.code ||
                    null,
            });
        }
    };


// =======================================================
// GET PROCESSED DATASET
// =======================================================

exports.getProcessedDataset =
    async (req, res) => {
        try {
            if (!req.user) {
                return res.status(401).json({
                    success: false,
                    message:
                        "Authentication required.",
                });
            }

            const { id } =
                req.params;

            const dataset =
                await getUserDataset(
                    id,
                    req.user.id
                );

            if (!dataset) {
                return res.status(404).json({
                    success: false,
                    message:
                        "Dataset not found.",
                });
            }

            const originalFilePath =
                resolveFilePath(
                    dataset.storage_path
                );

            const processedFilePath =
                getProcessedFilePath(
                    originalFilePath
                );

            if (
                !fs.existsSync(
                    processedFilePath
                )
            ) {
                return res.status(404).json({
                    success: false,
                    message:
                        "Processed dataset not found. Please run preprocessing first.",
                });
            }

            const extension =
                path.extname(
                    processedFilePath
                ).toLowerCase();

            if (
                extension !==
                ".csv"
            ) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Processed preview currently supports CSV files.",
                });
            }

            const content =
                fs.readFileSync(
                    processedFilePath,
                    "utf8"
                );

            const records =
                parse(content, {
                    columns: true,
                    skip_empty_lines: true,
                    bom: true,
                    trim: false,
                    relax_column_count: true,
                });

            const columns =
                records.length
                    ? Object.keys(
                          records[0]
                      )
                    : [];

            const missingValues =
                countMissingValues(
                    records,
                    columns
                );

            const duplicateRows =
                countDuplicateRows(
                    records,
                    columns
                );

            const columnInfo =
                columns.map(
                    column => {
                        const values =
                            records.map(
                                row =>
                                    row[column]
                            );

                        const type =
                            detectColumnType(
                                column,
                                values
                            );

                        const outliers =
                            type ===
                            "numeric"
                                ? detectOutliers(
                                      values
                                  )
                                : {
                                      count: 0,
                                  };

                        return {
                            name:
                                column,

                            detected_type:
                                type,

                            missing_values:
                                values.filter(
                                    value =>
                                        isMissingValue(
                                            value
                                        )
                                ).length,

                            unique_values:
                                new Set(
                                    values.map(
                                        value =>
                                            String(
                                                value
                                            )
                                    )
                                ).size,

                            outliers_detected:
                                outliers.count,
                        };
                    }
                );

            return res.json({
                success: true,

                dataset: {
                    id:
                        dataset.id,

                    name:
                        dataset.name,

                    original_filename:
                        dataset.original_filename,

                    processed_filename:
                        path.basename(
                            processedFilePath
                        ),
                },

                processed: {
                    rows:
                        records.length,

                    columns:
                        columns.length,

                    missing_values:
                        missingValues,

                    duplicate_rows:
                        duplicateRows,

                    status:
                        missingValues ===
                            0 &&
                        duplicateRows ===
                            0
                            ? "clean"
                            : "needs_review",
                },

                columns,

                column_info:
                    columnInfo,

                data:
                    records,
            });
        } catch (error) {
            console.error(
                "GET PROCESSED DATASET ERROR:",
                error
            );

            return res.status(500).json({
                success: false,

                message:
                    "Failed to load processed dataset.",

                error:
                    error.message,
            });
        }
    };