
import importlib.util
import json
import math
import sys
import traceback
from pathlib import Path

import numpy as np


# ============================================================
# MODULE LOADING — DO NOT IMPORT THIS ENGINE INTO ITSELF
# ============================================================

BACKEND_ROOT = Path(__file__).resolve().parents[2]
STATISTICS_DIR = BACKEND_ROOT / "core" / "statistics"


def load_module(module_name, file_path):
    if not file_path.is_file():
        raise FileNotFoundError(f"Module file not found: {file_path}")

    spec = importlib.util.spec_from_file_location(
        module_name, file_path
    )

    if spec is None or spec.loader is None:
        raise ImportError(f"Cannot load module: {file_path}")

    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


base = load_module(
    "nexora_statistical_functions",
    STATISTICS_DIR / "statistical_tests.py",
)

extended = load_module(
    "nexora_extended_statistical_functions",
    STATISTICS_DIR / "statistical_tests_extended.py",
)

independent_t_test = base.independent_t_test
paired_t_test = base.paired_t_test
one_way_anova = base.one_way_anova
correlation_test = base.correlation_test
chi_square_test = base.chi_square_test

tukey_hsd = extended.tukey_hsd
normality_test = extended.normality_test
levene_test = extended.levene_test
mann_whitney_u = extended.mann_whitney_u
wilcoxon_signed_rank = extended.wilcoxon_signed_rank
kruskal_wallis = extended.kruskal_wallis


# ============================================================
# JSON SERIALIZATION
# ============================================================

def json_clean(value):
    if isinstance(value, dict):
        return {
            str(key): json_clean(item)
            for key, item in value.items()
        }

    if isinstance(value, (list, tuple)):
        return [json_clean(item) for item in value]

    if isinstance(value, np.ndarray):
        return json_clean(value.tolist())

    if isinstance(value, np.integer):
        return int(value)

    if isinstance(value, (np.floating, float)):
        number = float(value)
        return number if math.isfinite(number) else None

    if isinstance(value, np.bool_):
        return bool(value)

    if value is None or isinstance(value, (str, int, bool)):
        return value

    return str(value)


# ============================================================
# VALIDATION
# ============================================================

def require_list(payload, key):
    value = payload.get(key)

    if not isinstance(value, list):
        raise ValueError(f"'{key}' must be a JSON array.")

    return value


def validate_alpha(payload):
    alpha = payload.get("alpha", 0.05)

    if isinstance(alpha, bool) or not isinstance(alpha, (int, float)):
        raise ValueError("'alpha' must be a number.")

    if not math.isfinite(float(alpha)) or not 0 < alpha < 1:
        raise ValueError("'alpha' must be between 0 and 1.")

    return float(alpha)


def optional_group_names(payload):
    names = payload.get("group_names")

    if names is not None:
        if not isinstance(names, list):
            raise ValueError("'group_names' must be a JSON array.")

        if not all(
            isinstance(name, str) and name.strip()
            for name in names
        ):
            raise ValueError(
                "'group_names' must contain non-empty strings."
            )

    return names


def validate_string_option(payload, key, allowed, default):
    value = payload.get(key, default)

    if not isinstance(value, str):
        raise ValueError(
            f"'{key}' must be one of: {', '.join(allowed)}."
        )

    value = value.strip().lower()

    if value not in allowed:
        raise ValueError(
            f"'{key}' must be one of: {', '.join(allowed)}."
        )

    return value


# ============================================================
# STATISTICAL OPERATION DISPATCH
# ============================================================

def execute(payload):
    if not isinstance(payload, dict):
        raise ValueError("The request must be a JSON object.")

    operation = payload.get("operation")

    if not isinstance(operation, str):
        raise ValueError("'operation' must be a string.")

    operation = operation.strip().lower()
    alpha = validate_alpha(payload)

    if operation == "independent_t_test":
        equal_variance = payload.get("equal_variance", False)

        if not isinstance(equal_variance, bool):
            raise ValueError("'equal_variance' must be true or false.")

        result = independent_t_test(
            require_list(payload, "group_a"),
            require_list(payload, "group_b"),
            alpha=alpha,
            equal_variance=equal_variance,
        )

    elif operation == "paired_t_test":
        result = paired_t_test(
            require_list(payload, "before"),
            require_list(payload, "after"),
            alpha=alpha,
        )

    elif operation == "one_way_anova":
        result = one_way_anova(
            require_list(payload, "groups"),
            alpha=alpha,
        )

    elif operation == "correlation_test":
        method = validate_string_option(
            payload, "method", ("pearson", "spearman"), "pearson"
        )

        result = correlation_test(
            require_list(payload, "x"),
            require_list(payload, "y"),
            method=method,
            alpha=alpha,
        )

    elif operation == "chi_square_test":
        result = chi_square_test(
            require_list(payload, "observed_table"),
            alpha=alpha,
        )

    elif operation == "tukey_hsd":
        result = tukey_hsd(
            require_list(payload, "groups"),
            group_names=optional_group_names(payload),
            alpha=alpha,
        )

    elif operation == "normality_test":
        result = normality_test(
            require_list(payload, "values"),
            alpha=alpha,
        )

    elif operation == "levene_test":
        center = validate_string_option(
            payload, "center", ("mean", "median", "trimmed"), "median"
        )

        result = levene_test(
            require_list(payload, "groups"),
            alpha=alpha,
            center=center,
        )

    elif operation == "mann_whitney_u":
        alternative = validate_string_option(
            payload,
            "alternative",
            ("two-sided", "less", "greater"),
            "two-sided",
        )

        result = mann_whitney_u(
            require_list(payload, "group_a"),
            require_list(payload, "group_b"),
            alpha=alpha,
            alternative=alternative,
        )

    elif operation == "wilcoxon_signed_rank":
        alternative = validate_string_option(
            payload,
            "alternative",
            ("two-sided", "less", "greater"),
            "two-sided",
        )

        result = wilcoxon_signed_rank(
            require_list(payload, "before"),
            require_list(payload, "after"),
            alpha=alpha,
            alternative=alternative,
        )

    elif operation == "kruskal_wallis":
        result = kruskal_wallis(
            require_list(payload, "groups"),
            group_names=optional_group_names(payload),
            alpha=alpha,
        )

    else:
        raise ValueError(
            "Unsupported operation. Supported operations: "
            "independent_t_test, paired_t_test, one_way_anova, "
            "correlation_test, chi_square_test, tukey_hsd, "
            "normality_test, levene_test, mann_whitney_u, "
            "wilcoxon_signed_rank, kruskal_wallis."
        )

    return json_clean(result)


# ============================================================
# COMMAND-LINE JSON INTERFACE
# ============================================================

def main():
    try:
        raw_input = sys.stdin.read()

        if not raw_input.strip():
            raise ValueError("A JSON request is required.")

        payload = json.loads(raw_input)
        result = execute(payload)

        print(json.dumps({
            "success": True,
            "operation": payload.get("operation"),
            "result": result,
        }, allow_nan=False))

    except Exception as error:
        print(json.dumps({
            "success": False,
            "message": str(error),
            "details": traceback.format_exc(limit=3),
        }, allow_nan=False))

        sys.exit(1)


if __name__ == "__main__":
    main()
