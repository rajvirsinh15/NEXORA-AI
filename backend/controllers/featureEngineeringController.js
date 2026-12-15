const db = require("../config/db");
const fs = require("fs");
const path = require("path");
const { parse } = require("csv-parse/sync");

// =====================================================
// NEXORA AI - FEATURE ENGINEERING CONTROLLER
// =====================================================

const MISSING_VALUES = new Set([
    "",
    "na",
    "n/a",
    "null",
    "none",
    "nan",
    "undefined",
]);

const ALLOWED_NUMERIC_OPERATIONS = new Set([
    "add",
    "subtract",
    "multiply",
    "divide",
    "power",
    "modulo",
]);

const ALLOWED_DATE_FEATURES = new Set([
    "year",
    "month",
    "day",
    "day_of_week",
    "quarter",
]);

const ALLOWED_CONDITION_OPERATORS = new Set([
    "gt",
    "gte",
    "lt",
    "lte",
    "eq",
    "neq",
]);

// =====================================================
// DATABASE HELPERS
// =====================================================

async function query(sql, params = []) {
    const [results] = await db.query(sql, params);
    return results;
}

async function getOwnedDataset(datasetId, userId) {
    const rows = await query(
        `SELECT *
         FROM datasets
         WHERE id = ? AND user_id = ?
         LIMIT 1`,
        [datasetId, userId]
    );

    return rows.length ? rows[0] : null;
}

// =====================================================
// FILE HELPERS
// =====================================================

function isMissing(value) {
    if (value === null || value === undefined) {
        return true;
    }

    return MISSING_VALUES.has(
        String(value).trim().toLowerCase()
    );
}

function resolveStoredPath(storagePath) {
    if (!storagePath || typeof storagePath !== "string") {
        throw new Error("Dataset storage path is missing.");
    }

    const backendRoot = path.resolve(__dirname, "..");
    const uploadsRoot = path.resolve(
        backendRoot,
        "uploads"
    );

    const normalizedPath = path.isAbsolute(storagePath)
        ? path.resolve(storagePath)
        : path.resolve(backendRoot, storagePath);

    const allowed =
        normalizedPath === uploadsRoot ||
        normalizedPath.startsWith(uploadsRoot + path.sep);

    if (!allowed) {
        throw new Error(
            "Dataset path is outside the permitted uploads directory."
        );
    }

    return normalizedPath;
}

function csvEscape(value) {
    if (value === null || value === undefined) {
        return "";
    }

    const text = String(value);

    if (/[",\r\n]/.test(text)) {
        return `"${text.replace(/"/g, '""')}"`;
    }

    return text;
}

function recordsToCsv(records, columns) {
    const header = columns.map(csvEscape).join(",");

    const rows = records.map((record) =>
        columns
            .map((column) => csvEscape(record[column]))
            .join(",")
    );

    return [header, ...rows].join("\n") + "\n";
}

function countMissing(records, columns) {
    let count = 0;

    for (const record of records) {
        for (const column of columns) {
            if (isMissing(record[column])) {
                count++;
            }
        }
    }

    return count;
}

function countDuplicates(records, columns) {
    const seen = new Set();
    let duplicates = 0;

    for (const record of records) {
        const key = JSON.stringify(
            columns.map((column) => {
                const value = record[column];

                return value === undefined ? null : value;
            })
        );

        if (seen.has(key)) {
            duplicates++;
        } else {
            seen.add(key);
        }
    }

    return duplicates;
}

function getNextColumnName(columns, requestedName) {
    let name = String(requestedName || "").trim();

    if (!name) {
        throw new Error(
            "A valid output column name is required."
        );
    }

    if (name.length > 120) {
        throw new Error(
            "Output column names cannot exceed 120 characters."
        );
    }

    if (columns.includes(name)) {
        throw new Error(
            `Column "${name}" already exists. Choose a different output name.`
        );
    }

    return name;
}

function getColumnValue(record, column) {
    if (!Object.prototype.hasOwnProperty.call(record, column)) {
        throw new Error(`Column "${column}" does not exist.`);
    }

    return record[column];
}

function toFiniteNumber(value, columnName) {
    if (isMissing(value)) {
        return null;
    }

    const number = Number(value);

    if (!Number.isFinite(number)) {
        throw new Error(
            `Column "${columnName}" contains a non-numeric value: "${value}".`
        );
    }

    return number;
}

function cleanNumericResult(value) {
    if (value === null || value === undefined) {
        return "";
    }

    if (!Number.isFinite(value)) {
        return "";
    }

    // Avoid unnecessarily long floating-point representations.
    return Number(value.toPrecision(14));
}

// =====================================================
// SOURCE VERSION HELPERS
// =====================================================

async function getLatestInput(dataset) {
    const versions = await query(
        `SELECT *
         FROM dataset_versions
         WHERE dataset_id = ? AND user_id = ?
         ORDER BY version_number DESC
         LIMIT 1`,
        [dataset.id, dataset.user_id]
    );

    let sourceVersion = null;
    let sourcePath;

    if (versions.length) {
        sourceVersion = versions[0];

        sourcePath = resolveStoredPath(
            sourceVersion.storage_path
        );
    } else {
        sourcePath = resolveStoredPath(
            dataset.storage_path
        );
    }

    if (!fs.existsSync(sourcePath)) {
        throw new Error(
            "The source dataset file could not be found."
        );
    }

    const extension = path.extname(sourcePath).toLowerCase();

    if (extension !== ".csv") {
        throw new Error(
            "Feature engineering currently supports CSV datasets only."
        );
    }

    const fileContent = fs.readFileSync(sourcePath, "utf8");

    const records = parse(fileContent, {
        columns: true,
        skip_empty_lines: true,
        bom: true,
        relax_column_count: false,
        trim: false,
    });

    const columns = records.length
        ? Object.keys(records[0])
        : [];

    if (!columns.length) {
        throw new Error(
            "The source CSV does not contain any columns."
        );
    }

    return {
        sourceVersion,
        sourcePath,
        records,
        columns,
    };
}

// =====================================================
// FEATURE ENGINEERING OPERATIONS
// =====================================================

function applyNumericFeature(
    records,
    columns,
    feature,
    report
) {
    const sourceColumn = String(
        feature.column || ""
    ).trim();

    const operation = String(
        feature.operation || feature.method || ""
    ).trim().toLowerCase();

    const outputColumn = getNextColumnName(
        columns,
        feature.outputColumn || feature.output_column
    );

    if (!columns.includes(sourceColumn)) {
        throw new Error(
            `Source column "${sourceColumn}" does not exist.`
        );
    }

    if (!ALLOWED_NUMERIC_OPERATIONS.has(operation)) {
        throw new Error(
            `Unsupported numeric operation "${operation}".`
        );
    }

    let secondColumn = null;
    let constant = null;

    if (feature.secondColumn || feature.second_column) {
        secondColumn = String(
            feature.secondColumn || feature.second_column
        ).trim();

        if (!columns.includes(secondColumn)) {
            throw new Error(
                `Second column "${secondColumn}" does not exist.`
            );
        }
    } else if (
        Object.prototype.hasOwnProperty.call(feature, "value")
    ) {
        constant = Number(feature.value);

        if (!Number.isFinite(constant)) {
            throw new Error(
                "The numeric value must be finite."
            );
        }
    } else if (
        ["add", "subtract", "multiply", "divide", "modulo"].includes(
            operation
        )
    ) {
        throw new Error(
            `Operation "${operation}" requires a secondColumn or numeric value.`
        );
    }

    let transformedCount = 0;
    let missingCount = 0;

    for (const record of records) {
        const first = toFiniteNumber(
            getColumnValue(record, sourceColumn),
            sourceColumn
        );

        const second = secondColumn
            ? toFiniteNumber(
                getColumnValue(record, secondColumn),
                secondColumn
            )
            : constant;

        if (first === null || second === null && (
            secondColumn ||
            ["add", "subtract", "multiply", "divide", "modulo"].includes(operation)
        )) {
            record[outputColumn] = "";
            missingCount++;
            continue;
        }

        let result;

        switch (operation) {
            case "add":
                result = first + second;
                break;

            case "subtract":
                result = first - second;
                break;

            case "multiply":
                result = first * second;
                break;

            case "divide":
                if (second === 0) {
                    record[outputColumn] = "";
                    missingCount++;
                    continue;
                }

                result = first / second;
                break;

            case "modulo":
                if (second === 0) {
                    record[outputColumn] = "";
                    missingCount++;
                    continue;
                }

                result = first % second;
                break;

            case "power":
                result = Math.pow(first, Number(feature.exponent ?? 2));

                if (!Number.isFinite(result)) {
                    record[outputColumn] = "";
                    missingCount++;
                    continue;
                }

                break;
        }

        record[outputColumn] = cleanNumericResult(result);
        transformedCount++;
    }

    columns.push(outputColumn);

    report.features.push({
        type: "numeric",
        source_column: sourceColumn,
        second_column: secondColumn,
        operation,
        output_column: outputColumn,
        values_created: transformedCount,
        missing_values_created: missingCount,
    });
}

// =====================================================
// DATE FEATURES
// =====================================================

function applyDateFeature(
    records,
    columns,
    feature,
    report
) {
    const sourceColumn = String(
        feature.column || ""
    ).trim();

    const dateFeature = String(
        feature.feature || feature.operation || ""
    ).trim().toLowerCase();

    const outputColumn = getNextColumnName(
        columns,
        feature.outputColumn || feature.output_column
    );

    if (!columns.includes(sourceColumn)) {
        throw new Error(
            `Date source column "${sourceColumn}" does not exist.`
        );
    }

    if (!ALLOWED_DATE_FEATURES.has(dateFeature)) {
        throw new Error(
            `Unsupported date feature "${dateFeature}".`
        );
    }

    let transformedCount = 0;
    let missingCount = 0;

    for (const record of records) {
        const value = record[sourceColumn];

        if (isMissing(value)) {
            record[outputColumn] = "";
            missingCount++;
            continue;
        }

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            throw new Error(
                `Column "${sourceColumn}" contains an invalid date: "${value}".`
            );
        }

        switch (dateFeature) {
            case "year":
                record[outputColumn] = date.getUTCFullYear();
                break;

            case "month":
                record[outputColumn] = date.getUTCMonth() + 1;
                break;

            case "day":
                record[outputColumn] = date.getUTCDate();
                break;

            case "day_of_week":
                record[outputColumn] = date.getUTCDay();
                break;

            case "quarter":
                record[outputColumn] =
                    Math.floor(date.getUTCMonth() / 3) + 1;
                break;
        }

        transformedCount++;
    }

    columns.push(outputColumn);

    report.features.push({
        type: "date",
        source_column: sourceColumn,
        feature: dateFeature,
        output_column: outputColumn,
        values_created: transformedCount,
        missing_values_created: missingCount,
    });
}

// =====================================================
// CONDITIONAL CATEGORICAL FEATURES
// =====================================================

function applyConditionalFeature(
    records,
    columns,
    feature,
    report
) {
    const sourceColumn = String(
        feature.column || ""
    ).trim();

    const operator = String(
        feature.operator || ""
    ).trim().toLowerCase();

    const outputColumn = getNextColumnName(
        columns,
        feature.outputColumn || feature.output_column
    );

    if (!columns.includes(sourceColumn)) {
        throw new Error(
            `Condition source column "${sourceColumn}" does not exist.`
        );
    }

    if (!ALLOWED_CONDITION_OPERATORS.has(operator)) {
        throw new Error(
            `Unsupported condition operator "${operator}".`
        );
    }

    const threshold = feature.value;

    if (threshold === undefined || threshold === null) {
        throw new Error(
            "A condition value is required."
        );
    }

    const trueLabel = String(
        feature.trueLabel ?? feature.true_label ?? "true"
    );

    const falseLabel = String(
        feature.falseLabel ?? feature.false_label ?? "false"
    );

    let transformedCount = 0;
    let missingCount = 0;

    for (const record of records) {
        const rawValue = record[sourceColumn];

        if (isMissing(rawValue)) {
            record[outputColumn] = "";
            missingCount++;
            continue;
        }

        let comparison;

        const numericValue = Number(rawValue);
        const numericThreshold = Number(threshold);

        if (
            Number.isFinite(numericValue) &&
            Number.isFinite(numericThreshold)
        ) {
            comparison = {
                left: numericValue,
                right: numericThreshold,
            };
        } else {
            comparison = {
                left: String(rawValue),
                right: String(threshold),
            };
        }

        let matches;

        switch (operator) {
            case "gt":
                matches = comparison.left > comparison.right;
                break;

            case "gte":
                matches = comparison.left >= comparison.right;
                break;

            case "lt":
                matches = comparison.left < comparison.right;
                break;

            case "lte":
                matches = comparison.left <= comparison.right;
                break;

            case "eq":
                matches = comparison.left === comparison.right;
                break;

            case "neq":
                matches = comparison.left !== comparison.right;
                break;
        }

        record[outputColumn] = matches
            ? trueLabel
            : falseLabel;

        transformedCount++;
    }

    columns.push(outputColumn);

    report.features.push({
        type: "conditional",
        source_column: sourceColumn,
        operator,
        value: threshold,
        output_column: outputColumn,
        true_label: trueLabel,
        false_label: falseLabel,
        values_created: transformedCount,
        missing_values_created: missingCount,
    });
}

// =====================================================
// MAIN FEATURE ENGINEERING CONTROLLER
// =====================================================

exports.engineerFeatures = async (req, res) => {
    let createdOutputPath = null;
    let createdReportPath = null;

    try {
        const datasetId = Number(req.params.id);
        const userId = Number(
            req.user?.id ?? req.user?.userId
        );

        if (
            !Number.isSafeInteger(datasetId) ||
            datasetId <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "A valid dataset ID is required.",
            });
        }

        if (!Number.isSafeInteger(userId) || userId <= 0) {
            return res.status(401).json({
                success: false,
                message: "Authenticated user information is missing.",
            });
        }

        const dataset = await getOwnedDataset(
            datasetId,
            userId
        );

        if (!dataset) {
            return res.status(404).json({
                success: false,
                message: "Dataset not found or access denied.",
            });
        }

        const body = req.body || {};

        const numericFeatures = Array.isArray(body.numericFeatures)
            ? body.numericFeatures
            : [];

        const dateFeatures = Array.isArray(body.dateFeatures)
            ? body.dateFeatures
            : [];

        const conditionalFeatures = Array.isArray(body.conditionalFeatures)
            ? body.conditionalFeatures
            : [];

        const totalFeatures =
            numericFeatures.length +
            dateFeatures.length +
            conditionalFeatures.length;

        if (totalFeatures === 0) {
            return res.status(400).json({
                success: false,
                message:
                    "Provide at least one numeric, date, or conditional feature.",
            });
        }

        if (totalFeatures > 100) {
            return res.status(400).json({
                success: false,
                message:
                    "A maximum of 100 features can be created per request.",
            });
        }

        const {
            sourceVersion,
            sourcePath,
            records,
            columns: originalColumns,
        } = await getLatestInput(dataset);

        const columns = [...originalColumns];

        const report = {
            dataset_id: datasetId,
            source_version: sourceVersion
                ? sourceVersion.version_number
                : null,
            created_at: new Date().toISOString(),
            original_row_count: records.length,
            original_column_count: columns.length,
            features: [],
        };

        for (const feature of numericFeatures) {
            applyNumericFeature(
                records,
                columns,
                feature,
                report
            );
        }

        for (const feature of dateFeatures) {
            applyDateFeature(
                records,
                columns,
                feature,
                report
            );
        }

        for (const feature of conditionalFeatures) {
            applyConditionalFeature(
                records,
                columns,
                feature,
                report
            );
        }

        const outputContent = recordsToCsv(
            records,
            columns
        );

        const uploadDirectory = path.dirname(sourcePath);

        const timestamp = Date.now();

        const sourceBaseName = path.basename(
            sourcePath,
            path.extname(sourcePath)
        );

        const versionRows = await query(
            `SELECT COALESCE(MAX(version_number), 0) AS max_version
             FROM dataset_versions
             WHERE dataset_id = ?`,
            [datasetId]
        );

        const versionNumber =
            Number(versionRows[0]?.max_version || 0) + 1;

        const outputFilename =
            `${sourceBaseName}-v${versionNumber}-features-${timestamp}.csv`;

        const reportFilename =
            `${sourceBaseName}-v${versionNumber}-features-${timestamp}-report.json`;

        createdOutputPath = path.join(
            uploadDirectory,
            outputFilename
        );

        createdReportPath = path.join(
            uploadDirectory,
            reportFilename
        );

        report.row_count = records.length;
        report.original_column_count = originalColumns.length;
        report.output_column_count = columns.length;
        report.columns = columns;
        report.missing_values = countMissing(
            records,
            columns
        );
        report.duplicate_rows = countDuplicates(
            records,
            columns
        );

        fs.writeFileSync(
            createdOutputPath,
            outputContent,
            "utf8"
        );

        fs.writeFileSync(
            createdReportPath,
            JSON.stringify(report, null, 2),
            "utf8"
        );

        const relativeOutputPath = path.relative(
            path.resolve(__dirname, ".."),
            createdOutputPath
        );

        const fileStats = fs.statSync(
            createdOutputPath
        );

        const insertResult = await query(
            `INSERT INTO dataset_versions (
                dataset_id,
                user_id,
                version_number,
                version_type,
                filename,
                storage_path,
                file_size,
                row_count,
                column_count,
                missing_values,
                duplicate_rows,
                processing_report
            ) VALUES (?, ?, ?, 'transformed', ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                datasetId,
                userId,
                versionNumber,
                outputFilename,
                relativeOutputPath,
                fileStats.size,
                records.length,
                columns.length,
                report.missing_values,
                report.duplicate_rows,
                JSON.stringify(report),
            ]
        );

        return res.status(200).json({
            success: true,
            message:
                "Feature engineering completed successfully.",
            dataset: {
                id: dataset.id,
                name: dataset.name,
                original_filename: dataset.original_filename,
            },
            result: {
                version_id: insertResult.insertId,
                version_number: versionNumber,
                version_type: "transformed",
                source_version: sourceVersion
                    ? {
                        id: sourceVersion.id,
                        version_number:
                            sourceVersion.version_number,
                        version_type:
                            sourceVersion.version_type,
                        filename: sourceVersion.filename,
                    }
                    : null,
                processed_filename: outputFilename,
                report_filename: reportFilename,
                row_count: records.length,
                original_column_count:
                    originalColumns.length,
                output_column_count: columns.length,
                missing_values: report.missing_values,
                duplicate_rows: report.duplicate_rows,
                features: report.features,
            },
        });
    } catch (error) {
        if (createdOutputPath && fs.existsSync(createdOutputPath)) {
            try {
                fs.unlinkSync(createdOutputPath);
            } catch (_) {
                // Preserve the original error.
            }
        }

        if (createdReportPath && fs.existsSync(createdReportPath)) {
            try {
                fs.unlinkSync(createdReportPath);
            } catch (_) {
                // Preserve the original error.
            }
        }

        console.error(
            "[Feature Engineering Error]",
            error.message
        );

        return res.status(
            /required|unsupported|does not exist|already exists|invalid|requires|must be|maximum/i.test(
                error.message
            )
                ? 400
                : 500
        ).json({
            success: false,
            message: error.message ||
                "Feature engineering failed.",
        });
    }
};