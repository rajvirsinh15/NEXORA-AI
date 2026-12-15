/**
 * NEXORA AI - Data Type Detector
 *
 * Responsibility:
 * - Detect missing values
 * - Detect numeric values
 * - Convert values to numbers
 * - Count unique values
 * - Detect dataset column types
 *
 * Supported column types:
 * - numeric
 * - categorical
 * - text
 * - identifier
 * - empty
 */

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

    const text = String(value)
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

    const number = Number(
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

    const number = Number(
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
                    String(value).trim()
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

    // No usable values
    if (!validValues.length) {
        return "empty";
    }

    // Check numeric ratio
    const numericValues =
        validValues.filter(isNumeric);

    const numericRatio =
        numericValues.length /
        validValues.length;

    const columnName =
        String(column)
            .trim()
            .toLowerCase();


    // =================================================
    // IDENTIFIER DETECTION
    // =================================================

    if (
        columnName === "id" ||
        columnName.endsWith("_id") ||
        columnName.includes("uuid") ||
        columnName.includes("code")
    ) {
        return "identifier";
    }


    // =================================================
    // NUMERIC DETECTION
    // =================================================

    if (numericRatio >= 0.80) {
        return "numeric";
    }


    // =================================================
    // CATEGORICAL DETECTION
    // =================================================

    const unique =
        uniqueCount(validValues);

    if (
        unique <= 30 ||
        unique / validValues.length <= 0.20
    ) {
        return "categorical";
    }


    // =================================================
    // TEXT
    // =================================================

    return "text";
}


// =====================================================
// ANALYZE COLUMN TYPE
// =====================================================

function analyzeColumnType(
    records,
    column
) {
    const values =
        records.map(
            row => row[column]
        );

    const validValues =
        values.filter(
            value =>
                !isMissing(value)
        );

    return {
        name: column,

        type:
            detectColumnType(
                column,
                values
            ),

        total_values:
            values.length,

        valid_values:
            validValues.length,

        missing_values:
            values.length -
            validValues.length,

        unique_values:
            uniqueCount(values),
    };
}


// =====================================================
// ANALYZE ALL COLUMN TYPES
// =====================================================

function analyzeColumnTypes(records) {
    if (
        !Array.isArray(records) ||
        records.length === 0
    ) {
        return [];
    }

    const columns =
        Object.keys(records[0]);

    return columns.map(
        column =>
            analyzeColumnType(
                records,
                column
            )
    );
}


// =====================================================
// GROUP COLUMNS BY TYPE
// =====================================================

function groupColumnsByType(
    columnTypes
) {
    return {
        numeric:
            columnTypes
                .filter(
                    column =>
                        column.type === "numeric"
                )
                .map(
                    column =>
                        column.name
                ),

        categorical:
            columnTypes
                .filter(
                    column =>
                        column.type === "categorical"
                )
                .map(
                    column =>
                        column.name
                ),

        text:
            columnTypes
                .filter(
                    column =>
                        column.type === "text"
                )
                .map(
                    column =>
                        column.name
                ),

        identifiers:
            columnTypes
                .filter(
                    column =>
                        column.type === "identifier"
                )
                .map(
                    column =>
                        column.name
                ),

        empty:
            columnTypes
                .filter(
                    column =>
                        column.type === "empty"
                )
                .map(
                    column =>
                        column.name
                ),
    };
}


// =====================================================
// EXPORTS
// =====================================================

module.exports = {
    isMissing,
    isNumeric,
    toNumber,
    uniqueCount,
    detectColumnType,
    analyzeColumnType,
    analyzeColumnTypes,
    groupColumnsByType,
};