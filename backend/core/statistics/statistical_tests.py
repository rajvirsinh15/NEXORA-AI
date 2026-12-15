
import math
import warnings

import numpy as np
from scipy import stats


# ============================================================
# VALIDATION AND SHARED HELPERS
# ============================================================

def _clean_numeric(values):
    """Keep finite numeric observations and reject invalid values."""
    if not isinstance(values, (list, tuple, np.ndarray)):
        raise ValueError("Input data must be a list of numeric values.")

    cleaned = []

    for value in values:
        if value is None or isinstance(value, (bool, np.bool_)):
            continue

        try:
            number = float(value)
        except (TypeError, ValueError):
            continue

        if math.isfinite(number):
            cleaned.append(number)

    return np.asarray(cleaned, dtype=float)


def _validate_alpha(alpha):
    if isinstance(alpha, bool):
        raise ValueError("alpha must be between 0 and 1.")

    try:
        alpha = float(alpha)
    except (TypeError, ValueError):
        raise ValueError("alpha must be numeric.") from None

    if not math.isfinite(alpha) or not 0 < alpha < 1:
        raise ValueError("alpha must be between 0 and 1.")

    return alpha


def _confidence_interval(estimate, standard_error, degrees_freedom, alpha):
    """Calculate a two-sided confidence interval."""
    if (
        not math.isfinite(estimate)
        or not math.isfinite(standard_error)
        or standard_error < 0
        or not math.isfinite(degrees_freedom)
        or degrees_freedom <= 0
    ):
        return None

    if standard_error == 0:
        return [float(estimate), float(estimate)]

    critical = stats.t.ppf(1 - alpha / 2, degrees_freedom)
    margin = critical * standard_error

    return [
        float(estimate - margin),
        float(estimate + margin),
    ]


def _result(test_name, statistic, p_value, alpha, **extra):
    """Build a consistent, JSON-compatible statistical result."""
    statistic = float(statistic) if statistic is not None else float("nan")
    p_value = float(p_value) if p_value is not None else float("nan")

    valid_p = math.isfinite(p_value)

    return {
        "test": test_name,
        "statistic": statistic if math.isfinite(statistic) else None,
        "p_value": p_value if valid_p else None,
        "alpha": alpha,
        "significant": bool(p_value < alpha) if valid_p else None,
        "conclusion": (
            "Reject the null hypothesis."
            if valid_p and p_value < alpha
            else "Fail to reject the null hypothesis."
            if valid_p
            else "The test result is undefined."
        ),
        **extra,
    }


# ============================================================
# 1. INDEPENDENT TWO-SAMPLE T-TEST
# ============================================================

def independent_t_test(
    group_a,
    group_b,
    alpha=0.05,
    equal_variance=False,
):
    """
    Independent two-sample t-test.

    Welch's t-test is used by default.
    Handles identical constant groups without a precision-loss warning.
    """
    alpha = _validate_alpha(alpha)
    a = _clean_numeric(group_a)
    b = _clean_numeric(group_b)

    if len(a) < 2 or len(b) < 2:
        raise ValueError(
            "Each independent group must contain at least two valid observations."
        )

    if not isinstance(equal_variance, bool):
        raise ValueError("equal_variance must be a boolean.")

    n_a = len(a)
    n_b = len(b)

    mean_a = float(np.mean(a))
    mean_b = float(np.mean(b))
    difference = mean_a - mean_b

    variance_a = float(np.var(a, ddof=1))
    variance_b = float(np.var(b, ddof=1))

    assumptions = [
        "Observations should be independent within and between groups.",
        "Each group's observations should be approximately normally distributed for small samples.",
        "Welch's test is used by default and does not assume equal variances.",
    ]

    # Identical constant groups: the test statistic is undefined.
    if (
        variance_a == 0
        and variance_b == 0
        and mean_a == mean_b
    ):
        return _result(
            "independent_t_test",
            None,
            None,
            alpha,
            group_a_size=n_a,
            group_b_size=n_b,
            group_a_mean=mean_a,
            group_b_mean=mean_b,
            mean_difference=difference,
            degrees_of_freedom=None,
            confidence_interval=None,
            cohens_d=None,
            conclusion=(
                "The test result is undefined because both groups "
                "have identical constant values."
            ),
            assumptions=assumptions + [
                "Both groups have zero variance and identical means."
            ],
        )

    if equal_variance:
        degrees_freedom = n_a + n_b - 2

        pooled_variance = (
            (n_a - 1) * variance_a
            + (n_b - 1) * variance_b
        ) / degrees_freedom

        standard_error = math.sqrt(
            pooled_variance * (1 / n_a + 1 / n_b)
        )
    else:
        term_a = variance_a / n_a
        term_b = variance_b / n_b
        variance_sum = term_a + term_b

        standard_error = math.sqrt(variance_sum)

        denominator = (
            term_a**2 / (n_a - 1)
            + term_b**2 / (n_b - 1)
        )

        degrees_freedom = (
            variance_sum**2 / denominator
            if denominator > 0
            else float("nan")
        )

    pooled_variance = (
        ((n_a - 1) * variance_a + (n_b - 1) * variance_b)
        / (n_a + n_b - 2)
    )
    pooled_sd = math.sqrt(pooled_variance)

    # Degenerate groups can produce a zero estimated standard error.
    if standard_error == 0:
        if difference == 0:
            statistic = None
            p_value = None
            confidence_interval = None
            conclusion = (
                "The test result is undefined because the standard error is zero."
            )
            significant = None
        else:
            statistic = math.copysign(float("inf"), difference)
            p_value = 0.0
            confidence_interval = [difference, difference]
            conclusion = "Reject the null hypothesis."
            significant = True

        return _result(
            "independent_t_test",
            statistic,
            p_value,
            alpha,
            group_a_size=n_a,
            group_b_size=n_b,
            group_a_mean=mean_a,
            group_b_mean=mean_b,
            mean_difference=difference,
            degrees_of_freedom=(
                float(degrees_freedom)
                if math.isfinite(degrees_freedom)
                else None
            ),
            confidence_interval=confidence_interval,
            cohens_d=None,
            conclusion=conclusion,
            significant=significant,
            assumptions=assumptions + [
                "The estimated standard error is zero; interpret this degenerate-sample result cautiously."
            ],
        )

    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)

        test = stats.ttest_ind(
            a,
            b,
            equal_var=equal_variance,
        )

    effect_size = difference / pooled_sd if pooled_sd > 0 else None

    return _result(
        "independent_t_test",
        test.statistic,
        test.pvalue,
        alpha,
        group_a_size=n_a,
        group_b_size=n_b,
        group_a_mean=mean_a,
        group_b_mean=mean_b,
        mean_difference=difference,
        degrees_of_freedom=(
            float(degrees_freedom)
            if math.isfinite(degrees_freedom)
            else None
        ),
        confidence_interval=_confidence_interval(
            difference,
            standard_error,
            degrees_freedom,
            alpha,
        ),
        cohens_d=effect_size,
        assumptions=assumptions,
    )


# ============================================================
# 2. PAIRED T-TEST
# ============================================================

def paired_t_test(before, after, alpha=0.05):
    """Paired-sample t-test for before-and-after measurements."""
    alpha = _validate_alpha(alpha)

    before = _clean_numeric(before)
    after = _clean_numeric(after)

    if len(before) != len(after):
        raise ValueError(
            "Before and after arrays must have equal lengths."
        )

    if len(before) < 2:
        raise ValueError("At least two complete pairs are required.")

    differences = after - before
    n = len(differences)

    mean_difference = float(np.mean(differences))
    sd_difference = float(np.std(differences, ddof=1))
    degrees_freedom = n - 1

    assumptions = [
        "Observations are paired correctly.",
        "Pairs are independent of other pairs.",
        "Differences should be approximately normally distributed for small samples.",
    ]

    if np.all(differences == 0):
        return _result(
            "paired_t_test",
            None,
            None,
            alpha,
            pairs=n,
            mean_before=float(np.mean(before)),
            mean_after=float(np.mean(after)),
            mean_difference=0.0,
            degrees_of_freedom=degrees_freedom,
            confidence_interval=[0.0, 0.0],
            cohens_dz=None,
            assumptions=assumptions + [
                "All paired differences are zero, so the t-statistic is undefined."
            ],
        )

    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        test = stats.ttest_rel(after, before)

    standard_error = sd_difference / math.sqrt(n)

    return _result(
        "paired_t_test",
        test.statistic,
        test.pvalue,
        alpha,
        pairs=n,
        mean_before=float(np.mean(before)),
        mean_after=float(np.mean(after)),
        mean_difference=mean_difference,
        degrees_of_freedom=degrees_freedom,
        confidence_interval=_confidence_interval(
            mean_difference,
            standard_error,
            degrees_freedom,
            alpha,
        ),
        cohens_dz=(
            mean_difference / sd_difference
            if sd_difference > 0
            else None
        ),
        assumptions=assumptions,
    )


# ============================================================
# 3. ONE-WAY ANOVA
# ============================================================

def one_way_anova(groups, alpha=0.05):
    """One-way ANOVA for independent groups."""
    alpha = _validate_alpha(alpha)

    if not isinstance(groups, (list, tuple)) or len(groups) < 2:
        raise ValueError("ANOVA requires at least two groups.")

    cleaned_groups = [
        _clean_numeric(group) for group in groups
    ]

    if any(len(group) < 2 for group in cleaned_groups):
        raise ValueError(
            "Each ANOVA group must contain at least two valid observations."
        )

    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        test = stats.f_oneway(*cleaned_groups)

    all_values = np.concatenate(cleaned_groups)
    grand_mean = float(np.mean(all_values))

    between_sum = sum(
        len(group) * (float(np.mean(group)) - grand_mean) ** 2
        for group in cleaned_groups
    )

    total_sum = float(
        np.sum((all_values - grand_mean) ** 2)
    )

    eta_squared = (
        between_sum / total_sum
        if total_sum > 0
        else None
    )

    return _result(
        "one_way_anova",
        test.statistic,
        test.pvalue,
        alpha,
        group_count=len(cleaned_groups),
        sample_sizes=[len(group) for group in cleaned_groups],
        group_means=[
            float(np.mean(group)) for group in cleaned_groups
        ],
        eta_squared=eta_squared,
        follow_up=(
            "Consider a suitable post-hoc test if the overall result is significant."
        ),
        assumptions=[
            "Observations are independent.",
            "Groups are approximately normally distributed.",
            "Group variances are approximately equal for classical ANOVA.",
        ],
    )


# ============================================================
# 4. PEARSON / SPEARMAN CORRELATION
# ============================================================

def correlation_test(x, y, method="pearson", alpha=0.05):
    """Calculate Pearson or Spearman correlation."""
    alpha = _validate_alpha(alpha)

    if not isinstance(x, (list, tuple, np.ndarray)):
        raise ValueError("x must be an array.")

    if not isinstance(y, (list, tuple, np.ndarray)):
        raise ValueError("y must be an array.")

    if len(x) != len(y):
        raise ValueError("x and y must have equal lengths.")

    if not isinstance(method, str):
        raise ValueError("method must be pearson or spearman.")

    method = method.strip().lower()

    if method not in ("pearson", "spearman"):
        raise ValueError("method must be pearson or spearman.")

    pairs = []

    for left, right in zip(x, y):
        try:
            if (
                left is None
                or right is None
                or isinstance(left, (bool, np.bool_))
                or isinstance(right, (bool, np.bool_))
            ):
                continue

            a = float(left)
            b = float(right)
        except (TypeError, ValueError):
            continue

        if math.isfinite(a) and math.isfinite(b):
            pairs.append((a, b))

    if len(pairs) < 3:
        raise ValueError("At least three valid pairs are required.")

    a = np.asarray([pair[0] for pair in pairs])
    b = np.asarray([pair[1] for pair in pairs])

    if np.std(a) == 0 or np.std(b) == 0:
        raise ValueError(
            "Correlation is undefined for constant input values."
        )

    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)

        test = (
            stats.pearsonr(a, b)
            if method == "pearson"
            else stats.spearmanr(a, b)
        )

    coefficient = float(test.statistic)

    if not math.isfinite(coefficient):
        raise ValueError(
            "Correlation is undefined; check the input values."
        )

    magnitude = abs(coefficient)

    strength = (
        "very strong" if magnitude >= 0.8
        else "strong" if magnitude >= 0.6
        else "moderate" if magnitude >= 0.4
        else "weak" if magnitude >= 0.2
        else "very weak"
    )

    return _result(
        f"{method}_correlation",
        coefficient,
        test.pvalue,
        alpha,
        correlation_coefficient=coefficient,
        method=method,
        sample_size=len(pairs),
        strength=strength,
        direction=(
            "positive" if coefficient > 0
            else "negative" if coefficient < 0
            else "none"
        ),
        note="Correlation does not establish causation.",
    )


# ============================================================
# 5. CHI-SQUARE TEST
# ============================================================

def chi_square_test(observed_table, alpha=0.05):
    """Pearson chi-square test of independence."""
    alpha = _validate_alpha(alpha)

    try:
        observed = np.asarray(observed_table, dtype=float)
    except (TypeError, ValueError):
        raise ValueError(
            "The contingency table must contain numeric counts."
        ) from None

    if observed.ndim != 2 or min(observed.shape) < 2:
        raise ValueError(
            "The table must have at least two rows and two columns."
        )

    if (
        not np.all(np.isfinite(observed))
        or np.any(observed < 0)
        or not np.all(observed == np.floor(observed))
    ):
        raise ValueError(
            "Observed counts must be finite, non-negative integers."
        )

    if (
        np.any(np.sum(observed, axis=0) == 0)
        or np.any(np.sum(observed, axis=1) == 0)
    ):
        raise ValueError(
            "Every row and column must have a positive total."
        )

    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        test = stats.chi2_contingency(
            observed,
            correction=False,
        )

    expected = test.expected_freq
    n = float(np.sum(observed))

    denominator = n * (min(observed.shape) - 1)

    cramer_v = (
        math.sqrt(float(test.statistic) / denominator)
        if denominator > 0
        else None
    )

    low_expected_count_warning = bool(np.any(expected < 5))

    assumptions = [
        "Observations are independent.",
        "The table contains frequency counts, not percentages.",
        "Expected frequencies should generally be sufficiently large.",
    ]

    if low_expected_count_warning:
        assumptions.append(
            "Some expected frequencies are below 5; the chi-square approximation may be unreliable."
        )

    return _result(
        "chi_square_test",
        test.statistic,
        test.pvalue,
        alpha,
        degrees_of_freedom=int(test.dof),
        sample_size=int(n),
        expected_frequencies=expected.tolist(),
        cramer_v=cramer_v,
        low_expected_count_warning=low_expected_count_warning,
        assumptions=assumptions,
    )


# ============================================================
# BACKWARD-COMPATIBLE DESCRIPTIVE STATISTICS HELPERS
# ============================================================

def mean(values):
    data = _clean_numeric(values)
    return float(np.mean(data)) if len(data) else None


def median(values):
    data = _clean_numeric(values)
    return float(np.median(data)) if len(data) else None


def standardDeviation(values, sample=True):
    data = _clean_numeric(values)

    if not len(data) or (sample and len(data) < 2):
        return None

    return float(np.std(data, ddof=1 if sample else 0))


def variance(values, sample=True):
    data = _clean_numeric(values)

    if not len(data) or (sample and len(data) < 2):
        return None

    return float(np.var(data, ddof=1 if sample else 0))


def min(values):
    data = _clean_numeric(values)
    return float(np.min(data)) if len(data) else None


def max(values):
    data = _clean_numeric(values)
    return float(np.max(data)) if len(data) else None


def quartile(values, q):
    data = _clean_numeric(values)

    if not len(data):
        return None

    if isinstance(q, bool) or not isinstance(q, (int, float)):
        raise ValueError("q must be between 0 and 1.")

    if not 0 <= q <= 1:
        raise ValueError("q must be between 0 and 1.")

    return float(np.quantile(data, q))


def quantile(values, q):
    return quartile(values, q)


def mode(values):
    data = _clean_numeric(values)

    if not len(data):
        return []

    result = stats.mode(data, keepdims=False)

    return (
        [float(result.mode)]
        if result.count > 1
        else []
    )


def detectOutliers(values):
    data = _clean_numeric(values)

    if len(data) < 4:
        return []

    q1, q3 = np.quantile(data, [0.25, 0.75])
    spread = q3 - q1

    lower = q1 - 1.5 * spread
    upper = q3 + 1.5 * spread

    return [
        float(value)
        for value in data
        if value < lower or value > upper
    ]


def summarizeNumeric(values):
    data = _clean_numeric(values)

    if not len(data):
        return {"count": 0}

    return {
        "count": int(len(data)),
        "mean": float(np.mean(data)),
        "median": float(np.median(data)),
        "standard_deviation": (
            float(np.std(data, ddof=1))
            if len(data) > 1
            else 0.0
        ),
        "variance": (
            float(np.var(data, ddof=1))
            if len(data) > 1
            else 0.0
        ),
        "min": float(np.min(data)),
        "max": float(np.max(data)),
        "q1": float(np.quantile(data, 0.25)),
        "q3": float(np.quantile(data, 0.75)),
        "outliers": detectOutliers(data),
    }


def analyzeNumericColumn(values):
    return summarizeNumeric(values)


def analyzeCategoricalColumn(values):
    cleaned = [
        str(value)
        for value in values
        if value is not None
    ]

    counts = {}

    for value in cleaned:
        counts[value] = counts.get(value, 0) + 1

    return {
        "count": len(cleaned),
        "unique_count": len(counts),
        "value_counts": counts,
    }


# ============================================================
# UNIVERSAL DATASET STATISTICS
# ============================================================

def analyzeStatistics(records, profile=None):
    """
    Analyze dataset statistics using the existing profiler when available.

    Returns the summary, numeric_analysis, categorical_analysis,
    and excluded_columns structures expected by NEXORA AI.
    """
    if not records:
        return {
            "summary": {
                "rows": 0,
                "columns": 0,
                "numeric_columns": 0,
                "categorical_columns": 0,
                "text_columns": 0,
                "identifier_columns": 0,
                "empty_columns": 0,
            },
            "numeric_analysis": [],
            "categorical_analysis": [],
            "excluded_columns": {
                "text": [],
                "identifier": [],
                "empty": [],
            },
        }

    if not all(isinstance(record, dict) for record in records):
        raise ValueError(
            "records must be a list of dictionaries."
        )

    columns = list(
        dict.fromkeys(
            column
            for record in records
            for column in record.keys()
        )
    )

    numeric_columns = []
    categorical_columns = []
    text_columns = []
    identifier_columns = []
    empty_columns = []

    if profile:
        numeric_columns = list(profile.get("numeric_columns", []))
        categorical_columns = list(
            profile.get("categorical_columns", [])
        )
        text_columns = list(profile.get("text_columns", []))
        identifier_columns = list(
            profile.get("identifier_columns", [])
        )
        empty_columns = list(profile.get("empty_columns", []))
    else:
        for column in columns:
            values = [
                record.get(column)
                for record in records
            ]

            non_null = [
                value
                for value in values
                if value is not None and str(value).strip()
            ]

            if not non_null:
                empty_columns.append(column)
                continue

            converted = []

            try:
                for value in non_null:
                    if isinstance(value, bool):
                        raise ValueError("Boolean is not numeric.")

                    number = float(value)

                    if not math.isfinite(number):
                        raise ValueError("Non-finite value.")

                    converted.append(number)

                numeric_columns.append(column)
                continue
            except (TypeError, ValueError):
                pass

            unique_ratio = (
                len(set(map(str, non_null))) / len(non_null)
            )

            if unique_ratio > 0.9 and len(non_null) >= 10:
                identifier_columns.append(column)
            else:
                categorical_columns.append(column)

    numeric_analysis = []
    categorical_analysis = []

    for column in numeric_columns:
        values = [
            record.get(column)
            for record in records
        ]

        numeric_analysis.append({
            "column": column,
            **summarizeNumeric(values),
        })

    for column in categorical_columns:
        values = [
            record.get(column)
            for record in records
        ]

        categorical_analysis.append({
            "column": column,
            **analyzeCategoricalColumn(values),
        })

    return {
        "summary": {
            "rows": len(records),
            "columns": len(columns),
            "numeric_columns": len(numeric_columns),
            "categorical_columns": len(categorical_columns),
            "text_columns": len(text_columns),
            "identifier_columns": len(identifier_columns),
            "empty_columns": len(empty_columns),
        },
        "numeric_analysis": numeric_analysis,
        "categorical_analysis": categorical_analysis,
        "excluded_columns": {
            "text": text_columns,
            "identifier": identifier_columns,
            "empty": empty_columns,
        },
    }


# Snake-case aliases for compatibility with other Python modules.

def analyze_statistics(records, profile=None):
    return analyzeStatistics(records, profile)


def detect_outliers(values):
    return detectOutliers(values)


def summarize_numeric(values):
    return summarizeNumeric(values)


def analyze_numeric_column(values):
    return analyzeNumericColumn(values)


def analyze_categorical_column(values):
    return analyzeCategoricalColumn(values)
