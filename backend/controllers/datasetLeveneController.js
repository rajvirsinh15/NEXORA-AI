
const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");

const {
    getStatisticalDataset,
} = require("../services/statisticalDatasetService");

const ENGINE = path.join(
    __dirname,
    "..",
    "core",
    "statistics",
    "statistical_tests_engine.py"
);

function makeError(message, status = 400) {
    const error = new Error(message);
    error.status = status;
    return error;
}

function toFiniteNumber(value) {
    if (
        value === null ||
        value === undefined ||
        typeof value === "boolean" ||
        (typeof value === "string" && value.trim() === "")
    ) {
        return null;
    }

    const number = Number(value);
    return Number.isFinite(number) ? number : null;
}

function runStatisticalEngine(payload) {
    return new Promise((resolve, reject) => {
        if (!fs.existsSync(ENGINE)) {
            return reject(
                makeError("Python statistical engine was not found.", 500)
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
                    `Unable to start Python: ${error.message}`,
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
                    "[NEXORA Levene] Invalid Python JSON:",
                    stdout,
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
                            "Levene test failed."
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
                    `Could not send data to Python: ${error.message}`,
                    500
                )
            );
        });

        child.stdin.end(JSON.stringify(payload));
    });
}

async function runDatasetLeveneTest(req, res) {
    try {
        const { datasetId } = req.params;

        const {
            numeric_column,
            group_column,
            alpha = 0.05,
            center = "median",
        } = req.body || {};

        if (
            typeof numeric_column !== "string" ||
            !numeric_column.trim() ||
            typeof group_column !== "string" ||
            !group_column.trim()
        ) {
            throw makeError(
                "'numeric_column' and 'group_column' are required."
            );
        }

        const numericColumn = numeric_column.trim();
        const groupColumn = group_column.trim();

        if (numericColumn === groupColumn) {
            throw makeError(
                "The numeric and grouping columns must be different."
            );
        }

        if (
            typeof alpha !== "number" ||
            !Number.isFinite(alpha) ||
            alpha <= 0 ||
            alpha >= 1
        ) {
            throw makeError("'alpha' must be between 0 and 1.");
        }

        if (
            typeof center !== "string" ||
            !["mean", "median", "trimmed"].includes(
                center.trim().toLowerCase()
            )
        ) {
            throw makeError(
                "'center' must be 'mean', 'median', or 'trimmed'."
            );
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
            throw makeError(
                `Column '${groupColumn}' was not found.`
            );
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

            const groupName = String(rawGroup).trim();

            if (!groupedValues.has(groupName)) {
                groupedValues.set(groupName, []);
            }

            groupedValues.get(groupName).push(numericValue);
        }

        if (groupedValues.size < 2) {
            throw makeError(
                "Levene's test requires at least two groups."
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
            operation: "levene_test",
            groups: groups.map((group) => group.values),
            alpha,
            center: center.trim().toLowerCase(),
        });

        return res.status(200).json({
            success: true,
            dataset: {
                id: dataset.id,
                name: dataset.name,
            },
            operation: "levene_test",
            columns: {
                numeric: numericColumn,
                grouping: groupColumn,
            },
            groups: groups.map((group) => ({
                name: group.name,
                count: group.values.length,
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
            console.error("[NEXORA Levene]", error.message);
        }

        return res.status(status).json({
            success: false,
            message:
                error.message ||
                "Unable to run Levene's test.",
        });
    }
}

module.exports = {
    runDatasetLeveneTest,
};
