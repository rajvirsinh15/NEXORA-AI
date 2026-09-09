const db = require("../config/db");
const fs = require("fs");
const path = require("path");
const { parse } = require("csv-parse/sync");

// =====================================================
// NEXORA AI - ANALYTICS ENGINE
// PHASE 2
//
// Analytics always prefers the PROCESSED dataset.
// Original dataset is never modified.
// =====================================================


// =====================================================
// GET USER DATASET
// =====================================================

async function getUserDataset(id, userId) {
    const [rows] = await db.query(
        `
        SELECT *
        FROM datasets
        WHERE id = ?
        AND user_id = ?
        LIMIT 1
        `,
        [id, userId]
    );

    return rows.length ? rows[0] : null;
}


// =====================================================
// RESOLVE ORIGINAL FILE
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
// GET PROCESSED FILE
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
            "Analytics currently supports CSV files."
        );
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
            trim: true,
            relax_column_count: true
        });

    return records;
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

    return (
        text === "" ||
        text === "null" ||
        text === "nan" ||
        text === "na" ||
        text === "n/a" ||
        text === "none" ||
        text === "undefined" ||
        text === "-" ||
        text === "--" ||
        text === "?"
    );
}


// =====================================================
// NUMERIC CHECK
// =====================================================

function isNumeric(value) {

    if (isMissing(value)) {
        return false;
    }

    const number =
        Number(
            String(value)
                .replace(/[$€£₹]/g, "")
                .replace(/,/g, "")
                .trim()
        );

    return Number.isFinite(number);
}


// =====================================================
// NUMBER PARSER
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

    if (
        sorted.length % 2 === 0
    ) {
        return (
            sorted[middle - 1] +
            sorted[middle]
        ) / 2;
    }

    return sorted[middle];
}


// =====================================================
// STANDARD DEVIATION
// =====================================================

function standardDeviation(values) {

    if (values.length <= 1) {
        return 0;
    }

    const avg =
        mean(values);

    const variance =
        values.reduce(
            (sum, value) =>
                sum +
                Math.pow(
                    value - avg,
                    2
                ),
            0
        ) / values.length;

    return Math.sqrt(variance);
}


// =====================================================
// MIN / MAX
// =====================================================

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
// QUARTILE
// =====================================================

function quartile(
    sortedValues,
    percentile
) {

    if (!sortedValues.length) {
        return null;
    }

    const index =
        (sortedValues.length - 1) *
        percentile;

    const lower =
        Math.floor(index);

    const upper =
        Math.ceil(index);

    if (lower === upper) {
        return sortedValues[lower];
    }

    const weight =
        index - lower;

    return (
        sortedValues[lower] *
            (1 - weight) +
        sortedValues[upper] *
            weight
    );
}


// =====================================================
// IQR OUTLIERS
// =====================================================

function detectOutliers(values) {

    if (values.length < 4) {

        return {
            count: 0,
            lower_bound: null,
            upper_bound: null,
            values: []
        };
    }

    const sorted =
        [...values].sort(
            (a, b) => a - b
        );

    const q1 =
        quartile(
            sorted,
            0.25
        );

    const q3 =
        quartile(
            sorted,
            0.75
        );

    const iqr =
        q3 - q1;

    const lower =
        q1 - 1.5 * iqr;

    const upper =
        q3 + 1.5 * iqr;

    const outliers =
        values.filter(
            value =>
                value < lower ||
                value > upper
        );

    return {
        count: outliers.length,

        lower_bound:
            Number(
                lower.toFixed(4)
            ),

        upper_bound:
            Number(
                upper.toFixed(4)
            ),

        values:
            outliers.slice(0, 100)
    };
}


// =====================================================
// MODE
// =====================================================

function mode(values) {

    if (!values.length) {
        return null;
    }

    const frequency = {};

    values.forEach(value => {

        const key =
            String(value);

        frequency[key] =
            (frequency[key] || 0) + 1;
    });

    const sorted =
        Object.entries(
            frequency
        ).sort(
            (a, b) =>
                b[1] - a[1]
        );

    return sorted.length
        ? sorted[0][0]
        : null;
}


// =====================================================
// UNIQUE COUNT
// =====================================================

function uniqueCount(values) {

    return new Set(
        values
            .filter(
                value =>
                    !isMissing(value)
            )
            .map(
                value =>
                    String(value)
                        .trim()
            )
    ).size;
}


// =====================================================
// COLUMN TYPE DETECTION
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
            isNumeric
        );

    const numericRatio =
        numericValues.length /
        validValues.length;

    const columnName =
        String(column)
            .toLowerCase();

    // Identifier columns
    if (
        columnName === "id" ||
        columnName.endsWith("_id") ||
        columnName.includes("uuid") ||
        columnName.includes("code")
    ) {
        return "identifier";
    }

    // Numeric
    if (
        numericRatio >= 0.80
    ) {
        return "numeric";
    }

    // Categorical
    const unique =
        uniqueCount(
            validValues
        );

    if (
        unique <= 30 ||
        unique /
            validValues.length <=
            0.20
    ) {
        return "categorical";
    }

    return "text";
}


// =====================================================
// COLUMN ANALYSIS
// =====================================================

function analyzeColumn(
    records,
    column
) {

    const values =
        records.map(
            row =>
                row[column]
        );

    const missing =
        values.filter(
            isMissing
        ).length;

    const validValues =
        values.filter(
            value =>
                !isMissing(value)
        );

    const type =
        detectColumnType(
            column,
            values
        );

    const unique =
        uniqueCount(
            values
        );

    // =================================================
    // NUMERIC
    // =================================================

    if (type === "numeric") {

        const numbers =
            validValues
                .map(toNumber)
                .filter(
                    value =>
                        value !== null
                );

        const avg =
            mean(numbers);

        const med =
            median(numbers);

        const std =
            standardDeviation(
                numbers
            );

        const outliers =
            detectOutliers(
                numbers
            );

        return {

            name: column,

            type: "numeric",

            total_values:
                values.length,

            valid_values:
                numbers.length,

            missing_values:
                missing,

            unique_values:
                unique,

            statistics: {

                mean:
                    avg === null
                        ? null
                        : Number(
                            avg.toFixed(4)
                        ),

                median:
                    med === null
                        ? null
                        : Number(
                            med.toFixed(4)
                        ),

                minimum:
                    min(numbers),

                maximum:
                    max(numbers),

                standard_deviation:
                    Number(
                        std.toFixed(4)
                    )
            },

            outliers
        };
    }


    // =================================================
    // CATEGORICAL
    // =================================================

    if (type === "categorical") {

        const frequency = {};

        validValues.forEach(
            value => {

                const key =
                    String(value)
                        .trim();

                frequency[key] =
                    (
                        frequency[key] ||
                        0
                    ) + 1;
            }
        );

        const topCategories =
            Object.entries(
                frequency
            )
                .sort(
                    (a, b) =>
                        b[1] - a[1]
                )
                .slice(0, 20)
                .map(
                    ([value, count]) => ({
                        value,
                        count
                    })
                );

        return {

            name: column,

            type: "categorical",

            total_values:
                values.length,

            valid_values:
                validValues.length,

            missing_values:
                missing,

            unique_values:
                unique,

            statistics: {

                mode:
                    mode(validValues)
            },

            top_categories:
                topCategories
        };
    }


    // =================================================
    // TEXT / IDENTIFIER
    // =================================================

    return {

        name: column,

        type,

        total_values:
            values.length,

        valid_values:
            validValues.length,

        missing_values:
            missing,

        unique_values:
            unique,

        sample_values:
            validValues
                .slice(0, 10)
                .map(
                    value =>
                        String(value)
                )
    };
}


// =====================================================
// CORRELATION
// =====================================================

function correlation(
    x,
    y
) {

    if (
        x.length !== y.length ||
        x.length < 2
    ) {
        return null;
    }

    const meanX =
        mean(x);

    const meanY =
        mean(y);

    let numerator = 0;

    let denominatorX = 0;

    let denominatorY = 0;

    for (
        let i = 0;
        i < x.length;
        i++
    ) {

        const dx =
            x[i] - meanX;

        const dy =
            y[i] - meanY;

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

    if (
        denominator === 0
    ) {
        return null;
    }

    return (
        numerator /
        denominator
    );
}


// =====================================================
// BUILD CORRELATION MATRIX
// =====================================================

function buildCorrelations(
    records,
    numericColumns
) {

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

            const x = [];

            const y = [];

            records.forEach(row => {

                const valueX =
                    toNumber(
                        row[columnX]
                    );

                const valueY =
                    toNumber(
                        row[columnY]
                    );

                if (
                    valueX !== null &&
                    valueY !== null
                ) {

                    x.push(valueX);

                    y.push(valueY);
                }
            });

            const value =
                correlation(
                    x,
                    y
                );

            if (
                value !== null
            ) {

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
    }

    return correlations;
}


// =====================================================
// CHART RECOMMENDATIONS
// =====================================================

function buildChartRecommendations(
    columnAnalysis,
    numericColumns,
    categoricalColumns
) {

    const charts = [];


    // Numeric distributions

    numericColumns.forEach(
        column => {

            charts.push({

                type: "histogram",

                column,

                title:
                    `${column} Distribution`
            });
        }
    );


    // Categorical distributions

    categoricalColumns.forEach(
        column => {

            charts.push({

                type: "bar",

                column,

                title:
                    `${column} Distribution`
            });
        }
    );


    // Scatter plot

    if (
        numericColumns.length >= 2
    ) {

        charts.push({

            type: "scatter",

            x:
                numericColumns[0],

            y:
                numericColumns[1],

            title:
                `${numericColumns[0]} vs ${numericColumns[1]}`
        });
    }


    // Correlation heatmap

    if (
        numericColumns.length >= 2
    ) {

        charts.push({

            type: "correlation_heatmap",

            columns:
                numericColumns,

            title:
                "Numeric Correlation Matrix"
        });
    }


    return charts;
}


// =====================================================
// AUTOMATIC INSIGHTS
// =====================================================

function generateInsights(
    records,
    columnAnalysis,
    correlations
) {

    const insights = [];


    // Dataset size

    insights.push({

        type: "overview",

        message:
            `Dataset contains ${records.length} rows and ${columnAnalysis.length} columns.`
    });


    // Missing values

    const missingColumns =
        columnAnalysis.filter(
            column =>
                column.missing_values > 0
        );

    if (
        missingColumns.length === 0
    ) {

        insights.push({

            type: "quality",

            severity: "good",

            message:
                "No missing values were detected in the processed dataset."
        });

    } else {

        insights.push({

            type: "quality",

            severity: "warning",

            message:
                `${missingColumns.length} column(s) still contain missing values.`
        });
    }


    // Outliers

    const outlierColumns =
        columnAnalysis.filter(
            column =>
                column.type === "numeric" &&
                column.outliers &&
                column.outliers.count > 0
        );

    if (
        outlierColumns.length > 0
    ) {

        insights.push({

            type: "outliers",

            severity: "warning",

            message:
                `${outlierColumns.length} numeric column(s) contain potential outliers.`
        });

    } else {

        insights.push({

            type: "outliers",

            severity: "good",

            message:
                "No potential numeric outliers were detected."
        });
    }


    // Strong correlations

    const strongCorrelations =
        correlations.filter(
            item =>
                Math.abs(
                    item.correlation
                ) >= 0.7
        );

    strongCorrelations
        .slice(0, 5)
        .forEach(
            item => {

                insights.push({

                    type: "correlation",

                    severity: "info",

                    message:
                        `${item.column_x} and ${item.column_y} have a ${item.strength} ${item.direction} correlation (${item.correlation}).`
                });
            }
        );


    return insights;
}


// =====================================================
// GET ANALYTICS
// =====================================================

exports.getAnalytics =
    async (req, res) => {

        try {

            // =================================================
            // AUTHENTICATION
            // =================================================

            if (!req.user) {

                return res.status(401).json({

                    success: false,

                    message:
                        "Authentication required."
                });
            }


            const { id } =
                req.params;


            // =================================================
            // DATASET
            // =================================================

            const dataset =
                await getUserDataset(
                    id,
                    req.user.id
                );


            if (!dataset) {

                return res.status(404).json({

                    success: false,

                    message:
                        "Dataset not found."
                });
            }


            // =================================================
            // ORIGINAL FILE
            // =================================================

            const originalFilePath =
                resolveFilePath(
                    dataset.storage_path
                );


            // =================================================
            // PROCESSED FILE
            // =================================================

            const processedFilePath =
                getProcessedFilePath(
                    originalFilePath
                );


            // =================================================
            // IMPORTANT
            //
            // Analytics uses processed data.
            // =================================================

            if (
                !fs.existsSync(
                    processedFilePath
                )
            ) {

                return res.status(400).json({

                    success: false,

                    message:
                        "Processed dataset not found. Please run preprocessing before analytics."
                });
            }


            // =================================================
            // READ PROCESSED DATA
            // =================================================

            const records =
                readCSV(
                    processedFilePath
                );


            if (!records.length) {

                return res.status(400).json({

                    success: false,

                    message:
                        "Processed dataset contains no records."
                });
            }


            // =================================================
            // COLUMNS
            // =================================================

            const columns =
                Object.keys(
                    records[0]
                );


            // =================================================
            // COLUMN ANALYSIS
            // =================================================

            const columnAnalysis =
                columns.map(
                    column =>
                        analyzeColumn(
                            records,
                            column
                        )
                );


            // =================================================
            // COLUMN GROUPS
            // =================================================

            const numericColumns =
                columnAnalysis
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
                columnAnalysis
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
                columnAnalysis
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
                columnAnalysis
                    .filter(
                        column =>
                            column.type ===
                            "identifier"
                    )
                    .map(
                        column =>
                            column.name
                    );


            // =================================================
            // DATA QUALITY
            // =================================================

            const totalCells =
                records.length *
                columns.length;


            const missingValues =
                columnAnalysis.reduce(
                    (
                        total,
                        column
                    ) =>
                        total +
                        column.missing_values,
                    0
                );


            const missingPercentage =
                totalCells > 0
                    ? (
                        missingValues /
                        totalCells
                    ) * 100
                    : 0;


            // =================================================
            // DUPLICATES
            // =================================================

            const seen =
                new Set();

            let duplicateRows = 0;

            records.forEach(row => {

                const key =
                    JSON.stringify(
                        columns.map(
                            column =>
                                row[column]
                        )
                    );

                if (
                    seen.has(key)
                ) {

                    duplicateRows++;

                } else {

                    seen.add(key);
                }
            });


            // =================================================
            // CORRELATIONS
            // =================================================

            const correlations =
                buildCorrelations(
                    records,
                    numericColumns
                );


            // =================================================
            // CHARTS
            // =================================================

            const charts =
                buildChartRecommendations(
                    columnAnalysis,
                    numericColumns,
                    categoricalColumns
                );


            // =================================================
            // INSIGHTS
            // =================================================

            const insights =
                generateInsights(
                    records,
                    columnAnalysis,
                    correlations
                );


            // =================================================
            // DATASET QUALITY SCORE
            // =================================================

            let qualityScore = 100;


            if (
                missingPercentage > 0
            ) {

                qualityScore -=
                    Math.min(
                        missingPercentage,
                        30
                    );
            }


            if (
                duplicateRows > 0
            ) {

                qualityScore -=
                    Math.min(
                        (
                            duplicateRows /
                            records.length
                        ) * 100,
                        20
                    );
            }


            qualityScore =
                Math.max(
                    0,
                    Number(
                        qualityScore.toFixed(
                            2
                        )
                    )
                );


            // =================================================
            // RESPONSE
            // =================================================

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

                    source:
                        "processed_dataset"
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
                        qualityScore
                },


                data_quality: {

                    missing_values:
                        missingValues,

                    missing_percentage:
                        Number(
                            missingPercentage.toFixed(
                                2
                            )
                        ),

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


                columns:
                    columnAnalysis,


                correlations,


                charts,


                insights,


                analytics_status:
                    "completed"
            });

        } catch (error) {

            console.error(
                "❌ ANALYTICS ERROR:",
                error
            );

            return res.status(500).json({

                success: false,

                message:
                    "Dataset analytics failed.",

                error:
                    error.message
            });
        }
    };


// =====================================================
// GENERATE ANALYTICS
// =====================================================

exports.generateAnalytics =
    async (req, res) => {

        try {

            return exports.getAnalytics(
                req,
                res
            );

        } catch (error) {

            console.error(
                "❌ ANALYTICS GENERATION ERROR:",
                error
            );

            return res.status(500).json({

                success: false,

                message:
                    "Analytics generation failed.",

                error:
                    error.message
            });
        }
    };