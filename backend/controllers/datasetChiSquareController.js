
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
                    "[NEXORA Chi-square] Invalid Python JSON:",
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
                            "Chi-square test failed."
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

async function runDatasetChiSquare(req, res) {
    try {
        const { datasetId } = req.params;

        const {
            column_a,
            column_b,
            alpha = 0.05,
        } = req.body || {};

        if (
            typeof column_a !== "string" ||
            !column_a.trim() ||
            typeof column_b !== "string" ||
            !column_b.trim()
        ) {
            throw makeError(
                "'column_a' and 'column_b' are required."
            );
        }

        const columnA = column_a.trim();
        const columnB = column_b.trim();

        if (columnA === columnB) {
            throw makeError(
                "Choose two different categorical columns."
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

        const { dataset, records } = await getStatisticalDataset(
            datasetId,
            req
        );

        const columns = new Set(dataset.columns);

        if (!columns.has(columnA)) {
            throw makeError(`Column '${columnA}' was not found.`);
        }

        if (!columns.has(columnB)) {
            throw makeError(`Column '${columnB}' was not found.`);
        }

        const categoriesA = new Set();
        const categoriesB = new Set();
        const contingency = new Map();

        let excludedRows = 0;

        for (const record of records) {
            const rawA = record[columnA];
            const rawB = record[columnB];

            if (
                rawA === null ||
                rawA === undefined ||
                String(rawA).trim() === "" ||
                rawB === null ||
                rawB === undefined ||
                String(rawB).trim() === ""
            ) {
                excludedRows += 1;
                continue;
            }

            const valueA = String(rawA).trim();
            const valueB = String(rawB).trim();

            categoriesA.add(valueA);
            categoriesB.add(valueB);

            if (!contingency.has(valueA)) {
                contingency.set(valueA, new Map());
            }

            const row = contingency.get(valueA);
            row.set(valueB, (row.get(valueB) || 0) + 1);
        }

        const valuesA = [...categoriesA];
        const valuesB = [...categoriesB];

        if (valuesA.length < 2 || valuesB.length < 2) {
            throw makeError(
                "Each selected column must contain at least two distinct categories."
            );
        }

        const observedTable = valuesA.map((valueA) =>
            valuesB.map(
                (valueB) =>
                    contingency.get(valueA)?.get(valueB) || 0
            )
        );

        const totalObservations = observedTable.reduce(
            (total, row) =>
                total + row.reduce((sum, count) => sum + count, 0),
            0
        );

        if (totalObservations === 0) {
            throw makeError(
                "No complete observations are available for this test."
            );
        }

        const result = await runStatisticalEngine({
            operation: "chi_square_test",
            observed_table: observedTable,
            alpha,
        });

        const expected = result.expected_frequencies || [];

        const lowExpectedCells = expected.reduce(
            (total, row) =>
                total +
                row.filter(
                    (value) => Number.isFinite(value) && value < 5
                ).length,
            0
        );

        return res.status(200).json({
            success: true,
            dataset: {
                id: dataset.id,
                name: dataset.name,
            },
            operation: "chi_square_test",
            columns: {
                column_a: columnA,
                column_b: columnB,
            },
            contingency_table: {
                row_categories: valuesA,
                column_categories: valuesB,
                observed_frequencies: observedTable,
                expected_frequencies: expected,
            },
            data_quality: {
                total_rows: records.length,
                rows_used: totalObservations,
                rows_excluded: excludedRows,
                low_expected_frequency_cells: lowExpectedCells,
            },
            result,
            caution:
                lowExpectedCells > 0
                    ? "Some expected cell frequencies are below 5. The usual chi-square approximation may be unreliable; consider combining justified categories or using an appropriate exact test."
                    : "Check the expected frequencies and ensure observations are independent before interpreting the test.",
        });
    } catch (error) {
        const status = Number.isInteger(error.status)
            ? error.status
            : 500;

        if (status >= 500) {
            console.error(
                "[NEXORA Chi-square]",
                error.message
            );
        }

        return res.status(status).json({
            success: false,
            message:
                error.message ||
                "Unable to run Chi-square test.",
        });
    }
}

module.exports = {
    runDatasetChiSquare,
};
