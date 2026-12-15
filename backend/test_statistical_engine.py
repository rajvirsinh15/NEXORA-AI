
import math
from core.statistics.statistical_tests_engine import execute


passed = 0
failed = 0


def run_test(name, payload, validator=None, expect_error=False):
    global passed, failed

    try:
        result = execute(payload)

        if expect_error:
            raise AssertionError("Expected an error, but the operation succeeded.")

        if validator is not None and not validator(result):
            raise AssertionError(f"Unexpected result: {result}")

        print(f"PASS: {name}")
        passed += 1

    except Exception as error:
        if expect_error:
            print(f"PASS: {name} (rejected: {error})")
            passed += 1
        else:
            print(f"FAIL: {name} ({error})")
            failed += 1


def is_valid_test_result(result):
    return isinstance(result, dict) and "p_value" in result


print("\n========== STANDARD OPERATIONS ==========\n")

# 1. Independent t-test
run_test(
    "Independent t-test",
    {
        "operation": "independent_t_test",
        "group_a": [10, 12, 14, 16, 18],
        "group_b": [20, 22, 24, 26, 28],
    },
    is_valid_test_result,
)

# 2. Paired t-test
run_test(
    "Paired t-test",
    {
        "operation": "paired_t_test",
        "before": [10, 12, 14, 16, 18],
        "after": [12, 14, 16, 18, 20],
    },
    is_valid_test_result,
)

# 3. One-way ANOVA
run_test(
    "One-way ANOVA",
    {
        "operation": "one_way_anova",
        "groups": [
            [10, 11, 12, 13],
            [20, 21, 22, 23],
            [30, 31, 32, 33],
        ],
    },
    is_valid_test_result,
)

# 4. Pearson correlation
run_test(
    "Pearson correlation",
    {
        "operation": "correlation_test",
        "x": [1, 2, 3, 4, 5],
        "y": [2, 4, 6, 8, 10],
        "method": "pearson",
    },
    lambda result: (
        isinstance(result, dict)
        and "p_value" in result
        and math.isclose(result.get("correlation", result.get("coefficient", 1)), 1.0)
    ),
)

# 5. Chi-square
run_test(
    "Chi-square test",
    {
        "operation": "chi_square_test",
        "observed_table": [[20, 10], [10, 20]],
    },
    is_valid_test_result,
)

# 6. Tukey HSD
run_test(
    "Tukey HSD",
    {
        "operation": "tukey_hsd",
        "groups": [
            [10, 11, 12, 13, 14],
            [20, 21, 22, 23, 24],
            [30, 31, 32, 33, 34],
        ],
        "group_names": ["A", "B", "C"],
    },
    lambda result: isinstance(result, dict),
)

# 7. Normality
run_test(
    "Normality test",
    {
        "operation": "normality_test",
        "values": [12, 14, 13, 15, 11, 16, 14, 13, 12, 15],
    },
    is_valid_test_result,
)

# 8. Levene test
run_test(
    "Levene test",
    {
        "operation": "levene_test",
        "groups": [
            [10, 11, 12, 13, 14],
            [12, 13, 14, 15, 16],
            [20, 21, 22, 23, 24],
        ],
    },
    is_valid_test_result,
)

# 9. Mann-Whitney U
run_test(
    "Mann-Whitney U",
    {
        "operation": "mann_whitney_u",
        "group_a": [1, 2, 3, 4, 5],
        "group_b": [6, 7, 8, 9, 10],
    },
    is_valid_test_result,
)

# 10. Wilcoxon signed-rank
run_test(
    "Wilcoxon signed-rank",
    {
        "operation": "wilcoxon_signed_rank",
        "before": [10, 12, 14, 16, 18],
        "after": [11, 14, 15, 19, 22],
    },
    is_valid_test_result,
)

# 11. Kruskal-Wallis
run_test(
    "Kruskal-Wallis",
    {
        "operation": "kruskal_wallis",
        "groups": [
            [1, 2, 3, 4],
            [5, 6, 7, 8],
            [9, 10, 11, 12],
        ],
        "group_names": ["A", "B", "C"],
    },
    is_valid_test_result,
)


print("\n========== EDGE CASES ==========\n")

# 12. Correlation with too few valid pairs
run_test(
    "Correlation with too few pairs",
    {
        "operation": "correlation_test",
        "x": [1, 2],
        "y": [2, 4],
    },
    expect_error=True,
)

# 13. Normality with constant values
run_test(
    "Normality with constant values",
    {
        "operation": "normality_test",
        "values": [5, 5, 5, 5, 5],
    },
    expect_error=True,
)

# 14. Independent t-test with identical constant groups
run_test(
    "Independent t-test with identical constant groups",
    {
        "operation": "independent_t_test",
        "group_a": [5, 5, 5, 5],
        "group_b": [5, 5, 5, 5],
    },
    lambda result: (
        isinstance(result, dict)
        and result.get("statistic") is None
        and result.get("p_value") is None
    ),
)

# 15. Chi-square sparse-count handling
run_test(
    "Chi-square sparse counts",
    {
        "operation": "chi_square_test",
        "observed_table": [[9, 1], [1, 9]],
    },
    lambda result: (
        isinstance(result, dict)
        and "p_value" in result
        and "low_expected_count_warning" in result
    ),
)


print("\n========== FINAL SUMMARY ==========\n")
print(f"Passed: {passed}/15")
print(f"Failed: {failed}/15")

if failed:
    raise SystemExit(1)

print("All statistical regression tests passed.")
