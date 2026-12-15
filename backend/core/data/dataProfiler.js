/**
 * NEXORA AI - Data Profiler
 *
 * Responsibility:
 * - Analyze individual columns
 * - Generate column-level profiles
 * - Combine type detection with statistics
 * - Generate categorical frequency information
 * - Generate sample values for text/identifier columns
 *
 * This module does NOT:
 * - Read files
 * - Access MySQL
 * - Handle HTTP requests
 * - Generate AI responses
 */

const {
    isMissing,
    toNumber,
    uniqueCount,
    detectColumnType,
} = require("./typeDetector");

const {
    mean,
    median,
    standardDeviation,
    min,
    max,
    detectOutliers,
    mode,
} = require("./dataStatistics");


// =====================================================
// ANALYZE SINGLE COLUMN
// =====================================================

function analyzeColumn(records, column) {
    if (
        !Array.isArray(records) ||
        records.length === 0
    ) {
        return {
            name: column,
            type: "empty",
            total_values: 0,
            valid_values: 0,
            missing_values: 0,
            unique_values: 0,
        };
    }

    const values = records.map(
        row => row[column]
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
        uniqueCount(values);


    // =================================================
    // NUMERIC COLUMN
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
                    ),
            },

            outliers,
        };
    }


    // =================================================
    // CATEGORICAL COLUMN
    // =================================================

    if (type === "categorical") {
        const frequency = {};

        validValues.forEach(
            value => {
                const key =
                    String(value).trim();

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
                        count,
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
                    mode(validValues),
            },

            top_categories:
                topCategories,
        };
    }


    // =================================================
    // TEXT / IDENTIFIER / EMPTY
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
                ),
    };
}


// =====================================================
// PROFILE ENTIRE DATASET
// =====================================================

function profileDataset(records) {
    if (
        !Array.isArray(records) ||
        records.length === 0
    ) {
        return {
            columns: [],
            numeric_columns: [],
            categorical_columns: [],
            text_columns: [],
            identifier_columns: [],
            empty_columns: [],
        };
    }

    const columns =
        Object.keys(records[0]);

    const columnProfiles =
        columns.map(
            column =>
                analyzeColumn(
                    records,
                    column
                )
        );


    // =================================================
    // GROUP COLUMNS
    // =================================================

    const numericColumns =
        columnProfiles
            .filter(
                column =>
                    column.type === "numeric"
            )
            .map(
                column =>
                    column.name
            );

    const categoricalColumns =
        columnProfiles
            .filter(
                column =>
                    column.type === "categorical"
            )
            .map(
                column =>
                    column.name
            );

    const textColumns =
        columnProfiles
            .filter(
                column =>
                    column.type === "text"
            )
            .map(
                column =>
                    column.name
            );

    const identifierColumns =
        columnProfiles
            .filter(
                column =>
                    column.type === "identifier"
            )
            .map(
                column =>
                    column.name
            );

    const emptyColumns =
        columnProfiles
            .filter(
                column =>
                    column.type === "empty"
            )
            .map(
                column =>
                    column.name
            );


    return {
        columns: columnProfiles,

        numeric_columns:
            numericColumns,

        categorical_columns:
            categoricalColumns,

        text_columns:
            textColumns,

        identifier_columns:
            identifierColumns,

        empty_columns:
            emptyColumns,
    };
}


// =====================================================
// GET COLUMN PROFILE
// =====================================================

function getColumnProfile(
    records,
    column
) {
    if (
        !Array.isArray(records) ||
        records.length === 0
    ) {
        return null;
    }

    const columns =
        Object.keys(records[0]);

    if (!columns.includes(column)) {
        return null;
    }

    return analyzeColumn(
        records,
        column
    );
}


// =====================================================
// GET NUMERIC COLUMN PROFILES
// =====================================================

function getNumericProfiles(
    records
) {
    const profile =
        profileDataset(records);

    return profile.columns.filter(
        column =>
            column.type === "numeric"
    );
}


// =====================================================
// GET CATEGORICAL COLUMN PROFILES
// =====================================================

function getCategoricalProfiles(
    records
) {
    const profile =
        profileDataset(records);

    return profile.columns.filter(
        column =>
            column.type === "categorical"
    );
}


// =====================================================
// EXPORTS
// =====================================================

module.exports = {
    analyzeColumn,
    profileDataset,
    getColumnProfile,
    getNumericProfiles,
    getCategoricalProfiles,
};