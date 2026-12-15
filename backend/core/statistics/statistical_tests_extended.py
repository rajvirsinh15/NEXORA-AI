
"""Extended statistical tests for NEXORA AI.

Requires SciPy and NumPy.
Existing statistical_tests.py remains unchanged.
"""

import math

import numpy as np
from scipy import stats


def _numeric_values(values, name, minimum=1):
    """Validate and normalize a one-dimensional numeric sample."""
    if not isinstance(values, (list, tuple, np.ndarray)):
        raise ValueError(f"'{name}' must be a list of numbers.")

    cleaned = []

    for value in values:
        if value is None or isinstance(value, (bool, np.bool_)):
            raise ValueError(f"'{name}' contains a missing or invalid value.")

        try:
            number = float(value)
        except (TypeError, ValueError):
            raise ValueError(f"'{name}' contains a non-numeric value.")

        if not math.isfinite(number):
            raise ValueError(f"'{name}' contains a non-finite value.")

        cleaned.append(number)

    if len(cleaned) < minimum:
        raise ValueError(
            f"'{name}' requires at least {minimum} observations."
        )

    return np.asarray(cleaned, dtype=float)


def _alpha(alpha):
    if (
        isinstance(alpha, bool)
        or not isinstance(alpha, (int, float))
        or not math.isfinite(float(alpha))
        or not 0 < float(alpha) < 1
    ):
        raise ValueError("'alpha' must be between 0 and 1.")

    return float(alpha)


def _p_value_interpretation(p_value, alpha):
    return {
        "p_value": float(p_value),
        "alpha": float(alpha),
        "significant": bool(p_value < alpha),
    }


def tukey_hsd(groups, group_names=None, alpha=0.05):
    """Pairwise comparisons of independent group means after ANOVA."""
    alpha = _alpha(alpha)

    if not isinstance(groups, (list, tuple)) or len(groups) < 2:
        raise ValueError("Tukey's HSD requires at least two groups.")

    cleaned_groups = [
        _numeric_values(group, f"group_{i + 1}", minimum=2)
        for i, group in enumerate(groups)
    ]

    if group_names is None:
        group_names = [
            f"Group {i + 1}" for i in range(len(cleaned_groups))
        ]

    if (
        not isinstance(group_names, (list, tuple))
        or len(group_names) != len(cleaned_groups)
    ):
        raise ValueError(
            "'group_names' must have one name for each group."
        )

    group_names = [str(name) for name in group_names]

    if len(set(group_names)) != len(group_names):
        raise ValueError("Group names must be unique.")

    result = stats.tukey_hsd(*cleaned_groups)

    confidence = result.confidence_interval(
        confidence_level=1.0 - alpha
    )

    comparisons = []

    for i in range(len(cleaned_groups)):
        for j in range(i + 1, len(cleaned_groups)):
            p_value = float(result.pvalue[i, j])

            comparisons.append({
                "group_a": group_names[i],
                "group_b": group_names[j],
                "mean_difference": float(result.statistic[i, j]),
                "p_value": p_value,
                "significant": bool(p_value < alpha),
                "confidence_interval": {
                    "lower": float(confidence.low[i, j]),
                    "upper": float(confidence.high[i, j]),
                    "confidence_level": 1.0 - alpha,
                },
            })

    return {
        "test": "tukey_hsd",
        "group_count": len(cleaned_groups),
        "comparison_count": len(comparisons),
        "alpha": alpha,
        "comparisons": comparisons,
        "note": (
            "Tukey's HSD compares pairs of means while controlling "
            "the family-wise error rate under its assumptions."
        ),
    }


def normality_test(values, alpha=0.05):
    """Shapiro-Wilk test of the null hypothesis of normality."""
    alpha = _alpha(alpha)
    sample = _numeric_values(values, "values", minimum=3)

    if len(sample) > 5000:
        raise ValueError(
            "Shapiro-Wilk accepts at most 5000 observations in this API. "
            "Use a documented sampling strategy for larger datasets."
        )

    if np.all(sample == sample[0]):
        raise ValueError(
            "Normality cannot be assessed when all observations are identical."
        )

    result = stats.shapiro(sample)
    p_value = float(result.pvalue)

    return {
        "test": "shapiro_wilk",
        "sample_size": int(len(sample)),
        "statistic": float(result.statistic),
        **_p_value_interpretation(p_value, alpha),
        "conclusion": (
            "Evidence against normality."
            if p_value < alpha
            else "Insufficient evidence to reject normality."
        ),
        "warning": (
            "Failure to reject normality does not prove that the data "
            "is normally distributed."
        ),
    }


def levene_test(groups, alpha=0.05, center="median"):
    """Test whether independent groups have equal variances."""
    alpha = _alpha(alpha)

    if not isinstance(groups, (list, tuple)) or len(groups) < 2:
        raise ValueError("Levene's test requires at least two groups.")

    if center not in ("mean", "median", "trimmed"):
        raise ValueError(
            "'center' must be 'mean', 'median', or 'trimmed'."
        )

    cleaned_groups = [
        _numeric_values(group, f"group_{i + 1}", minimum=2)
        for i, group in enumerate(groups)
    ]

    result = stats.levene(*cleaned_groups, center=center)
    p_value = float(result.pvalue)

    return {
        "test": "levene",
        "group_count": len(cleaned_groups),
        "sample_sizes": [int(len(group)) for group in cleaned_groups],
        "center": center,
        "statistic": float(result.statistic),
        **_p_value_interpretation(p_value, alpha),
        "conclusion": (
            "Evidence that group variances differ."
            if p_value < alpha
            else "Insufficient evidence that group variances differ."
        ),
    }


def mann_whitney_u(
    group_a,
    group_b,
    alpha=0.05,
    alternative="two-sided",
):
    """Non-parametric test for two independent samples."""
    alpha = _alpha(alpha)

    a = _numeric_values(group_a, "group_a", minimum=1)
    b = _numeric_values(group_b, "group_b", minimum=1)

    if alternative not in ("two-sided", "less", "greater"):
        raise ValueError(
            "'alternative' must be 'two-sided', 'less', or 'greater'."
        )

    result = stats.mannwhitneyu(
        a,
        b,
        alternative=alternative,
        method="auto",
    )

    p_value = float(result.pvalue)

    return {
        "test": "mann_whitney_u",
        "group_a_size": int(len(a)),
        "group_b_size": int(len(b)),
        "group_a_median": float(np.median(a)),
        "group_b_median": float(np.median(b)),
        "statistic": float(result.statistic),
        "alternative": alternative,
        **_p_value_interpretation(p_value, alpha),
        "note": (
            "This tests distributional differences; interpreting it "
            "specifically as a median comparison requires additional "
            "assumptions about the group distributions."
        ),
    }


def wilcoxon_signed_rank(
    before,
    after,
    alpha=0.05,
    alternative="two-sided",
):
    """Non-parametric test for paired or matched observations."""
    alpha = _alpha(alpha)

    x = _numeric_values(before, "before", minimum=2)
    y = _numeric_values(after, "after", minimum=2)

    if len(x) != len(y):
        raise ValueError(
            "'before' and 'after' must contain the same number of observations."
        )

    if alternative not in ("two-sided", "less", "greater"):
        raise ValueError(
            "'alternative' must be 'two-sided', 'less', or 'greater'."
        )

    differences = y - x

    if np.all(differences == 0):
        statistic = 0.0
        p_value = 1.0
    else:
        result = stats.wilcoxon(
            x,
            y,
            alternative=alternative,
            method="auto",
            zero_method="wilcox",
        )
        statistic = float(result.statistic)
        p_value = float(result.pvalue)

    return {
        "test": "wilcoxon_signed_rank",
        "pairs": int(len(x)),
        "before_median": float(np.median(x)),
        "after_median": float(np.median(y)),
        "median_paired_difference": float(np.median(differences)),
        "statistic": statistic,
        "alternative": alternative,
        **_p_value_interpretation(p_value, alpha),
        "note": (
            "Requires paired observations. The usual interpretation "
            "relies on suitable assumptions about paired differences."
        ),
    }


def kruskal_wallis(groups, group_names=None, alpha=0.05):
    """Non-parametric comparison of two or more independent groups."""
    alpha = _alpha(alpha)

    if not isinstance(groups, (list, tuple)) or len(groups) < 2:
        raise ValueError(
            "Kruskal-Wallis requires at least two independent groups."
        )

    cleaned_groups = [
        _numeric_values(group, f"group_{i + 1}", minimum=2)
        for i, group in enumerate(groups)
    ]

    if group_names is None:
        group_names = [
            f"Group {i + 1}" for i in range(len(cleaned_groups))
        ]

    if (
        not isinstance(group_names, (list, tuple))
        or len(group_names) != len(cleaned_groups)
    ):
        raise ValueError(
            "'group_names' must have one name for each group."
        )

    p_value = float(
        stats.kruskal(*cleaned_groups).pvalue
    )

    statistic = float(
        stats.kruskal(*cleaned_groups).statistic
    )

    return {
        "test": "kruskal_wallis",
        "group_count": len(cleaned_groups),
        "group_names": [str(name) for name in group_names],
        "sample_sizes": [int(len(group)) for group in cleaned_groups],
        "group_medians": [
            float(np.median(group)) for group in cleaned_groups
        ],
        "statistic": statistic,
        "degrees_of_freedom": len(cleaned_groups) - 1,
        **_p_value_interpretation(p_value, alpha),
        "note": (
            "A significant result indicates a difference among group "
            "distributions. It does not identify which groups differ."
        ),
    }
