const PDFDocument = require("pdfkit");

const { getEDAByDatasetId } = require("../services/edaService");

// =====================================================
// GENERATE DATASET PDF REPORT
// GET /api/reports/dataset/:datasetId/pdf
// =====================================================

async function generateDatasetPDF(req, res) {
    try {
        // 1. Verify authenticated user
        const userId = Number(req.user?.id || req.user?.userId);

        if (!Number.isInteger(userId) || userId <= 0) {
            return res.status(401).json({
                success: false,
                message: "Authentication required.",
            });
        }

        // 2. Validate dataset ID
        const datasetId = Number(req.params.datasetId);

        if (!Number.isInteger(datasetId) || datasetId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid dataset ID.",
            });
        }

        // 3. Retrieve saved EDA results
        // The service checks dataset ownership.
        const result = await getEDAByDatasetId(datasetId, userId);

        if (result.reason === "dataset_not_found") {
            return res.status(404).json({
                success: false,
                message: "Dataset not found or access denied.",
            });
        }

        const dataset = result.dataset;
        let eda = result.eda;
        let source = "Saved exploratory analysis";
        if (!eda && dataset && /[.]csv$/i.test(dataset.original_filename)) {
            const fs = require("node:fs/promises");
            const path = require("node:path");
            const db = require("../config/db");
            const [rows] = await db.execute(
                "SELECT storage_path FROM datasets WHERE id=? AND user_id=? LIMIT 1",
                [datasetId, userId]
            );
            if (rows[0]?.storage_path) {
                const root = await fs.realpath(path.join(__dirname, "../uploads/datasets"));
                const file = await fs.realpath(path.join(root,path.basename(rows[0].storage_path)));
                if (path.dirname(file)!==root || !/[.]csv$/i.test(file)) {
                    return res.status(404).json({message:"Original CSV unavailable."});
                }
                if ((await fs.stat(file)).size > 5*1024*1024) {
                    return res.status(413).json({message:"CSV exceeds the 5 MB direct export limit."});
                }
                const records = require("csv-parse/sync").parse(await fs.readFile(file),{
                    bom:true,columns:true,skip_empty_lines:true,trim:true
                });
                if (records.length>20000 || Object.keys(records[0]||{}).length>60) {
                    return res.status(413).json({message:"Direct export limit exceeded."});
                }
                eda = require("../core/data/dataEDA").analyzeEDA(records);
                source = "Original CSV (computed on download)";
            }
        }
        if (!eda) return res.status(404).json({message:"Saved analysis or original CSV required."});

        // 4. Create PDF document
        const doc = new PDFDocument({
            size: "A4",
            margins: {
                top: 50,
                bottom: 50,
                left: 50,
                right: 50,
            },
            bufferPages: true,
            info: {
                Title: `NEXORA AI - ${dataset.name} Report`,
                Author: "NEXORA AI",
                Subject: "Dataset Exploratory Data Analysis Report",
            },
        });

        // 5. Configure download response
        const safeName = String(dataset.name || "dataset")
            .replace(/[<>:"/\\|?*\x00-\x1F]/g, "_")
            .replace(/\s+/g, "_")
            .slice(0, 80);

        res.setHeader("Content-Type", "application/pdf");

        res.setHeader(
            "Content-Disposition",
            `attachment; filename="NEXORA_AI_${safeName}_Report.pdf"`
        );

        res.setHeader("Cache-Control", "no-store");

        doc.pipe(res);

        // =================================================
        // PDF HELPERS
        // =================================================

        function addHeading(title) {
            doc.moveDown(0.7);

            doc.font("Helvetica-Bold")
                .fontSize(16)
                .fillColor("#1D4ED8")
                .text(title);

            doc.moveDown(0.3);

            doc.font("Helvetica")
                .fontSize(10)
                .fillColor("#222222");
        }

        function addText(label, value) {
            if (value === undefined || value === null) {
                value = "N/A";
            }

            if (typeof value === "object") {
                value = JSON.stringify(value);
            }

            doc.font("Helvetica-Bold")
                .fontSize(10)
                .fillColor("#222222")
                .text(`${label}: `, {
                    continued: true,
                });

            doc.font("Helvetica")
                .text(String(value));

            doc.moveDown(0.25);
        }

        function addList(items, formatter) {
            if (!Array.isArray(items) || items.length === 0) {
                doc.font("Helvetica")
                    .fontSize(10)
                    .fillColor("#555555")
                    .text("No items available.");

                doc.moveDown(0.3);
                return;
            }

            items.forEach((item) => {
                const text = formatter
                    ? formatter(item)
                    : String(item);

                doc.font("Helvetica")
                    .fontSize(9)
                    .fillColor("#333333")
                    .text(`• ${text}`, {
                        indent: 10,
                        paragraphGap: 4,
                    });
            });

            doc.moveDown(0.3);
        }

        function addTable(headers, rows, widths) {
            if (!rows.length) {
                doc.font("Helvetica")
                    .fontSize(10)
                    .text("No data available.");

                doc.moveDown(0.4);
                return;
            }

            const startX = doc.page.margins.left;
            const tableWidth =
                doc.page.width -
                doc.page.margins.left -
                doc.page.margins.right;

            const columnWidths = widths ||
                headers.map(() => tableWidth / headers.length);

            function drawRow(cells, bold = false) {
                const cellHeight = 25;
                const startY = doc.y;

                if (startY + cellHeight > doc.page.height - 65) {
                    doc.addPage();
                }

                const y = doc.y;
                let x = startX;

                cells.forEach((cell, index) => {
                    const width = columnWidths[index];

                    doc.rect(x, y, width, cellHeight)
                        .strokeColor("#D1D5DB")
                        .stroke();

                    doc.font(bold ? "Helvetica-Bold" : "Helvetica")
                        .fontSize(8)
                        .fillColor("#222222")
                        .text(String(cell ?? "N/A"), x + 5, y + 7, {
                            width: width - 10,
                            height: cellHeight - 5,
                            ellipsis: true,
                        });

                    x += width;
                });

                doc.y = y + cellHeight;
            }

            drawRow(headers, true);

            rows.forEach((row) => {
                drawRow(row);
            });

            doc.moveDown(0.5);
        }

        // =================================================
        // COVER / REPORT TITLE
        // =================================================

        doc.font("Helvetica-Bold")
            .fontSize(27)
            .fillColor("#1D4ED8")
            .text("NEXORA AI");

        doc.moveDown(0.3);

        doc.font("Helvetica-Bold")
            .fontSize(19)
            .fillColor("#222222")
            .text("Dataset Analysis Report");

        doc.moveDown(0.5);

        doc.font("Helvetica")
            .fontSize(10)
            .fillColor("#555555")
            .text("Automated Exploratory Data Analysis");

        doc.moveDown(1.2);

        doc.strokeColor("#2563EB")
            .lineWidth(2)
            .moveTo(50, doc.y)
            .lineTo(doc.page.width - 50, doc.y)
            .stroke();

        doc.moveDown(1);

        // =================================================
        // DATASET INFORMATION
        // =================================================

        addHeading("1. Dataset Information");

        addText("Source", source);
        addText("Dataset ID", dataset.id);
        addText("Dataset Name", dataset.name);
        addText("Original Filename", dataset.original_filename);
        addText("File Type", dataset.file_type);
        addText("Rows", dataset.row_count);
        addText("Columns", dataset.column_count);
        addText("Processing Status", dataset.status);
        addText("Report Generated", new Date().toLocaleString("en-IN"));

        // =================================================
        // SUMMARY
        // =================================================

        const summary = eda.summary || {};

        addHeading("2. Dataset Summary");

        addText("Total Rows", summary.rows ?? dataset.row_count);
        addText("Total Columns", summary.columns ?? dataset.column_count);
        addText("Numeric Columns", summary.numeric_columns);
        addText("Categorical Columns", summary.categorical_columns);
        addText("Text Columns", summary.text_columns);
        addText("Identifier Columns", summary.identifier_columns);

        // =================================================
        // MISSING VALUES
        // =================================================

        const missing = eda.missing_analysis || {};

        addHeading("3. Missing Value Analysis");

        addText(
            "Total Missing Values",
            missing.total_missing_values ?? 0
        );

        addText(
            "Columns With Missing Values",
            missing.columns_with_missing_values
        );

        addText(
            "Columns Without Missing Values",
            missing.columns_without_missing_values
        );

        // =================================================
        // OUTLIERS
        // =================================================

        const outliers = eda.outlier_analysis || {};

        addHeading("4. Outlier Analysis");

        addText("Total Outliers", outliers.total_outliers ?? 0);

        addText(
            "Columns With Outliers",
            outliers.columns_with_outliers
        );

        addText(
            "Columns Without Outliers",
            outliers.columns_without_outliers
        );

        // =================================================
        // NUMERIC ANALYSIS
        // =================================================

        addHeading("5. Numeric Column Analysis");

        const numericAnalysis = eda.numeric_analysis || {};

        if (Array.isArray(numericAnalysis)) {
            addList(numericAnalysis);
        } else if (typeof numericAnalysis === "object") {
            const entries = Object.entries(numericAnalysis);

            if (!entries.length) {
                addText("Status", "No numeric analysis available.");
            } else {
                addTable(
                    ["Column", "Statistics"],
                    entries.map(([column, statistics]) => [
                        column,
                        typeof statistics === "object"
                            ? JSON.stringify(statistics)
                            : statistics,
                    ]),
                    [130, 365]
                );
            }
        }

        // =================================================
        // CATEGORICAL ANALYSIS
        // =================================================

        addHeading("6. Categorical Column Analysis");

        const categoricalAnalysis = eda.categorical_analysis || {};

        if (Array.isArray(categoricalAnalysis)) {
            addList(categoricalAnalysis);
        } else if (typeof categoricalAnalysis === "object") {
            const entries = Object.entries(categoricalAnalysis);

            if (!entries.length) {
                addText(
                    "Status",
                    "No categorical analysis available."
                );
            } else {
                addTable(
                    ["Column", "Analysis"],
                    entries.map(([column, statistics]) => [
                        column,
                        typeof statistics === "object"
                            ? JSON.stringify(statistics)
                            : statistics,
                    ]),
                    [130, 365]
                );
            }
        }

        // =================================================
        // CORRELATION ANALYSIS
        // =================================================

        const correlations = eda.correlations || {};

        addHeading("7. Correlation Analysis");

        addText(
            "Numeric Columns",
            correlations.numeric_columns
        );

        addText(
            "Strong Correlations",
            correlations.strong_correlations
        );

        addText(
            "Positive Correlations",
            correlations.positive_correlations
        );

        addText(
            "Negative Correlations",
            correlations.negative_correlations
        );

        addText(
            "Strongest Correlation",
            correlations.strongest_correlation
        );

        if (Array.isArray(correlations.pairs)) {
            addHeading("Correlation Pairs");

            addList(correlations.pairs, (pair) => {
                return typeof pair === "object"
                    ? JSON.stringify(pair)
                    : String(pair);
            });
        }

        // =================================================
        // CARDINALITY ANALYSIS
        // =================================================

        addHeading("8. Cardinality Analysis");

        const cardinality = eda.cardinality_analysis || {};

        if (Array.isArray(cardinality)) {
            addList(cardinality);
        } else if (typeof cardinality === "object") {
            const entries = Object.entries(cardinality);

            if (!entries.length) {
                addText(
                    "Status",
                    "No cardinality analysis available."
                );
            } else {
                addTable(
                    ["Column", "Cardinality"],
                    entries.map(([column, value]) => [
                        column,
                        typeof value === "object"
                            ? JSON.stringify(value)
                            : value,
                    ]),
                    [180, 315]
                );
            }
        }

        // =================================================
        // AUTOMATED INSIGHTS
        // =================================================

        addHeading("9. Automated Insights");

        addList(eda.insights, (insight) => {
            return typeof insight === "object"
                ? JSON.stringify(insight)
                : String(insight);
        });

        // =================================================
        // FOOTER
        // =================================================

        const range = doc.bufferedPageRange();

        for (
            let pageIndex = range.start;
            pageIndex < range.start + range.count;
            pageIndex++
        ) {
            doc.switchToPage(pageIndex);

            const footerY = doc.page.height - 35;

            doc.font("Helvetica")
                .fontSize(8)
                .fillColor("#666666")
                .text(
                    "Generated by NEXORA AI | Dataset Analysis Report",
                    50,
                    footerY,
                    {
                        width: 350,
                        lineBreak: false,
                    }
                );

            doc.text(
                `Page ${pageIndex + 1}`,
                doc.page.width - 100,
                footerY,
                {
                    width: 50,
                    align: "right",
                    lineBreak: false,
                }
            );
        }

        // 6. Finish PDF
        doc.end();
    } catch (error) {
        console.error("Generate Dataset PDF Error:", error);

        if (!res.headersSent) {
            return res.status(500).json({
                success: false,
                message: "Failed to generate PDF report.",
                error:
                    process.env.NODE_ENV === "development"
                        ? error.message
                        : undefined,
            });
        }

        res.destroy(error);
    }
}

module.exports = {
    generateDatasetPDF,
};