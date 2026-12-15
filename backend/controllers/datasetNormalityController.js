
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
                    "[NEXORA Normality] Invalid Python JSON:",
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
                            "Normality test failed."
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

// POST /api/statistics/datasets/:datasetId/normality
async function runDatasetNormalityTest(req, res) {
    try {
        const { datasetId } = req.params;
        const { numeric_column, alpha = 0.05 } = req.body || {};

        if (
            typeof numeric_column !== "string" ||
            !numeric_column.trim()
        ) {
            throw makeError("'numeric_column' is required.");
        }

        const columnName = numeric_column.trim();

        validateAlpha(alpha);

        // Fetch dataset through the existing ownership-aware service.
        const { dataset, records } = await getStatisticalDataset(
            datasetId,
            req
        );

        if (!dataset.columns.includes(columnName)) {
            throw makeError(`Column '${columnName}' was not found.`);
        }

        const values = [];
        let excludedRows = 0;

        for (const record of records) {
            const value = toFiniteNumber(record[columnName]);

            if (value === null) {
                excludedRows += 1;
                continue;
            }

            values.push(value);
        }

        if (values.length < 3) {
            throw makeError(
                "Shapiro-Wilk requires at least 3 valid numeric observations."
            );
        }

        if (values.length > 5000) {
            throw makeError(
                "Shapiro-Wilk supports at most 5000 observations in this engine. Filter the dataset before testing."
            );
        }

        const result = await runStatisticalEngine({
            operation: "normality_test",
            values,
            alpha,
        });

        return res.status(200).json({
            success: true,
            dataset: {
                id: dataset.id,
                name: dataset.name,
            },
            operation: "normality_test",
            column: columnName,
            data_quality: {
                total_rows: records.length,
                rows_used: values.length,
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
                "[NEXORA Normality]",
                error.message
            );
        }

        return res.status(status).json({
            success: false,
            message:
                error.message ||
                "Unable to run the dataset normality test.",
        });
    }
}

module.exports = {
    runDatasetNormalityTest,
};
