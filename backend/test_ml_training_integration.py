import json
import tempfile
import unittest
from pathlib import Path

import pandas as pd

from ml.ml_engine import train, predict


class MLTrainingIntegrationTests(unittest.TestCase):

    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.test_dir = Path(self.temp_dir.name)

        self.csv_path = self.test_dir / "test_dataset.csv"
        self.models_dir = self.test_dir / "models"
        self.models_dir.mkdir()

        # Create a deterministic dataset with numeric and categorical features.
        rows = []

        for i in range(100):
            price = 100 + (i * 7 % 90)
            quantity = 1 + (i * 3 % 10)
            city = ["Ahmedabad", "Vadodara", "Surat"][i % 3]

            revenue = (
                price * quantity * 0.85
                + (i % 7) * 1.37
            )

            category = (
                "High"
                if revenue >= 800
                else "Low"
            )

            rows.append({
                "product_price": price,
                "quantity": quantity,
                "city": city,
                "revenue": revenue,
                "revenue_category": category,
            })

        pd.DataFrame(rows).to_csv(
            self.csv_path,
            index=False
        )

    def tearDown(self):
        self.temp_dir.cleanup()

    def build_payload(self, target, task_type="auto", **overrides):
        payload = {
            "filePath": str(self.csv_path),
            "target": target,
            "taskType": task_type,
            "features": [],
            "testSize": 0.2,
            "modelStrategy": "auto",
            "selectedModel": "",
            "modelsDir": str(self.models_dir),
            "datasetId": 98765,
            "datasetName": "Integration Test Dataset",
        }

        payload.update(overrides)
        return payload

    def test_regression_training_and_prediction(self):
        """Train regression models, save the best model, and predict."""

        result = train(
            self.build_payload("revenue")
        )

        self.assertTrue(result["success"])
        self.assertEqual(result["taskType"], "regression")
        self.assertIn(result["bestModel"], [
            "linear_regression",
            "random_forest_regressor",
            "gradient_boosting_regressor",
        ])

        # Confirm that the expected regression metrics exist.
        self.assertIn("r2", result["metrics"])
        self.assertIn("mae", result["metrics"])
        self.assertIn("rmse", result["metrics"])

        # Automatic mode should compare candidate models.
        self.assertGreaterEqual(
            len(result["modelComparison"]),
            2
        )

        # Confirm that both model and metadata were saved.
        model_path = (
            self.models_dir / "dataset-98765.joblib"
        )
        metadata_path = (
            self.models_dir / "dataset-98765.json"
        )

        self.assertTrue(model_path.exists())
        self.assertTrue(metadata_path.exists())

        with metadata_path.open(
            "r",
            encoding="utf-8"
        ) as file:
            metadata = json.load(file)

        self.assertEqual(
            metadata["task_type"],
            "regression"
        )
        self.assertEqual(
            metadata["target"],
            "revenue"
        )

        # Load the saved model and make a new prediction.
        prediction_result = predict({
            "datasetId": 98765,
            "modelsDir": str(self.models_dir),
            "values": {
                "product_price": 150,
                "quantity": 5,
                "city": "Ahmedabad",
            },
        })

        self.assertTrue(prediction_result["success"])
        self.assertEqual(
            prediction_result["taskType"],
            "regression"
        )
        self.assertIsNotNone(
            prediction_result["prediction"]
        )

    def test_classification_training_and_prediction(self):
        """Train a classification model and verify class probabilities."""

        result = train(
            self.build_payload(
                "revenue_category",
                task_type="classification",
                modelStrategy="manual",
                selectedModel="Random Forest",
            )
        )

        self.assertTrue(result["success"])
        self.assertEqual(
            result["taskType"],
            "classification"
        )
        self.assertEqual(
            result["bestModel"],
            "random_forest_classifier"
        )

        self.assertIn("accuracy", result["metrics"])
        self.assertIn("precision", result["metrics"])
        self.assertIn("recall", result["metrics"])
        self.assertIn("f1", result["metrics"])

        prediction_result = predict({
            "datasetId": 98765,
            "modelsDir": str(self.models_dir),
            "values": {
                "product_price": 150,
                "quantity": 5,
                "city": "Ahmedabad",
            },
        })

        self.assertTrue(prediction_result["success"])
        self.assertEqual(
            prediction_result["taskType"],
            "classification"
        )
        self.assertIsNotNone(
            prediction_result["prediction"]
        )

        # The saved classifier should return class probabilities.
        self.assertIn(
            "probabilities",
            prediction_result
        )

        probabilities = prediction_result["probabilities"]

        self.assertGreaterEqual(len(probabilities), 2)

        probability_sum = sum(
            item["probability"]
            for item in probabilities
        )

        self.assertAlmostEqual(
            probability_sum,
            1.0,
            places=4
        )

    def test_missing_model_returns_clear_error(self):
        """Prediction should fail clearly if no model was trained."""

        with self.assertRaisesRegex(
            ValueError,
            "Train the model first"
        ):
            predict({
                "datasetId": 11111,
                "modelsDir": str(self.models_dir),
                "values": {},
            })

    def test_invalid_target_is_rejected(self):
        """Training should reject a target that does not exist."""

        with self.assertRaisesRegex(
            ValueError,
            "Target column .* was not found"
        ):
            train(
                self.build_payload("unknown_target")
            )


if __name__ == "__main__":
    unittest.main(verbosity=2)