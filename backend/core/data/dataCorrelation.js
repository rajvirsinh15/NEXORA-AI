/**
 * NEXORA AI - Data Correlation Engine
 *
 * Responsibility:
 * - Pearson correlation
 * - Numeric column correlation matrix
 * - Strong positive/negative relationships
 * - Correlation pairs
 *
 * This module does NOT:
 * - Read files
 * - Access MySQL
 * - Handle HTTP requests
 * - Generate AI responses
 */

const { isMissing, toNumber, detectColumnType } = require("./typeDetector");

/**
 * Calculate Pearson correlation between two numeric arrays.
 *
 * Formula:
 *
 *              Σ((x - x̄)(y - ȳ))
 * r = -----------------------------------------
 *     √(Σ(x - x̄)² × Σ(y - ȳ)²)
 *
 * Returns a value between -1 and +1.
 */
function pearsonCorrelation(xValues, yValues) {
    if (!Array.isArray(xValues) || !Array.isArray(yValues)) {
        return null;
    }

    if (xValues.length !== yValues.length || xValues.length < 2) {
        return null;
    }

    const pairs = [];

    for (let i = 0; i < xValues.length; i++) {
        const x = toNumber(xValues[i]);
        const y = toNumber(yValues[i]);

        if (x === null || y === null) {
            continue;
        }

        pairs.push([x, y]);
    }

    if (pairs.length < 2) {
        return null;
    }

    const x = pairs.map(pair => pair[0]);
    const y = pairs.map(pair => pair[1]);

    const xMean = x.reduce((sum, value) => sum + value, 0) / x.length;
    const yMean = y.reduce((sum, value) => sum + value, 0) / y.length;

    let numerator = 0;
    let xSquaredSum = 0;
    let ySquaredSum = 0;

    for (let i = 0; i < x.length; i++) {
        const xDifference = x[i] - xMean;
        const yDifference = y[i] - yMean;

        numerator += xDifference * yDifference;
        xSquaredSum += xDifference ** 2;
        ySquaredSum += yDifference ** 2;
    }

    const denominator = Math.sqrt(xSquaredSum * ySquaredSum);

    if (denominator === 0) {
        return null;
    }

    const correlation = numerator / denominator;

    return Number(correlation.toFixed(4));
}

/**
 * Get numeric columns from dataset.
 */
function getNumericColumns(records) {
    if (!Array.isArray(records) || records.length === 0) {
        return [];
    }

    const columns = Object.keys(records[0]);

    return columns.filter(column => {
        const values = records.map(row => row[column]);
        return detectColumnType(column, values) === "numeric";
    });
}

/**
 * Calculate correlation between two dataset columns.
 */
function calculateColumnCorrelation(records, columnA, columnB) {
    if (!Array.isArray(records) || records.length === 0) {
        return null;
    }

    if (!columnA || !columnB) {
        return null;
    }

    const xValues = records.map(row => row[columnA]);
    const yValues = records.map(row => row[columnB]);

    return pearsonCorrelation(xValues, yValues);
}

/**
 * Build a complete correlation matrix.
 *
 * Example:
 *
 * {
 *   salary: {
 *      age: 0.72,
 *      experience: 0.91
 *   },
 *   age: {
 *      salary: 0.72,
 *      experience: 0.68
 *   }
 * }
 */
function buildCorrelationMatrix(records, columns = null) {
    if (!Array.isArray(records) || records.length === 0) {
        return {};
    }

    const numericColumns = columns || getNumericColumns(records);

    const matrix = {};

    numericColumns.forEach(column => {
        matrix[column] = {};
    });

    for (let i = 0; i < numericColumns.length; i++) {
        for (let j = i; j < numericColumns.length; j++) {
            const columnA = numericColumns[i];
            const columnB = numericColumns[j];

            let correlation;

            if (columnA === columnB) {
                correlation = 1;
            } else {
                correlation = calculateColumnCorrelation(
                    records,
                    columnA,
                    columnB
                );
            }

            matrix[columnA][columnB] = correlation;

            if (!matrix[columnB]) {
                matrix[columnB] = {};
            }

            matrix[columnB][columnA] = correlation;
        }
    }

    return matrix;
}

/**
 * Convert correlation matrix into pair list.
 *
 * Example:
 *
 * [
 *   {
 *      column_a: "experience",
 *      column_b: "salary",
 *      correlation: 0.91
 *   }
 * ]
 */
function getCorrelationPairs(records, columns = null) {
    if (!Array.isArray(records) || records.length === 0) {
        return [];
    }

    const numericColumns = columns || getNumericColumns(records);
    const pairs = [];

    for (let i = 0; i < numericColumns.length; i++) {
        for (let j = i + 1; j < numericColumns.length; j++) {
            const columnA = numericColumns[i];
            const columnB = numericColumns[j];

            const correlation = calculateColumnCorrelation(
                records,
                columnA,
                columnB
            );

            if (correlation === null) {
                continue;
            }

            pairs.push({
                column_a: columnA,
                column_b: columnB,
                correlation,
                absolute_correlation: Number(
                    Math.abs(correlation).toFixed(4)
                ),
            });
        }
    }

    return pairs.sort(
        (a, b) => b.absolute_correlation - a.absolute_correlation
    );
}

/**
 * Get strong correlations.
 *
 * Default threshold:
 * |r| >= 0.7
 */
function getStrongCorrelations(records, threshold = 0.7) {
    const pairs = getCorrelationPairs(records);

    return pairs.filter(
        pair => pair.absolute_correlation >= threshold
    );
}

/**
 * Get positive correlations.
 */
function getPositiveCorrelations(records, threshold = 0.7) {
    const pairs = getCorrelationPairs(records);

    return pairs.filter(
        pair =>
            pair.correlation >= threshold
    );
}

/**
 * Get negative correlations.
 */
function getNegativeCorrelations(records, threshold = 0.7) {
    const pairs = getCorrelationPairs(records);

    return pairs.filter(
        pair =>
            pair.correlation <= -threshold
    );
}

/**
 * Get the strongest relationship in the dataset.
 */
function getStrongestCorrelation(records) {
    const pairs = getCorrelationPairs(records);

    if (pairs.length === 0) {
        return null;
    }

    return pairs[0];
}

/**
 * Build a complete correlation analysis.
 */
function analyzeCorrelations(records, threshold = 0.7) {
    if (!Array.isArray(records) || records.length === 0) {
        return {
            numeric_columns: [],
            matrix: {},
            pairs: [],
            strong_correlations: [],
            positive_correlations: [],
            negative_correlations: [],
            strongest_correlation: null,
        };
    }

    const numericColumns = getNumericColumns(records);

    const matrix = buildCorrelationMatrix(
        records,
        numericColumns
    );

    const pairs = getCorrelationPairs(
        records,
        numericColumns
    );

    const strongCorrelations = pairs.filter(
        pair =>
            pair.absolute_correlation >= threshold
    );

    const positiveCorrelations = pairs.filter(
        pair =>
            pair.correlation >= threshold
    );

    const negativeCorrelations = pairs.filter(
        pair =>
            pair.correlation <= -threshold
    );

    return {
        numeric_columns: numericColumns,
        matrix,
        pairs,
        strong_correlations: strongCorrelations,
        positive_correlations: positiveCorrelations,
        negative_correlations: negativeCorrelations,
        strongest_correlation:
            pairs.length > 0 ? pairs[0] : null,
    };
}

module.exports = {
    pearsonCorrelation,
    getNumericColumns,
    calculateColumnCorrelation,
    buildCorrelationMatrix,
    getCorrelationPairs,
    getStrongCorrelations,
    getPositiveCorrelations,
    getNegativeCorrelations,
    getStrongestCorrelation,
    analyzeCorrelations,
};