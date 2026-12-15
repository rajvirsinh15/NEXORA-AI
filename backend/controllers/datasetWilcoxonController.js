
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
                    "[NEXORA Wilcoxon] Invalid Python JSON:",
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
                            "Wilcoxon signed-rank test failed."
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

async function runDatasetWilcoxon(req, res) {
    try {
        const { datasetId } = req.params;

        const {
            column_before,
            column_after,
            alpha = 0.05,
            alternative = "two-sided",
        } = req.body || {};

        if (
            typeof column_before !== "string" ||
            !column_before.trim() ||
            typeof column_after !== "string" ||
            !column_after.trim()
        ) {
            throw makeError(
                "'column_before' and 'column_after' are required."
            );
        }

        const beforeColumn = column_before.trim();
        const afterColumn = column_after.trim();

        if (beforeColumn === afterColumn) {
            throw makeError(
                "Choose two different columns for paired measurements."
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
            typeof alternative !== "string" ||
            !["two-sided", "less", "greater"].includes(
                alternative.trim().toLowerCase()
            )
        ) {
            throw makeError(
                "'alternative' must be 'two-sided', 'less', or 'greater'."
            );
        }

        const { dataset, records } = await getStatisticalDataset(
            datasetId,
            req
        );

        const columns = new Set(dataset.columns);

        if (!columns.has(beforeColumn)) {
            throw makeError(
                `Column '${beforeColumn}' was not found.`
            );
        }

        if (!columns.has(afterColumn)) {
            throw makeError(
                `Column '${afterColumn}' was not found.`
            );
        }

        const before = [];
        const after = [];
        let excludedRows = 0;

        for (const record of records) {
            const beforeValue = toFiniteNumber(
                record[beforeColumn]
            );

            const afterValue = toFiniteNumber(
                record[afterColumn]
            );

            if (
                beforeValue === null ||
                afterValue === null
            ) {
                excludedRows += 1;
                continue;
            }

            before.push(beforeValue);
            after.push(afterValue);
        }

        if (before.length < 2) {
            throw makeError(
                "At least two complete pairs are required."
            );
        }

        const result = await runStatisticalEngine({
            operation: "wilcoxon_signed_rank",
            before,
            after,
            alpha,
            alternative: alternative.trim().toLowerCase(),
        });

        const differences = after.map(
            (value, index) => value - before[index]
        );

        const nonZeroDifferences = differences.filter(
            (difference) => difference !== 0
        ).length;

        return res.status(200).json({
            success: true,
            dataset: {
                id: dataset.id,
                name: dataset.name,
            },
            operation: "wilcoxon_signed_rank",
            columns: {
                before: beforeColumn,
                after: afterColumn,
            },
            data_quality: {
                total_rows: records.length,
                pairs_used: before.length,
                rows_excluded: excludedRows,
                zero_differences: differences.length - nonZeroDifferences,
                non_zero_differences: nonZeroDifferences,
            },
            result,
            interpretation: result.significant
                ? "The test found evidence of a systematic paired difference. Review the direction of the paired differences and the test alternative."
                : "The test did not find sufficient evidence of a systematic paired difference.",
            caution:
                "Observations must be meaningfully paired by row. The Wilcoxon signed-rank test also assumes the paired differences are independent across pairs and, for a median-shift interpretation, approximately symmetric.",
        });
    } catch (error) {
        const status = Number.isInteger(error.status)
            ? error.status
            : 500;

        if (status >= 500) {
            console.error(
                "[NEXORA Wilcoxon]",
                error.message
            );
        }

        return res.status(status).json({
            success: false,
            message:
                error.message ||
                "Unable to run Wilcoxon signed-rank test.",
        });
    }
}

module.exports = {
    runDatasetWilcoxon,
};
