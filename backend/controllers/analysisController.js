const db = require("../config/db");

const fs = require("fs");
const path = require("path");

const { parse } = require("csv-parse/sync");
const mammoth = require("mammoth");

// =====================================================
// HELPERS
// =====================================================

function parseCSV(filePath) {
    const fileContent =
        fs.readFileSync(
            filePath,
            "utf8"
        );

    if (!fileContent.trim()) {
        throw new Error(
            "Dataset file is empty."
        );
    }

    return parse(
        fileContent,
        {
            columns: true,
            skip_empty_lines: true,
            bom: true,
            trim: true,
            relax_column_count: true,
        }
    );
}

// =====================================================
// PARSE JSON
// =====================================================

function parseJSON(filePath) {
    const content =
        fs.readFileSync(
            filePath,
            "utf8"
        );

    if (!content.trim()) {
        throw new Error(
            "Dataset file is empty."
        );
    }

    const data =
        JSON.parse(content);

    if (Array.isArray(data)) {
        return data;
    }

    if (
        data &&
        typeof data === "object" &&
        Array.isArray(data.data)
    ) {
        return data.data;
    }

    if (
        data &&
        typeof data === "object"
    ) {
        return [data];
    }

    return [];
}

// =====================================================
// PARSE DOCX
// =====================================================

async function parseDOCX(filePath) {
    const result =
        await mammoth.extractRawText({
            path: filePath,
        });

    const text =
        result.value || "";

    const lines = text
        .split(/\r?\n/)
        .map((line) =>
            line.trim()
        )
        .filter(Boolean);

    return lines.map((line) => ({
        content: line,
    }));
}

// =====================================================
// PROCESS DATASET
// =====================================================

async function processDataset(
    filePath,
    extension
) {
    switch (
        extension.toLowerCase()
    ) {
        case ".csv":
        case "csv":
            return parseCSV(
                filePath
            );

        case ".json":
        case "json":
            return parseJSON(
                filePath
            );

        case ".docx":
        case "docx":
            return await parseDOCX(
                filePath
            );

        default:
            throw new Error(
                `Unsupported dataset format: ${extension}`
            );
    }
}

// =====================================================
// RESOLVE FILE PATH
// =====================================================

function resolveDatasetPath(
    storagePath
) {
    if (!storagePath) {
        return null;
    }

    const cleanPath =
        String(storagePath).trim();

    const candidates = [
        cleanPath,

        path.resolve(
            __dirname,
            "..",
            cleanPath
        ),

        path.resolve(
            process.cwd(),
            cleanPath
        ),

        path.join(
            __dirname,
            "..",
            "uploads",
            path.basename(
                cleanPath
            )
        ),

        path.join(
            __dirname,
            "..",
            "storage",
            path.basename(
                cleanPath
            )
        ),

        path.join(
            __dirname,
            "..",
            "uploads",
            "processed",
            path.basename(
                cleanPath
            )
        ),

        path.join(
            __dirname,
            "..",
            "storage",
            "processed",
            path.basename(
                cleanPath
            )
        ),
    ];

    for (
        const candidate of candidates
    ) {
        try {
            if (
                fs.existsSync(
                    candidate
                ) &&
                fs.statSync(
                    candidate
                ).isFile()
            ) {
                return candidate;
            }
        } catch {
            // Continue checking
        }
    }

    return null;
}

// =====================================================
// SAFE VALUE
// =====================================================

function normalizeValue(
    value
) {
    if (
        value === null ||
        value === undefined
    ) {
        return "";
    }

    return String(value).trim();
}

// =====================================================
// DETECT DATA TYPE
// =====================================================

function detectDataType(
    values
) {
    const nonEmptyValues =
        values.filter(
            (value) =>
                normalizeValue(
                    value
                ) !== ""
        );

    if (
        nonEmptyValues.length === 0
    ) {
        return "empty";
    }

    let numericCount = 0;
    let dateCount = 0;

    for (
        const value of
        nonEmptyValues
    ) {
        const text =
            normalizeValue(
                value
            );

        // Numeric
        if (
            text !== "" &&
            Number.isFinite(
                Number(text)
            )
        ) {
            numericCount++;
        }

        // Date
        const parsedDate =
            Date.parse(text);

        if (
            !Number.isNaN(
                parsedDate
            )
        ) {
            dateCount++;
        }
    }

    if (
        numericCount ===
        nonEmptyValues.length
    ) {
        return "numeric";
    }

    if (
        dateCount ===
        nonEmptyValues.length
    ) {
        return "date";
    }

    const uniqueValues =
        new Set(
            nonEmptyValues.map(
                (value) =>
                    normalizeValue(
                        value
                    )
            )
        );

    // Low-cardinality text
    if (
        uniqueValues.size <= 20
    ) {
        return "categorical";
    }

    return "text";
}

// =====================================================
// NUMERIC STATISTICS
// =====================================================

function calculateNumericStatistics(
    values
) {
    const numbers =
        values
            .map((value) =>
                Number(value)
            )
            .filter(
                Number.isFinite
            );

    if (
        numbers.length === 0
    ) {
        return null;
    }

    const sorted =
        [...numbers].sort(
            (a, b) => a - b
        );

    const sum =
        numbers.reduce(
            (total, value) =>
                total + value,
            0
        );

    const mean =
        sum / numbers.length;

    const min =
        sorted[0];

    const max =
        sorted[
            sorted.length - 1
        ];

    let median;

    if (
        sorted.length % 2 === 0
    ) {
        const middle =
            sorted.length / 2;

        median =
            (
                sorted[
                    middle - 1
                ] +
                sorted[middle]
            ) / 2;
    } else {
        median =
            sorted[
                Math.floor(
                    sorted.length / 2
                )
            ];
    }

    return {
        min,

        max,

        mean: Number(
            mean.toFixed(2)
        ),

        median: Number(
            median.toFixed(2)
        ),
    };
}

// =====================================================
// TOP VALUES
// =====================================================

function calculateTopValues(
    values
) {
    const counts = {};

    values.forEach(
        (value) => {
            const normalized =
                normalizeValue(
                    value
                );

            if (
                normalized === ""
            ) {
                return;
            }

            counts[
                normalized
            ] =
                (
                    counts[
                        normalized
                    ] || 0
                ) + 1;
        }
    );

    return Object.entries(
        counts
    )
        .sort(
            (a, b) =>
                b[1] - a[1]
        )
        .slice(0, 10)
        .map(
            (
                [value, count]
            ) => ({
                value,
                count,
            })
        );
}

// =====================================================
// ANALYZE DATASET
// =====================================================

exports.analyzeDataset =
    async (
        req,
        res
    ) => {
        try {
            // =================================================
            // AUTHENTICATION
            // =================================================

            if (!req.user) {
                return res.status(401).json({
                    success: false,
                    message:
                        "Authentication required.",
                });
            }

            const { id } =
                req.params;

            // =================================================
            // GET DATASET
            // =================================================

            const [datasets] =
                await db.query(
                    `
                    SELECT
                        id,
                        user_id,
                        name,
                        original_filename,
                        file_type,
                        mime_type,
                        storage_path,
                        file_size,
                        status,
                        processing_stage,
                        row_count,
                        column_count
                    FROM datasets
                    WHERE id = ?
                    AND user_id = ?
                    LIMIT 1
                    `,
                    [
                        id,
                        req.user.id,
                    ]
                );

            if (
                !datasets ||
                datasets.length === 0
            ) {
                return res.status(404).json({
                    success: false,
                    message:
                        "Dataset not found.",
                });
            }

            const dataset =
                datasets[0];

            // =================================================
            // FILE PATH
            // =================================================

            const filePath =
                resolveDatasetPath(
                    dataset.storage_path
                );

            if (!filePath) {
                return res.status(404).json({
                    success: false,

                    message:
                        "Dataset file could not be found.",

                    path:
                        dataset.storage_path,
                });
            }

            // =================================================
            // EXTENSION
            // =================================================

            const extension =
                path
                    .extname(
                        dataset.original_filename ||
                        filePath
                    )
                    .toLowerCase();

            // =================================================
            // READ DATASET
            // =================================================

            let records;

            try {
                records =
                    await processDataset(
                        filePath,
                        extension
                    );
            } catch (
                processingError
            ) {
                console.error(
                    "❌ Dataset parsing error:",
                    processingError
                );

                return res.status(400).json({
                    success: false,

                    message:
                        "Unable to read the dataset.",

                    error:
                        processingError.message,
                });
            }

            if (
                !records ||
                records.length === 0
            ) {
                return res.status(400).json({
                    success: false,

                    message:
                        "No data rows found in the dataset.",
                });
            }

            // =================================================
            // VALID OBJECT ROWS
            // =================================================

            records =
                records.filter(
                    (row) =>
                        row &&
                        typeof row ===
                            "object" &&
                        !Array.isArray(
                            row
                        )
                );

            if (
                records.length === 0
            ) {
                return res.status(400).json({
                    success: false,

                    message:
                        "The dataset does not contain tabular records.",
                });
            }

            // =================================================
            // COLUMNS
            // =================================================

            const columns = [];

            records.forEach(
                (row) => {
                    Object.keys(
                        row
                    ).forEach(
                        (column) => {
                            if (
                                !columns.includes(
                                    column
                                )
                            ) {
                                columns.push(
                                    column
                                );
                            }
                        }
                    );
                }
            );

            const rowCount =
                records.length;

            const columnCount =
                columns.length;

            // =================================================
            // COLUMN ANALYSIS
            // =================================================

            const columnAnalysis =
                columns.map(
                    (
                        columnName
                    ) => {
                        const values =
                            records.map(
                                (row) =>
                                    row[
                                        columnName
                                    ]
                            );

                        const normalizedValues =
                            values.map(
                                normalizeValue
                            );

                        const nonEmptyValues =
                            normalizedValues.filter(
                                (value) =>
                                    value !==
                                    ""
                            );

                        const missingValues =
                            values.length -
                            nonEmptyValues.length;

                        const uniqueValues =
                            new Set(
                                nonEmptyValues
                            );

                        const dataType =
                            detectDataType(
                                values
                            );

                        let numericStatistics =
                            null;

                        if (
                            dataType ===
                            "numeric"
                        ) {
                            numericStatistics =
                                calculateNumericStatistics(
                                    nonEmptyValues
                                );
                        }

                        let topValues =
                            [];

                        if (
                            dataType ===
                                "categorical" ||
                            dataType ===
                                "text"
                        ) {
                            topValues =
                                calculateTopValues(
                                    values
                                );
                        }

                        return {
                            name:
                                columnName,

                            data_type:
                                dataType,

                            total_values:
                                values.length,

                            missing_values:
                                missingValues,

                            missing_percentage:
                                values.length >
                                0
                                    ? Number(
                                          (
                                              (
                                                  missingValues /
                                                  values.length
                                              ) *
                                              100
                                          ).toFixed(
                                              2
                                          )
                                      )
                                    : 0,

                            unique_values:
                                uniqueValues.size,

                            numeric_statistics:
                                numericStatistics,

                            top_values:
                                topValues,
                        };
                    }
                );

            // =================================================
            // DATA QUALITY
            // =================================================

            const totalCells =
                rowCount *
                columnCount;

            const totalMissing =
                columnAnalysis.reduce(
                    (
                        total,
                        column
                    ) =>
                        total +
                        column.missing_values,
                    0
                );

            const completeness =
                totalCells > 0
                    ? Number(
                          (
                              (
                                  (
                                      totalCells -
                                      totalMissing
                                  ) /
                                  totalCells
                              ) *
                              100
                          ).toFixed(2)
                      )
                    : 0;

            // =================================================
            // DUPLICATE ROWS
            // =================================================

            const uniqueRows =
                new Set();

            let duplicateRows = 0;

            records.forEach(
                (row) => {
                    const rowString =
                        JSON.stringify(
                            row
                        );

                    if (
                        uniqueRows.has(
                            rowString
                        )
                    ) {
                        duplicateRows++;
                    } else {
                        uniqueRows.add(
                            rowString
                        );
                    }
                }
            );

            // =================================================
            // FILE SIZE
            // =================================================

            const fileStats =
                fs.statSync(
                    filePath
                );

            const fileSize =
                fileStats.size;

            // =================================================
            // DATA QUALITY SCORE
            // =================================================

            const duplicatePercentage =
                rowCount > 0
                    ? (
                          duplicateRows /
                          rowCount
                      ) *
                      100
                    : 0;

            const qualityScore =
                Math.max(
                    0,
                    Math.min(
                        100,
                        completeness -
                            duplicatePercentage
                    )
                );

            // =================================================
            // UPDATE DATASET STATE
            // =================================================

            await db.query(
                `
                UPDATE datasets
                SET
                    row_count = ?,
                    column_count = ?,
                    file_size = ?,
                    missing_values = ?, duplicate_rows = ?,
                    status = 'analyzed',
                    processing_stage = 'analysis_completed',
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
                AND user_id = ?
                `,
                [
                    rowCount,
                    columnCount,
                    fileSize,
                    totalMissing, duplicateRows,
                    id,
                    req.user.id,
                ]
            );

            // =================================================
            // SUCCESS
            // =================================================

            return res.json({
                success: true,

                message:
                    "Dataset analysis completed successfully.",

                nextStep:
                    "preprocessing",

                dataset: {
                    id:
                        dataset.id,

                    name:
                        dataset.name,

                    original_filename:
                        dataset.original_filename,

                    rows:
                        rowCount,

                    columns:
                        columnCount,

                    file_size:
                        fileSize,

                    status:
                        "analyzed",

                    processing_stage:
                        "analysis_completed",

                    quality: {
                        score:
                            Number(
                                qualityScore.toFixed(
                                    2
                                )
                            ),

                        completeness,

                        missing_values:
                            totalMissing,

                        duplicate_rows:
                            duplicateRows,

                        duplicate_percentage:
                            Number(
                                duplicatePercentage.toFixed(
                                    2
                                )
                            ),
                    },

                    column_analysis:
                        columnAnalysis,
                },
            });
        } catch (error) {
            // =================================================
            // ERROR
            // =================================================

            console.error(
                "❌ DATASET ANALYSIS ERROR:",
                error
            );

            return res.status(500).json({
                success: false,

                message:
                    "Dataset analysis failed.",

                error:
                    process.env.NODE_ENV ===
                    "development"
                        ? error.message
                        : undefined,
            });
        }
    };