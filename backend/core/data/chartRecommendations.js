/**
 * NEXORA AI - Chart Recommendation Engine
 *
 * Responsibility:
 * - Recommend suitable visualizations from dataset structure
 * - Detect column combinations for charts
 * - Generate chart configuration metadata
 *
 * This module does NOT:
 * - Read files
 * - Access MySQL
 * - Handle HTTP requests
 * - Generate AI responses
 */

const { detectColumnType } = require("./typeDetector");

/**
 * Date-related column-name patterns.
 *
 * IMPORTANT:
 * We intentionally use word-boundary style checks instead of
 * simple substring checks.
 *
 * Example:
 *   delivery_days
 *
 * must NOT become a date column merely because it contains "day".
 */
const DATE_NAME_PATTERNS = [
    "date",
    "datetime",
    "timestamp",
    "created_at",
    "updated_at",
    "deleted_at",
    "time",
    "year",
    "month",
];

/**
 * Identifier-like column-name patterns.
 *
 * Identifier columns should not automatically become dates even if
 * JavaScript happens to parse some numeric values as timestamps.
 */
const IDENTIFIER_NAME_PATTERNS = [
    "id",
    "identifier",
    "code",
    "key",
];

/**
 * Check whether a column name contains a meaningful date token.
 *
 * Examples:
 *   order_date       → true
 *   created_at       → true
 *   order_datetime   → true
 *   delivery_days    → false
 *   runtime_seconds  → false
 *   updated_price    → false
 */
function hasDateLikeName(column) {
    const name = String(column)
        .trim()
        .toLowerCase();

    const normalized = name
        .replace(/[\s\-]+/g, "_");

    const tokens = normalized
        .split("_")
        .filter(Boolean);

    return DATE_NAME_PATTERNS.some(pattern => {
        return tokens.includes(pattern);
    });
}

/**
 * Check whether a column name looks like an identifier.
 *
 * This is intentionally conservative.
 */
function isIdentifierLikeName(column) {
    const name = String(column)
        .trim()
        .toLowerCase();

    const normalized = name
        .replace(/[\s\-]+/g, "_");

    const tokens = normalized
        .split("_")
        .filter(Boolean);

    if (
        tokens.includes("id") ||
        tokens.includes("identifier")
    ) {
        return true;
    }

    /**
     * Examples:
     * customer_code
     * product_key
     * order_number
     */
    return IDENTIFIER_NAME_PATTERNS.some(pattern =>
        tokens.includes(pattern)
    );
}

/**
 * Strict date-format detection.
 *
 * We DO NOT use Date.parse() directly on arbitrary values.
 *
 * This prevents values such as:
 *   "5999"
 *   "1"
 *   "30"
 *   "4.5"
 *
 * from being incorrectly interpreted as dates.
 */
function matchesStrictDateFormat(value) {
    const text = String(value).trim();

    if (!text) {
        return false;
    }

    /**
     * ISO date:
     * 2026-10-08
     * 2026-10-08T14:30:00
     * 2026-10-08 14:30:00
     */
    const isoDatePattern =
        /^\d{4}-\d{2}-\d{2}(?:[T\s]\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/;

    /**
     * Common slash/dash date formats:
     * 08/10/2026
     * 08-10-2026
     * 10/08/2026
     */
    const dayMonthYearPattern =
        /^(?:\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4})$/;

    /**
     * Year-month:
     * 2026-10
     */
    const yearMonthPattern =
        /^\d{4}-\d{2}$/;

    /**
     * Month names:
     * Oct 8 2026
     * October 8, 2026
     * 8 Oct 2026
     */
    const monthNamePattern =
        /^(?:(?:\d{1,2}\s+)?(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)[,\s]+\d{4}|(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}[,\s]+\d{4})$/i;

    return (
        isoDatePattern.test(text) ||
        dayMonthYearPattern.test(text) ||
        yearMonthPattern.test(text) ||
        monthNamePattern.test(text)
    );
}

/**
 * Validate whether a value is actually a date.
 *
 * Strict format validation happens first.
 * Date.parse() is only used AFTER the value has passed
 * strict date-format validation.
 */
function isValidDateValue(value) {
    if (
        value === null ||
        value === undefined
    ) {
        return false;
    }

    const text = String(value).trim();

    if (!text) {
        return false;
    }

    if (!matchesStrictDateFormat(text)) {
        return false;
    }

    const timestamp = Date.parse(text);

    return !Number.isNaN(timestamp);
}

/**
 * Detect whether a column looks like a date/time column.
 *
 * Detection strategy:
 *
 * 1. Never treat numeric columns as dates automatically.
 * 2. Never use Date.parse() on arbitrary numeric strings.
 * 3. Use meaningful column-name hints.
 * 4. Validate actual values using strict date formats.
 * 5. Require a high percentage of valid date values.
 */
function isDateColumn(
    column,
    values = [],
    detectedType = null
) {
    const name = String(column)
        .trim()
        .toLowerCase();

    const normalizedName = name
        .replace(/[\s\-]+/g, "_");

    /**
     * If the data detector already knows this is numeric,
     * it should not automatically become a date.
     *
     * The exception is an explicit "year" column.
     */
    if (
        detectedType === "numeric" &&
        !normalizedName.split("_").includes("year")
    ) {
        return false;
    }

    /**
     * Identifier columns should not automatically become dates.
     */
    if (
        isIdentifierLikeName(column) &&
        !hasDateLikeName(column)
    ) {
        return false;
    }

    const validValues = values
        .filter(
            value =>
                value !== null &&
                value !== undefined
        )
        .map(value => String(value).trim())
        .filter(Boolean)
        .slice(0, 100);

    if (validValues.length === 0) {
        return false;
    }

    let validDates = 0;

    validValues.forEach(value => {
        if (isValidDateValue(value)) {
            validDates++;
        }
    });

    const dateRatio =
        validDates / validValues.length;

    /**
     * Explicit date-like column name:
     *
     * order_date
     * created_at
     * updated_at
     *
     * Still require actual valid date values.
     */
    if (hasDateLikeName(column)) {
        return dateRatio >= 0.8;
    }

    /**
     * For columns without date-like names, require an even
     * stronger evidence threshold.
     *
     * This prevents ordinary categorical/text columns from
     * accidentally becoming date columns.
     */
    return dateRatio >= 0.95;
}

/**
 * Build dataset column metadata.
 */
function getColumnMetadata(records) {
    if (
        !Array.isArray(records) ||
        records.length === 0
    ) {
        return [];
    }

    const columns = Object.keys(records[0]);

    return columns.map(column => {
        const values = records.map(
            row => row[column]
        );

        const type = detectColumnType(
            column,
            values
        );

        const uniqueValues = new Set(
            values
                .filter(
                    value =>
                        value !== null &&
                        value !== undefined &&
                        String(value).trim() !== ""
                )
                .map(value =>
                    String(value).trim()
                )
        ).size;

        return {
            name: column,
            type,
            unique_values: uniqueValues,
            is_date: isDateColumn(
                column,
                values,
                type
            ),
        };
    });
}

/**
 * Get numeric columns.
 *
 * Date columns are excluded even if a date detector or
 * upstream type detector represents them numerically.
 */
function getNumericColumns(metadata) {
    return metadata
        .filter(
            column =>
                column.type === "numeric" &&
                !column.is_date
        )
        .map(column => column.name);
}

/**
 * Get categorical columns.
 *
 * Date columns are excluded from categorical chart logic.
 */
function getCategoricalColumns(metadata) {
    return metadata
        .filter(
            column =>
                column.type === "categorical" &&
                !column.is_date
        )
        .map(column => column.name);
}

/**
 * Get date columns.
 */
function getDateColumns(metadata) {
    return metadata
        .filter(column => column.is_date)
        .map(column => column.name);
}

/**
 * Recommend charts for a dataset.
 */
function recommendCharts(records) {
    if (
        !Array.isArray(records) ||
        records.length === 0
    ) {
        return [];
    }

    const metadata =
        getColumnMetadata(records);

    const numericColumns =
        getNumericColumns(metadata);

    const categoricalColumns =
        getCategoricalColumns(metadata);

    const dateColumns =
        getDateColumns(metadata);

    const recommendations = [];

    /**
     * 1. Single numeric column
     * → Histogram
     */
    numericColumns.forEach(column => {
        recommendations.push({
            chart_type: "histogram",
            title: `${column} Distribution`,
            x_axis: column,
            y_axis: "frequency",
            columns: [column],
            reason:
                `Shows the distribution of ${column}.`,
            priority: 3,
        });
    });

    /**
     * 2. Categorical column
     * → Bar chart
     */
    categoricalColumns.forEach(column => {
        const metadataItem =
            metadata.find(
                item => item.name === column
            );

        if (
            metadataItem &&
            metadataItem.unique_values >= 2 &&
            metadataItem.unique_values <= 20
        ) {
            recommendations.push({
                chart_type: "bar",
                title: `${column} Distribution`,
                x_axis: column,
                y_axis: "count",
                columns: [column],
                aggregation: "count",
                reason:
                    `Compares the frequency of categories in ${column}.`,
                priority: 3,
            });
        }
    });

    /**
     * 3. Categorical + numeric
     * → Bar chart
     *
     * Avoid meaningless combinations where a numeric
     * column has extremely high cardinality.
     */
    categoricalColumns.forEach(
        categoryColumn => {
            const categoryMetadata =
                metadata.find(
                    item =>
                        item.name ===
                        categoryColumn
                );

            if (
                !categoryMetadata ||
                categoryMetadata.unique_values < 2 ||
                categoryMetadata.unique_values > 20
            ) {
                return;
            }

            numericColumns.forEach(
                numericColumn => {
                    recommendations.push({
                        chart_type: "bar",
                        title: `${numericColumn} by ${categoryColumn}`,
                        x_axis: categoryColumn,
                        y_axis: numericColumn,
                        aggregation: "mean",
                        columns: [
                            categoryColumn,
                            numericColumn,
                        ],
                        reason:
                            `Compares average ${numericColumn} across ${categoryColumn}.`,
                        priority: 5,
                    });
                }
            );
        }
    );

    /**
     * 4. Date + numeric
     * → Line chart
     *
     * ONLY genuine date columns are allowed here.
     *
     * This prevents:
     * unit_price_inr Over Time
     * quantity Over Time
     * delivery_days Over Time
     *
     * from being generated.
     */
    dateColumns.forEach(dateColumn => {
        numericColumns.forEach(
            numericColumn => {
                /**
                 * Defensive check:
                 * x and y must never be the same column.
                 */
                if (
                    dateColumn === numericColumn
                ) {
                    return;
                }

                recommendations.push({
                    chart_type: "line",
                    title: `${numericColumn} Over Time`,
                    x_axis: dateColumn,
                    y_axis: numericColumn,
                    aggregation: "mean",
                    columns: [
                        dateColumn,
                        numericColumn,
                    ],
                    reason:
                        `Shows how ${numericColumn} changes over time.`,
                    priority: 6,
                });
            }
        );
    });

    /**
     * 5. Numeric + numeric
     * → Scatter plot
     */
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
            const xColumn =
                numericColumns[i];

            const yColumn =
                numericColumns[j];

            if (
                xColumn === yColumn
            ) {
                continue;
            }

            recommendations.push({
                chart_type: "scatter",
                title: `${yColumn} vs ${xColumn}`,
                x_axis: xColumn,
                y_axis: yColumn,
                columns: [
                    xColumn,
                    yColumn,
                ],
                reason:
                    `Shows the relationship between ${xColumn} and ${yColumn}.`,
                priority: 4,
            });
        }
    }

    /**
     * 6. Multiple numeric columns
     * → Correlation heatmap
     */
    if (numericColumns.length >= 2) {
        recommendations.push({
            chart_type: "heatmap",
            title: "Correlation Heatmap",
            columns: numericColumns,
            reason:
                "Shows relationships between numeric variables.",
            priority: 7,
        });
    }

    /**
     * 7. Small categorical datasets
     * → Pie chart
     *
     * Pie charts are limited to low-cardinality
     * categorical variables because they become
     * difficult to interpret with many categories.
     */
    categoricalColumns.forEach(column => {
        const metadataItem =
            metadata.find(
                item => item.name === column
            );

        if (
            metadataItem &&
            metadataItem.unique_values >= 2 &&
            metadataItem.unique_values <= 8
        ) {
            recommendations.push({
                chart_type: "pie",
                title: `${column} Composition`,
                category: column,
                columns: [column],
                reason:
                    `Shows the proportional distribution of ${column}.`,
                priority: 2,
            });
        }
    });

    /**
     * Sort highest priority first.
     */
    recommendations.sort(
        (a, b) => b.priority - a.priority
    );

    /**
     * Remove duplicate chart definitions.
     */
    const unique = [];
    const seen = new Set();

    recommendations.forEach(chart => {
        const key = JSON.stringify({
            chart_type:
                chart.chart_type,
            columns:
                chart.columns,
            x_axis:
                chart.x_axis || null,
            y_axis:
                chart.y_axis || null,
        });

        if (!seen.has(key)) {
            seen.add(key);
            unique.push(chart);
        }
    });

    /**
     * Return maximum 30 recommendations.
     */
    return unique.slice(0, 30);
}

/**
 * Get only the highest-priority charts.
 */
function getTopChartRecommendations(
    records,
    limit = 10
) {
    return recommendCharts(records).slice(
        0,
        limit
    );
}

/**
 * Analyze visualization possibilities.
 */
function analyzeVisualizationOptions(
    records
) {
    const metadata =
        getColumnMetadata(records);

    const recommendations =
        recommendCharts(records);

    return {
        columns: metadata,

        numeric_columns:
            getNumericColumns(metadata),

        categorical_columns:
            getCategoricalColumns(metadata),

        date_columns:
            getDateColumns(metadata),

        recommendations,

        top_recommendations:
            recommendations.slice(0, 10),
    };
}

module.exports = {
    isDateColumn,
    getColumnMetadata,
    getNumericColumns,
    getCategoricalColumns,
    getDateColumns,
    recommendCharts,
    getTopChartRecommendations,
    analyzeVisualizationOptions,
};