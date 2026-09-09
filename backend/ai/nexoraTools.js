const db = require("../config/db");
const fs = require("fs");
const path = require("path");
const { parse } = require("csv-parse/sync");

// =====================================================
// NEXORA AI TOOLS
// Tools used by Gemini to understand real datasets.
// =====================================================


// =====================================================
// GET DATASET
// =====================================================

async function getDataset(datasetId, userId) {
    const [rows] = await db.query(
        `
        SELECT
            id,
            user_id,
            name,
            original_filename,
            file_type,
            mime_type,
            file_size,
            row_count,
            column_count,
            status,
            processing_stage,
            storage_path,
            created_at,
            updated_at
        FROM datasets
        WHERE id = ?
        AND user_id = ?
        LIMIT 1
        `,
        [datasetId, userId]
    );

    if (!rows.length) {
        throw new Error("Dataset not found.");
    }

    return rows[0];
}


// =====================================================
// RESOLVE FILE
// =====================================================

function resolveFilePath(storagePath) {
    if (!storagePath) {
        throw new Error("Dataset storage path not found.");
    }

    let filePath = storagePath;

    if (!path.isAbsolute(filePath)) {
        filePath = path.resolve(
            __dirname,
            "..",
            filePath
        );
    }

    if (!fs.existsSync(filePath)) {
        throw new Error("Dataset file does not exist.");
    }

    return filePath;
}


// =====================================================
// PROCESSED FILE
// =====================================================

function getProcessedFilePath(originalFilePath) {
    const extension =
        path.extname(originalFilePath);

    const baseName =
        path.basename(
            originalFilePath,
            extension
        );

    return path.join(
        path.dirname(originalFilePath),
        `${baseName}-processed${extension}`
    );
}


// =====================================================
// READ CSV
// =====================================================

function readCSV(filePath) {
    const extension =
        path.extname(filePath).toLowerCase();

    if (extension !== ".csv") {
        throw new Error(
            "Nexora AI currently supports CSV datasets."
        );
    }

    const content =
        fs.readFileSync(
            filePath,
            "utf8"
        );

    return parse(content, {
        columns: true,
        skip_empty_lines: true,
        bom: true,
        trim: true,
        relax_column_count: true
    });
}


// =====================================================
// MISSING VALUE
// =====================================================

function isMissing(value) {
    if (
        value === null ||
        value === undefined
    ) {
        return true;
    }

    const text =
        String(value)
            .trim()
            .toLowerCase();

    return [
        "",
        "null",
        "nan",
        "na",
        "n/a",
        "none",
        "undefined",
        "-",
        "--",
        "?"
    ].includes(text);
}


// =====================================================
// NUMBER
// =====================================================

function toNumber(value) {
    if (isMissing(value)) {
        return null;
    }

    const number =
        Number(
            String(value)
                .replace(/[$€£₹]/g, "")
                .replace(/,/g, "")
                .trim()
        );

    return Number.isFinite(number)
        ? number
        : null;
}


// =====================================================
// NUMERIC STATISTICS
// =====================================================

function mean(values) {
    if (!values.length) {
        return null;
    }

    return (
        values.reduce(
            (sum, value) => sum + value,
            0
        ) / values.length
    );
}


function median(values) {
    if (!values.length) {
        return null;
    }

    const sorted =
        [...values].sort(
            (a, b) => a - b
        );

    const middle =
        Math.floor(
            sorted.length / 2
        );

    if (sorted.length % 2 === 0) {
        return (
            sorted[middle - 1] +
            sorted[middle]
        ) / 2;
    }

    return sorted[middle];
}


function min(values) {
    return values.length
        ? Math.min(...values)
        : null;
}


function max(values) {
    return values.length
        ? Math.max(...values)
        : null;
}


// =====================================================
// COLUMN TYPE
// =====================================================

function detectColumnType(
    column,
    values
) {
    const validValues =
        values.filter(
            value => !isMissing(value)
        );

    if (!validValues.length) {
        return "empty";
    }

    const numericValues =
        validValues.filter(
            value => toNumber(value) !== null
        );

    const numericRatio =
        numericValues.length /
        validValues.length;

    const columnName =
        String(column).toLowerCase();

    if (
        columnName === "id" ||
        columnName.endsWith("_id") ||
        columnName.includes("uuid") ||
        columnName.includes("code")
    ) {
        return "identifier";
    }

    if (numericRatio >= 0.8) {
        return "numeric";
    }

    const unique =
        new Set(
            validValues.map(
                value =>
                    String(value).trim()
            )
        ).size;

    if (
        unique <= 30 ||
        unique / validValues.length <= 0.2
    ) {
        return "categorical";
    }

    return "text";
}


// =====================================================
// COLUMN PROFILE
// =====================================================

function buildColumnProfile(
    records,
    column
) {
    const values =
        records.map(
            row => row[column]
        );

    const validValues =
        values.filter(
            value => !isMissing(value)
        );

    const missingValues =
        values.length -
        validValues.length;

    const type =
        detectColumnType(
            column,
            values
        );

    const uniqueValues =
        new Set(
            validValues.map(
                value =>
                    String(value).trim()
            )
        ).size;

    const result = {
        name: column,
        type,

        total_values:
            values.length,

        valid_values:
            validValues.length,

        missing_values:
            missingValues,

        missing_percentage:
            values.length
                ? Number(
                    (
                        missingValues /
                        values.length *
                        100
                    ).toFixed(2)
                )
                : 0,

        unique_values:
            uniqueValues
    };

    if (type === "numeric") {
        const numbers =
            validValues
                .map(toNumber)
                .filter(
                    value =>
                        value !== null
                );

        result.statistics = {
            mean: mean(numbers),
            median: median(numbers),
            minimum: min(numbers),
            maximum: max(numbers)
        };
    }

    if (type === "categorical") {
        const frequency = {};

        validValues.forEach(
            value => {
                const key =
                    String(value).trim();

                frequency[key] =
                    (frequency[key] || 0) + 1;
            }
        );

        result.top_values =
            Object.entries(frequency)
                .sort(
                    (a, b) =>
                        b[1] - a[1]
                )
                .slice(0, 10)
                .map(
                    ([value, count]) => ({
                        value,
                        count
                    })
                );
    }

    if (
        type === "text" ||
        type === "identifier"
    ) {
        result.sample_values =
            validValues
                .slice(0, 5)
                .map(String);
    }

    return result;
}


// =====================================================
// DUPLICATE ROWS
// =====================================================

function countDuplicateRows(
    records,
    columns
) {
    const seen = new Set();

    let duplicates = 0;

    records.forEach(row => {
        const key =
            JSON.stringify(
                columns.map(
                    column =>
                        row[column]
                )
            );

        if (seen.has(key)) {
            duplicates++;
        } else {
            seen.add(key);
        }
    });

    return duplicates;
}


// =====================================================
// DATASET OVERVIEW TOOL
// =====================================================

async function getDatasetOverview(
    datasetId,
    userId
) {
    const dataset =
        await getDataset(
            datasetId,
            userId
        );

    const originalPath =
        resolveFilePath(
            dataset.storage_path
        );

    const processedPath =
        getProcessedFilePath(
            originalPath
        );

    const filePath =
        fs.existsSync(processedPath)
            ? processedPath
            : originalPath;

    const records =
        readCSV(filePath);

    if (!records.length) {
        throw new Error(
            "Dataset contains no records."
        );
    }

    const columns =
        Object.keys(records[0]);

    const profiles =
        columns.map(
            column =>
                buildColumnProfile(
                    records,
                    column
                )
        );

    const numericColumns =
        profiles
            .filter(
                column =>
                    column.type === "numeric"
            )
            .map(
                column => column.name
            );

    const categoricalColumns =
        profiles
            .filter(
                column =>
                    column.type === "categorical"
            )
            .map(
                column => column.name
            );

    const textColumns =
        profiles
            .filter(
                column =>
                    column.type === "text"
            )
            .map(
                column => column.name
            );

    const identifierColumns =
        profiles
            .filter(
                column =>
                    column.type === "identifier"
            )
            .map(
                column => column.name
            );

    const totalCells =
        records.length *
        columns.length;

    const missingValues =
        profiles.reduce(
            (total, column) =>
                total +
                column.missing_values,
            0
        );

    const duplicateRows =
        countDuplicateRows(
            records,
            columns
        );

    const missingPercentage =
        totalCells
            ? Number(
                (
                    missingValues /
                    totalCells *
                    100
                ).toFixed(2)
            )
            : 0;

    let qualityScore = 100;

    qualityScore -=
        Math.min(
            missingPercentage,
            30
        );

    if (duplicateRows > 0) {
        qualityScore -=
            Math.min(
                (
                    duplicateRows /
                    records.length *
                    100
                ),
                20
            );
    }

    qualityScore =
        Math.max(
            0,
            Number(
                qualityScore.toFixed(2)
            )
        );

    return {
        dataset: {
            id: dataset.id,
            name: dataset.name,
            original_filename:
                dataset.original_filename,
            file_type:
                dataset.file_type,
            file_size:
                dataset.file_size,
            status:
                dataset.status,
            processing_stage:
                dataset.processing_stage,
            created_at:
                dataset.created_at
        },

        overview: {
            rows: records.length,
            columns: columns.length,

            numeric_columns:
                numericColumns.length,

            categorical_columns:
                categoricalColumns.length,

            text_columns:
                textColumns.length,

            identifier_columns:
                identifierColumns.length,

            quality_score:
                qualityScore
        },

        data_quality: {
            missing_values:
                missingValues,

            missing_percentage:
                missingPercentage,

            duplicate_rows:
                duplicateRows,

            status:
                missingValues === 0 &&
                duplicateRows === 0
                    ? "clean"
                    : "needs_review"
        },

        column_types: {
            numeric:
                numericColumns,

            categorical:
                categoricalColumns,

            text:
                textColumns,

            identifiers:
                identifierColumns
        },

        columns: profiles
    };
}


// =====================================================
// DATA SAMPLE TOOL
// =====================================================

async function getDatasetSample(
    datasetId,
    userId,
    limit = 10
) {
    const dataset =
        await getDataset(
            datasetId,
            userId
        );

    const originalPath =
        resolveFilePath(
            dataset.storage_path
        );

    const processedPath =
        getProcessedFilePath(
            originalPath
        );

    const filePath =
        fs.existsSync(processedPath)
            ? processedPath
            : originalPath;

    const records =
        readCSV(filePath);

    const safeLimit =
        Math.min(
            Math.max(
                Number(limit) || 10,
                1
            ),
            25
        );

    return {
        columns:
            records.length
                ? Object.keys(
                    records[0]
                )
                : [],

        rows:
            records.slice(
                0,
                safeLimit
            ),

        returned_rows:
            Math.min(
                safeLimit,
                records.length
            ),

        total_rows:
            records.length
    };
}


// =====================================================
// COLUMN DETAIL TOOL
// =====================================================

async function getColumnDetail(
    datasetId,
    userId,
    columnName
) {
    if (!columnName) {
        throw new Error(
            "columnName is required."
        );
    }

    const overview =
        await getDatasetOverview(
            datasetId,
            userId
        );

    const column =
        overview.columns.find(
            item =>
                item.name === columnName
        );

    if (!column) {
        throw new Error(
            `Column "${columnName}" was not found.`
        );
    }

    return {
        dataset:
            overview.dataset.name,

        column
    };
}


// =====================================================
// CORRELATION TOOL
// =====================================================

async function getCorrelations(
    datasetId,
    userId
) {
    const dataset =
        await getDataset(
            datasetId,
            userId
        );

    const originalPath =
        resolveFilePath(
            dataset.storage_path
        );

    const processedPath =
        getProcessedFilePath(
            originalPath
        );

    const filePath =
        fs.existsSync(processedPath)
            ? processedPath
            : originalPath;

    const records =
        readCSV(filePath);

    if (!records.length) {
        return [];
    }

    const columns =
        Object.keys(records[0]);

    const numericColumns =
        columns.filter(
            column => {
                const values =
                    records
                        .map(
                            row =>
                                toNumber(
                                    row[column]
                                )
                        )
                        .filter(
                            value =>
                                value !== null
                        );

                return (
                    values.length /
                    records.length >=
                    0.8
                );
            }
        );

    const correlations = [];

    for (
        let i = 0;
        i < numericColumns.length;
        i++
    ) {
        for (
            let j = i + 1;
            j < numericColumns.length;
            j++
        ) {
            const columnX =
                numericColumns[i];

            const columnY =
                numericColumns[j];

            const pairs = [];

            records.forEach(row => {
                const x =
                    toNumber(
                        row[columnX]
                    );

                const y =
                    toNumber(
                        row[columnY]
                    );

                if (
                    x !== null &&
                    y !== null
                ) {
                    pairs.push({
                        x,
                        y
                    });
                }
            });

            if (pairs.length < 2) {
                continue;
            }

            const xs =
                pairs.map(
                    pair => pair.x
                );

            const ys =
                pairs.map(
                    pair => pair.y
                );

            const avgX = mean(xs);
            const avgY = mean(ys);

            let numerator = 0;
            let denominatorX = 0;
            let denominatorY = 0;

            for (
                let k = 0;
                k < pairs.length;
                k++
            ) {
                const dx =
                    xs[k] - avgX;

                const dy =
                    ys[k] - avgY;

                numerator +=
                    dx * dy;

                denominatorX +=
                    dx * dx;

                denominatorY +=
                    dy * dy;
            }

            const denominator =
                Math.sqrt(
                    denominatorX *
                    denominatorY
                );

            if (denominator === 0) {
                continue;
            }

            const value =
                numerator /
                denominator;

            correlations.push({
                column_x:
                    columnX,

                column_y:
                    columnY,

                correlation:
                    Number(
                        value.toFixed(4)
                    ),

                strength:
                    Math.abs(value) >= 0.7
                        ? "strong"
                        : Math.abs(value) >= 0.4
                            ? "moderate"
                            : "weak",

                direction:
                    value > 0
                        ? "positive"
                        : value < 0
                            ? "negative"
                            : "none"
            });
        }
    }

    return correlations.sort(
        (a, b) =>
            Math.abs(
                b.correlation
            ) -
            Math.abs(
                a.correlation
            )
    );
}


// =====================================================
// ANALYTICS TOOL
// =====================================================

async function getAnalytics(
    datasetId,
    userId
) {
    const dataset =
        await getDataset(
            datasetId,
            userId
        );

    const originalPath =
        resolveFilePath(
            dataset.storage_path
        );

    const processedPath =
        getProcessedFilePath(
            originalPath
        );

    if (!fs.existsSync(processedPath)) {
        throw new Error(
            "Processed dataset not found. Please run preprocessing before analytics."
        );
    }

    const records =
        readCSV(
            processedPath
        );

    const columns =
        records.length
            ? Object.keys(records[0])
            : [];

    const profiles =
        columns.map(
            column =>
                buildColumnProfile(
                    records,
                    column
                )
        );

    const correlations =
        await getCorrelations(
            datasetId,
            userId
        );

    const missingValues =
        profiles.reduce(
            (total, column) =>
                total +
                column.missing_values,
            0
        );

    const duplicateRows =
        countDuplicateRows(
            records,
            columns
        );

    const totalCells =
        records.length *
        columns.length;

    const missingPercentage =
        totalCells
            ? Number(
                (
                    missingValues /
                    totalCells *
                    100
                ).toFixed(2)
            )
            : 0;

    let qualityScore =
        100 -
        Math.min(
            missingPercentage,
            30
        );

    if (duplicateRows > 0) {
        qualityScore -=
            Math.min(
                (
                    duplicateRows /
                    records.length *
                    100
                ),
                20
            );
    }

    qualityScore =
        Math.max(
            0,
            Number(
                qualityScore.toFixed(2)
            )
        );

    const strongCorrelations =
        correlations.filter(
            item =>
                Math.abs(
                    item.correlation
                ) >= 0.7
        );

    const insights = [
        {
            type: "overview",

            message:
                `Dataset contains ${records.length} rows and ${columns.length} columns.`
        },

        {
            type: "quality",

            severity:
                missingValues === 0
                    ? "good"
                    : "warning",

            message:
                missingValues === 0
                    ? "No missing values were detected."
                    : `${missingValues} missing values were detected.`
        },

        {
            type: "duplicates",

            severity:
                duplicateRows === 0
                    ? "good"
                    : "warning",

            message:
                duplicateRows === 0
                    ? "No duplicate rows were detected."
                    : `${duplicateRows} duplicate rows were detected.`
        }
    ];

    strongCorrelations
        .slice(0, 5)
        .forEach(item => {
            insights.push({
                type: "correlation",

                severity: "info",

                message:
                    `${item.column_x} and ${item.column_y} have a ${item.strength} ${item.direction} correlation (${item.correlation}).`
            });
        });

    return {
        dataset: {
            id: dataset.id,
            name: dataset.name
        },

        overview: {
            rows: records.length,

            columns:
                columns.length,

            numeric_columns:
                profiles.filter(
                    column =>
                        column.type === "numeric"
                ).length,

            categorical_columns:
                profiles.filter(
                    column =>
                        column.type === "categorical"
                ).length,

            text_columns:
                profiles.filter(
                    column =>
                        column.type === "text"
                ).length,

            identifier_columns:
                profiles.filter(
                    column =>
                        column.type === "identifier"
                ).length,

            quality_score:
                qualityScore
        },

        data_quality: {
            missing_values:
                missingValues,

            missing_percentage:
                missingPercentage,

            duplicate_rows:
                duplicateRows,

            status:
                missingValues === 0 &&
                duplicateRows === 0
                    ? "clean"
                    : "needs_review"
        },

        columns: profiles,

        correlations,

        insights
    };
}


// =====================================================
// TOOL REGISTRY
// =====================================================

const nexoraTools = {
    get_dataset_overview:
        getDatasetOverview,

    get_dataset_sample:
        getDatasetSample,

    get_column_detail:
        getColumnDetail,

    get_correlations:
        getCorrelations,

    get_analytics:
        getAnalytics
};


// =====================================================
// GEMINI TOOL DEFINITIONS
// =====================================================

const geminiToolDefinitions = [
    {
        type: "function",

        name: "get_dataset_overview",

        description:
            "Get the overall structure and health of the current dataset, including row count, column count, column types, missing values, duplicates, and data quality.",

        parameters: {
            type: "object",

            properties: {}
        }
    },

    {
        type: "function",

        name: "get_dataset_sample",

        description:
            "Get actual sample rows from the current dataset. Use this when the user asks to see, inspect, or understand actual records.",

        parameters: {
            type: "object",

            properties: {
                limit: {
                    type: "number",

                    description:
                        "Number of sample rows to return. Maximum 25."
                }
            }
        }
    },

    {
        type: "function",

        name: "get_column_detail",

        description:
            "Analyze one specific dataset column including its type, unique values, missing values, numeric statistics, and common values.",

        parameters: {
            type: "object",

            properties: {
                columnName: {
                    type: "string",

                    description:
                        "Exact name of the dataset column to analyze."
                }
            },

            required: [
                "columnName"
            ]
        }
    },

    {
        type: "function",

        name: "get_correlations",

        description:
            "Calculate correlations between numeric columns in the current dataset. Use this for questions about relationships between numeric variables.",

        parameters: {
            type: "object",

            properties: {}
        }
    },

    {
        type: "function",

        name: "get_analytics",

        description:
            "Get comprehensive analytics for the current dataset, including data quality, column analysis, correlations, and automatically detected insights.",

        parameters: {
            type: "object",

            properties: {}
        }
    }
];


// =====================================================
// EXPORTS
// =====================================================

module.exports = {
    nexoraTools,

    geminiToolDefinitions,

    getDatasetOverview,

    getDatasetSample,

    getColumnDetail,

    getCorrelations,

    getAnalytics
};