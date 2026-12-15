const fs = require("fs");
const path = require("path");
const { parse } = require("csv-parse/sync");

/**
 * NEXORA AI - Core Data Reader
 *
 * Responsibility:
 * - Resolve dataset file paths
 * - Validate file existence
 * - Detect supported file type
 * - Read CSV datasets
 * - Return normalized records
 *
 * This module does NOT:
 * - Analyze data
 * - Calculate statistics
 * - Detect correlations
 * - Generate insights
 * - Train ML models
 *
 * Those responsibilities belong to other core modules.
 */

// =====================================================
// SUPPORTED FILE TYPES
// =====================================================

const SUPPORTED_EXTENSIONS = {
    csv: ".csv",
};

// =====================================================
// RESOLVE FILE PATH
// =====================================================

function resolveFilePath(storagePath) {
    if (!storagePath) {
        throw new Error("Dataset storage path not found.");
    }

    let filePath = storagePath;

    // Convert relative storage paths to absolute paths.
    if (!path.isAbsolute(filePath)) {
        filePath = path.resolve(__dirname, "..", "..", filePath);
    }

    if (!fs.existsSync(filePath)) {
        throw new Error(`Dataset file does not exist: ${filePath}`);
    }

    const stats = fs.statSync(filePath);

    if (!stats.isFile()) {
        throw new Error("Dataset path does not point to a file.");
    }

    return filePath;
}

// =====================================================
// GET FILE EXTENSION
// =====================================================

function getFileExtension(filePath) {
    return path.extname(filePath).toLowerCase();
}

// =====================================================
// CHECK SUPPORTED FILE
// =====================================================

function isSupportedFile(filePath) {
    const extension = getFileExtension(filePath);

    return Object.values(SUPPORTED_EXTENSIONS).includes(
        extension
    );
}

// =====================================================
// READ CSV
// =====================================================

function readCSV(filePath) {
    const extension = getFileExtension(filePath);

    if (extension !== SUPPORTED_EXTENSIONS.csv) {
        throw new Error(
            "CSV reader received an unsupported file type."
        );
    }

    const content = fs.readFileSync(
        filePath,
        "utf8"
    );

    if (!content.trim()) {
        return [];
    }

    const records = parse(content, {
        columns: true,
        skip_empty_lines: true,
        bom: true,
        trim: true,
        relax_column_count: true,
    });

    return records;
}

// =====================================================
// READ DATASET
// =====================================================

function readDataset(filePath) {
    const resolvedPath = resolveFilePath(
        filePath
    );

    const extension =
        getFileExtension(resolvedPath);

    switch (extension) {
        case SUPPORTED_EXTENSIONS.csv:
            return readCSV(resolvedPath);

        default:
            throw new Error(
                `Unsupported dataset format: ${extension || "unknown"}`
            );
    }
}

// =====================================================
// GET DATASET METADATA
// =====================================================

function getFileMetadata(filePath) {
    const resolvedPath =
        resolveFilePath(filePath);

    const stats =
        fs.statSync(resolvedPath);

    return {
        file_path: resolvedPath,
        file_name:
            path.basename(resolvedPath),
        extension:
            getFileExtension(resolvedPath),
        size_bytes: stats.size,
        modified_at:
            stats.mtime.toISOString(),
    };
}

// =====================================================
// EXPORTS
// =====================================================

module.exports = {
    resolveFilePath,
    getFileExtension,
    isSupportedFile,
    readCSV,
    readDataset,
    getFileMetadata,
    SUPPORTED_EXTENSIONS,
};