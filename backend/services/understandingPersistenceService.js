const db = require("../config/db");

/**
 * NEXORA AI
 * Understanding + EDA Persistence Service
 *
 * Persists deterministic Data Engine results into MySQL.
 *
 * Tables:
 * - dataset_analysis
 * - dataset_columns
 * - dataset_quality
 * - dataset_visualizations
 *
 * Analysis types owned here:
 * - profile
 * - quality
 * - correlation
 * - eda
 * - ai_insight
 */

/* =========================================================
   HELPERS
========================================================= */

function safeJson(value) {
    if (value === undefined || value === null) {
        return {};
    }

    return value;
}

function toInteger(value, fallback = 0) {
    const number = Number(value);

    if (!Number.isFinite(number)) {
        return fallback;
    }

    return Math.trunc(number);
}

function toNullableNumber(value) {
    if (
        value === undefined ||
        value === null ||
        value === "" ||
        Number.isNaN(Number(value))
    ) {
        return null;
    }

    const number = Number(value);

    return Number.isFinite(number)
        ? number
        : null;
}

function toBooleanInt(value) {
    return value ? 1 : 0;
}


/* =========================================================
   DETECT COLUMN TYPE
========================================================= */

function detectColumnType(column) {
    const type =
        column?.data_type ||
        column?.dtype ||
        column?.type ||
        column?.detected_type ||
        column?.semantic_type ||
        "";

    const normalized =
        String(type)
            .toLowerCase()
            .trim();

    if (
        normalized.includes("identifier") ||
        normalized.includes("id")
    ) {
        return "text";
    }

    if (
        normalized.includes("bool")
    ) {
        return "boolean";
    }

    if (
        normalized.includes("datetime") ||
        normalized.includes("timestamp")
    ) {
        return "datetime";
    }

    if (
        normalized === "date" ||
        normalized.includes("date")
    ) {
        return "date";
    }

    if (
        normalized.includes("int") ||
        normalized === "integer"
    ) {
        return "integer";
    }

    if (
        normalized.includes("float") ||
        normalized.includes("double") ||
        normalized.includes("decimal")
    ) {
        return "float";
    }

    if (
        normalized.includes("numeric") ||
        normalized.includes("number")
    ) {
        return "numeric";
    }

    if (
        normalized.includes("categor")
    ) {
        return "categorical";
    }

    if (
        normalized.includes("text") ||
        normalized.includes("string") ||
        normalized.includes("object")
    ) {
        return "text";
    }

    return "unknown";
}


/* =========================================================
   FIND COLUMN PROFILE
========================================================= */

function findColumnProfile(
    profile,
    columnName
) {
    if (!profile || !columnName) {
        return null;
    }

    if (Array.isArray(profile)) {
        return (
            profile.find(
                item =>
                    item?.column_name === columnName ||
                    item?.name === columnName
            ) || null
        );
    }

    if (Array.isArray(profile.columns)) {
        return (
            profile.columns.find(
                item =>
                    item?.column_name === columnName ||
                    item?.name === columnName
            ) || null
        );
    }

    if (
        profile.columns &&
        typeof profile.columns === "object"
    ) {
        return (
            profile.columns[columnName] ||
            null
        );
    }

    return null;
}


/* =========================================================
   NUMERIC PROFILE LOOKUP
========================================================= */

function findNumericProfile(
    numericProfiles,
    columnName
) {
    if (
        !numericProfiles ||
        !columnName
    ) {
        return null;
    }

    if (Array.isArray(numericProfiles)) {
        return (
            numericProfiles.find(
                item =>
                    item?.column_name === columnName ||
                    item?.name === columnName
            ) || null
        );
    }

    if (
        typeof numericProfiles === "object"
    ) {
        return (
            numericProfiles[columnName] ||
            null
        );
    }

    return null;
}


/* =========================================================
   EXTRACT NUMERIC STATISTICS
========================================================= */

function getColumnStatistics(
    column,
    numericProfile
) {
    const statistics =
        column?.statistics || {};

    return {
        min:
            numericProfile?.min ??
            numericProfile?.minimum ??
            statistics?.min ??
            statistics?.minimum ??
            column?.min ??
            column?.minimum ??
            null,

        max:
            numericProfile?.max ??
            numericProfile?.maximum ??
            statistics?.max ??
            statistics?.maximum ??
            column?.max ??
            column?.maximum ??
            null,

        mean:
            numericProfile?.mean ??
            statistics?.mean ??
            column?.mean ??
            null,

        median:
            numericProfile?.median ??
            statistics?.median ??
            column?.median ??
            null,

        standardDeviation:
            numericProfile?.std ??
            numericProfile?.standard_deviation ??
            numericProfile?.std_dev ??
            statistics?.std ??
            statistics?.standard_deviation ??
            statistics?.std_dev ??
            column?.std ??
            column?.standard_deviation ??
            null,
    };
}


/* =========================================================
   SAVE DATASET ANALYSIS RESULT
========================================================= */

async function saveDatasetAnalysis(
    connection,
    datasetId,
    analysisType,
    result
) {
    await connection.query(
        `
        INSERT INTO dataset_analysis
        (
            dataset_id,
            analysis_type,
            result
        )
        VALUES (?, ?, ?)
        `,
        [
            datasetId,
            analysisType,
            JSON.stringify(
                safeJson(result)
            ),
        ]
    );
}


/* =========================================================
   SAVE COLUMN INFORMATION
========================================================= */

async function saveDatasetColumns(
    connection,
    datasetId,
    profile,
    numericProfiles
) {
    let columns = [];

    if (
        profile?.columns &&
        Array.isArray(
            profile.columns
        )
    ) {
        columns =
            profile.columns;
    } else if (
        profile?.columns &&
        typeof profile.columns === "object"
    ) {
        columns =
            Object.entries(
                profile.columns
            ).map(
                ([name, value]) => ({
                    name,
                    ...(value || {}),
                })
            );
    }

    if (!columns.length) {
        return;
    }

    for (
        let index = 0;
        index < columns.length;
        index++
    ) {
        const column =
            columns[index];

        const columnName =
            column?.column_name ||
            column?.name;

        if (!columnName) {
            continue;
        }

        const detectedType =
            detectColumnType(
                column
            );

        const missingCount =
            toInteger(
                column?.missing_count ??
                column?.missing_values ??
                column?.missing ??
                column?.null_count ??
                0
            );

        const uniqueCount =
            toInteger(
                column?.unique_count ??
                column?.unique_values ??
                column?.unique ??
                column?.n_unique ??
                0
            );

        const numericProfile =
            findNumericProfile(
                numericProfiles,
                columnName
            );

        const statistics =
            getColumnStatistics(
                column,
                numericProfile
            );

        const nullable =
            column?.nullable !== undefined
                ? toBooleanInt(
                    column.nullable
                )
                : 1;

        await connection.query(
            `
            INSERT INTO dataset_columns
            (
                dataset_id,
                column_index,
                column_name,
                detected_type,
                nullable,
                missing_count,
                unique_count,
                min_value,
                max_value,
                mean_value,
                median_value,
                standard_deviation
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `,
            [
                datasetId,
                index,
                String(columnName),
                detectedType,
                nullable,
                missingCount,
                uniqueCount,

                toNullableNumber(
                    statistics.min
                ),

                toNullableNumber(
                    statistics.max
                ),

                toNullableNumber(
                    statistics.mean
                ),

                toNullableNumber(
                    statistics.median
                ),

                toNullableNumber(
                    statistics.standardDeviation
                ),
            ]
        );
    }
}


/* =========================================================
   DERIVE QUALITY METRICS
========================================================= */

function deriveProfileQualityMetrics(
    profile
) {
    const columns =
        Array.isArray(
            profile?.columns
        )
            ? profile.columns
            : [];

    let outlierValues = 0;
    let constantColumns = 0;

    for (const column of columns) {
        const outlierCount =
            toInteger(
                column?.outliers?.count ??
                column?.outlier_count ??
                column?.outlierCount ??
                0
            );

        outlierValues +=
            outlierCount;

        const uniqueCount =
            toInteger(
                column?.unique_values ??
                column?.unique_count ??
                column?.unique ??
                column?.n_unique ??
                0
            );

        if (
            uniqueCount === 1
        ) {
            constantColumns += 1;
        }
    }

    return {
        outlierValues,
        constantColumns,
    };
}


/* =========================================================
   SAVE DATASET QUALITY
========================================================= */

async function saveDatasetQuality(
    connection,
    datasetId,
    overview,
    quality,
    profile
) {
    const totalRows =
        toInteger(
            overview?.rows ??
            overview?.row_count ??
            overview?.total_rows ??
            0
        );

    const totalColumns =
        toInteger(
            overview?.columns ??
            overview?.column_count ??
            overview?.total_columns ??
            0
        );

    const missingValues =
        toInteger(
            quality?.missing_values ??
            quality?.missingValues ??
            quality?.total_missing ??
            0
        );

    const duplicateRows =
        toInteger(
            quality?.duplicate_rows ??
            quality?.duplicateRows ??
            quality?.duplicates ??
            0
        );

    const invalidValues =
        toInteger(
            quality?.invalid_values ??
            quality?.invalidValues ??
            0
        );

    const derivedMetrics =
        deriveProfileQualityMetrics(
            profile
        );

    const outlierValues =
        toInteger(
            quality?.outlier_values ??
            quality?.outlierValues ??
            quality?.outliers ??
            derivedMetrics.outlierValues
        );

    const constantColumns =
        toInteger(
            quality?.constant_columns ??
            quality?.constantColumns ??
            derivedMetrics.constantColumns
        );

    const qualityScore =
        toNullableNumber(
            quality?.quality_score ??
            quality?.qualityScore ??
            quality?.score
        );

    await connection.query(
        `
        INSERT INTO dataset_quality
        (
            dataset_id,
            total_rows,
            total_columns,
            missing_values,
            duplicate_rows,
            invalid_values,
            outlier_values,
            constant_columns,
            quality_score
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
            total_rows = VALUES(total_rows),
            total_columns = VALUES(total_columns),
            missing_values = VALUES(missing_values),
            duplicate_rows = VALUES(duplicate_rows),
            invalid_values = VALUES(invalid_values),
            outlier_values = VALUES(outlier_values),
            constant_columns = VALUES(constant_columns),
            quality_score = VALUES(quality_score)
        `,
        [
            datasetId,
            totalRows,
            totalColumns,
            missingValues,
            duplicateRows,
            invalidValues,
            outlierValues,
            constantColumns,
            qualityScore,
        ]
    );
}


/* =========================================================
   SAVE VISUALIZATION RECOMMENDATIONS
========================================================= */

async function saveDatasetVisualizations(
    connection,
    datasetId,
    visualization
) {
    let recommendations = [];

    if (
        Array.isArray(
            visualization
        )
    ) {
        recommendations =
            visualization;
    } else if (
        Array.isArray(
            visualization?.recommendations
        )
    ) {
        recommendations =
            visualization.recommendations;
    } else if (
        Array.isArray(
            visualization?.charts
        )
    ) {
        recommendations =
            visualization.charts;
    } else if (
        Array.isArray(
            visualization?.visualizations
        )
    ) {
        recommendations =
            visualization.visualizations;
    }

    if (!recommendations.length) {
        return;
    }

    for (
        let index = 0;
        index < recommendations.length;
        index++
    ) {
        const chart =
            recommendations[index];

        const title =
            chart?.title ||
            chart?.name ||
            `Recommended Chart ${index + 1}`;

        const chartType =
            chart?.chart_type ||
            chart?.chartType ||
            chart?.type ||
            "unknown";

        const xColumn =
            chart?.x_column ??
            chart?.xColumn ??
            chart?.x_axis ??
            chart?.xAxis ??
            null;

        const yColumn =
            chart?.y_column ??
            chart?.yColumn ??
            chart?.y_axis ??
            chart?.yAxis ??
            null;

        const configuration = {
            ...chart,
        };

        await connection.query(
            `
            INSERT INTO dataset_visualizations
            (
                dataset_id,
                title,
                chart_type,
                x_column,
                y_column,
                configuration
            )
            VALUES (?, ?, ?, ?, ?, ?)
            `,
            [
                datasetId,
                String(title),
                String(chartType),

                xColumn
                    ? String(xColumn)
                    : null,

                yColumn
                    ? String(yColumn)
                    : null,

                JSON.stringify(
                    configuration
                ),
            ]
        );
    }
}


/* =========================================================
   PERSIST COMPLETE UNDERSTANDING
========================================================= */

async function persistUnderstanding({
    datasetId,
    understanding,
}) {
    if (!datasetId) {
        throw new Error(
            "datasetId is required."
        );
    }

    if (!understanding) {
        throw new Error(
            "understanding result is required."
        );
    }

    const connection =
        await db.getConnection();

    try {
        await connection.beginTransaction();


        /* -------------------------------------------------
           DELETE ONLY UNDERSTANDING-OWNED RESULTS
        ------------------------------------------------- */

        await connection.query(
            `
            DELETE FROM dataset_analysis
            WHERE dataset_id = ?
              AND analysis_type IN (
                  'profile',
                  'quality',
                  'correlation',
                  'ai_insight'
              )
            `,
            [datasetId]
        );


        /* -------------------------------------------------
           REBUILD COLUMN INFORMATION
        ------------------------------------------------- */

        await connection.query(
            `
            DELETE FROM dataset_columns
            WHERE dataset_id = ?
            `,
            [datasetId]
        );


        /* -------------------------------------------------
           REBUILD VISUALIZATION INFORMATION
        ------------------------------------------------- */

        await connection.query(
            `
            DELETE FROM dataset_visualizations
            WHERE dataset_id = ?
            `,
            [datasetId]
        );


        /* -------------------------------------------------
           EXTRACT ENGINE OUTPUT
        ------------------------------------------------- */

        const overview =
            understanding?.overview || {};

        const profile =
            understanding?.profile || {};

        const quality =
            understanding?.quality || {};

        const correlations =
            understanding?.correlations || {};

        const visualization =
            understanding?.visualization || {};

        const insights =
            understanding?.insights || {};

        const numericProfiles =
            profile?.numeric_profiles ||
            profile?.numericProfiles ||
            profile?.numeric ||
            {};


        /* -------------------------------------------------
           1. PROFILE
        ------------------------------------------------- */

        await saveDatasetAnalysis(
            connection,
            datasetId,
            "profile",
            {
                overview,
                profile,
            }
        );


        /* -------------------------------------------------
           2. QUALITY
        ------------------------------------------------- */

        await saveDatasetAnalysis(
            connection,
            datasetId,
            "quality",
            quality
        );

        await saveDatasetQuality(
            connection,
            datasetId,
            overview,
            quality,
            profile
        );


        /* -------------------------------------------------
           3. CORRELATION
        ------------------------------------------------- */

        await saveDatasetAnalysis(
            connection,
            datasetId,
            "correlation",
            correlations
        );


        /* -------------------------------------------------
           4. AI / DETERMINISTIC INSIGHTS
        ------------------------------------------------- */

        await saveDatasetAnalysis(
            connection,
            datasetId,
            "ai_insight",
            insights
        );


        /* -------------------------------------------------
           5. COLUMN INFORMATION
        ------------------------------------------------- */

        await saveDatasetColumns(
            connection,
            datasetId,
            profile,
            numericProfiles
        );


        /* -------------------------------------------------
           6. VISUALIZATION RECOMMENDATIONS
        ------------------------------------------------- */

        await saveDatasetVisualizations(
            connection,
            datasetId,
            visualization
        );


        await connection.commit();

        return {
            success: true,

            dataset_id:
                datasetId,

            saved: {
                analysis_results: true,
                columns: true,
                quality: true,
                visualizations: true,
            },
        };

    } catch (error) {

        await connection.rollback();

        console.error(
            "❌ Understanding persistence failed:",
            error
        );

        throw error;

    } finally {

        connection.release();
    }
}


/* =========================================================
   PERSIST EDA RESULT
========================================================= */

/**
 * Persist the EDA result generated by dataEDA.js.
 *
 * EDA is stored independently from Understand-owned
 * profile/quality/correlation results.
 *
 * This allows:
 * - Understand to be rerun safely
 * - EDA to be rerun independently
 * - Future ML/statistics results to coexist
 */
async function persistEDA({
    datasetId,
    eda,
}) {
    if (!datasetId) {
        throw new Error(
            "datasetId is required."
        );
    }

    if (!eda) {
        throw new Error(
            "eda result is required."
        );
    }

    const connection =
        await db.getConnection();

    try {
        await connection.beginTransaction();


        /* -------------------------------------------------
           REMOVE PREVIOUS EDA RESULT
        ------------------------------------------------- */

        await connection.query(
            `
            DELETE FROM dataset_analysis
            WHERE dataset_id = ?
              AND analysis_type = 'eda'
            `,
            [datasetId]
        );


        /* -------------------------------------------------
           SAVE NEW EDA RESULT
        ------------------------------------------------- */

        await saveDatasetAnalysis(
            connection,
            datasetId,
            "eda",
            eda
        );


        await connection.commit();

        return {
            success: true,

            dataset_id:
                datasetId,

            saved: {
                eda: true,
            },
        };

    } catch (error) {

        await connection.rollback();

        console.error(
            "❌ EDA persistence failed:",
            error
        );

        throw error;

    } finally {

        connection.release();
    }
}


/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
    persistUnderstanding,
    persistEDA,
};