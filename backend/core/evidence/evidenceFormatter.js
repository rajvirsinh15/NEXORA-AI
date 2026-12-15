/**
 * NEXORA AI - Evidence Formatter
 *
 * Responsibility:
 * - Format evidence for LLM consumption
 * - Create stable evidence IDs
 * - Build compact context
 * - Preserve structured evidence
 * - Prepare evidence for citations
 *
 * This module does NOT:
 * - Read files
 * - Access MySQL
 * - Call an LLM
 * - Generate answers
 */


/**
 * Create a stable evidence ID.
 */
function createEvidenceId(
    evidence,
    index
) {
    const type =
        evidence?.type || "unknown";

    const column =
        evidence?.column || "";

    const columns =
        Array.isArray(evidence?.columns)
            ? evidence.columns.join("_")
            : "";

    return `E${index + 1}_${type}_${column || columns || "dataset"}`
        .replace(/[^a-zA-Z0-9_]/g, "_")
        .toLowerCase();
}


/**
 * Add IDs to an evidence package.
 */
function addEvidenceIds(
    evidencePackage
) {
    if (
        !evidencePackage ||
        !Array.isArray(
            evidencePackage.evidence
        )
    ) {
        return {
            ...evidencePackage,
            evidence: [],
            evidence_count: 0,
        };
    }

    const evidence =
        evidencePackage.evidence.map(
            (item, index) => ({
                ...item,
                evidence_id:
                    item.evidence_id ||
                    createEvidenceId(
                        item,
                        index
                    ),
            })
        );

    return {
        ...evidencePackage,

        evidence,

        evidence_count:
            evidence.length,
    };
}


/**
 * Format a single evidence item
 * into an LLM-readable statement.
 */
function formatEvidenceItem(
    evidence
) {
    if (!evidence) {
        return "";
    }

    const id =
        evidence.evidence_id ||
        "unknown";

    const type =
        evidence.type ||
        "fact";

    const fact =
        evidence.fact ||
        "";

    return `[${id}] ${type}: ${fact}`;
}


/**
 * Convert evidence into plain-text
 * context for an LLM.
 */
function formatEvidenceAsText(
    evidencePackage,
    options = {}
) {
    if (
        !evidencePackage ||
        !Array.isArray(
            evidencePackage.evidence
        )
    ) {
        return "";
    }

    const maxItems =
        Number.isInteger(
            options.maxItems
        )
            ? options.maxItems
            : 50;

    const includeData =
        options.includeData === true;

    const evidence =
        evidencePackage.evidence.slice(
            0,
            maxItems
        );

    return evidence
        .map(item => {

            const base =
                formatEvidenceItem(
                    item
                );

            if (
                includeData &&
                item.data
            ) {
                return (
                    `${base}\n` +
                    `Data: ${JSON.stringify(
                        item.data
                    )}`
                );
            }

            return base;
        })
        .join("\n");
}


/**
 * Format evidence into structured
 * LLM context.
 */
function formatEvidenceAsStructured(
    evidencePackage,
    maxItems = 50
) {
    if (
        !evidencePackage ||
        !Array.isArray(
            evidencePackage.evidence
        )
    ) {
        return [];
    }

    return evidencePackage.evidence
        .slice(0, maxItems)
        .map(item => ({
            evidence_id:
                item.evidence_id,

            type:
                item.type,

            source:
                item.source,

            column:
                item.column,

            columns:
                item.columns,

            fact:
                item.fact,

            data:
                item.data,
        }));
}


/**
 * Build a citation map.
 *
 * Example:
 *
 * {
 *   E1_dataset_overview_dataset: {
 *      evidence_id: "...",
 *      fact: "..."
 *   }
 * }
 */
function buildCitationMap(
    evidencePackage
) {
    if (
        !evidencePackage ||
        !Array.isArray(
            evidencePackage.evidence
        )
    ) {
        return {};
    }

    const citationMap = {};

    evidencePackage.evidence.forEach(
        evidence => {

            if (
                !evidence.evidence_id
            ) {
                return;
            }

            citationMap[
                evidence.evidence_id
            ] = {
                evidence_id:
                    evidence.evidence_id,

                type:
                    evidence.type,

                source:
                    evidence.source,

                column:
                    evidence.column,

                columns:
                    evidence.columns,

                fact:
                    evidence.fact,
            };
        }
    );

    return citationMap;
}


/**
 * Get evidence IDs.
 */
function getEvidenceIds(
    evidencePackage
) {
    if (
        !evidencePackage ||
        !Array.isArray(
            evidencePackage.evidence
        )
    ) {
        return [];
    }

    return evidencePackage.evidence
        .map(
            evidence =>
                evidence.evidence_id
        )
        .filter(Boolean);
}


/**
 * Find evidence by ID.
 */
function findEvidenceById(
    evidencePackage,
    evidenceId
) {
    if (
        !evidencePackage ||
        !Array.isArray(
            evidencePackage.evidence
        ) ||
        !evidenceId
    ) {
        return null;
    }

    return (
        evidencePackage.evidence.find(
            evidence =>
                evidence.evidence_id ===
                evidenceId
        ) || null
    );
}


/**
 * Find multiple evidence items
 * by their IDs.
 */
function findEvidenceByIds(
    evidencePackage,
    evidenceIds
) {
    if (
        !Array.isArray(evidenceIds)
    ) {
        return [];
    }

    return evidenceIds
        .map(id =>
            findEvidenceById(
                evidencePackage,
                id
            )
        )
        .filter(Boolean);
}


/**
 * Build compact LLM context.
 *
 * This is intentionally different from
 * sending the complete dataset.
 */
function buildLLMContext(
    evidencePackage,
    options = {}
) {
    const packageWithIds =
        addEvidenceIds(
            evidencePackage
        );

    const maxItems =
        Number.isInteger(
            options.maxItems
        )
            ? options.maxItems
            : 50;

    const includeData =
        options.includeData === true;

    return {
        source:
            "nexora_data_engine",

        evidence_count:
            packageWithIds.evidence_count,

        evidence:
            formatEvidenceAsStructured(
                packageWithIds,
                maxItems
            ),

        text:
            formatEvidenceAsText(
                packageWithIds,
                {
                    maxItems,
                    includeData,
                }
            ),
    };
}


/**
 * Build citation-ready context.
 */
function buildCitationContext(
    evidencePackage
) {
    const packageWithIds =
        addEvidenceIds(
            evidencePackage
        );

    return {
        evidence_ids:
            getEvidenceIds(
                packageWithIds
            ),

        citations:
            buildCitationMap(
                packageWithIds
            ),
    };
}


/**
 * Validate that evidence contains
 * enough information to be used.
 */
function validateEvidencePackage(
    evidencePackage
) {
    if (!evidencePackage) {
        return {
            valid: false,
            reason:
                "Evidence package is missing.",
        };
    }

    if (
        !Array.isArray(
            evidencePackage.evidence
        )
    ) {
        return {
            valid: false,
            reason:
                "Evidence array is missing.",
        };
    }

    if (
        evidencePackage.evidence.length ===
        0
    ) {
        return {
            valid: false,
            reason:
                "Evidence package contains no evidence.",
        };
    }

    const invalidItems =
        evidencePackage.evidence.filter(
            item =>
                !item.type ||
                !item.fact
        );

    if (
        invalidItems.length > 0
    ) {
        return {
            valid: false,
            reason:
                `${invalidItems.length} evidence item(s) are missing type or fact.`,
        };
    }

    return {
        valid: true,
        reason: null,
    };
}


/**
 * Create the final evidence context
 * used by downstream AI services.
 */
function prepareEvidenceForAI(
    evidencePackage,
    options = {}
) {
    const withIds =
        addEvidenceIds(
            evidencePackage
        );

    const validation =
        validateEvidencePackage(
            withIds
        );

    if (!validation.valid) {
        return {
            valid: false,
            error: validation.reason,
            context: null,
        };
    }

    const context =
        buildLLMContext(
            withIds,
            options
        );

    const citations =
        buildCitationContext(
            withIds
        );

    return {
        valid: true,

        error: null,

        context,

        citations,
    };
}


module.exports = {
    createEvidenceId,
    addEvidenceIds,
    formatEvidenceItem,
    formatEvidenceAsText,
    formatEvidenceAsStructured,
    buildCitationMap,
    getEvidenceIds,
    findEvidenceById,
    findEvidenceByIds,
    buildLLMContext,
    buildCitationContext,
    validateEvidencePackage,
    prepareEvidenceForAI,
};