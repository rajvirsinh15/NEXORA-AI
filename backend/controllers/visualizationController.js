const fs = require("fs");
const path = require("path");
const csv = require("csv-parser");

const db = require("../config/db");

/*
=====================================================
 NEXORA AI
 VISUALIZATION CONTROLLER
=====================================================

Purpose:

1. Load dataset
2. Verify dataset ownership
3. Locate PROCESSED dataset first
4. Fallback to original when processed file doesn't exist
5. Detect column types
6. Detect identifiers
7. Detect date-like columns
8. Build filter metadata
9. Apply filters
10. Group data
11. Aggregate data
12. Generate chart-ready data
13. Protect frontend from huge responses
14. Support user-defined visualizations
15. Support dashboard builder

Supported charts:

- bar
- line
- histogram
- scatter
- pie

Supported aggregations:

- count
- sum
- average
- minimum
- maximum

Processed file naming:

original:
    nexora_employee_data.csv

processed:
    nexora_employee_data-processed.csv
=====================================================
*/


// =====================================================
// CONFIGURATION
// =====================================================

const MAX_CHART_POINTS = 100;
const MAX_SCATTER_POINTS = 5000;
const MAX_SAMPLE_ROWS = 5000;
const MAX_TOP_N = 100;
const MAX_FILTER_VALUES = 100;
const MAX_ROWS_TO_PROCESS = 1000000;


// =====================================================
// GET DATASET
// =====================================================

async function getDataset(datasetId, userId) {
    const [rows] = await db.execute(
        `
        SELECT
            id,
            user_id,
            name,
            original_filename,
            file_type,
            mime_type,
            file_size,
            storage_provider,
            storage_path,
            file_hash,
            status,
            processing_stage,
            row_count,
            column_count,
            missing_values,
            duplicate_rows,
            quality_score,
            error_message,
            created_at,
            updated_at
        FROM datasets
        WHERE id = ?
        LIMIT 1
        `,
        [datasetId]
    );

    if (!rows || rows.length === 0) {
        const error = new Error("Dataset not found.");
        error.status = 404;
        throw error;
    }

    const dataset = rows[0];

    // =================================================
    // SECURITY
    // =================================================

    if (
        userId &&
        dataset.user_id &&
        Number(dataset.user_id) !== Number(userId)
    ) {
        const error = new Error(
            "You are not authorized to access this dataset."
        );

        error.status = 403;

        throw error;
    }

    return dataset;
}


// =====================================================
// CHECK FILE
// =====================================================

function isFile(filePath) {
    try {
        return (
            fs.existsSync(filePath) &&
            fs.statSync(filePath).isFile()
        );
    } catch {
        return false;
    }
}


// =====================================================
// FIND ORIGINAL DATASET FILE
// =====================================================

function findOriginalDatasetFile(dataset) {
    if (!dataset.storage_path) {
        const error = new Error(
            "Dataset storage path is not available."
        );

        error.status = 404;

        throw error;
    }

    const storagePath = String(
        dataset.storage_path
    ).trim();

    const backendRoot = path.resolve(
        __dirname,
        ".."
    );

    const fileName = path.basename(
        storagePath
    );

    const possiblePaths = [
        // Exact database path
        storagePath,

        // backend + database path
        path.resolve(
            backendRoot,
            storagePath
        ),

        // current working directory
        path.resolve(
            process.cwd(),
            storagePath
        ),

        // backend/uploads
        path.join(
            backendRoot,
            "uploads",
            storagePath
        ),

        // backend/storage
        path.join(
            backendRoot,
            "storage",
            storagePath
        ),

        // filename fallback
        path.join(
            backendRoot,
            "uploads",
            fileName
        ),

        path.join(
            backendRoot,
            "storage",
            fileName
        ),
    ];

    const existingPath =
        possiblePaths.find(isFile);

    if (!existingPath) {
        const error = new Error(
            `Dataset file not found at storage_path: ${storagePath}`
        );

        error.status = 404;

        throw error;
    }

    return path.resolve(existingPath);
}


// =====================================================
// FIND PROCESSED DATASET FILE
// =====================================================

function findProcessedDatasetFile(dataset) {
    const originalPath =
        findOriginalDatasetFile(dataset);

    const parsed =
        path.parse(originalPath);

    const baseName =
        parsed.name;

    const extension =
        parsed.ext || ".csv";

    // =================================================
    // IF ALREADY PROCESSED
    // =================================================

    if (
        baseName.endsWith("-processed")
    ) {
        return {
            filePath: originalPath,
            isProcessed: true,
            source: "processed",
        };
    }

    // =================================================
    // EXPECTED PROCESSED NAME
    // =================================================

    const processedFileName =
        `${baseName}-processed${extension}`;

    const backendRoot = path.resolve(
        __dirname,
        ".."
    );

    const processedCandidates = [
        // Same directory as original
        path.join(
            parsed.dir,
            processedFileName
        ),

        // backend/uploads/processed
        path.join(
            backendRoot,
            "uploads",
            "processed",
            processedFileName
        ),

        // backend/storage/processed
        path.join(
            backendRoot,
            "storage",
            "processed",
            processedFileName
        ),

        // backend/uploads
        path.join(
            backendRoot,
            "uploads",
            processedFileName
        ),

        // backend/storage
        path.join(
            backendRoot,
            "storage",
            processedFileName
        ),
    ];

    const processedPath =
        processedCandidates.find(isFile);

    // =================================================
    // PROCESSED FILE FOUND
    // =================================================

    if (processedPath) {
        return {
            filePath:
                path.resolve(processedPath),

            isProcessed: true,

            source:
                "processed",
        };
    }

    // =================================================
    // FALLBACK TO ORIGINAL
    // =================================================

    return {
        filePath:
            originalPath,

        isProcessed:
            false,

        source:
            "original",
    };
}


// =====================================================
// NORMALIZE VALUE
// =====================================================

function normalizeValue(value) {
    if (
        value === null ||
        value === undefined
    ) {
        return null;
    }

    if (
        typeof value === "string"
    ) {
        const trimmed =
            value.trim();

        if (
            trimmed === "" ||
            trimmed.toLowerCase() === "null" ||
            trimmed.toLowerCase() === "undefined" ||
            trimmed.toLowerCase() === "nan" ||
            trimmed.toLowerCase() === "na" ||
            trimmed.toLowerCase() === "n/a"
        ) {
            return null;
        }

        return trimmed;
    }

    return value;
}


// =====================================================
// TO NUMBER
// =====================================================

function toNumber(value) {
    if (
        value === null ||
        value === undefined ||
        value === ""
    ) {
        return null;
    }

    const cleaned =
        String(value)
            .replace(/,/g, "")
            .replace(/[$₹€£]/g, "")
            .replace(/%/g, "")
            .trim();

    if (cleaned === "") {
        return null;
    }

    const number =
        Number(cleaned);

    if (
        !Number.isFinite(number)
    ) {
        return null;
    }

    return number;
}


// =====================================================
// ROUND NUMBER
// =====================================================

function roundNumber(
    value,
    decimals = 4
) {
    if (
        typeof value !== "number" ||
        !Number.isFinite(value)
    ) {
        return value;
    }

    const factor =
        Math.pow(
            10,
            decimals
        );

    return (
        Math.round(
            value * factor
        ) / factor
    );
}


// =====================================================
// READ CSV
// =====================================================

function readCSV(filePath) {
    return new Promise(
        (resolve, reject) => {
            const rows = [];

            const stream =
                fs.createReadStream(
                    filePath
                );

            stream
                .pipe(
                    csv()
                )
                .on(
                    "data",
                    (row) => {
                        if (
                            rows.length <
                            MAX_ROWS_TO_PROCESS
                        ) {
                            rows.push(row);
                        }
                    }
                )
                .on(
                    "end",
                    () => {
                        resolve(rows);
                    }
                )
                .on(
                    "error",
                    reject
                );
        }
    );
}


// =====================================================
// GET COLUMN NAMES
// =====================================================

function getColumnNames(rows) {
    if (
        !rows ||
        rows.length === 0
    ) {
        return [];
    }

    return Object.keys(
        rows[0]
    );
}


// =====================================================
// DATE DETECTION
// =====================================================

function looksLikeDate(value) {
    if (
        value === null ||
        value === undefined
    ) {
        return false;
    }

    const stringValue =
        String(value).trim();

    if (!stringValue) {
        return false;
    }

    // Don't treat normal numbers as dates
    if (
        /^-?\d+(\.\d+)?$/.test(
            stringValue
        )
    ) {
        return false;
    }

    const timestamp =
        Date.parse(
            stringValue
        );

    return !Number.isNaN(
        timestamp
    );
}


// =====================================================
// DETECT COLUMN TYPES
// =====================================================

function detectColumnTypes(
    rows,
    columns
) {
    const numeric = [];
    const categorical = [];
    const text = [];
    const date = [];
    const identifiers = [];

    for (
        const column of columns
    ) {
        const values =
            rows
                .map(
                    (row) =>
                        normalizeValue(
                            row[column]
                        )
                )
                .filter(
                    (value) =>
                        value !== null
                );

        if (
            values.length === 0
        ) {
            categorical.push(column);
            continue;
        }

        const numericValues =
            values.filter(
                (value) =>
                    toNumber(value) !== null
            );

        const numericRatio =
            numericValues.length /
            values.length;

        const uniqueValues =
            new Set(
                values.map(
                    (value) =>
                        String(value)
                )
            ).size;

        const dateValues =
            values.filter(
                (value) =>
                    looksLikeDate(value)
            );

        const dateRatio =
            dateValues.length /
            values.length;

        // =================================================
        // IDENTIFIER DETECTION
        // =================================================

        const normalizedName =
            column
                .toLowerCase()
                .replace(
                    /[\s_-]/g,
                    ""
                );

        const looksLikeIdentifier =
            (
                normalizedName === "id" ||
                normalizedName.endsWith("id") ||
                normalizedName.includes("identifier")
            ) &&
            uniqueValues >=
                Math.max(
                    2,
                    values.length * 0.9
                );

        if (
            looksLikeIdentifier
        ) {
            identifiers.push(column);
            continue;
        }

        // =================================================
        // DATE
        // =================================================

        if (
            dateRatio >= 0.8
        ) {
            date.push(column);
            continue;
        }

        // =================================================
        // NUMERIC
        // =================================================

        if (
            numericRatio >= 0.8
        ) {
            numeric.push(column);
            continue;
        }

        // =================================================
        // TEXT / HIGH CARDINALITY
        // =================================================

        if (
            uniqueValues >
            Math.max(
                50,
                rows.length * 0.5
            )
        ) {
            text.push(column);
            continue;
        }

        // =================================================
        // CATEGORICAL
        // =================================================

        categorical.push(column);
    }

    return {
        numeric,
        categorical,
        text,
        date,
        identifiers,
    };
}


// =====================================================
// GET FILTER METADATA
// =====================================================

function buildFilterMetadata(
    rows,
    detected,
    columns
) {
    const filters = [];

    for (
        const column of columns
    ) {
        const values =
            rows
                .map(
                    (row) =>
                        normalizeValue(
                            row[column]
                        )
                )
                .filter(
                    (value) =>
                        value !== null
                );

        const metadata = {
            column,

            type:
                "text",

            unique_values:
                new Set(
                    values.map(
                        (value) =>
                            String(value)
                    )
                ).size,

            total_values:
                values.length,
        };

        // =================================================
        // NUMERIC
        // =================================================

        if (
            detected.numeric.includes(
                column
            )
        ) {
            const numbers =
                values
                    .map(toNumber)
                    .filter(
                        (value) =>
                            value !== null
                    );

            metadata.type =
                "numeric";

            if (
                numbers.length > 0
            ) {
                metadata.min =
                    roundNumber(
                        Math.min(...numbers)
                    );

                metadata.max =
                    roundNumber(
                        Math.max(...numbers)
                    );
            }
        }

        // =================================================
        // DATE
        // =================================================

        else if (
            detected.date.includes(
                column
            )
        ) {
            metadata.type =
                "date";
        }

        // =================================================
        // CATEGORICAL
        // =================================================

        else if (
            detected.categorical.includes(
                column
            )
        ) {
            metadata.type =
                "categorical";

            const counts =
                new Map();

            values.forEach(
                (value) => {
                    const key =
                        String(value);

                    counts.set(
                        key,
                        (
                            counts.get(key) ||
                            0
                        ) + 1
                    );
                }
            );

            metadata.values =
                Array.from(
                    counts.entries()
                )
                    .sort(
                        (a, b) =>
                            b[1] - a[1]
                    )
                    .slice(
                        0,
                        MAX_FILTER_VALUES
                    )
                    .map(
                        ([
                            value,
                            count,
                        ]) => ({
                            value,
                            count,
                        })
                    );
        }

        filters.push(
            metadata
        );
    }

    return filters;
}


// =====================================================
// VALIDATE COLUMN
// =====================================================

function validateColumn(
    column,
    columns,
    label = "Column"
) {
    if (!column) {
        return;
    }

    if (
        !columns.includes(column)
    ) {
        const error =
            new Error(
                `${label} "${column}" does not exist in the dataset.`
            );

        error.status = 400;

        throw error;
    }
}


// =====================================================
// APPLY FILTERS
// =====================================================

function applyFilters(
    rows,
    filters
) {
    if (
        !filters ||
        typeof filters !== "object" ||
        Array.isArray(filters)
    ) {
        return rows;
    }

    return rows.filter(
        (row) => {
            return Object.entries(
                filters
            ).every(
                ([
                    column,
                    expected,
                ]) => {
                    const actual =
                        normalizeValue(
                            row[column]
                        );

                    // =================================================
                    // NULL
                    // =================================================

                    if (
                        expected === null ||
                        expected === undefined
                    ) {
                        return (
                            actual === null
                        );
                    }

                    // =================================================
                    // ARRAY
                    // =================================================

                    if (
                        Array.isArray(
                            expected
                        )
                    ) {
                        return expected
                            .map(
                                (value) =>
                                    String(
                                        value
                                    ).toLowerCase()
                            )
                            .includes(
                                String(
                                    actual
                                ).toLowerCase()
                            );
                    }

                    // =================================================
                    // OBJECT
                    // =================================================

                    if (
                        typeof expected ===
                        "object"
                    ) {
                        const numericActual =
                            toNumber(actual);

                        if (
                            expected.min !==
                            undefined
                        ) {
                            if (
                                numericActual ===
                                    null ||
                                numericActual <
                                    Number(
                                        expected.min
                                    )
                            ) {
                                return false;
                            }
                        }

                        if (
                            expected.max !==
                            undefined
                        ) {
                            if (
                                numericActual ===
                                    null ||
                                numericActual >
                                    Number(
                                        expected.max
                                    )
                            ) {
                                return false;
                            }
                        }

                        if (
                            expected.equals !==
                            undefined
                        ) {
                            return (
                                String(
                                    actual
                                ).toLowerCase() ===
                                String(
                                    expected.equals
                                ).toLowerCase()
                            );
                        }

                        return true;
                    }

                    // =================================================
                    // NORMAL VALUE
                    // =================================================

                    return (
                        String(
                            actual
                        ).toLowerCase() ===
                        String(
                            expected
                        ).toLowerCase()
                    );
                }
            );
        }
    );
}


// =====================================================
// AGGREGATE
// =====================================================

function aggregateValues(
    rows,
    aggregation,
    yColumn
) {
    // =================================================
    // COUNT
    // =================================================

    if (
        aggregation === "count"
    ) {
        return rows.length;
    }

    if (!yColumn) {
        return null;
    }

    const values =
        rows
            .map(
                (row) =>
                    toNumber(
                        row[yColumn]
                    )
            )
            .filter(
                (value) =>
                    value !== null
            );

    if (
        values.length === 0
    ) {
        return null;
    }

    // =================================================
    // SUM
    // =================================================

    if (
        aggregation === "sum"
    ) {
        return values.reduce(
            (total, value) =>
                total + value,
            0
        );
    }

    // =================================================
    // AVERAGE
    // =================================================

    if (
        aggregation === "average"
    ) {
        return (
            values.reduce(
                (total, value) =>
                    total + value,
                0
            ) /
            values.length
        );
    }

    // =================================================
    // MINIMUM
    // =================================================

    if (
        aggregation === "minimum"
    ) {
        return Math.min(
            ...values
        );
    }

    // =================================================
    // MAXIMUM
    // =================================================

    if (
        aggregation === "maximum"
    ) {
        return Math.max(
            ...values
        );
    }

    const error =
        new Error(
            `Unsupported aggregation: ${aggregation}`
        );

    error.status = 400;

    throw error;
}


// =====================================================
// GROUP + AGGREGATE
// =====================================================

function groupAndAggregate({
    rows,
    xColumn,
    yColumn,
    aggregation,
}) {
    const groups =
        new Map();

    for (
        const row of rows
    ) {
        const key =
            normalizeValue(
                row[xColumn]
            );

        if (
            key === null
        ) {
            continue;
        }

        const keyString =
            String(key);

        if (
            !groups.has(
                keyString
            )
        ) {
            groups.set(
                keyString,
                []
            );
        }

        groups
            .get(keyString)
            .push(row);
    }

    const result = [];

    for (
        const [
            key,
            groupRows,
        ] of groups.entries()
    ) {
        const value =
            aggregateValues(
                groupRows,
                aggregation,
                yColumn
            );

        result.push({
            label:
                key,

            value:
                roundNumber(
                    value
                ),

            count:
                groupRows.length,
        });
    }

    return result;
}


// =====================================================
// SAFE TOP N
// =====================================================

function getSafeTopN(
    topN
) {
    let value =
        Number(topN);

    if (
        !Number.isFinite(value)
    ) {
        value = 20;
    }

    return Math.min(
        Math.max(
            Math.floor(value),
            1
        ),
        MAX_TOP_N
    );
}


// =====================================================
// CHART RECOMMENDATIONS
// =====================================================

function buildChartRecommendations(
    detected
) {
    const charts = [];

    // =================================================
    // CATEGORICAL DISTRIBUTIONS
    // =================================================

    detected.categorical
        .slice(0, 8)
        .forEach(
            (column) => {
                charts.push({
                    type:
                        "bar",

                    column,

                    title:
                        `${column} Distribution`,
                });
            }
        );

    // =================================================
    // NUMERIC DISTRIBUTIONS
    // =================================================

    detected.numeric
        .slice(0, 6)
        .forEach(
            (column) => {
                charts.push({
                    type:
                        "histogram",

                    column,

                    title:
                        `${column} Distribution`,
                });
            }
        );

    // =================================================
    // NUMERIC RELATIONSHIP
    // =================================================

    if (
        detected.numeric.length >= 2
    ) {
        charts.push({
            type:
                "scatter",

            x:
                detected.numeric[0],

            y:
                detected.numeric[1],

            title:
                `${detected.numeric[0]} vs ${detected.numeric[1]}`,
        });
    }

    // =================================================
    // TIME SERIES
    // =================================================

    if (
        detected.date.length > 0 &&
        detected.numeric.length > 0
    ) {
        charts.push({
            type:
                "line",

            x:
                detected.date[0],

            y:
                detected.numeric[0],

            title:
                `${detected.numeric[0]} Trend`,
        });
    }

    // =================================================
    // PIE
    // =================================================

    if (
        detected.categorical.length > 0 &&
        detected.categorical.length <= 5
    ) {
        charts.push({
            type:
                "pie",

            column:
                detected.categorical[0],

            title:
                `${detected.categorical[0]} Share`,
        });
    }

    return charts;
}


// =====================================================
// GET VISUALIZATION INFO
// =====================================================

async function getVisualizationInfo(
    req,
    res,
    next
) {
    try {
        const datasetId =
            Number(
                req.params.id
            );

        if (
            !Number.isInteger(
                datasetId
            )
        ) {
            return res
                .status(400)
                .json({
                    success: false,

                    message:
                        "Invalid dataset ID.",
                });
        }

        const userId =
            req.user?.id ||
            req.user?.userId;

        // =================================================
        // LOAD DATASET
        // =================================================

        const dataset =
            await getDataset(
                datasetId,
                userId
            );

        // =================================================
        // FIND PROCESSED FILE
        // =================================================

        const fileInfo =
            findProcessedDatasetFile(
                dataset
            );

        console.log(
            "📊 Visualization source:",
            fileInfo.filePath
        );

        console.log(
            "📊 Visualization source type:",
            fileInfo.source
        );

        // =================================================
        // READ DATA
        // =================================================

        const rows =
            await readCSV(
                fileInfo.filePath
            );

        // =================================================
        // EMPTY DATA
        // =================================================

        if (
            rows.length === 0
        ) {
            return res.json({
                success: true,

                dataset: {
                    id:
                        dataset.id,

                    name:
                        dataset.name,

                    original_filename:
                        dataset.original_filename,

                    status:
                        dataset.status,

                    processing_stage:
                        dataset.processing_stage,

                    rows: 0,

                    columns: 0,

                    visualization_source:
                        fileInfo.source,
                },

                columns: {
                    all: [],
                    numeric: [],
                    categorical: [],
                    text: [],
                    date: [],
                    identifiers: [],
                },

                filter_options: [],

                capabilities: {
                    aggregations: [
                        "count",
                        "sum",
                        "average",
                        "minimum",
                        "maximum",
                    ],

                    chart_types: [
                        "bar",
                        "line",
                        "histogram",
                        "scatter",
                        "pie",
                    ],

                    filtering: true,

                    grouping: true,

                    topN: true,

                    max_chart_points:
                        MAX_CHART_POINTS,

                    max_scatter_points:
                        MAX_SCATTER_POINTS,
                },

                recommendations: [],
            });
        }

        // =================================================
        // SAMPLE
        // =================================================

        const sampleRows =
            rows.slice(
                0,
                MAX_SAMPLE_ROWS
            );

        const columns =
            getColumnNames(
                sampleRows
            );

        const detected =
            detectColumnTypes(
                sampleRows,
                columns
            );

        const filterOptions =
            buildFilterMetadata(
                sampleRows,
                detected,
                columns
            );

        const recommendations =
            buildChartRecommendations(
                detected
            );

        return res.json({
            success: true,

            dataset: {
                id:
                    dataset.id,

                name:
                    dataset.name,

                original_filename:
                    dataset.original_filename,

                storage_provider:
                    dataset.storage_provider,

                status:
                    dataset.status,

                processing_stage:
                    dataset.processing_stage,

                rows:
                    rows.length,

                columns:
                    columns.length,

                visualization_source:
                    fileInfo.source,
            },

            columns: {
                all:
                    columns,

                numeric:
                    detected.numeric,

                categorical:
                    detected.categorical,

                text:
                    detected.text,

                date:
                    detected.date,

                identifiers:
                    detected.identifiers,
            },

            filter_options:
                filterOptions,

            capabilities: {
                aggregations: [
                    "count",
                    "sum",
                    "average",
                    "minimum",
                    "maximum",
                ],

                chart_types: [
                    "bar",
                    "line",
                    "histogram",
                    "scatter",
                    "pie",
                ],

                filtering: true,

                grouping: true,

                topN: true,

                max_chart_points:
                    MAX_CHART_POINTS,

                max_scatter_points:
                    MAX_SCATTER_POINTS,
            },

            recommendations,
        });
    } catch (error) {
        console.error(
            "❌ Visualization info error:",
            error
        );

        next(error);
    }
}


// =====================================================
// QUERY VISUALIZATION
// =====================================================

async function queryVisualization(
    req,
    res,
    next
) {
    try {
        const datasetId =
            Number(
                req.params.id
            );

        // =================================================
        // VALIDATE DATASET ID
        // =================================================

        if (
            !Number.isInteger(
                datasetId
            )
        ) {
            return res.status(400).json({
                success: false,
                message:
                    "Invalid dataset ID.",
            });
        }

        // =================================================
        // REQUEST BODY
        // =================================================

        const body =
            req.body || {};

        /*
        -----------------------------------------------------
        Accept both camelCase and snake_case.

        Example:

        xColumn
        x_column
        x

        yColumn
        y_column
        y

        chartType
        chart_type
        type
        -----------------------------------------------------
        */

        const rawChartType =
            body.chartType ??
            body.chart_type ??
            body.type ??
            "bar";

        const rawXColumn =
            body.xColumn ??
            body.x_column ??
            body.x ??
            null;

        const rawYColumn =
            body.yColumn ??
            body.y_column ??
            body.y ??
            null;

        const rawAggregation =
            body.aggregation ??
            body.aggregate ??
            body.aggregation_type ??
            "count";

        let filters =
            body.filters ??
            body.filter ??
            {};

        // =================================================
        // PARSE FILTER JSON STRING
        // =================================================

        if (
            typeof filters ===
            "string"
        ) {
            try {
                filters =
                    JSON.parse(
                        filters
                    );
            } catch {
                filters = {};
            }
        }

        if (
            !filters ||
            typeof filters !==
                "object" ||
            Array.isArray(filters)
        ) {
            filters = {};
        }

        const topN =
            body.topN ??
            body.top_n ??
            20;

        const sort =
            String(
                body.sort ??
                "desc"
            )
                .trim()
                .toLowerCase();

        let chartType =
            String(
                rawChartType
            )
                .trim()
                .toLowerCase();

        let xColumn =
            rawXColumn !== null &&
            rawXColumn !== undefined &&
            String(
                rawXColumn
            ).trim() !== ""
                ? String(
                      rawXColumn
                  ).trim()
                : null;

        let yColumn =
            rawYColumn !== null &&
            rawYColumn !== undefined &&
            String(
                rawYColumn
            ).trim() !== ""
                ? String(
                      rawYColumn
                  ).trim()
                : null;

        let aggregation =
            String(
                rawAggregation
            )
                .trim()
                .toLowerCase();

        const userId =
            req.user?.id ||
            req.user?.userId;

        // =================================================
        // DEBUG REQUEST
        // =================================================

        console.log(
            "================================================="
        );

        console.log(
            "📊 VISUALIZATION QUERY"
        );

        console.log(
            "📊 Dataset ID:",
            datasetId
        );

        console.log(
            "📊 Request body:",
            body
        );

        console.log(
            "📊 Parsed chart:",
            chartType
        );

        console.log(
            "📊 Parsed X:",
            xColumn
        );

        console.log(
            "📊 Parsed Y:",
            yColumn
        );

        console.log(
            "📊 Parsed aggregation:",
            aggregation
        );

        console.log(
            "================================================="
        );

        // =================================================
        // SUPPORTED CHART TYPES
        // =================================================

        const supportedChartTypes = [
            "bar",
            "line",
            "histogram",
            "scatter",
            "pie",
        ];

        if (
            !supportedChartTypes.includes(
                chartType
            )
        ) {
            return res.status(400).json({
                success: false,

                message:
                    `Unsupported chart type: ${chartType}`,

                supported_chart_types:
                    supportedChartTypes,
            });
        }

        // =================================================
        // SUPPORTED AGGREGATIONS
        // =================================================

        const supportedAggregations = [
            "count",
            "sum",
            "average",
            "minimum",
            "maximum",
        ];

        // Support common frontend names
        if (
            aggregation === "avg" ||
            aggregation === "mean"
        ) {
            aggregation =
                "average";
        }

        if (
            aggregation === "min"
        ) {
            aggregation =
                "minimum";
        }

        if (
            aggregation === "max"
        ) {
            aggregation =
                "maximum";
        }

        if (
            !supportedAggregations.includes(
                aggregation
            )
        ) {
            return res.status(400).json({
                success: false,

                message:
                    `Unsupported aggregation: ${aggregation}`,

                supported_aggregations:
                    supportedAggregations,
            });
        }

        // =================================================
        // LOAD DATASET
        // =================================================

        const dataset =
            await getDataset(
                datasetId,
                userId
            );

        // =================================================
        // FIND DATASET FILE
        // =================================================

        const fileInfo =
            findProcessedDatasetFile(
                dataset
            );

        console.log(
            "📊 Visualization file:",
            fileInfo.filePath
        );

        console.log(
            "📊 Visualization source:",
            fileInfo.source
        );

        // =================================================
        // READ CSV
        // =================================================

        const rows =
            await readCSV(
                fileInfo.filePath
            );

        // =================================================
        // EMPTY DATASET
        // =================================================

        if (
            rows.length === 0
        ) {
            return res.json({
                success: true,

                dataset: {
                    id:
                        dataset.id,

                    name:
                        dataset.name,

                    visualization_source:
                        fileInfo.source,
                },

                chart: {
                    type:
                        chartType,

                    xColumn,

                    yColumn,

                    aggregation,

                    filters,
                },

                data: [],

                total_rows: 0,

                filtered_rows: 0,

                returned_rows: 0,

                limited: false,
            });
        }

        // =================================================
        // GET COLUMNS
        // =================================================

        const columns =
            getColumnNames(
                rows
            );

        console.log(
            "📊 Dataset columns:",
            columns
        );

        // =================================================
        // DETECT TYPES
        // =================================================

        const sampleRows =
            rows.slice(
                0,
                MAX_SAMPLE_ROWS
            );

        const detected =
            detectColumnTypes(
                sampleRows,
                columns
            );

        console.log(
            "📊 Numeric columns:",
            detected.numeric
        );

        console.log(
            "📊 Categorical columns:",
            detected.categorical
        );

        console.log(
            "📊 Date columns:",
            detected.date
        );

        console.log(
            "📊 Text columns:",
            detected.text
        );

        // =================================================
        // AUTO SELECT COLUMNS
        //
        // This prevents frontend requests from failing
        // when xColumn / yColumn wasn't supplied.
        // =================================================

        // -------------------------------------------------
        // BAR
        // -------------------------------------------------

        if (
            chartType === "bar"
        ) {
            if (!xColumn) {
                xColumn =
                    detected.categorical[0] ||
                    detected.date[0] ||
                    detected.numeric[0] ||
                    columns[0] ||
                    null;
            }

            if (
                aggregation !== "count" &&
                !yColumn
            ) {
                yColumn =
                    detected.numeric.find(
                        (column) =>
                            column !==
                            xColumn
                    ) ||
                    detected.numeric[0] ||
                    null;
            }
        }

        // -------------------------------------------------
        // LINE
        // -------------------------------------------------

        if (
            chartType === "line"
        ) {
            if (!xColumn) {
                xColumn =
                    detected.date[0] ||
                    detected.categorical[0] ||
                    detected.numeric[0] ||
                    columns[0] ||
                    null;
            }

            if (
                aggregation !== "count" &&
                !yColumn
            ) {
                yColumn =
                    detected.numeric.find(
                        (column) =>
                            column !==
                            xColumn
                    ) ||
                    detected.numeric[0] ||
                    null;
            }
        }

        // -------------------------------------------------
        // HISTOGRAM
        // -------------------------------------------------

        if (
            chartType === "histogram"
        ) {
            if (!xColumn) {
                xColumn =
                    detected.numeric[0] ||
                    null;
            }
        }

        // -------------------------------------------------
        // SCATTER
        // -------------------------------------------------

        if (
            chartType === "scatter"
        ) {
            if (!xColumn) {
                xColumn =
                    detected.numeric[0] ||
                    null;
            }

            if (!yColumn) {
                yColumn =
                    detected.numeric.find(
                        (column) =>
                            column !==
                            xColumn
                    ) ||
                    detected.numeric[1] ||
                    null;
            }
        }

        // -------------------------------------------------
        // PIE
        // -------------------------------------------------

        if (
            chartType === "pie"
        ) {
            if (!xColumn) {
                xColumn =
                    detected.categorical[0] ||
                    detected.text[0] ||
                    columns[0] ||
                    null;
            }

            // Pie is always category count
            aggregation =
                "count";

            yColumn = null;
        }

        console.log(
            "📊 Final X:",
            xColumn
        );

        console.log(
            "📊 Final Y:",
            yColumn
        );

        console.log(
            "📊 Final aggregation:",
            aggregation
        );

        // =================================================
        // VALIDATE FINAL COLUMNS
        // =================================================

        if (
            chartType === "bar" ||
            chartType === "line"
        ) {
            if (!xColumn) {
                return res.status(400).json({
                    success: false,

                    message:
                        "No suitable X-axis column was found.",

                    available_columns:
                        columns,
                });
            }

            validateColumn(
                xColumn,
                columns,
                "X-axis column"
            );

            // COUNT does not require Y
            if (
                aggregation !== "count"
            ) {
                if (!yColumn) {
                    return res.status(400).json({
                        success: false,

                        message:
                            `No suitable numeric Y-axis column was found for ${aggregation}.`,

                        numeric_columns:
                            detected.numeric,

                        available_columns:
                            columns,
                    });
                }

                validateColumn(
                    yColumn,
                    columns,
                    "Y-axis column"
                );
            }
        }

        // =================================================
        // SCATTER VALIDATION
        // =================================================

        if (
            chartType === "scatter"
        ) {
            if (
                !xColumn ||
                !yColumn
            ) {
                return res.status(400).json({
                    success: false,

                    message:
                        "Scatter plot requires two numeric columns.",

                    numeric_columns:
                        detected.numeric,

                    available_columns:
                        columns,
                });
            }

            validateColumn(
                xColumn,
                columns,
                "X-axis column"
            );

            validateColumn(
                yColumn,
                columns,
                "Y-axis column"
            );
        }

        // =================================================
        // HISTOGRAM VALIDATION
        // =================================================

        let histogramColumn =
            null;

        if (
            chartType === "histogram"
        ) {
            histogramColumn =
                xColumn ||
                yColumn;

            if (
                !histogramColumn
            ) {
                return res.status(400).json({
                    success: false,

                    message:
                        "Histogram requires a numeric column.",

                    numeric_columns:
                        detected.numeric,

                    available_columns:
                        columns,
                });
            }

            validateColumn(
                histogramColumn,
                columns,
                "Histogram column"
            );
        }

        // =================================================
        // PIE VALIDATION
        // =================================================

        if (
            chartType === "pie"
        ) {
            if (!xColumn) {
                return res.status(400).json({
                    success: false,

                    message:
                        "Pie chart requires a category column.",

                    categorical_columns:
                        detected.categorical,

                    available_columns:
                        columns,
                });
            }

            validateColumn(
                xColumn,
                columns,
                "Pie category column"
            );
        }

        // =================================================
        // APPLY FILTERS
        // =================================================

        const filteredRows =
            applyFilters(
                rows,
                filters
            );

        console.log(
            "📊 Total rows:",
            rows.length
        );

        console.log(
            "📊 Filtered rows:",
            filteredRows.length
        );

        // =================================================
        // SAFE TOP N
        // =================================================

        const safeTopN =
            getSafeTopN(
                topN
            );

        // =================================================
        // SCATTER
        // =================================================

        if (
            chartType === "scatter"
        ) {
            const data =
                filteredRows
                    .map(
                        (row) => ({
                            x:
                                toNumber(
                                    row[
                                        xColumn
                                    ]
                                ),

                            y:
                                toNumber(
                                    row[
                                        yColumn
                                    ]
                                ),
                        })
                    )
                    .filter(
                        (point) =>
                            point.x !== null &&
                            point.y !== null
                    )
                    .slice(
                        0,
                        MAX_SCATTER_POINTS
                    );

            return res.json({
                success: true,

                dataset: {
                    id:
                        dataset.id,

                    name:
                        dataset.name,

                    visualization_source:
                        fileInfo.source,
                },

                chart: {
                    type:
                        chartType,

                    xColumn,

                    yColumn,

                    aggregation:
                        null,

                    filters,
                },

                data,

                total_rows:
                    rows.length,

                filtered_rows:
                    filteredRows.length,

                returned_rows:
                    data.length,

                limited:
                    filteredRows.length >
                    data.length,
            });
        }

        // =================================================
        // HISTOGRAM
        // =================================================

        if (
            chartType === "histogram"
        ) {
            const dataValues =
                filteredRows
                    .map(
                        (row) =>
                            toNumber(
                                row[
                                    histogramColumn
                                ]
                            )
                    )
                    .filter(
                        (value) =>
                            value !== null
                    );

            if (
                dataValues.length === 0
            ) {
                return res.json({
                    success: true,

                    dataset: {
                        id:
                            dataset.id,

                        name:
                            dataset.name,

                        visualization_source:
                            fileInfo.source,
                    },

                    chart: {
                        type:
                            chartType,

                        column:
                            histogramColumn,
                    },

                    data: [],

                    total_rows:
                        rows.length,

                    filtered_rows:
                        filteredRows.length,

                    returned_rows: 0,

                    limited: false,
                });
            }

            const min =
                Math.min(
                    ...dataValues
                );

            const max =
                Math.max(
                    ...dataValues
                );

            // =================================================
            // SAME VALUE
            // =================================================

            if (
                min === max
            ) {
                return res.json({
                    success: true,

                    dataset: {
                        id:
                            dataset.id,

                        name:
                            dataset.name,

                        visualization_source:
                            fileInfo.source,
                    },

                    chart: {
                        type:
                            chartType,

                        column:
                            histogramColumn,
                    },

                    data: [
                        {
                            binStart:
                                min,

                            binEnd:
                                max,

                            count:
                                dataValues.length,
                        },
                    ],

                    total_rows:
                        rows.length,

                    filtered_rows:
                        filteredRows.length,

                    returned_rows: 1,

                    limited: false,
                });
            }

            // =================================================
            // BUCKET COUNT
            // =================================================

            const bucketCount =
                Math.min(
                    30,
                    Math.max(
                        5,
                        Math.ceil(
                            Math.sqrt(
                                dataValues.length
                            )
                        )
                    )
                );

            const range =
                max - min;

            const bucketSize =
                range /
                bucketCount;

            const buckets =
                Array.from(
                    {
                        length:
                            bucketCount,
                    },
                    (_, index) => ({
                        binStart:
                            roundNumber(
                                min +
                                index *
                                bucketSize
                            ),

                        binEnd:
                            roundNumber(
                                index ===
                                    bucketCount - 1
                                    ? max
                                    : min +
                                    (index + 1) *
                                    bucketSize
                            ),

                        count: 0,
                    })
                );

            for (
                const value of dataValues
            ) {
                let index =
                    Math.floor(
                        (
                            value -
                            min
                        ) /
                        bucketSize
                    );

                if (
                    index >=
                    bucketCount
                ) {
                    index =
                        bucketCount - 1;
                }

                if (
                    index < 0
                ) {
                    index = 0;
                }

                buckets[
                    index
                ].count += 1;
            }

            return res.json({
                success: true,

                dataset: {
                    id:
                        dataset.id,

                    name:
                        dataset.name,

                    visualization_source:
                        fileInfo.source,
                },

                chart: {
                    type:
                        chartType,

                    column:
                        histogramColumn,
                },

                data:
                    buckets,

                total_rows:
                    rows.length,

                filtered_rows:
                    filteredRows.length,

                returned_rows:
                    buckets.length,

                limited: false,
            });
        }

        // =================================================
        // PIE
        // =================================================

        if (
            chartType === "pie"
        ) {
            const data =
                groupAndAggregate({
                    rows:
                        filteredRows,

                    xColumn,

                    yColumn:
                        undefined,

                    aggregation:
                        "count",
                });

            data.sort(
                (a, b) =>
                    (
                        Number(
                            b.value
                        ) || 0
                    ) -
                    (
                        Number(
                            a.value
                        ) || 0
                    )
            );

            const limitedData =
                data.slice(
                    0,
                    Math.min(
                        safeTopN,
                        MAX_CHART_POINTS
                    )
                );

            const total =
                limitedData.reduce(
                    (
                        sum,
                        item
                    ) =>
                        sum +
                        (
                            Number(
                                item.value
                            ) || 0
                        ),
                    0
                );

            const result =
                limitedData.map(
                    (item) => ({
                        ...item,

                        percentage:
                            total > 0
                                ? roundNumber(
                                    (
                                        Number(
                                            item.value
                                        ) /
                                        total
                                    ) *
                                    100,
                                    2
                                )
                                : 0,
                    })
                );

            return res.json({
                success: true,

                dataset: {
                    id:
                        dataset.id,

                    name:
                        dataset.name,

                    visualization_source:
                        fileInfo.source,
                },

                chart: {
                    type:
                        chartType,

                    xColumn,

                    yColumn:
                        null,

                    aggregation:
                        "count",

                    filters,

                    topN:
                        safeTopN,

                    sort,
                },

                data:
                    result,

                total_rows:
                    rows.length,

                filtered_rows:
                    filteredRows.length,

                groups_found:
                    data.length,

                groups_returned:
                    result.length,

                limited:
                    data.length >
                    result.length,
            });
        }

        // =================================================
        // BAR / LINE
        // =================================================

        const data =
            groupAndAggregate({
                rows:
                    filteredRows,

                xColumn,

                yColumn,

                aggregation,
            });

        // =================================================
        // SORT
        // =================================================

        if (
            sort === "asc"
        ) {
            data.sort(
                (a, b) =>
                    (
                        Number(
                            a.value
                        ) || 0
                    ) -
                    (
                        Number(
                            b.value
                        ) || 0
                    )
            );
        } else {
            data.sort(
                (a, b) =>
                    (
                        Number(
                            b.value
                        ) || 0
                    ) -
                    (
                        Number(
                            a.value
                        ) || 0
                    )
            );
        }

        // =================================================
        // LIMIT
        // =================================================

        const limitedData =
            data.slice(
                0,
                Math.min(
                    safeTopN,
                    MAX_CHART_POINTS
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

                visualization_source:
                    fileInfo.source,
            },

            chart: {
                type:
                    chartType,

                xColumn,

                yColumn,

                aggregation,

                filters,

                topN:
                    safeTopN,

                sort,
            },

            data:
                limitedData,

            total_rows:
                rows.length,

            filtered_rows:
                filteredRows.length,

            groups_found:
                data.length,

            groups_returned:
                limitedData.length,

            limited:
                data.length >
                limitedData.length,
        });

    } catch (error) {
        console.error(
            "❌ Visualization query error:"
        );

        console.error(
            error.message
        );

        console.error(
            error.stack
        );

        console.error(
            "❌ Request body:",
            req.body
        );

        next(error);
    }
}


// =====================================================
// GENERATE VISUALIZATION
// =====================================================

async function generateVisualization(
    req,
    res,
    next
) {
    try {
        return queryVisualization(
            req,
            res,
            next
        );
    } catch (error) {
        next(error);
    }
}


// =====================================================
// EXPORT
// =====================================================

module.exports = {
    getVisualizationInfo,
    queryVisualization,
    generateVisualization,
};