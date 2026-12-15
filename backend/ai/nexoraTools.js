"use strict";

const db = require("../config/db");
const fs = require("fs");
const path = require("path");
const { parse } = require("csv-parse/sync");

// =====================================================
// NEXORA AI TOOLS
// =====================================================
//
// Source-of-truth policy:
//
// RAW DATA
//   → basic questions
//   → exact calculations
//   → data quality
//   → samples
//   → column statistics
//   → correlations
//
// PROCESSED DATA
//   → advanced analytics
//   → ML
//   → preprocessing-dependent workflows
//
// IMPORTANT:
// LLMs do not calculate dataset numbers.
// These tools calculate them deterministically.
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

    if (!fs.existsSync(filePath)) {
        throw new Error(
            "Dataset file does not exist."
        );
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
        relax_column_count: true,
    });
}


// =====================================================
// GET RAW RECORDS
// =====================================================

async function getRawRecords(
    datasetId,
    userId
) {
    const dataset =
        await getDataset(
            datasetId,
            userId
        );

    const filePath =
        resolveFilePath(
            dataset.storage_path
        );

    const records =
        readCSV(filePath);

    if (!records.length) {
        throw new Error(
            "Dataset contains no records."
        );
    }

    return {
        dataset,
        filePath,
        records,
    };
}


// =====================================================
// GET PROCESSED RECORDS
// =====================================================

async function getProcessedRecords(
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
            "Processed dataset not found. Please run preprocessing first."
        );
    }

    const records =
        readCSV(processedPath);

    if (!records.length) {
        throw new Error(
            "Processed dataset contains no records."
        );
    }

    return {
        dataset,
        filePath: processedPath,
        records,
    };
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
        "?",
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
// NUMERIC VALUES
// =====================================================

function getNumericValues(
    records,
    column
) {
    if (!Array.isArray(records)) {
        return [];
    }

    return records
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
}


// =====================================================
// MEAN
// =====================================================

function mean(values) {
    if (!values.length) {
        return null;
    }

    return (
        values.reduce(
            (sum, value) =>
                sum + value,
            0
        ) / values.length
    );
}


// =====================================================
// MEDIAN
// =====================================================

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


// =====================================================
// MIN
// =====================================================

function min(values) {
    return values.length
        ? Math.min(...values)
        : null;
}


// =====================================================
// MAX
// =====================================================

function max(values) {
    return values.length
        ? Math.max(...values)
        : null;
}


// =====================================================
// SUM
// =====================================================

function sum(values) {
    if (!values.length) {
        return null;
    }

    return values.reduce(
        (total, value) =>
            total + value,
        0
    );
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
            value =>
                !isMissing(value)
        );

    if (!validValues.length) {
        return "empty";
    }

    const numericValues =
        validValues.filter(
            value =>
                toNumber(value) !== null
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
            row =>
                row[column]
        );

    const validValues =
        values.filter(
            value =>
                !isMissing(value)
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
                          (missingValues /
                              values.length) *
                          100
                      ).toFixed(2)
                  )
                : 0,

        unique_values:
            uniqueValues,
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
            count:
                numbers.length,

            sum:
                sum(numbers),

            mean:
                mean(numbers),

            median:
                median(numbers),

            minimum:
                min(numbers),

            maximum:
                max(numbers),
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
            Object.entries(
                frequency
            )
                .sort(
                    (a, b) =>
                        b[1] - a[1]
                )
                .slice(0, 10)
                .map(
                    ([value, count]) => ({
                        value,
                        count,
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

    records.forEach(
        row => {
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
        }
    );

    return duplicates;
}


// =====================================================
// OUTLIER DETECTION
// =====================================================

function calculateOutliers(
    values
) {
    if (values.length < 4) {
        return {
            count: 0,
            lowerBound: null,
            upperBound: null,
            values: [],
        };
    }

    const sorted =
        [...values].sort(
            (a, b) => a - b
        );

    const q1Index =
        Math.floor(
            (sorted.length - 1) * 0.25
        );

    const q3Index =
        Math.floor(
            (sorted.length - 1) * 0.75
        );

    const q1 =
        sorted[q1Index];

    const q3 =
        sorted[q3Index];

    const iqr =
        q3 - q1;

    const lowerBound =
        q1 - 1.5 * iqr;

    const upperBound =
        q3 + 1.5 * iqr;

    const outlierValues =
        values.filter(
            value =>
                value < lowerBound ||
                value > upperBound
        );

    return {
        count:
            outlierValues.length,

        lowerBound:
            Number(
                lowerBound.toFixed(4)
            ),

        upperBound:
            Number(
                upperBound.toFixed(4)
            ),

        values:
            outlierValues,
    };
}


// =====================================================
// CORRELATION
// =====================================================

function calculatePearson(
    xValues,
    yValues
) {
    if (
        xValues.length < 2 ||
        yValues.length < 2 ||
        xValues.length !== yValues.length
    ) {
        return null;
    }

    const avgX =
        mean(xValues);

    const avgY =
        mean(yValues);

    let numerator = 0;
    let denominatorX = 0;
    let denominatorY = 0;

    for (
        let i = 0;
        i < xValues.length;
        i++
    ) {
        const dx =
            xValues[i] - avgX;

        const dy =
            yValues[i] - avgY;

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
        return null;
    }

    return (
        numerator /
        denominator
    );
}


// =====================================================
// GET CORRELATION BETWEEN TWO COLUMNS
// =====================================================

async function getColumnCorrelation(
    datasetId,
    userId,
    columnX,
    columnY
) {
    const {
        records,
    } =
        await getRawRecords(
            datasetId,
            userId
        );

    if (
        !columnX ||
        !columnY
    ) {
        throw new Error(
            "columnX and columnY are required."
        );
    }

    if (
        !records[0] ||
        !(columnX in records[0]) ||
        !(columnY in records[0])
    ) {
        throw new Error(
            "One or both columns were not found."
        );
    }

    const xValues = [];
    const yValues = [];

    records.forEach(
        row => {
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
                xValues.push(x);
                yValues.push(y);
            }
        }
    );

    const correlation =
        calculatePearson(
            xValues,
            yValues
        );

    if (correlation === null) {
        throw new Error(
            "Correlation could not be calculated for these columns."
        );
    }

    return {
        column_x:
            columnX,

        column_y:
            columnY,

        correlation:
            Number(
                correlation.toFixed(4)
            ),

        pairs:
            xValues.length,

        strength:
            Math.abs(correlation) >= 0.7
                ? "strong"
                : Math.abs(correlation) >= 0.4
                    ? "moderate"
                    : "weak",

        direction:
            correlation > 0
                ? "positive"
                : correlation < 0
                    ? "negative"
                    : "none",

        source:
            "raw_dataset",
    };
}


// =====================================================
// DATASET OVERVIEW
// =====================================================

async function getDatasetOverview(
    datasetId,
    userId
) {
    const {
        dataset,
        records,
    } =
        await getRawRecords(
            datasetId,
            userId
        );

    const columns =
        Object.keys(
            records[0]
        );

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
                    column.type ===
                    "numeric"
            )
            .map(
                column =>
                    column.name
            );

    const categoricalColumns =
        profiles
            .filter(
                column =>
                    column.type ===
                    "categorical"
            )
            .map(
                column =>
                    column.name
            );

    const textColumns =
        profiles
            .filter(
                column =>
                    column.type ===
                    "text"
            )
            .map(
                column =>
                    column.name
            );

    const identifierColumns =
        profiles
            .filter(
                column =>
                    column.type ===
                    "identifier"
            )
            .map(
                column =>
                    column.name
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
                      (missingValues /
                          totalCells) *
                      100
                  ).toFixed(2)
              )
            : 0;

    let qualityScore =
        100;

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
            id:
                dataset.id,

            name:
                dataset.name,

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
                dataset.created_at,
        },

        data_source: {
            mode:
                "raw",

            file_path:
                dataset.storage_path,

            preprocessing_required:
                false,
        },

        overview: {
            rows:
                records.length,

            columns:
                columns.length,

            numeric_columns:
                numericColumns.length,

            categorical_columns:
                categoricalColumns.length,

            text_columns:
                textColumns.length,

            identifier_columns:
                identifierColumns.length,

            quality_score:
                qualityScore,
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
                    : "needs_review",
        },

        column_types: {
            numeric:
                numericColumns,

            categorical:
                categoricalColumns,

            text:
                textColumns,

            identifiers:
                identifierColumns,
        },

        columns:
            profiles,
    };
}


// =====================================================
// DATA SAMPLE
// =====================================================

async function getDatasetSample(
    datasetId,
    userId,
    limit = 10
) {
    const {
        records,
    } =
        await getRawRecords(
            datasetId,
            userId
        );

    const safeLimit =
        Math.min(
            Math.max(
                Number(limit) || 10,
                1
            ),
            25
        );

    return {
        data_source:
            "raw_dataset",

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
            records.length,
    };
}


// =====================================================
// COLUMN DETAIL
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
                String(item.name)
                    .toLowerCase() ===
                String(columnName)
                    .toLowerCase()
        );

    if (!column) {
        throw new Error(
            `Column "${columnName}" was not found.`
        );
    }

    return {
        dataset:
            overview.dataset.name,

        data_source:
            "raw_dataset",

        column,
    };
}


// =====================================================
// CORRELATIONS
// =====================================================

async function getCorrelations(
    datasetId,
    userId
) {
    const {
        records,
    } =
        await getRawRecords(
            datasetId,
            userId
        );

    if (!records.length) {
        return [];
    }

    const columns =
        Object.keys(
            records[0]
        );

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
        i <
        numericColumns.length;
        i++
    ) {
        for (
            let j = i + 1;
            j <
            numericColumns.length;
            j++
        ) {
            const columnX =
                numericColumns[i];

            const columnY =
                numericColumns[j];

            const pairs = [];

            records.forEach(
                row => {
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
                            y,
                        });
                    }
                }
            );

            if (pairs.length < 2) {
                continue;
            }

            const xs =
                pairs.map(
                    pair =>
                        pair.x
                );

            const ys =
                pairs.map(
                    pair =>
                        pair.y
                );

            const value =
                calculatePearson(
                    xs,
                    ys
                );

            if (value === null) {
                continue;
            }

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
                            : "none",

                source:
                    "raw_dataset",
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
// GENERIC COLUMN STATISTIC
// =====================================================

async function calculateColumnStatistic(
    datasetId,
    userId,
    columnName,
    operation
) {
    if (!columnName) {
        throw new Error(
            "columnName is required."
        );
    }

    if (!operation) {
        throw new Error(
            "operation is required."
        );
    }

    const {
        records,
    } =
        await getRawRecords(
            datasetId,
            userId
        );

    const columns =
        Object.keys(
            records[0] || {}
        );

    const actualColumn =
        columns.find(
            column =>
                String(column)
                    .toLowerCase() ===
                String(columnName)
                    .toLowerCase()
        );

    if (!actualColumn) {
        throw new Error(
            `Column "${columnName}" was not found.`
        );
    }

    const values =
        getNumericValues(
            records,
            actualColumn
        );

    if (!values.length) {
        throw new Error(
            `Column "${actualColumn}" does not contain numeric values.`
        );
    }

    const normalizedOperation =
        String(operation)
            .trim()
            .toUpperCase();

    let value = null;

    switch (
        normalizedOperation
    ) {
        case "AVERAGE":
        case "MEAN":
            value =
                mean(values);
            break;

        case "MEDIAN":
            value =
                median(values);
            break;

        case "MINIMUM":
        case "MIN":
            value =
                min(values);
            break;

        case "MAXIMUM":
        case "MAX":
            value =
                max(values);
            break;

        case "SUM":
            value =
                sum(values);
            break;

        case "COUNT":
            value =
                values.length;
            break;

        default:
            throw new Error(
                `Unsupported statistic operation: ${operation}`
            );
    }

    return {
        success:
            true,

        operation:
            normalizedOperation,

        column:
            actualColumn,

        value:
            Number(
                Number(value).toFixed(6)
            ),

        valid_values:
            values.length,

        total_rows:
            records.length,

        missing_values:
            records.length -
            values.length,

        source:
            "raw_dataset",

        preprocessing_required:
            false,
    };
}


// =====================================================
// MISSING VALUES TOOL
// =====================================================

async function getMissingValues(
    datasetId,
    userId,
    columnName = null
) {
    const {
        records,
    } =
        await getRawRecords(
            datasetId,
            userId
        );

    const columns =
        Object.keys(
            records[0] || {}
        );

    const selectedColumns =
        columnName
            ? columns.filter(
                  column =>
                      String(column)
                          .toLowerCase() ===
                      String(columnName)
                          .toLowerCase()
              )
            : columns;

    if (
        columnName &&
        selectedColumns.length === 0
    ) {
        throw new Error(
            `Column "${columnName}" was not found.`
        );
    }

    const result =
        selectedColumns.map(
            column => {
                const missing =
                    records.filter(
                        row =>
                            isMissing(
                                row[column]
                            )
                    ).length;

                return {
                    column,

                    missing_values:
                        missing,

                    total_values:
                        records.length,

                    missing_percentage:
                        records.length
                            ? Number(
                                  (
                                      (missing /
                                          records.length) *
                                      100
                                  ).toFixed(2)
                              )
                            : 0,
                };
            }
        );

    return {
        source:
            "raw_dataset",

        columns:
            result,

        total_missing_values:
            result.reduce(
                (total, item) =>
                    total +
                    item.missing_values,
                0
            ),
    };
}


// =====================================================
// DUPLICATES TOOL
// =====================================================

async function getDuplicateRows(
    datasetId,
    userId
) {
    const {
        records,
    } =
        await getRawRecords(
            datasetId,
            userId
        );

    const columns =
        Object.keys(
            records[0] || {}
        );

    const duplicateRows =
        countDuplicateRows(
            records,
            columns
        );

    return {
        source:
            "raw_dataset",

        total_rows:
            records.length,

        duplicate_rows:
            duplicateRows,

        duplicate_percentage:
            records.length
                ? Number(
                      (
                          (duplicateRows /
                              records.length) *
                          100
                      ).toFixed(2)
                  )
                : 0,
    };
}


// =====================================================
// OUTLIERS TOOL
// =====================================================

async function getOutliers(
    datasetId,
    userId,
    columnName
) {
    if (!columnName) {
        throw new Error(
            "columnName is required."
        );
    }

    const {
        records,
    } =
        await getRawRecords(
            datasetId,
            userId
        );

    const columns =
        Object.keys(
            records[0] || {}
        );

    const actualColumn =
        columns.find(
            column =>
                String(column)
                    .toLowerCase() ===
                String(columnName)
                    .toLowerCase()
        );

    if (!actualColumn) {
        throw new Error(
            `Column "${columnName}" was not found.`
        );
    }

    const values =
        getNumericValues(
            records,
            actualColumn
        );

    if (!values.length) {
        throw new Error(
            `Column "${actualColumn}" does not contain numeric values.`
        );
    }

    const result =
        calculateOutliers(
            values
        );

    return {
        source:
            "raw_dataset",

        column:
            actualColumn,

        ...result,

        total_valid_values:
            values.length,

        preprocessing_required:
            false,
    };
}


// =====================================================
// PERCENTAGE TOOL
// =====================================================
//
// Supports:
// "percentage of rows where Department = IT"
//

async function calculatePercentage(
    datasetId,
    userId,
    columnName,
    value
) {
    if (
        !columnName ||
        value === undefined ||
        value === null
    ) {
        throw new Error(
            "columnName and value are required."
        );
    }

    const {
        records,
    } =
        await getRawRecords(
            datasetId,
            userId
        );

    const columns =
        Object.keys(
            records[0] || {}
        );

    const actualColumn =
        columns.find(
            column =>
                String(column)
                    .toLowerCase() ===
                String(columnName)
                    .toLowerCase()
        );

    if (!actualColumn) {
        throw new Error(
            `Column "${columnName}" was not found.`
        );
    }

    const normalizedValue =
        String(value)
            .trim()
            .toLowerCase();

    const matchingRows =
        records.filter(
            row =>
                String(
                    row[actualColumn]
                )
                    .trim()
                    .toLowerCase() ===
                normalizedValue
        ).length;

    const percentage =
        records.length
            ? (matchingRows /
                  records.length) *
              100
            : 0;

    return {
        source:
            "raw_dataset",

        column:
            actualColumn,

        value,

        matching_rows:
            matchingRows,

        total_rows:
            records.length,

        percentage:
            Number(
                percentage.toFixed(4)
            ),

        preprocessing_required:
            false,
    };
}


// =====================================================
// DATASET OVERVIEW TOOL
// =====================================================

async function getDatasetOverviewTool(
    datasetId,
    userId
) {
    return getDatasetOverview(
        datasetId,
        userId
    );
}


// =====================================================
// ANALYTICS TOOL
// =====================================================
//
// IMPORTANT:
// Advanced analytics remains preprocessing-dependent.
// Basic/raw questions should NOT call this tool.
//

async function getAnalytics(
    datasetId,
    userId
) {
    const {
        dataset,
        records,
    } =
        await getProcessedRecords(
            datasetId,
            userId
        );

    const columns =
        Object.keys(
            records[0]
        );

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
                      (missingValues /
                          totalCells) *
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
            type:
                "overview",

            message:
                `Dataset contains ${records.length} rows and ${columns.length} columns.`,
        },

        {
            type:
                "quality",

            severity:
                missingValues === 0
                    ? "good"
                    : "warning",

            message:
                missingValues === 0
                    ? "No missing values were detected."
                    : `${missingValues} missing values were detected.`,
        },

        {
            type:
                "duplicates",

            severity:
                duplicateRows === 0
                    ? "good"
                    : "warning",

            message:
                duplicateRows === 0
                    ? "No duplicate rows were detected."
                    : `${duplicateRows} duplicate rows were detected.`,
        },
    ];

    strongCorrelations
        .slice(0, 5)
        .forEach(
            item => {
                insights.push({
                    type:
                        "correlation",

                    severity:
                        "info",

                    message:
                        `${item.column_x} and ${item.column_y} have a ${item.strength} ${item.direction} correlation (${item.correlation}).`,
                });
            }
        );

    return {
        dataset: {
            id:
                dataset.id,

            name:
                dataset.name,
        },

        data_source: {
            mode:
                "processed",

            preprocessing_required:
                true,
        },

        overview: {
            rows:
                records.length,

            columns:
                columns.length,

            numeric_columns:
                profiles.filter(
                    column =>
                        column.type ===
                        "numeric"
                ).length,

            categorical_columns:
                profiles.filter(
                    column =>
                        column.type ===
                        "categorical"
                ).length,

            text_columns:
                profiles.filter(
                    column =>
                        column.type ===
                        "text"
                ).length,

            identifier_columns:
                profiles.filter(
                    column =>
                        column.type ===
                        "identifier"
                ).length,

            quality_score:
                qualityScore,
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
                    : "needs_review",
        },

        columns:
            profiles,

        correlations,

        insights,
    };
}


// =====================================================
// TOOL REGISTRY
// =====================================================

const nexoraTools = {

    // Basic raw dataset tools

    get_dataset_overview:
        getDatasetOverview,

    get_dataset_sample:
        getDatasetSample,

    get_column_detail:
        getColumnDetail,

    get_correlations:
        getCorrelations,

    calculate_column_statistic:
        calculateColumnStatistic,

    get_missing_values:
        getMissingValues,

    get_duplicate_rows:
        getDuplicateRows,

    get_outliers:
        getOutliers,

    calculate_percentage:
        calculatePercentage,

    get_column_correlation:
        getColumnCorrelation,

    // Advanced processed-data analytics

    get_analytics:
        getAnalytics,
};


// =====================================================
// AI TOOL DEFINITIONS
// =====================================================

const aiToolDefinitions = [

    {
        type:
            "function",

        name:
            "get_dataset_overview",

        description:
            "Get the structure and health of the RAW uploaded dataset. This works without preprocessing.",

        parameters: {
            type:
                "object",

            properties: {},
        },
    },

    {
        type:
            "function",

        name:
            "get_dataset_sample",

        description:
            "Get actual sample rows from the RAW uploaded dataset. Use this when the user asks to see or inspect records.",

        parameters: {
            type:
                "object",

            properties: {
                limit: {
                    type:
                        "number",

                    description:
                        "Number of sample rows. Maximum 25.",
                },
            },
        },
    },

    {
        type:
            "function",

        name:
            "get_column_detail",

        description:
            "Analyze one column from the RAW dataset, including type, missing values, statistics and common values.",

        parameters: {
            type:
                "object",

            properties: {
                columnName: {
                    type:
                        "string",

                    description:
                        "Exact dataset column name.",
                },
            },

            required: [
                "columnName",
            ],
        },
    },

    {
        type:
            "function",

        name:
            "calculate_column_statistic",

        description:
            "Calculate an exact statistic from a numeric column in the RAW dataset. Use for average, mean, median, minimum, maximum, sum or count.",

        parameters: {
            type:
                "object",

            properties: {
                columnName: {
                    type:
                        "string",

                    description:
                        "Exact numeric column name.",
                },

                operation: {
                    type:
                        "string",

                    enum: [
                        "AVERAGE",
                        "MEDIAN",
                        "MINIMUM",
                        "MAXIMUM",
                        "SUM",
                        "COUNT",
                    ],

                    description:
                        "Statistic to calculate.",
                },
            },

            required: [
                "columnName",
                "operation",
            ],
        },
    },

    {
        type:
            "function",

        name:
            "get_missing_values",

        description:
            "Calculate missing values directly from the RAW dataset. Preprocessing is not required.",

        parameters: {
            type:
                "object",

            properties: {
                columnName: {
                    type:
                        "string",

                    description:
                        "Optional column name. If omitted, checks all columns.",
                },
            },
        },
    },

    {
        type:
            "function",

        name:
            "get_duplicate_rows",

        description:
            "Count duplicate rows directly from the RAW dataset.",

        parameters: {
            type:
                "object",

            properties: {},
        },
    },

    {
        type:
            "function",

        name:
            "get_outliers",

        description:
            "Detect statistical outliers in a numeric column of the RAW dataset using the IQR method.",

        parameters: {
            type:
                "object",

            properties: {
                columnName: {
                    type:
                        "string",

                    description:
                        "Exact numeric column name.",
                },
            },

            required: [
                "columnName",
            ],
        },
    },

    {
        type:
            "function",

        name:
            "calculate_percentage",

        description:
            "Calculate what percentage of RAW dataset rows match a specific categorical value.",

        parameters: {
            type:
                "object",

            properties: {
                columnName: {
                    type:
                        "string",

                    description:
                        "Column to check.",
                },

                value: {
                    type:
                        "string",

                    description:
                        "Value to match.",
                },
            },

            required: [
                "columnName",
                "value",
            ],
        },
    },

    {
        type:
            "function",

        name:
            "get_column_correlation",

        description:
            "Calculate Pearson correlation between two numeric columns in the RAW dataset.",

        parameters: {
            type:
                "object",

            properties: {
                columnX: {
                    type:
                        "string",

                    description:
                        "First numeric column.",
                },

                columnY: {
                    type:
                        "string",

                    description:
                        "Second numeric column.",
                },
            },

            required: [
                "columnX",
                "columnY",
            ],
        },
    },

    {
        type:
            "function",

        name:
            "get_correlations",

        description:
            "Calculate correlations between numeric columns in the RAW dataset.",

        parameters: {
            type:
                "object",

            properties: {},
        },
    },

    {
        type:
            "function",

        name:
            "get_analytics",

        description:
            "Get advanced analytics from the PROCESSED dataset. This requires preprocessing to have been completed.",

        parameters: {
            type:
                "object",

            properties: {},
        },
    },
];


// =====================================================
// EXPORTS
// =====================================================

module.exports = {

    nexoraTools,

    aiToolDefinitions,

    getDataset,

    resolveFilePath,

    getProcessedFilePath,

    readCSV,

    getRawRecords,

    getProcessedRecords,

    getDatasetOverview,

    getDatasetSample,

    getColumnDetail,

    getCorrelations,

    getColumnCorrelation,

    calculateColumnStatistic,

    getMissingValues,

    getDuplicateRows,

    getOutliers,

    calculatePercentage,

    getAnalytics,
};