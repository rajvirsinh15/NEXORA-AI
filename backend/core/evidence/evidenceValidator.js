/**
 * NEXORA AI - Evidence Validator
 *
 * Responsibility:
 * - Validate evidence before AI processing
 * - Check evidence references
 * - Check requested columns
 * - Detect insufficient evidence
 * - Prevent unsupported answers
 *
 * IMPORTANT:
 * The validator does not decide whether an answer is
 * "good" stylistically.
 *
 * It checks whether the available dataset evidence
 * is sufficient to support the requested operation.
 */


/**
 * Normalize a user question.
 */
function normalizeQuestion(question) {
    if (
        question === null ||
        question === undefined
    ) {
        return "";
    }

    return String(question)
        .trim()
        .toLowerCase();
}


/**
 * Extract potential column names from
 * a question using available dataset columns.
 *
 * This intentionally uses exact column-name
 * matching rather than guessing.
 */
function findReferencedColumns(
    question,
    columns = []
) {
    const normalizedQuestion =
        normalizeQuestion(question);

    if (
        !normalizedQuestion ||
        !Array.isArray(columns)
    ) {
        return [];
    }

    return columns.filter(column => {
        const normalizedColumn =
            String(column)
                .trim()
                .toLowerCase();

        return (
            normalizedColumn &&
            normalizedQuestion.includes(
                normalizedColumn
            )
        );
    });
}


/**
 * Validate an individual evidence item.
 */
function validateEvidenceItem(
    evidence
) {
    const errors = [];

    if (!evidence) {
        return {
            valid: false,
            errors: [
                "Evidence item is missing.",
            ],
        };
    }

    if (!evidence.type) {
        errors.push(
            "Evidence type is missing."
        );
    }

    if (!evidence.fact) {
        errors.push(
            "Evidence fact is missing."
        );
    }

    if (!evidence.source) {
        errors.push(
            "Evidence source is missing."
        );
    }

    if (
        evidence.columns !== undefined &&
        !Array.isArray(
            evidence.columns
        )
    ) {
        errors.push(
            "Evidence columns must be an array."
        );
    }

    return {
        valid: errors.length === 0,
        errors,
    };
}


/**
 * Validate a complete evidence package.
 */
function validateEvidencePackage(
    evidencePackage
) {
    const errors = [];
    const warnings = [];

    if (!evidencePackage) {
        return {
            valid: false,
            errors: [
                "Evidence package is missing.",
            ],
            warnings: [],
            evidence_count: 0,
        };
    }

    if (
        !Array.isArray(
            evidencePackage.evidence
        )
    ) {
        return {
            valid: false,
            errors: [
                "Evidence package does not contain an evidence array.",
            ],
            warnings: [],
            evidence_count: 0,
        };
    }

    if (
        evidencePackage.evidence.length ===
        0
    ) {
        return {
            valid: false,
            errors: [
                "Evidence package contains no evidence.",
            ],
            warnings: [],
            evidence_count: 0,
        };
    }

    evidencePackage.evidence.forEach(
        (evidence, index) => {
            const validation =
                validateEvidenceItem(
                    evidence
                );

            if (!validation.valid) {
                errors.push(
                    ...validation.errors.map(
                        error =>
                            `Evidence ${index + 1}: ${error}`
                    )
                );
            }
        }
    );

    const evidenceIds =
        evidencePackage.evidence
            .map(
                evidence =>
                    evidence.evidence_id
            )
            .filter(Boolean);

    const duplicateIds =
        evidenceIds.filter(
            (id, index) =>
                evidenceIds.indexOf(id) !==
                index
        );

    if (
        duplicateIds.length > 0
    ) {
        errors.push(
            "Duplicate evidence IDs detected."
        );
    }

    if (
        evidencePackage.evidence.length >
        500
    ) {
        warnings.push(
            "Evidence package is large. Consider reducing the evidence before sending it to an LLM."
        );
    }

    return {
        valid: errors.length === 0,
        errors,
        warnings,
        evidence_count:
            evidencePackage.evidence.length,
    };
}


/**
 * Check whether specific evidence IDs
 * exist in the evidence package.
 */
function validateEvidenceReferences(
    evidencePackage,
    evidenceIds
) {
    const errors = [];

    if (
        !Array.isArray(evidenceIds)
    ) {
        return {
            valid: false,
            errors: [
                "Evidence IDs must be an array.",
            ],
            found: [],
            missing: [],
        };
    }

    const availableIds =
        new Set(
            (
                evidencePackage?.evidence ||
                []
            )
                .map(
                    evidence =>
                        evidence.evidence_id
                )
                .filter(Boolean)
        );

    const found = [];
    const missing = [];

    evidenceIds.forEach(id => {
        if (availableIds.has(id)) {
            found.push(id);
        } else {
            missing.push(id);
        }
    });

    if (missing.length > 0) {
        errors.push(
            `The following evidence IDs were not found: ${missing.join(", ")}.`
        );
    }

    return {
        valid: errors.length === 0,
        errors,
        found,
        missing,
    };
}


/**
 * Check whether requested columns exist
 * in the dataset.
 */
function validateColumns(
    requestedColumns,
    availableColumns
) {
    if (
        !Array.isArray(
            requestedColumns
        )
    ) {
        return {
            valid: true,
            missing: [],
            found: [],
        };
    }

    const available =
        new Set(
            (availableColumns || [])
                .map(column =>
                    String(column)
                )
        );

    const found = [];
    const missing = [];

    requestedColumns.forEach(
        column => {
            if (
                available.has(
                    String(column)
                )
            ) {
                found.push(column);
            } else {
                missing.push(column);
            }
        }
    );

    return {
        valid:
            missing.length === 0,

        missing,

        found,
    };
}


/**
 * Find evidence related to columns.
 */
function getColumnEvidence(
    evidencePackage,
    columns
) {
    if (
        !evidencePackage ||
        !Array.isArray(
            evidencePackage.evidence
        ) ||
        !Array.isArray(columns)
    ) {
        return [];
    }

    return evidencePackage.evidence.filter(
        evidence => {

            if (
                evidence.column &&
                columns.includes(
                    evidence.column
                )
            ) {
                return true;
            }

            if (
                Array.isArray(
                    evidence.columns
                )
            ) {
                return evidence.columns.some(
                    column =>
                        columns.includes(
                            column
                        )
                );
            }

            return false;
        }
    );
}


/**
 * Check whether the evidence contains
 * numerical information.
 */
function hasNumericEvidence(
    evidencePackage
) {
    if (
        !evidencePackage ||
        !Array.isArray(
            evidencePackage.evidence
        )
    ) {
        return false;
    }

    return evidencePackage.evidence.some(
        evidence =>
            evidence.type ===
                "numeric_statistics" ||
            evidence.type ===
                "correlation" ||
            evidence.type ===
                "outliers"
    );
}


/**
 * Check whether the evidence contains
 * categorical information.
 */
function hasCategoricalEvidence(
    evidencePackage
) {
    if (
        !evidencePackage ||
        !Array.isArray(
            evidencePackage.evidence
        )
    ) {
        return false;
    }

    return evidencePackage.evidence.some(
        evidence =>
            evidence.type ===
            "categorical_statistics"
    );
}


/**
 * Detect the type of question using
 * simple deterministic keywords.
 *
 * This is NOT the final AI Router.
 *
 * It only helps determine the minimum
 * evidence requirements.
 */
function classifyQuestion(
    question
) {
    const text =
        normalizeQuestion(question);

    if (!text) {
        return "unknown";
    }

    const predictionKeywords = [
        "predict",
        "prediction",
        "forecast",
        "future",
    ];

    const correlationKeywords = [
        "correlation",
        "relationship",
        "related",
        "association",
    ];

    const distributionKeywords = [
        "distribution",
        "frequency",
        "count",
        "percentage",
        "proportion",
    ];

    const statisticsKeywords = [
        "average",
        "mean",
        "median",
        "minimum",
        "maximum",
        "max",
        "min",
        "standard deviation",
        "variance",
        "outlier",
    ];

    if (
        predictionKeywords.some(
            keyword =>
                text.includes(keyword)
        )
    ) {
        return "prediction";
    }

    if (
        correlationKeywords.some(
            keyword =>
                text.includes(keyword)
        )
    ) {
        return "correlation";
    }

    if (
        distributionKeywords.some(
            keyword =>
                text.includes(keyword)
        )
    ) {
        return "distribution";
    }

    if (
        statisticsKeywords.some(
            keyword =>
                text.includes(keyword)
        )
    ) {
        return "statistics";
    }

    return "general_data";
}


/**
 * Determine minimum evidence requirements
 * for a question.
 */
function getEvidenceRequirements(
    question
) {
    const questionType =
        classifyQuestion(
            question
        );

    switch (questionType) {

        case "statistics":
            return {
                question_type:
                    questionType,

                required_evidence_types: [
                    "numeric_statistics",
                ],
            };

        case "correlation":
            return {
                question_type:
                    questionType,

                required_evidence_types: [
                    "correlation",
                ],
            };

        case "distribution":
            return {
                question_type:
                    questionType,

                required_evidence_types: [
                    "categorical_statistics",
                ],
            };

        case "prediction":
            return {
                question_type:
                    questionType,

                required_evidence_types: [
                    "numeric_statistics",
                ],
            };

        default:
            return {
                question_type:
                    questionType,

                required_evidence_types: [],
            };
    }
}


/**
 * Check whether required evidence types
 * exist.
 */
function validateRequiredEvidenceTypes(
    evidencePackage,
    requiredTypes
) {
    const evidenceTypes =
        new Set(
            (
                evidencePackage?.evidence ||
                []
            ).map(
                evidence =>
                    evidence.type
            )
        );

    const missing =
        (requiredTypes || []).filter(
            type =>
                !evidenceTypes.has(type)
        );

    return {
        valid:
            missing.length === 0,

        missing,
    };
}


/**
 * Determine whether there is enough
 * evidence to answer a question.
 */
function checkEvidenceSufficiency(
    question,
    evidencePackage,
    availableColumns = []
) {
    const errors = [];
    const warnings = [];

    if (
        !evidencePackage ||
        !Array.isArray(
            evidencePackage.evidence
        ) ||
        evidencePackage.evidence.length ===
            0
    ) {
        return {
            sufficient: false,
            confidence: 0,
            errors: [
                "No evidence is available for this question.",
            ],
            warnings: [],
            question_type: "unknown",
            referenced_columns: [],
        };
    }

    const referencedColumns =
        findReferencedColumns(
            question,
            availableColumns
        );

    const requirements =
        getEvidenceRequirements(
            question
        );

    const typeValidation =
        validateRequiredEvidenceTypes(
            evidencePackage,
            requirements.required_evidence_types
        );

    if (!typeValidation.valid) {
        errors.push(
            `Required evidence types are missing: ${typeValidation.missing.join(", ")}.`
        );
    }

    if (
        referencedColumns.length > 0
    ) {
        const columnEvidence =
            getColumnEvidence(
                evidencePackage,
                referencedColumns
            );

        if (
            columnEvidence.length ===
            0
        ) {
            errors.push(
                `No evidence was found for the referenced column(s): ${referencedColumns.join(", ")}.`
            );
        }
    }

    if (
        requirements.question_type ===
        "correlation" &&
        !hasNumericEvidence(
            evidencePackage
        )
    ) {
        errors.push(
            "Correlation questions require numeric evidence."
        );
    }

    if (
        requirements.question_type ===
        "distribution" &&
        !hasCategoricalEvidence(
            evidencePackage
        )
    ) {
        warnings.push(
            "No categorical evidence was found. A distribution may require additional data analysis."
        );
    }

    let confidence = 1;

    if (errors.length > 0) {
        confidence = 0;
    } else if (
        warnings.length > 0
    ) {
        confidence = 0.7;
    }

    return {
        sufficient:
            errors.length === 0,

        confidence,

        errors,

        warnings,

        question_type:
            requirements.question_type,

        referenced_columns:
            referencedColumns,
    };
}


/**
 * Final validation before AI processing.
 */
function validateForAI(
    question,
    evidencePackage,
    availableColumns = []
) {
    const packageValidation =
        validateEvidencePackage(
            evidencePackage
        );

    if (
        !packageValidation.valid
    ) {
        return {
            valid: false,

            sufficient: false,

            confidence: 0,

            stage:
                "evidence_package",

            errors:
                packageValidation.errors,

            warnings:
                packageValidation.warnings,
        };
    }

    const sufficiency =
        checkEvidenceSufficiency(
            question,
            evidencePackage,
            availableColumns
        );

    return {
        valid: true,

        sufficient:
            sufficiency.sufficient,

        confidence:
            sufficiency.confidence,

        stage:
            sufficiency.sufficient
                ? "validated"
                : "insufficient_evidence",

        question_type:
            sufficiency.question_type,

        referenced_columns:
            sufficiency.referenced_columns,

        errors:
            sufficiency.errors,

        warnings:
            sufficiency.warnings,
    };
}


module.exports = {
    normalizeQuestion,
    findReferencedColumns,
    validateEvidenceItem,
    validateEvidencePackage,
    validateEvidenceReferences,
    validateColumns,
    getColumnEvidence,
    hasNumericEvidence,
    hasCategoricalEvidence,
    classifyQuestion,
    getEvidenceRequirements,
    validateRequiredEvidenceTypes,
    checkEvidenceSufficiency,
    validateForAI,
};