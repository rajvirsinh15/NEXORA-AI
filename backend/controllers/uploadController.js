const db = require("../config/db");

const fs = require("fs");
const path = require("path");
const mammoth = require("mammoth");

// =====================================================
// HELPERS
// =====================================================

function parseCSVLine(line) {
    const result = [];

    let current = "";
    let insideQuotes = false;

    for (let i = 0; i < line.length; i++) {
        const char = line[i];

        if (char === '"') {
            if (
                insideQuotes &&
                line[i + 1] === '"'
            ) {
                current += '"';
                i++;
            } else {
                insideQuotes = !insideQuotes;
            }
        } else if (
            char === "," &&
            !insideQuotes
        ) {
            result.push(current.trim());
            current = "";
        } else {
            current += char;
        }
    }

    result.push(current.trim());

    return result;
}

// =====================================================
// PARSE CSV
// =====================================================

function parseCSV(filePath) {
    const content = fs.readFileSync(
        filePath,
        "utf8"
    );

    const lines = content
        .replace(/^\uFEFF/, "")
        .split(/\r?\n/)
        .filter(
            (line) => line.trim() !== ""
        );

    if (lines.length === 0) {
        return {
            headers: [],
            rows: [],
            rowCount: 0,
            columnCount: 0,
        };
    }

    const headers =
        parseCSVLine(lines[0]);

    const rows = lines
        .slice(1)
        .map((line) => {
            const values =
                parseCSVLine(line);

            const row = {};

            headers.forEach(
                (header, index) => {
                    row[header] =
                        values[index] ?? "";
                }
            );

            return row;
        });

    return {
        headers,
        rows,
        rowCount: rows.length,
        columnCount: headers.length,
    };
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

    const data =
        JSON.parse(content);

    let rows = [];

    if (Array.isArray(data)) {
        rows = data;
    } else if (
        data &&
        typeof data === "object"
    ) {
        if (
            Array.isArray(data.data)
        ) {
            rows = data.data;
        } else {
            rows = [data];
        }
    }

    const headers = [];

    rows.forEach((row) => {
        if (
            row &&
            typeof row === "object" &&
            !Array.isArray(row)
        ) {
            Object.keys(row).forEach(
                (key) => {
                    if (
                        !headers.includes(key)
                    ) {
                        headers.push(key);
                    }
                }
            );
        }
    });

    return {
        headers,
        rows,
        rowCount: rows.length,
        columnCount: headers.length,
    };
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

    return {
        headers: ["content"],
        rows: lines.map((line) => ({
            content: line,
        })),
        rowCount: lines.length,
        columnCount: 1,
        text,
    };
}

// =====================================================
// PROCESS DATASET
// =====================================================

async function processDataset(
    filePath,
    extension
) {
    switch (extension) {
        case "csv":
            return parseCSV(filePath);

        case "json":
            return parseJSON(filePath);

        case "docx":
            return await parseDOCX(
                filePath
            );

        default:
            throw new Error(
                "Unsupported dataset format."
            );
    }
}

// =====================================================
// RESOLVE DATASET FILE
// =====================================================

function resolveDatasetPath(
    storagePath
) {
    if (!storagePath) {
        return null;
    }

    const cleanPath =
        String(storagePath).trim();

    const possiblePaths = [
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
            path.basename(cleanPath)
        ),

        path.join(
            __dirname,
            "..",
            "uploads",
            "processed",
            path.basename(cleanPath)
        ),

        path.join(
            __dirname,
            "..",
            "storage",
            path.basename(cleanPath)
        ),

        path.join(
            __dirname,
            "..",
            "storage",
            "processed",
            path.basename(cleanPath)
        ),
    ];

    return (
        possiblePaths.find(
            (filePath) => {
                try {
                    return (
                        fs.existsSync(
                            filePath
                        ) &&
                        fs.statSync(
                            filePath
                        ).isFile()
                    );
                } catch {
                    return false;
                }
            }
        ) || null
    );
}

// =====================================================
// UPLOAD DATASET
// =====================================================
//
// IMPORTANT:
//
// Uploading a file does NOT mean:
//
// ❌ analyzed
// ❌ preprocessed
// ❌ analytics completed
// ❌ visualization completed
// ❌ ML ready
//
// It only creates the dataset.
//
// =====================================================

exports.uploadDataset = async (
    req,
    res
) => {
    let uploadedFilePath = null;

    try {
        // -------------------------------------------------
        // AUTHENTICATION
        // -------------------------------------------------

        if (!req.user) {
            return res.status(401).json({
                success: false,
                message:
                    "Authentication required.",
            });
        }

        // -------------------------------------------------
        // FILE CHECK
        // -------------------------------------------------

        if (!req.file) {
            return res.status(400).json({
                success: false,
                message:
                    "Please upload a dataset file.",
            });
        }

        const file = req.file;

        uploadedFilePath =
            file.path;

        // -------------------------------------------------
        // FILE INFORMATION
        // -------------------------------------------------

        const extension =
            path
                .extname(
                    file.originalname
                )
                .replace(".", "")
                .toLowerCase();

        const allowedExtensions = [
            "csv",
            "json",
            "docx",
        ];

        if (
            !allowedExtensions.includes(
                extension
            )
        ) {
            if (
                fs.existsSync(
                    uploadedFilePath
                )
            ) {
                fs.unlinkSync(
                    uploadedFilePath
                );
            }

            return res.status(400).json({
                success: false,
                message:
                    "Unsupported dataset format. Please upload CSV, JSON, or DOCX.",
            });
        }

        const datasetName =
            path.basename(
                file.originalname,
                path.extname(
                    file.originalname
                )
            );

        // -------------------------------------------------
        // OPTIONAL FILE VALIDATION
        // -------------------------------------------------
        //
        // We validate that the file is readable.
        //
        // This is NOT considered analysis.
        //
        // The actual Understand/Analyze workflow
        // happens after upload.
        //
        // -------------------------------------------------

        let basicMetadata = {
            rowCount: 0,
            columnCount: 0,
        };

        try {
            const parsed =
                await processDataset(
                    file.path,
                    extension
                );

            basicMetadata = {
                rowCount:
                    parsed.rowCount || 0,

                columnCount:
                    parsed.columnCount || 0,
            };
        } catch (processingError) {
            console.error(
                "❌ Dataset validation error:",
                processingError
            );

            if (
                fs.existsSync(
                    file.path
                )
            ) {
                fs.unlinkSync(
                    file.path
                );
            }

            return res.status(400).json({
                success: false,
                message:
                    "The uploaded file could not be read. Please check that it contains valid data.",
            });
        }

        // -------------------------------------------------
        // SAVE DATASET
        // -------------------------------------------------

        const [result] =
            await db.query(
                `
                INSERT INTO datasets
                (
                    user_id,
                    name,
                    original_filename,
                    file_type,
                    mime_type,
                    file_size,
                    storage_provider,
                    storage_path,
                    status,
                    processing_stage,
                    row_count,
                    column_count
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                `,
                [
                    req.user.id,

                    datasetName,

                    file.originalname,

                    extension,

                    file.mimetype,

                    file.size,

                    "local",

                    file.path,

                    // IMPORTANT
                    "uploaded",

                    // IMPORTANT
                    "upload_completed",

                    basicMetadata.rowCount,

                    basicMetadata.columnCount,
                ]
            );

        const datasetId =
            result.insertId;

        // -------------------------------------------------
        // CREATE UPLOAD JOB
        // -------------------------------------------------

        await db.query(
            `
            INSERT INTO dataset_jobs
            (
                dataset_id,
                job_type,
                status,
                started_at,
                completed_at
            )
            VALUES (?, 'upload', 'completed', NOW(), NOW())
            `,
            [datasetId]
        );

        // -------------------------------------------------
        // RESPONSE
        // -------------------------------------------------

        return res.status(201).json({
            success: true,

            message:
                "Dataset uploaded successfully. Continue to Understand Dataset.",

            nextStep:
                "understand",

            dataset: {
                id: datasetId,

                user_id:
                    req.user.id,

                name:
                    datasetName,

                original_filename:
                    file.originalname,

                file_type:
                    extension,

                mime_type:
                    file.mimetype,

                file_size:
                    file.size,

                row_count:
                    basicMetadata.rowCount,

                column_count:
                    basicMetadata.columnCount,

                status:
                    "uploaded",

                processing_stage:
                    "upload_completed",

                created_at:
                    new Date(),
            },
        });

    } catch (error) {
        console.error(
            "❌ Dataset upload error:",
            error
        );

        // -------------------------------------------------
        // CLEANUP FILE
        // -------------------------------------------------

        if (
            uploadedFilePath &&
            fs.existsSync(
                uploadedFilePath
            )
        ) {
            try {
                fs.unlinkSync(
                    uploadedFilePath
                );
            } catch (
                deleteError
            ) {
                console.error(
                    "❌ Failed to delete uploaded file:",
                    deleteError
                );
            }
        }

        return res.status(500).json({
            success: false,

            message:
                "Dataset upload failed.",

            error:
                process.env.NODE_ENV ===
                "development"
                    ? error.message
                    : undefined,
        });
    }
};

// =====================================================
// GET USER DATASETS
// =====================================================

exports.getDatasets = async (
    req,
    res
) => {
    try {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message:
                    "Authentication required.",
            });
        }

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
                    file_size,
                    storage_provider,
                    status,
                    processing_stage,
                    row_count,
                    column_count,
                    created_at,
                    updated_at
                FROM datasets
                WHERE user_id = ?
                ORDER BY created_at DESC
                `,
                [req.user.id]
            );

        return res.json({
            success: true,
            count:
                datasets.length,
            datasets,
        });

    } catch (error) {
        console.error(
            "❌ Get datasets error:",
            error
        );

        return res.status(500).json({
            success: false,
            message:
                "Failed to fetch datasets.",
        });
    }
};

// =====================================================
// GET SINGLE DATASET
// =====================================================

exports.getDataset = async (
    req,
    res
) => {
    try {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message:
                    "Authentication required.",
            });
        }

        const { id } =
            req.params;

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
                    file_size,
                    storage_provider,
                    storage_path,
                    status,
                    processing_stage,
                    row_count,
                    column_count,
                    created_at,
                    updated_at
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
            datasets.length === 0
        ) {
            return res.status(404).json({
                success: false,
                message:
                    "Dataset not found.",
            });
        }

        return res.json({
            success: true,
            dataset:
                datasets[0],
        });

    } catch (error) {
        console.error(
            "❌ Get dataset error:",
            error
        );

        return res.status(500).json({
            success: false,
            message:
                "Failed to fetch dataset.",
        });
    }
};

// =====================================================
// GET DATASET PREVIEW
// =====================================================
//
// This endpoint is used by:
//
// UNDERSTAND DATASET
//
// It does NOT mark the dataset as analyzed.
//
// =====================================================

exports.getDatasetPreview =
    async (
        req,
        res
    ) => {
        try {
            if (!req.user) {
                return res.status(401).json({
                    success: false,
                    message:
                        "Authentication required.",
                });
            }

            const { id } =
                req.params;

            const [datasets] =
                await db.query(
                    `
                    SELECT
                        id,
                        user_id,
                        name,
                        original_filename,
                        file_type,
                        storage_path,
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

            const resolvedPath =
                resolveDatasetPath(
                    dataset.storage_path
                );

            if (!resolvedPath) {
                return res.status(404).json({
                    success: false,
                    message:
                        "Dataset file could not be found.",
                });
            }

            const processedData =
                await processDataset(
                    resolvedPath,
                    dataset.file_type
                );

            // -------------------------------------------------
            // PREVIEW LIMIT
            // -------------------------------------------------

            const previewRows =
                processedData.rows.slice(
                    0,
                    50
                );

            return res.json({
                success: true,

                preview: {
                    headers:
                        processedData.headers,

                    rows:
                        previewRows,

                    totalRows:
                        processedData.rowCount,

                    totalColumns:
                        processedData.columnCount,
                },
            });

        } catch (error) {
            console.error(
                "❌ Dataset preview error:",
                error
            );

            return res.status(500).json({
                success: false,
                message:
                    "Failed to generate dataset preview.",
            });
        }
    };

// =====================================================
// DELETE DATASET
// =====================================================

exports.deleteDataset = async (
    req,
    res
) => {
    try {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message:
                    "Authentication required.",
            });
        }

        const { id } =
            req.params;

        const [datasets] =
            await db.query(
                `
                SELECT
                    id,
                    storage_path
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

        // -------------------------------------------------
        // DELETE DATABASE RECORD
        // -------------------------------------------------

        await db.query(
            `
            DELETE FROM datasets
            WHERE id = ?
            AND user_id = ?
            `,
            [
                id,
                req.user.id,
            ]
        );

        // -------------------------------------------------
        // DELETE PHYSICAL FILE
        // -------------------------------------------------

        const resolvedPath =
            resolveDatasetPath(
                dataset.storage_path
            );

        if (
            resolvedPath &&
            fs.existsSync(
                resolvedPath
            )
        ) {
            try {
                fs.unlinkSync(
                    resolvedPath
                );
            } catch (
                fileError
            ) {
                console.error(
                    "❌ File deletion error:",
                    fileError
                );
            }
        }

        return res.json({
            success: true,
            message:
                "Dataset deleted successfully.",
        });

    } catch (error) {
        console.error(
            "❌ Delete dataset error:",
            error
        );

        return res.status(500).json({
            success: false,
            message:
                "Failed to delete dataset.",
        });
    }
};