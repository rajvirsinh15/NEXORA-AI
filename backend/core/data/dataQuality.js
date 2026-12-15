/**
 * NEXORA AI - Data Quality Engine
 *
 * Responsibility:
 * - Missing value analysis
 * - Duplicate row detection
 * - Missing percentage
 * - Dataset quality score
 * - Overall data quality status
 *
 * This module does NOT:
 * - Read files
 * - Access MySQL
 * - Handle HTTP requests
 * - Generate AI responses
 */

// =====================================================
// MISSING VALUE CHECK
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
// COUNT MISSING VALUES
// =====================================================

function countMissingValues(
    records,
    columns
) {
    if (
        !Array.isArray(records) ||
        !Array.isArray(columns)
    ) {
        return 0;
    }

    let missingValues = 0;

    records.forEach(row => {
        columns.forEach(column => {
            if (
                isMissing(row[column])
            ) {
                missingValues++;
            }
        });
    });

    return missingValues;
}


// =====================================================
// MISSING VALUES BY COLUMN
// =====================================================

function getMissingValuesByColumn(
    records,
    columns
) {
    if (
        !Array.isArray(records) ||
        !Array.isArray(columns)
    ) {
        return {};
    }

    const result = {};

    columns.forEach(column => {
        const missing =
            records.filter(
                row =>
                    isMissing(
                        row[column]
                    )
            ).length;

        result[column] = {
            missing_values: missing,

            missing_percentage:
                records.length > 0
                    ? Number(
                        (
                            missing /
                            records.length
                        ).toFixed(2)
                    )
                    : 0,
        };
    });

    return result;
}


// =====================================================
// DUPLICATE ROW DETECTION
// =====================================================

function countDuplicateRows(
    records,
    columns
) {
    if (
        !Array.isArray(records) ||
        !Array.isArray(columns) ||
        records.length === 0
    ) {
        return 0;
    }

    const seen = new Set();

    let duplicateRows = 0;

    records.forEach(row => {
        const key =
            JSON.stringify(
                columns.map(
                    column =>
                        row[column]
                )
            );

        if (seen.has(key)) {
            duplicateRows++;
        } else {
            seen.add(key);
        }
    });

    return duplicateRows;
}


// =====================================================
// DUPLICATE ROW DETAILS
// =====================================================

function getDuplicateRows(
    records,
    columns,
    limit = 100
) {
    if (
        !Array.isArray(records) ||
        !Array.isArray(columns) ||
        records.length === 0
    ) {
        return [];
    }

    const seen = new Set();
    const duplicates = [];

    records.forEach(
        (row, index) => {
            const key =
                JSON.stringify(
                    columns.map(
                        column =>
                            row[column]
                    )
                );

            if (seen.has(key)) {
                if (
                    duplicates.length <
                    limit
                ) {
                    duplicates.push({
                        row_index: index,
                        row,
                    });
                }
            } else {
                seen.add(key);
            }
        }
    );

    return duplicates;
}


// =====================================================
// MISSING PERCENTAGE
// =====================================================

function calculateMissingPercentage(
    missingValues,
    totalCells
) {
    if (
        !totalCells ||
        totalCells <= 0
    ) {
        return 0;
    }

    return Number(
        (
            (missingValues /
                totalCells) *
            100
        ).toFixed(2)
    );
}


// =====================================================
// DUPLICATE PERCENTAGE
// =====================================================

function calculateDuplicatePercentage(
    duplicateRows,
    totalRows
) {
    if (
        !totalRows ||
        totalRows <= 0
    ) {
        return 0;
    }

    return Number(
        (
            (duplicateRows /
                totalRows) *
            100
        ).toFixed(2)
    );
}


// =====================================================
// QUALITY SCORE
// =====================================================

function calculateQualityScore(
    missingPercentage,
    duplicatePercentage
) {
    let qualityScore = 100;

    // Missing-value penalty
    qualityScore -= Math.min(
        missingPercentage,
        30
    );

    // Duplicate-row penalty
    qualityScore -= Math.min(
        duplicatePercentage,
        20
    );

    return Math.max(
        0,
        Number(
            qualityScore.toFixed(2)
        )
    );
}


// =====================================================
// QUALITY STATUS
// =====================================================

function getQualityStatus(
    missingValues,
    duplicateRows
) {
    return (
        missingValues === 0 &&
        duplicateRows === 0
    )
        ? "clean"
        : "needs_review";
}


// =====================================================
// COMPLETE DATA QUALITY ANALYSIS
// =====================================================

function analyzeDataQuality(
    records
) {
    if (
        !Array.isArray(records) ||
        records.length === 0
    ) {
        return {
            total_cells: 0,
            missing_values: 0,
            missing_percentage: 0,
            duplicate_rows: 0,
            duplicate_percentage: 0,
            quality_score: 0,
            status: "empty",
            missing_by_column: {},
        };
    }

    const columns =
        Object.keys(records[0]);

    const totalRows =
        records.length;

    const totalColumns =
        columns.length;

    const totalCells =
        totalRows *
        totalColumns;


    // Missing values
    const missingValues =
        countMissingValues(
            records,
            columns
        );

    const missingPercentage =
        calculateMissingPercentage(
            missingValues,
            totalCells
        );


    // Duplicates
    const duplicateRows =
        countDuplicateRows(
            records,
            columns
        );

    const duplicatePercentage =
        calculateDuplicatePercentage(
            duplicateRows,
            totalRows
        );


    // Quality score
    const qualityScore =
        calculateQualityScore(
            missingPercentage,
            duplicatePercentage
        );


    // Status
    const status =
        getQualityStatus(
            missingValues,
            duplicateRows
        );


    return {
        total_cells:
            totalCells,

        missing_values:
            missingValues,

        missing_percentage:
            missingPercentage,

        duplicate_rows:
            duplicateRows,

        duplicate_percentage:
            duplicatePercentage,

        quality_score:
            qualityScore,

        status,

        missing_by_column:
            getMissingValuesByColumn(
                records,
                columns
            ),
    };
}


// =====================================================
// EXPORTS
// =====================================================

module.exports = {
    isMissing,
    countMissingValues,
    getMissingValuesByColumn,
    countDuplicateRows,
    getDuplicateRows,
    calculateMissingPercentage,
    calculateDuplicatePercentage,
    calculateQualityScore,
    getQualityStatus,
    analyzeDataQuality,
};