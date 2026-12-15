
/**
 * NEXORA AI - Universal Data Statistics Engine
 *
 * Responsibilities:
 * - Descriptive statistics
 * - Mean, median, mode, minimum, maximum, sum and range
 * - Population and sample variance / standard deviation
 * - Quartiles, percentiles and IQR
 * - Skewness and excess kurtosis
 * - IQR-based outlier detection
 * - Numeric and categorical column analysis
 * - Frequency distributions and missing-value counts
 * - Optional integration with the Data Profiler
 *
 * This module does NOT:
 * - Read files
 * - Access databases
 * - Handle HTTP requests
 * - Generate AI responses
 */

function isMissing(value) {
    return (
        value === null ||
        value === undefined ||
        (typeof value === "string" && value.trim() === "")
    );
}

function isValidNumber(value) {
    if (
        isMissing(value) ||
        typeof value === "boolean"
    ) {
        return false;
    }

    if (
        typeof value !== "number" &&
        typeof value !== "string"
    ) {
        return false;
    }

    return Number.isFinite(Number(value));
}

function getValidNumbers(values) {
    if (!Array.isArray(values)) {
        return [];
    }

    return values
        .filter(isValidNumber)
        .map(Number);
}

// =====================================================
// MEAN
// =====================================================

function mean(values) {
    const valid = getValidNumbers(values);

    if (valid.length === 0) {
        return null;
    }

    return (
        valid.reduce((sum, value) => sum + value, 0) /
        valid.length
    );
}

// =====================================================
// QUANTILES AND MEDIAN
// Uses linear interpolation between observations.
// =====================================================

function quantile(sortedValues, probability) {
    if (
        !Array.isArray(sortedValues) ||
        sortedValues.length === 0
    ) {
        return null;
    }

    if (
        typeof probability !== "number" ||
        !Number.isFinite(probability) ||
        probability < 0 ||
        probability > 1
    ) {
        throw new Error(
            "Quantile probability must be between 0 and 1."
        );
    }

    const sorted = [...sortedValues].sort(
        (a, b) => a - b
    );

    const position =
        (sorted.length - 1) * probability;

    const lowerIndex = Math.floor(position);
    const upperIndex = Math.ceil(position);

    if (lowerIndex === upperIndex) {
        return sorted[lowerIndex];
    }

    const weight = position - lowerIndex;

    return (
        sorted[lowerIndex] * (1 - weight) +
        sorted[upperIndex] * weight
    );
}

function median(values) {
    const valid = getValidNumbers(values);

    return quantile(valid, 0.5);
}

function quartile(values, quartileNumber) {
    if (![1, 2, 3].includes(quartileNumber)) {
        throw new Error(
            "Quartile number must be 1, 2, or 3."
        );
    }

    return quantile(
        getValidNumbers(values),
        quartileNumber / 4
    );
}

// =====================================================
// MINIMUM AND MAXIMUM
// =====================================================

function min(values) {
    const valid = getValidNumbers(values);

    return valid.length > 0
        ? Math.min(...valid)
        : null;
}

function max(values) {
    const valid = getValidNumbers(values);

    return valid.length > 0
        ? Math.max(...valid)
        : null;
}

// =====================================================
// MODE
// Returns all values tied for the highest frequency.
// Returns [] when every valid value is unique.
// =====================================================

function mode(values) {
    if (!Array.isArray(values)) {
        return [];
    }

    const frequencies = new Map();
    const originalValues = new Map();

    for (const value of values) {
        if (isMissing(value)) {
            continue;
        }

        const key = String(value);

        frequencies.set(
            key,
            (frequencies.get(key) || 0) + 1
        );

        if (!originalValues.has(key)) {
            originalValues.set(key, value);
        }
    }

    if (frequencies.size === 0) {
        return [];
    }

    const highestFrequency = Math.max(
        ...frequencies.values()
    );

    if (highestFrequency === 1) {
        return [];
    }

    return Array.from(frequencies.entries())
        .filter(
            ([, frequency]) =>
                frequency === highestFrequency
        )
        .map(([key]) => originalValues.get(key));
}

// =====================================================
// VARIANCE AND STANDARD DEVIATION
// =====================================================

function variance(values, sample = false) {
    const valid = getValidNumbers(values);

    if (
        valid.length === 0 ||
        (sample && valid.length < 2)
    ) {
        return null;
    }

    const average = mean(valid);

    const squaredDifferenceSum = valid.reduce(
        (sum, value) =>
            sum + (value - average) ** 2,
        0
    );

    const divisor = sample
        ? valid.length - 1
        : valid.length;

    return squaredDifferenceSum / divisor;
}

function standardDeviation(values, sample = false) {
    const result = variance(values, sample);

    return result === null
        ? null
        : Math.sqrt(result);
}

// =====================================================
// IQR OUTLIER DETECTION
// Uses the 1.5 * IQR rule.
// =====================================================

function detectOutliers(values) {
    const valid = getValidNumbers(values);

    if (valid.length < 4) {
        return [];
    }

    const sorted = [...valid].sort(
        (a, b) => a - b
    );

    const q1 = quantile(sorted, 0.25);
    const q3 = quantile(sorted, 0.75);
    const iqr = q3 - q1;

    const lowerBound = q1 - 1.5 * iqr;
    const upperBound = q3 + 1.5 * iqr;

    return valid.filter(
        value =>
            value < lowerBound ||
            value > upperBound
    );
}

// =====================================================
// NUMERIC SUMMARY
// =====================================================

function summarizeNumeric(values) {
    const valid = getValidNumbers(values);

    if (valid.length === 0) {
        return null;
    }

    const sorted = [...valid].sort(
        (a, b) => a - b
    );

    const count = valid.length;
    const average = mean(valid);

    const q1 = quantile(sorted, 0.25);
    const q2 = quantile(sorted, 0.5);
    const q3 = quantile(sorted, 0.75);

    const populationVariance = variance(valid, false);
    const sampleVariance = variance(valid, true);

    const populationStd = standardDeviation(
        valid,
        false
    );

    const sampleStd = standardDeviation(
        valid,
        true
    );

    let skewness = null;
    let excessKurtosis = null;

    if (count >= 3 && populationStd > 0) {
        const thirdMoment = valid.reduce(
            (sum, value) =>
                sum + (value - average) ** 3,
            0
        ) / count;

        skewness =
            thirdMoment / populationStd ** 3;
    }

    if (count >= 4 && populationStd > 0) {
        const fourthMoment = valid.reduce(
            (sum, value) =>
                sum + (value - average) ** 4,
            0
        ) / count;

        excessKurtosis =
            fourthMoment / populationStd ** 4 - 3;
    }

    return {
        count,

        sum: valid.reduce(
            (total, value) => total + value,
            0
        ),

        mean: average,
        median: q2,
        mode: mode(valid),

        minimum: sorted[0],
        maximum: sorted[sorted.length - 1],

        range:
            sorted[sorted.length - 1] - sorted[0],

        population_variance: populationVariance,
        population_standard_deviation: populationStd,

        sample_variance: sampleVariance,
        sample_standard_deviation: sampleStd,

        q1,
        q2,
        q3,
        iqr: q3 - q1,

        percentiles: {
            p05: quantile(sorted, 0.05),
            p10: quantile(sorted, 0.10),
            p25: q1,
            p50: q2,
            p75: q3,
            p90: quantile(sorted, 0.90),
            p95: quantile(sorted, 0.95),
        },

        skewness,
        excess_kurtosis: excessKurtosis,

        outliers: detectOutliers(valid),
    };
}

// =====================================================
// NUMERIC COLUMN ANALYSIS
// =====================================================

function analyzeNumericColumn(records, columnName) {
    const values = [];
    let missingCount = 0;

    for (const record of records) {
        const value = record[columnName];

        if (isMissing(value)) {
            missingCount++;
            continue;
        }

        if (!isValidNumber(value)) {
            missingCount++;
            continue;
        }

        values.push(Number(value));
    }

    return {
        column: columnName,
        count: values.length,
        missing_values: missingCount,
        statistics: summarizeNumeric(values),
    };
}

// =====================================================
// CATEGORICAL COLUMN ANALYSIS
// =====================================================

function analyzeCategoricalColumn(records, columnName) {
    const frequencies = new Map();

    let missingCount = 0;
    let validCount = 0;

    for (const record of records) {
        const value = record[columnName];

        if (isMissing(value)) {
            missingCount++;
            continue;
        }

        validCount++;

        const key = String(value).trim();

        frequencies.set(
            key,
            (frequencies.get(key) || 0) + 1
        );
    }

    const frequencyTable = Array.from(
        frequencies.entries()
    )
        .map(([value, frequency]) => ({
            value,
            frequency,
            percentage: validCount > 0
                ? Number(
                    (
                        frequency /
                        validCount *
                        100
                    ).toFixed(4)
                )
                : 0,
        }))
        .sort(
            (a, b) =>
                b.frequency - a.frequency ||
                a.value.localeCompare(b.value)
        );

    return {
        column: columnName,
        count: validCount,
        missing_values: missingCount,
        unique_values: frequencies.size,

        mode: frequencyTable.length > 0
            ? frequencyTable[0].value
            : null,

        frequencies: frequencyTable,
    };
}

// =====================================================
// PROFILE CLASSIFICATION HELPERS
// =====================================================

function getProfileColumnNames(profile, type) {
    if (!profile || typeof profile !== "object") {
        return null;
    }

    const propertyByType = {
        numeric: "numeric_columns",
        categorical: "categorical_columns",
        text: "text_columns",
        identifier: "identifier_columns",
        empty: "empty_columns",
    };

    const property = propertyByType[type];

    if (!property || !Array.isArray(profile[property])) {
        return null;
    }

    return new Set(
        profile[property].map(column =>
            typeof column === "string"
                ? column
                : column?.name
        ).filter(Boolean)
    );
}

// =====================================================
// UNIVERSAL STATISTICS ANALYSIS
//
// Optional second argument:
// analyzeStatistics(records, profilerResult)
//
// If a profiler result is supplied, its classifications
// are authoritative. Text, identifiers and empty columns
// are not treated as categorical variables.
// =====================================================

function analyzeStatistics(records, profile = null) {
    if (!Array.isArray(records)) {
        throw new Error(
            "analyzeStatistics expects an array of records."
        );
    }

    if (records.length === 0) {
        return {
            summary: {
                rows: 0,
                columns: 0,
                numeric_columns: 0,
                categorical_columns: 0,
                text_columns: 0,
                identifier_columns: 0,
                empty_columns: 0,
            },

            numeric_analysis: [],
            categorical_analysis: [],
            excluded_columns: {
                text: [],
                identifier: [],
                empty: [],
            },
        };
    }

    for (const record of records) {
        if (
            record === null ||
            typeof record !== "object" ||
            Array.isArray(record)
        ) {
            throw new Error(
                "Every dataset record must be an object."
            );
        }
    }

    const columnNames = Array.from(
        new Set(
            records.flatMap(record =>
                Object.keys(record)
            )
        )
    );

    const profiledNumeric =
        getProfileColumnNames(profile, "numeric");

    const profiledCategorical =
        getProfileColumnNames(profile, "categorical");

    const profiledText =
        getProfileColumnNames(profile, "text");

    const profiledIdentifier =
        getProfileColumnNames(profile, "identifier");

    const profiledEmpty =
        getProfileColumnNames(profile, "empty");

    const numericColumns = [];
    const categoricalColumns = [];

    const textColumns = [];
    const identifierColumns = [];
    const emptyColumns = [];

    for (const columnName of columnNames) {
        // Use profiler classifications when available.
        if (profiledNumeric) {
            if (profiledNumeric.has(columnName)) {
                numericColumns.push(columnName);
            } else if (
                profiledCategorical?.has(columnName)
            ) {
                categoricalColumns.push(columnName);
            } else if (profiledText?.has(columnName)) {
                textColumns.push(columnName);
            } else if (
                profiledIdentifier?.has(columnName)
            ) {
                identifierColumns.push(columnName);
            } else if (profiledEmpty?.has(columnName)) {
                emptyColumns.push(columnName);
            } else {
                // Unknown profiler column: do not silently
                // classify it as categorical.
                textColumns.push(columnName);
            }

            continue;
        }

        // Backward-compatible inference when no profile
        // has been supplied.
        const observedValues = records
            .map(record => record[columnName])
            .filter(value => !isMissing(value));

        if (observedValues.length === 0) {
            emptyColumns.push(columnName);
            continue;
        }

        if (observedValues.every(isValidNumber)) {
            numericColumns.push(columnName);
        } else {
            // Without a profile, string columns cannot
            // reliably be separated into text, IDs or
            // categorical variables. Preserve the old
            // behavior and classify them as categorical.
            categoricalColumns.push(columnName);
        }
    }

    return {
        summary: {
            rows: records.length,
            columns: columnNames.length,

            numeric_columns: numericColumns.length,
            categorical_columns: categoricalColumns.length,

            text_columns: textColumns.length,
            identifier_columns: identifierColumns.length,
            empty_columns: emptyColumns.length,
        },

        numeric_analysis: numericColumns.map(
            columnName =>
                analyzeNumericColumn(records, columnName)
        ),

        categorical_analysis: categoricalColumns.map(
            columnName =>
                analyzeCategoricalColumn(records, columnName)
        ),

        excluded_columns: {
            text: textColumns,
            identifier: identifierColumns,
            empty: emptyColumns,
        },
    };
}

// =====================================================
// EXPORTS
// Preserve existing exports and expose new APIs.
// =====================================================

module.exports = {
    mean,
    median,
    standardDeviation,
    min,
    max,
    quartile,
    detectOutliers,
    mode,
    summarizeNumeric,

    analyzeStatistics,
    analyzeNumericColumn,
    analyzeCategoricalColumn,
    quantile,
    variance,
};
