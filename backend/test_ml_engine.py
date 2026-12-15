import json
import tempfile
import unittest
from pathlib import Path

import numpy as np
import pandas as pd

from ml.ml_engine import (
    infer_task,
    load_csv,
    make_pipeline,
    model_candidates,
    normalize_task,
    select_features,
)


class TestMLEngine(unittest.TestCase):

    def setUp(self):
        self.df = pd.DataFrame({
            "age": [
                22, 25, 28, 30, 32, 35, 38, 40, 42, 45,
                48, 50, 23, 27, 31, 34, 37, 41, 44, 49,
            ],
            "experience": [
                0, 2, 4, 5, 7, 9, 11, 13, 15, 17,
                20, 22, 1, 3, 6, 8, 10, 14, 16, 19,
            ],
            "education": [
                "Bachelor", "Master", "Bachelor", "PhD",
                "Master", "Bachelor", "PhD", "Master",
                "Bachelor", "PhD", "Master", "Bachelor",
                "Master", "Bachelor", "PhD", "Master",
                "Bachelor", "PhD", "Master", "Bachelor",
            ],
            "salary": [
                20000, 25000, 28000, 32000, 35000,
                40000, 45000, 48000, 52000, 55000,
                60000, 65000, 22000, 27000, 33000,
                38000, 43000, 50000, 54000, 62000,
            ],
            "purchased": [
                0, 0, 0, 0, 0, 1, 1, 1, 1, 1,
                1, 1, 0, 0, 0, 1, 1, 1, 1, 1,
            ],
        })

    # 1. Automatic task detection
    def test_task_detection(self):
        self.assertEqual(
            infer_task(pd.Series([0, 1, 0, 1, 0, 1])),
            "classification",
        )

        self.assertEqual(
            infer_task(pd.Series([1, 2, 3, 1, 2, 3])),
            "classification",
        )

        self.assertEqual(
            infer_task(
                pd.Series([10.5, 20.2, 30.7, 40.1, 50.8, 60.4])
            ),
            "regression",
        )

        self.assertEqual(
            infer_task(pd.Series(["low", "high", "medium"])),
            "classification",
        )

    # 2. Explicit task selection
    def test_task_override(self):
        self.assertEqual(
            normalize_task("regression", self.df["salary"]),
            "regression",
        )

        self.assertEqual(
            normalize_task("classification", self.df["purchased"]),
            "classification",
        )

        self.assertIn(
            normalize_task("auto", self.df["salary"]),
            ["regression", "classification"],
        )

    # 3. Feature selection
    def test_feature_selection_excludes_target(self):
        selected_features = select_features(
            self.df,
            "salary",
            None,
        )

        self.assertIsInstance(selected_features, list)
        self.assertNotIn("salary", selected_features)
        self.assertIn("age", selected_features)
        self.assertIn("education", selected_features)

    # 4. Numeric and categorical preprocessing
    def test_pipeline_handles_numeric_and_categorical_data(self):
        X = self.df[["age", "experience", "education"]]
        y = self.df["salary"]

        candidates = model_candidates("regression", "auto")

        self.assertTrue(candidates)

        model_name = next(iter(candidates))
        model = candidates[model_name]

        pipeline = make_pipeline(X, model)
        pipeline.fit(X, y)

        predictions = pipeline.predict(X)

        self.assertEqual(len(predictions), len(X))
        self.assertTrue(np.isfinite(predictions).all())

    # 5. Classification model candidates
    def test_classification_model_candidates(self):
        candidates = model_candidates("classification", "auto")

        self.assertIsInstance(candidates, dict)
        self.assertTrue(candidates)

        for model in candidates.values():
            self.assertTrue(hasattr(model, "fit"))
            self.assertTrue(hasattr(model, "predict"))

    # 6. Regression model candidates
    def test_regression_model_candidates(self):
        candidates = model_candidates("regression", "auto")

        self.assertIsInstance(candidates, dict)
        self.assertTrue(candidates)

        for model in candidates.values():
            self.assertTrue(hasattr(model, "fit"))
            self.assertTrue(hasattr(model, "predict"))

    # 7. Manual model selection
    def test_manual_model_selection(self):
        candidates = model_candidates(
            "regression",
            "Linear Regression",
        )

        self.assertEqual(list(candidates.keys()), ["linear_regression"])

    # 8. Invalid model selection
    def test_invalid_model_selection(self):
        with self.assertRaises(ValueError):
            model_candidates("regression", "invalid_model")

    # 9. Empty target
    def test_empty_target_is_rejected(self):
        with self.assertRaises(ValueError):
            infer_task(pd.Series([], dtype=float))

    # 10. Constant target
    def test_constant_target_is_rejected(self):
        with self.assertRaises(ValueError):
            infer_task(pd.Series([5, 5, 5, 5]))

    # 11. CSV loading
    def test_csv_loading(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            csv_path = Path(temp_dir) / "sample.csv"
            self.df.to_csv(csv_path, index=False)

            loaded = load_csv(str(csv_path))

            self.assertEqual(len(loaded), len(self.df))
            self.assertIn("salary", loaded.columns)

    # 12. JSON-safe output
    def test_json_cleaning(self):
        from ml.ml_engine import json_clean

        result = json_clean({
            "number": 10,
            "text": "NEXORA",
            "values": [1, 2, 3],
        })

        encoded = json.dumps(result)
        decoded = json.loads(encoded)

        self.assertEqual(decoded["number"], 10)
        self.assertEqual(decoded["text"], "NEXORA")
        self.assertEqual(decoded["values"], [1, 2, 3])


if __name__ == "__main__":
    unittest.main(verbosity=2)