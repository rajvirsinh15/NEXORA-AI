
const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");

const {
    getStatisticalDataset,
} = require("../services/statisticalDatasetService");

// ============================================================
// ERROR HELPER
// ============================================================

function makeError(message, status = 400) {
    const error = new Error(message);
    error.status = status;
    return error;
}

// ============================================================
// PYTHON STATISTICAL ENGINE
// ============================================================

const ENGINE = path.join(
    __dirname,
    "..",
    "core",
    "statistics",
    "statistical_tests_engine.py"
);

function runStatisticalEngine(payload) {
    return new Promise((resolve, reject) => {
        if (!fs.existsSync(ENGINE)) {
            return reject(
                makeError(
                    `Statistical engine not found: ${ENGINE}`,
                    500
                )
            );
        }

        const pythonCommand =
            process.env.PYTHON_BIN ||
            (process.platform === "win32" ? "python" : "python3");

        const child = spawn(pythonCommand, [ENGINE], {
            cwd: path.join(__dirname, ".."),
            windowsHide: true,
        });

        let stdout = "";
        let stderr = "";
        let settled = false;

        child.stdout.on("data", (data) => {
            stdout += data.toString();
        });

        child.stderr.on("data", (data) => {
            stderr += data.toString();
        });

        child.on("error", (error) => {
            if (settled) return;
            settled = true;

            reject(
                makeError(
                    `Unable to start Python statistical engine: ${error.message}`,
                    500
                )
            );
        });

        child.on("close", (code) => {
            if (settled) return;
            settled = true;

            let response;

            try {
                response = JSON.parse(stdout);
            } catch {
                console.error(
                    "[NEXORA Statistics] Invalid JSON:",
                    stdout
                );

                console.error(
                    "[NEXORA Statistics] Python stderr:",
                    stderr
                );

                return reject(
                    makeError(
                        "Statistical engine returned invalid JSON.",
                        500
                    )
                );
            }

            if (code !== 0 || !response.success) {
                return reject(
                    makeError(
                        response.message ||
                            stderr.trim() ||
                            `Statistical engine exited with code ${code}.`,
                        400
                    )
                );
            }

            resolve(response.result);
        });

        child.stdin.on("error", (error) => {
            if (settled) return;
            settled = true;

            reject(
                makeError(
                    `Could not send request to Python: ${error.message}`,
                    500
                )
            );
        });

        child.stdin.end(JSON.stringify(payload));
    });
}

// ============================================================
// VALIDATION HELPERS
// ============================================================

function validateAlpha(alpha) {
    if (
        typeof alpha !== "number" ||
        !Number.isFinite(alpha) ||
        alpha <= 0 ||
        alpha >= 1
    ) {
        throw makeError("'alpha' must be a number between 0 and 1.");
    }

    return alpha;
}

function toFiniteNumber(value) {
    if (
        value === null ||
        value === undefined ||
        (typeof value === "string" && value.trim() === "") ||
        typeof value === "boolean"
    ) {
        return null;
    }

    const number = Number(value);
    return Number.isFinite(number) ? number : null;
}

function validateColumnName(columnName, fieldName) {
    if (
        typeof columnName !== "string" ||
        !columnName.trim()
    ) {
        throw makeError(`'${fieldName}' is required.`);
    }

    return columnName.trim();
}

function validateDistinctColumns(columnA, columnB, message) {
    if (columnA === columnB) {
        throw makeError(message);
    }
}

// ============================================================
// MANUAL STATISTICAL TESTS
// Supports existing and extended statistical operations.
// ============================================================

async function runStatisticalTest(req, res) {
    try {
        const payload = req.body;

        if (
            !payload ||
            typeof payload !== "object" ||
            Array.isArray(payload)
        ) {
            throw makeError("Request body must be a JSON object.");
        }

        const allowedOperations = [
            // Existing operations
            "independent_t_test",
            "paired_t_test",
            "one_way_anova",
            "correlation_test",
            "chi_square_test",

            // Batch 1 extended operations
            "tukey_hsd",
            "normality_test",
            "levene_test",
            "mann_whitney_u",
            "wilcoxon_signed_rank",
            "kruskal_wallis",
        ];

        if (
            typeof payload.operation !== "string" ||
            !allowedOperations.includes(payload.operation)
        ) {
            throw makeError(
                `Unsupported operation. Choose: ${allowedOperations.join(", ")}.`
            );
        }

        const result = await runStatisticalEngine(payload);

        return res.status(200).json({
            success: true,
            operation: payload.operation,
            result,
        });
    } catch (error) {
        const status = Number.isInteger(error.status)
            ? error.status
            : 500;

        if (status >= 500) {
            console.error(
                "[NEXORA Statistics]",
                error.message
            );
        }

        return res.status(status).json({
            success: false,
            message: error.message || "Statistical test failed.",
        });
    }
}

// ============================================================
// DATASET METADATA
// ============================================================

async function getStatisticalDatasetInfo(req, res) {
    try {
        const { datasetId } = req.params;
        const { dataset } = await getStatisticalDataset(datasetId, req);

        return res.status(200).json({
            success: true,
            dataset,
        });
    } catch (error) {
        const status = Number.isInteger(error.status)
            ? error.status
            : 500;

        if (status >= 500) {
            console.error(
                "[NEXORA Statistics] Dataset inspection error:",
                error.message
            );
        }

        return res.status(status).json({
            success: false,
            message:
                error.message ||
                "Unable to inspect statistical dataset.",
        });
    }
}

// ============================================================
// DISTINCT VALUES FOR A DATASET COLUMN
// ============================================================

async function getStatisticalColumnValues(req, res) {
    try {
        const { datasetId, columnName: rawColumnName } = req.params;
        const columnName = validateColumnName(
            rawColumnName,
            "columnName"
        );

        const { dataset, records } = await getStatisticalDataset(
            datasetId,
            req
        );

        if (!dataset.columns.includes(columnName)) {
            throw makeError(`Column '${columnName}' was not found.`);
        }

        const valueCounts = new Map();
        let missingCount = 0;

        for (const record of records) {
            const rawValue = record[columnName];

            if (
                rawValue === null ||
                rawValue === undefined ||
                (typeof rawValue === "string" && rawValue.trim() === "")
            ) {
                missingCount += 1;
                continue;
            }

            const value = String(rawValue).trim();

            valueCounts.set(
                value,
                (valueCounts.get(value) || 0) + 1
            );
        }

        const values = Array.from(valueCounts.entries())
            .map(([value, count]) => ({ value, count }))
            .sort((a, b) => b.count - a.count);

        return res.status(200).json({
            success: true,
            dataset: {
                id: dataset.id,
                name: dataset.name,
                row_count: records.length,
            },
            column: columnName,
            distinct_count: values.length,
            missing_count: missingCount,
            values,
        });
    } catch (error) {
        const status = Number.isInteger(error.status)
            ? error.status
            : 500;

        if (status >= 500) {
            console.error(
                "[NEXORA Statistics] Column values error:",
                error.message
            );
        }

        return res.status(status).json({
            success: false,
            message:
                error.message ||
                "Unable to retrieve column values.",
        });
    }
}

// ============================================================
// DATASET CORRELATION: PEARSON OR SPEARMAN
// ============================================================

async function runDatasetCorrelation(req, res) {
    try {
        const { datasetId } = req.params;

        const {
            column_x,
            column_y,
            method = "pearson",
            alpha = 0.05,
        } = req.body || {};

        const columnX = validateColumnName(column_x, "column_x");
        const columnY = validateColumnName(column_y, "column_y");

        validateDistinctColumns(
            columnX,
            columnY,
            "Choose two different columns for correlation."
        );

        if (
            typeof method !== "string" ||
            !["pearson", "spearman"].includes(
                method.trim().toLowerCase()
            )
        ) {
            throw makeError(
                "'method' must be 'pearson' or 'spearman'."
            );
        }

        validateAlpha(alpha);

        const { dataset, records } = await getStatisticalDataset(
            datasetId,
            req
        );

        const columns = new Set(dataset.columns);

        if (!columns.has(columnX)) {
            throw makeError(`Column '${columnX}' was not found.`);
        }

        if (!columns.has(columnY)) {
            throw makeError(`Column '${columnY}' was not found.`);
        }

        const x = [];
        const y = [];
        let excludedRows = 0;

        for (const record of records) {
            const left = toFiniteNumber(record[columnX]);
            const right = toFiniteNumber(record[columnY]);

            if (left === null || right === null) {
                excludedRows += 1;
                continue;
            }

            x.push(left);
            y.push(right);
        }

        if (x.length < 3) {
            throw makeError(
                "At least three complete numeric pairs are required."
            );
        }

        const result = await runStatisticalEngine({
            operation: "correlation_test",
            x,
            y,
            method: method.trim().toLowerCase(),
            alpha,
        });

        return res.status(200).json({
            success: true,
            dataset: {
                id: dataset.id,
                name: dataset.name,
            },
            operation: "correlation_test",
            columns: { x: columnX, y: columnY },
            data_quality: {
                total_rows: records.length,
                rows_used: x.length,
                rows_excluded: excludedRows,
            },
            result,
        });
    } catch (error) {
        const status = Number.isInteger(error.status)
            ? error.status
            : 500;

        if (status >= 500) {
            console.error(
                "[NEXORA Statistics] Dataset correlation error:",
                error.message
            );
        }

        return res.status(status).json({
            success: false,
            message:
                error.message ||
                "Unable to calculate dataset correlation.",
        });
    }
}

// ============================================================
// DATASET INDEPENDENT T-TEST
// ============================================================

async function runDatasetIndependentTTest(req, res) {
    try {
        const { datasetId } = req.params;

        const {
            numeric_column,
            group_column,
            group_a,
            group_b,
            alpha = 0.05,
            equal_variance = false,
        } = req.body || {};

        const numericColumn = validateColumnName(
            numeric_column,
            "numeric_column"
        );

        const groupColumn = validateColumnName(
            group_column,
            "group_column"
        );

        validateDistinctColumns(
            numericColumn,
            groupColumn,
            "The numeric and grouping columns must be different."
        );

        if (
            group_a === undefined ||
            group_a === null ||
            group_b === undefined ||
            group_b === null ||
            String(group_a).trim() === "" ||
            String(group_b).trim() === ""
        ) {
            throw makeError("'group_a' and 'group_b' are required.");
        }

        const selectedA = String(group_a).trim();
        const selectedB = String(group_b).trim();

        if (selectedA === selectedB) {
            throw makeError("Choose two different groups.");
        }

        validateAlpha(alpha);

        if (typeof equal_variance !== "boolean") {
            throw makeError("'equal_variance' must be true or false.");
        }

        const { dataset, records } = await getStatisticalDataset(
            datasetId,
            req
        );

        const columns = new Set(dataset.columns);

        if (!columns.has(numericColumn)) {
            throw makeError(
                `Column '${numericColumn}' was not found.`
            );
        }

        if (!columns.has(groupColumn)) {
            throw makeError(`Column '${groupColumn}' was not found.`);
        }

        const groupA = [];
        const groupB = [];
        let excludedRows = 0;

        for (const record of records) {
            const rawGroup = record[groupColumn];

            if (
                rawGroup === null ||
                rawGroup === undefined ||
                String(rawGroup).trim() === ""
            ) {
                excludedRows += 1;
                continue;
            }

            const groupValue = String(rawGroup).trim();

            if (
                groupValue !== selectedA &&
                groupValue !== selectedB
            ) {
                continue;
            }

            const numericValue = toFiniteNumber(
                record[numericColumn]
            );

            if (numericValue === null) {
                excludedRows += 1;
                continue;
            }

            if (groupValue === selectedA) {
                groupA.push(numericValue);
            } else {
                groupB.push(numericValue);
            }
        }

        if (groupA.length < 2 || groupB.length < 2) {
            throw makeError(
                "Each selected group must contain at least two valid numeric observations."
            );
        }

        const result = await runStatisticalEngine({
            operation: "independent_t_test",
            group_a: groupA,
            group_b: groupB,
            alpha,
            equal_variance,
        });

        return res.status(200).json({
            success: true,
            dataset: {
                id: dataset.id,
                name: dataset.name,
            },
            operation: "independent_t_test",
            columns: {
                numeric: numericColumn,
                grouping: groupColumn,
            },
            groups: {
                group_a: selectedA,
                group_b: selectedB,
            },
            data_quality: {
                total_rows: records.length,
                group_a_rows_used: groupA.length,
                group_b_rows_used: groupB.length,
                rows_excluded: excludedRows,
            },
            result,
        });
    } catch (error) {
        const status = Number.isInteger(error.status)
            ? error.status
            : 500;

        if (status >= 500) {
            console.error(
                "[NEXORA Statistics] Dataset t-test error:",
                error.message
            );
        }

        return res.status(status).json({
            success: false,
            message:
                error.message ||
                "Unable to calculate dataset t-test.",
        });
    }
}

// ============================================================
// DATASET PAIRED T-TEST
// ============================================================

async function runDatasetPairedTTest(req, res) {
    try {
        const { datasetId } = req.params;

        const {
            column_before,
            column_after,
            alpha = 0.05,
        } = req.body || {};

        const columnBefore = validateColumnName(
            column_before,
            "column_before"
        );

        const columnAfter = validateColumnName(
            column_after,
            "column_after"
        );

        validateDistinctColumns(
            columnBefore,
            columnAfter,
            "Choose two different columns for the paired t-test."
        );

        validateAlpha(alpha);

        const { dataset, records } = await getStatisticalDataset(
            datasetId,
            req
        );

        const columns = new Set(dataset.columns);

        if (!columns.has(columnBefore)) {
            throw makeError(
                `Column '${columnBefore}' was not found.`
            );
        }

        if (!columns.has(columnAfter)) {
            throw makeError(
                `Column '${columnAfter}' was not found.`
            );
        }

        const before = [];
        const after = [];
        let excludedRows = 0;

        for (const record of records) {
            const beforeValue = toFiniteNumber(record[columnBefore]);
            const afterValue = toFiniteNumber(record[columnAfter]);

            if (beforeValue === null || afterValue === null) {
                excludedRows += 1;
                continue;
            }

            before.push(beforeValue);
            after.push(afterValue);
        }

        if (before.length < 2) {
            throw makeError(
                "At least two complete paired observations are required."
            );
        }

        const result = await runStatisticalEngine({
            operation: "paired_t_test",
            before,
            after,
            alpha,
        });

        return res.status(200).json({
            success: true,
            dataset: {
                id: dataset.id,
                name: dataset.name,
            },
            operation: "paired_t_test",
            columns: {
                before: columnBefore,
                after: columnAfter,
            },
            data_quality: {
                total_rows: records.length,
                pairs_used: before.length,
                rows_excluded: excludedRows,
            },
            result,
        });
    } catch (error) {
        const status = Number.isInteger(error.status)
            ? error.status
            : 500;

        if (status >= 500) {
            console.error(
                "[NEXORA Statistics] Dataset paired t-test error:",
                error.message
            );
        }

        return res.status(status).json({
            success: false,
            message:
                error.message ||
                "Unable to calculate dataset paired t-test.",
        });
    }
}

// ============================================================
// DATASET ONE-WAY ANOVA
// ============================================================

async function runDatasetOneWayANOVA(req, res) {
    try {
        const { datasetId } = req.params;

        const {
            numeric_column,
            group_column,
            alpha = 0.05,
        } = req.body || {};

        const numericColumn = validateColumnName(
            numeric_column,
            "numeric_column"
        );

        const groupColumn = validateColumnName(
            group_column,
            "group_column"
        );

        validateDistinctColumns(
            numericColumn,
            groupColumn,
            "The numeric and grouping columns must be different."
        );

        validateAlpha(alpha);

        const { dataset, records } = await getStatisticalDataset(
            datasetId,
            req
        );

        const columns = new Set(dataset.columns);

        if (!columns.has(numericColumn)) {
            throw makeError(
                `Column '${numericColumn}' was not found.`
            );
        }

        if (!columns.has(groupColumn)) {
            throw makeError(`Column '${groupColumn}' was not found.`);
        }

        const groupedValues = new Map();
        let excludedRows = 0;

        for (const record of records) {
            const rawGroup = record[groupColumn];

            if (
                rawGroup === null ||
                rawGroup === undefined ||
                String(rawGroup).trim() === ""
            ) {
                excludedRows += 1;
                continue;
            }

            const numericValue = toFiniteNumber(
                record[numericColumn]
            );

            if (numericValue === null) {
                excludedRows += 1;
                continue;
            }

            const groupValue = String(rawGroup).trim();

            if (!groupedValues.has(groupValue)) {
                groupedValues.set(groupValue, []);
            }

            groupedValues.get(groupValue).push(numericValue);
        }

        if (groupedValues.size < 3) {
            throw makeError(
                "One-Way ANOVA requires at least three groups with valid numeric observations."
            );
        }

        const groups = Array.from(
            groupedValues,
            ([name, values]) => ({ name, values })
        );

        const smallGroups = groups
            .filter((group) => group.values.length < 2)
            .map((group) => group.name);

        if (smallGroups.length > 0) {
            throw makeError(
                `Each group must contain at least two observations. Small groups: ${smallGroups.join(", ")}.`
            );
        }

        const result = await runStatisticalEngine({
            operation: "one_way_anova",
            groups: groups.map((group) => group.values),
            alpha,
        });

        return res.status(200).json({
            success: true,
            dataset: {
                id: dataset.id,
                name: dataset.name,
            },
            operation: "one_way_anova",
            columns: {
                numeric: numericColumn,
                grouping: groupColumn,
            },
            groups: groups.map((group) => ({
                name: group.name,
                count: group.values.length,
                mean:
                    group.values.reduce(
                        (sum, value) => sum + value,
                        0
                    ) / group.values.length,
            })),
            data_quality: {
                total_rows: records.length,
                rows_used: groups.reduce(
                    (sum, group) => sum + group.values.length,
                    0
                ),
                rows_excluded: excludedRows,
            },
            result,
        });
    } catch (error) {
        const status = Number.isInteger(error.status)
            ? error.status
            : 500;

        if (status >= 500) {
            console.error(
                "[NEXORA Statistics] Dataset ANOVA error:",
                error.message
            );
        }

        return res.status(status).json({
            success: false,
            message:
                error.message ||
                "Unable to calculate dataset One-Way ANOVA.",
        });
    }
}

// ============================================================
// EXPORTS
// ============================================================

module.exports = {
    runStatisticalTest,
    getStatisticalDatasetInfo,
    getStatisticalColumnValues,
    runDatasetCorrelation,
    runDatasetIndependentTTest,
    runDatasetPairedTTest,
    runDatasetOneWayANOVA,
};
