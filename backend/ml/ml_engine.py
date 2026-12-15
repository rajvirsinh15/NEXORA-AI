import sys

import os

import json

import traceback

import warnings

from pathlib import Path



warnings.filterwarnings("ignore")



import numpy as np

import pandas as pd

import joblib



from sklearn.compose import ColumnTransformer

from sklearn.ensemble import (

    GradientBoostingClassifier,

    GradientBoostingRegressor,

    RandomForestClassifier,

    RandomForestRegressor,

)

from sklearn.impute import SimpleImputer

from sklearn.inspection import permutation_importance

from sklearn.linear_model import LinearRegression, LogisticRegression

from sklearn.metrics import (

    accuracy_score,

    f1_score,

    mean_absolute_error,

    mean_squared_error,

    precision_score,

    r2_score,

    recall_score,

)

from sklearn.model_selection import train_test_split

from sklearn.pipeline import Pipeline

from sklearn.preprocessing import OneHotEncoder, StandardScaler





# ============================================================

# VALUE CLEANING

# ============================================================



def clean_value(value):

    if pd.isna(value):

        return None



    if isinstance(value, np.integer):

        return int(value)



    if isinstance(value, np.floating):

        return float(value)



    return value





def json_clean(obj):

    if isinstance(obj, dict):

        return {

            str(k): json_clean(v)

            for k, v in obj.items()

        }



    if isinstance(obj, (list, tuple)):

        return [

            json_clean(v)

            for v in obj

        ]



    if isinstance(obj, np.integer):

        return int(obj)



    if isinstance(obj, np.floating):

        return float(obj)



    return obj





# ============================================================

# DATASET LOADING

# ============================================================



def load_csv(file_path):

    if not file_path:

        raise ValueError(

            "Dataset file path is missing."

        )



    if not os.path.isfile(file_path):

        raise ValueError(

            f"Dataset file not found: {file_path}"

        )



    if Path(file_path).suffix.lower() != ".csv":

        raise ValueError(

            "NEXORA ML currently supports CSV datasets."

        )



    df = pd.read_csv(file_path)



    if df.empty:

        raise ValueError(

            "Dataset is empty."

        )



    df.columns = [

        str(c).strip()

        for c in df.columns

    ]



    return df





# ============================================================

# TASK DETECTION

# ============================================================



def infer_task(y):
    """
    Automatically detect classification or regression.

    Rules:
    - Non-numeric targets -> classification
    - Numeric targets with a small number of integer-like values -> classification
    - Numeric targets with continuous decimal values -> regression

    For ambiguous targets, users should explicitly select the task type.
    """

    if y is None:
        raise ValueError("Target column is missing.")

    target = pd.Series(y).dropna()

    if target.empty:
        raise ValueError(
            "Cannot detect the ML task because the target contains no valid values."
        )

    unique_count = target.nunique()

    if unique_count < 2:
        raise ValueError(
            "The target must contain at least two distinct values."
        )

    # Text-based targets are classification targets.
    if not pd.api.types.is_numeric_dtype(target):
        return "classification"

    # Convert numeric targets safely to floating-point values.
    numeric_values = pd.to_numeric(target, errors="coerce").dropna()

    if numeric_values.empty:
        raise ValueError(
            "Cannot detect the ML task because the target contains no valid numeric values."
        )

    # Detect whether every numeric value is effectively an integer.
    values = numeric_values.to_numpy(dtype=float)
    integer_like = bool((abs(values - values.round()) < 1e-9).all())

    # A small number of integer-like target values usually indicates classes.
    if unique_count <= 10 and integer_like:
        return "classification"

    # Continuous numeric targets are treated as regression.
    return "regression"


def normalize_task(requested_task, y):

    task = str(

        requested_task or "auto"

    ).lower()



    if task == "auto":

        return infer_task(y)



    if task not in (

        "regression",

        "classification",

    ):

        raise ValueError(

            "taskType must be auto, regression, or classification."

        )



    return task





# ============================================================

# FEATURE SELECTION

# ============================================================



def select_features(df, target, requested):

    if target not in df.columns:

        raise ValueError(

            f"Target column '{target}' was not found."

        )



    if requested:

        features = [

            c

            for c in requested

            if c in df.columns

            and c != target

        ]

    else:

        features = [

            c

            for c in df.columns

            if c != target

        ]



    usable = []



    for column in features:

        name = column.lower().strip()



        unique_ratio = (

            df[column].nunique(dropna=True)

            / max(1, len(df))

        )



        identifier = (

            name in {

                "id",

                "uuid",

            }

            or name.endswith("_id")

            or name.endswith(" id")

            or "identifier" in name

            or (

                "email" in name

                and unique_ratio > 0.5

            )

            or (

                "phone" in name

                and unique_ratio > 0.5

            )

            or (

                unique_ratio >= 0.995

                and not pd.api.types.is_numeric_dtype(

                    df[column]

                )

            )

        )



        if not identifier:

            usable.append(column)



    if not usable:

        raise ValueError(

            "No usable feature columns remain after excluding identifiers."

        )



    return usable





# ============================================================

# PREPROCESSING PIPELINE

# ============================================================



def make_pipeline(X, model):

    numeric_columns = X.select_dtypes(

        include=[

            "number",

            "bool",

        ]

    ).columns.tolist()



    categorical_columns = [

        c

        for c in X.columns

        if c not in numeric_columns

    ]



    transformers = []



    # ------------------------------

    # Numeric features

    # ------------------------------



    if numeric_columns:

        numeric_pipeline = Pipeline(

            steps=[

                (

                    "imputer",

                    SimpleImputer(

                        strategy="median"

                    ),

                ),

                (

                    "scaler",

                    StandardScaler(),

                ),

            ]

        )



        transformers.append(

            (

                "numeric",

                numeric_pipeline,

                numeric_columns,

            )

        )



    # ------------------------------

    # Categorical features

    # ------------------------------



    if categorical_columns:

        categorical_pipeline = Pipeline(

            steps=[

                (

                    "imputer",

                    SimpleImputer(

                        strategy="most_frequent"

                    ),

                ),

                (

                    "onehot",

                    OneHotEncoder(

                        handle_unknown="ignore"

                    ),

                ),

            ]

        )



        transformers.append(

            (

                "categorical",

                categorical_pipeline,

                categorical_columns,

            )

        )



    # ------------------------------

    # Column transformer

    # ------------------------------



    preprocessor = ColumnTransformer(

        transformers=transformers,

        remainder="drop",

    )



    # ------------------------------

    # Complete ML pipeline

    # ------------------------------



    return Pipeline(

        steps=[

            (

                "preprocessor",

                preprocessor,

            ),

            (

                "model",

                model,

            ),

        ]

    )





# ============================================================

# MODEL CANDIDATES

# ============================================================



def model_candidates(task, selected_model):

    """

    Returns the ML models available for the requested task.



    Supports both:

        Internal names

        Display names



    Examples:



        Random Forest

        random_forest

        random_forest_regressor



    all resolve to:



        random_forest_regressor

    """



    # ========================================================

    # REGRESSION MODELS

    # ========================================================



    if task == "regression":



        models = {

            "linear_regression": LinearRegression(),



            "random_forest_regressor": RandomForestRegressor(

                n_estimators=250,

                random_state=42,

                n_jobs=-1,

            ),



            "gradient_boosting_regressor": GradientBoostingRegressor(

                n_estimators=150,

                random_state=42,

            ),

        }



        # ----------------------------------------------------

        # Human-readable aliases

        # ----------------------------------------------------



        model_aliases = {

            "linear regression":

                "linear_regression",



            "linear_regression":

                "linear_regression",



            "linear":

                "linear_regression",



            "random forest":

                "random_forest_regressor",



            "random_forest":

                "random_forest_regressor",



            "random_forest_regressor":

                "random_forest_regressor",



            "rf":

                "random_forest_regressor",



            "gradient boosting":

                "gradient_boosting_regressor",



            "gradient_boosting":

                "gradient_boosting_regressor",



            "gradient_boosting_regressor":

                "gradient_boosting_regressor",



            "gradient boost":

                "gradient_boosting_regressor",

        }



    # ========================================================

    # CLASSIFICATION MODELS

    # ========================================================



    else:



        models = {

            "logistic_regression": LogisticRegression(

                max_iter=2000,

                class_weight="balanced",

            ),



            "random_forest_classifier": RandomForestClassifier(

                n_estimators=250,

                random_state=42,

                n_jobs=-1,

                class_weight="balanced",

            ),



            "gradient_boosting_classifier": GradientBoostingClassifier(

                n_estimators=150,

                random_state=42,

            ),

        }



        # ----------------------------------------------------

        # Human-readable aliases

        # ----------------------------------------------------



        model_aliases = {

            "logistic regression":

                "logistic_regression",



            "logistic_regression":

                "logistic_regression",



            "logistic":

                "logistic_regression",



            "random forest":

                "random_forest_classifier",



            "random_forest":

                "random_forest_classifier",



            "random_forest_classifier":

                "random_forest_classifier",



            "rf":

                "random_forest_classifier",



            "gradient boosting":

                "gradient_boosting_classifier",



            "gradient_boosting":

                "gradient_boosting_classifier",



            "gradient_boosting_classifier":

                "gradient_boosting_classifier",



            "gradient boost":

                "gradient_boosting_classifier",

        }



    # ========================================================

    # MANUAL MODEL SELECTION

    # ========================================================



    if selected_model:



        normalized = str(

            selected_model

        ).strip().lower()



        # Automatic mode

        if normalized in (

            "",

            "auto",

        ):

            return models



        # Convert display name -> internal model name

        normalized = model_aliases.get(

            normalized

        )



        if (

            not normalized

            or normalized not in models

        ):

            raise ValueError(

                f"Unsupported model '{selected_model}' for {task}."

            )



        # Train ONLY the requested model

        return {

            normalized: models[normalized]

        }



    # ========================================================

    # AUTOMATIC COMPARISON

    # ========================================================



    return models





# ============================================================

# FEATURE IMPORTANCE

# ============================================================



def get_feature_importance(

    pipeline,

    X_test,

    y_test,

    task,

):

    model = pipeline.named_steps["model"]



    preprocessor = (

        pipeline.named_steps["preprocessor"]

    )



    try:



        names = (

            preprocessor

            .get_feature_names_out()

        )



        # ----------------------------------------------------

        # Tree models

        # ----------------------------------------------------



        if hasattr(

            model,

            "feature_importances_",

        ):



            raw = np.asarray(

                model.feature_importances_,

                dtype=float,

            )



        # ----------------------------------------------------

        # Linear / Logistic models

        # ----------------------------------------------------



        elif hasattr(

            model,

            "coef_",

        ):



            coef = np.asarray(

                model.coef_

            )



            if coef.ndim > 1:

                raw = np.mean(

                    np.abs(coef),

                    axis=0,

                )

            else:

                raw = np.abs(coef)



        # ----------------------------------------------------

        # Fallback permutation importance

        # ----------------------------------------------------



        else:



            scoring = (

                "r2"

                if task == "regression"

                else "f1_weighted"

            )



            permutation = permutation_importance(

                pipeline,

                X_test,

                y_test,

                n_repeats=3,

                random_state=42,

                scoring=scoring,

            )



            return sorted(

                [

                    {

                        "feature": column,

                        "importance": float(

                            max(

                                0,

                                value,

                            )

                        ),

                    }

                    for column, value in zip(

                        X_test.columns,

                        permutation.importances_mean,

                    )

                ],

                key=lambda item:

                    item["importance"],

                reverse=True,

            )[:20]



        # ----------------------------------------------------

        # Group transformed columns back to

        # original source columns

        # ----------------------------------------------------



        grouped = {}



        for transformed_name, value in zip(

            names,

            raw,

        ):



            clean_name = (

                transformed_name

                .split(

                    "__",

                    1,

                )[-1]

            )



            source = clean_name



            for column in X_test.columns:



                if (

                    clean_name == column

                    or clean_name.startswith(

                        column + "_"

                    )

                ):

                    source = column

                    break



            grouped[source] = (

                grouped.get(

                    source,

                    0.0,

                )

                + abs(float(value))

            )



        total = (

            sum(grouped.values())

            or 1.0

        )



        result = [

            {

                "feature": feature,

                "importance": round(

                    value / total,

                    6,

                ),

            }

            for feature, value in grouped.items()

        ]



        return sorted(

            result,

            key=lambda item:

                item["importance"],

            reverse=True,

        )[:20]



    except Exception:

        return []





# ============================================================

# TRAIN MODEL

# ============================================================



def train(payload):



    # ========================================================

    # LOAD DATA

    # ========================================================



    df = load_csv(

        payload["filePath"]

    )



    target = payload["target"]



    if target not in df.columns:

        raise ValueError(

            f"Target column '{target}' was not found."

        )



    # Remove rows with missing target

    df = df.loc[

        ~df[target].isna()

    ].copy()



    if len(df) < 10:

        raise ValueError(

            "At least 10 rows with a non-missing target are required."

        )



    # ========================================================

    # DETERMINE TASK

    # ========================================================



    task = normalize_task(

        payload.get("taskType"),

        df[target],

    )



    # ========================================================

    # SELECT FEATURES

    # ========================================================



    features = select_features(

        df,

        target,

        payload.get("features") or [],

    )



    X = df[features].copy()



    y = df[target].copy()



    # ========================================================

    # TARGET PREPARATION

    # ========================================================



    if task == "regression":



        y = pd.to_numeric(

            y,

            errors="coerce",

        )



        valid = y.notna()



        X = X.loc[valid]



        y = y.loc[valid]



        if y.nunique() < 2:

            raise ValueError(

                "Regression target must contain at least two different values."

            )



    else:



        y = (

            y.astype(str)

            .str.strip()

        )



        if y.nunique() < 2:

            raise ValueError(

                "Classification target must contain at least two classes."

            )



    # ========================================================

    # TEST SIZE

    # ========================================================



    test_size = float(

        payload.get(

            "testSize",

            0.2,

        )

    )



    if not 0.1 <= test_size <= 0.4:

        raise ValueError(

            "Test size must be between 0.10 and 0.40."

        )



    # ========================================================

    # STRATIFICATION

    # ========================================================



    stratify = None



    if (

        task == "classification"

        and y.value_counts().min() >= 2

    ):

        stratify = y



    # ========================================================

    # TRAIN / TEST SPLIT

    # ========================================================



    X_train, X_test, y_train, y_test = (

        train_test_split(

            X,

            y,

            test_size=test_size,

            random_state=42,

            stratify=stratify,

        )

    )



    # ========================================================

    # MODEL SELECTION

    # ========================================================



    selected_model = ""



    if (

        payload.get("modelStrategy")

        == "manual"

    ):

        selected_model = payload.get(

            "selectedModel",

            "",

        )



    candidates = model_candidates(

        task,

        selected_model,

    )



    # ========================================================

    # TRAIN MODELS

    # ========================================================



    results = []



    fitted = {}



    for model_name, estimator in candidates.items():



        try:



            pipeline = make_pipeline(

                X_train,

                estimator,

            )



            pipeline.fit(

                X_train,

                y_train,

            )



            predictions = pipeline.predict(

                X_test

            )



            # =================================================

            # REGRESSION METRICS

            # =================================================



            if task == "regression":



                r2 = r2_score(

                    y_test,

                    predictions,

                )



                mae = mean_absolute_error(

                    y_test,

                    predictions,

                )



                rmse = float(

                    np.sqrt(

                        mean_squared_error(

                            y_test,

                            predictions,

                        )

                    )

                )



                score = float(r2)



                metrics = {

                    "r2": round(

                        float(r2),

                        6,

                    ),

                    "mae": round(

                        float(mae),

                        6,

                    ),

                    "rmse": round(

                        float(rmse),

                        6,

                    ),

                }



            # =================================================

            # CLASSIFICATION METRICS

            # =================================================



            else:



                accuracy = accuracy_score(

                    y_test,

                    predictions,

                )



                precision = precision_score(

                    y_test,

                    predictions,

                    average="weighted",

                    zero_division=0,

                )



                recall = recall_score(

                    y_test,

                    predictions,

                    average="weighted",

                    zero_division=0,

                )



                f1 = f1_score(

                    y_test,

                    predictions,

                    average="weighted",

                    zero_division=0,

                )



                score = float(f1)



                metrics = {

                    "accuracy": round(

                        float(accuracy),

                        6,

                    ),

                    "precision": round(

                        float(precision),

                        6,

                    ),

                    "recall": round(

                        float(recall),

                        6,

                    ),

                    "f1": round(

                        float(f1),

                        6,

                    ),

                }



            # =================================================

            # STORE MODEL RESULT

            # =================================================



            results.append(

                {

                    "model": model_name,

                    "score": score,

                    "metrics": metrics,

                }

            )



            fitted[model_name] = (

                pipeline,

                metrics,

            )



        except Exception as error:



            results.append(

                {

                    "model": model_name,

                    "score": None,

                    "error": str(error),

                }

            )



    # ========================================================

    # VALID RESULTS

    # ========================================================



    valid_results = [

        result

        for result in results

        if result.get("score") is not None

    ]



    if not valid_results:

        raise ValueError(

            "None of the selected models could be trained on this dataset."

        )



    # ========================================================

    # BEST MODEL

    # ========================================================



    best = max(

        valid_results,

        key=lambda result:

            result["score"],

    )



    best_name = best["model"]



    best_pipeline, best_metrics = (

        fitted[best_name]

    )



    # ========================================================

    # FEATURE IMPORTANCE

    # ========================================================



    importance = get_feature_importance(

        best_pipeline,

        X_test,

        y_test,

        task,

    )



    # ========================================================

    # MODEL DIRECTORY

    # ========================================================



    models_dir = Path(

        payload["modelsDir"]

    )



    models_dir.mkdir(

        parents=True,

        exist_ok=True,

    )



    # ========================================================

    # MODEL FILE

    # ========================================================



    model_path = (

        models_dir

        / f"dataset-{payload['datasetId']}.joblib"

    )



    # ========================================================

    # METADATA FILE

    # ========================================================



    metadata_path = (

        models_dir

        / f"dataset-{payload['datasetId']}.json"

    )



    # ========================================================

    # SAVE TRAINED MODEL

    # ========================================================



    joblib.dump(

        {

            "pipeline": best_pipeline,

            "task": task,

            "target": target,

            "features": features,

            "dataset_id": str(

                payload["datasetId"]

            ),

            "dataset_name": payload.get(

                "datasetName",

                "",

            ),

        },

        model_path,

    )



    # ========================================================

    # SAVE METADATA

    # ========================================================



    metadata = {

        "dataset_id": str(

            payload["datasetId"]

        ),

        "dataset_name": payload.get(

            "datasetName",

            "",

        ),

        "target": target,

        "features": features,

        "task_type": task,

        "best_model": best_name,

        "metrics": best_metrics,

        "model_comparison": results,

        "feature_importance": importance,

        "training_rows": int(

            len(X_train)

        ),

        "test_rows": int(

            len(X_test)

        ),

        "total_rows_used": int(

            len(X)

        ),

        "test_size": test_size,

    }



    metadata_path.write_text(

        json.dumps(

            json_clean(metadata),

            indent=2,

        ),

        encoding="utf-8",

    )



    # ========================================================

    # SAMPLE PREDICTIONS

    # ========================================================



    sample_predictions = []



    for index in range(

        min(

            8,

            len(X_test),

        )

    ):



        row = {

            column: clean_value(

                X_test.iloc[index][column]

            )

            for column in features

        }



        row["actual"] = clean_value(

            y_test.iloc[index]

        )



        row["predicted"] = clean_value(

            best_pipeline.predict(

                X_test.iloc[[index]]

            )[0]

        )



        sample_predictions.append(

            row

        )



    # ========================================================

    # RETURN TRAINING RESULT

    # ========================================================



    return {

        "success": True,



        "dataset": {

            "id": payload["datasetId"],

            "name": payload.get(

                "datasetName",

                "",

            ),

        },



        "target": target,



        "features": features,



        "taskType": task,



        "bestModel": best_name,



        "metrics": best_metrics,



        "modelComparison": results,



        "featureImportance": importance,



        "trainingRows": int(

            len(X_train)

        ),



        "testRows": int(

            len(X_test)

        ),



        "totalRowsUsed": int(

            len(X)

        ),



        "samplePredictions": sample_predictions,



        "modelSaved": True,

    }





# ============================================================

# PREDICT

# ============================================================



def predict(payload):



    # ========================================================

    # MODEL PATH

    # ========================================================



    model_path = (

        Path(payload["modelsDir"])

        / f"dataset-{payload['datasetId']}.joblib"

    )



    if not model_path.exists():

        raise ValueError(

            "No trained model exists for this dataset. Train the model first."

        )



    # ========================================================

    # LOAD MODEL

    # ========================================================



    bundle = joblib.load(

        model_path

    )



    pipeline = bundle["pipeline"]



    task = bundle["task"]



    target = bundle["target"]



    features = bundle["features"]



    # ========================================================

    # INPUT VALUES

    # ========================================================



    values = payload.get(

        "values"

    ) or {}



    row = {

        feature: values.get(

            feature,

            None,

        )

        for feature in features

    }



    X = pd.DataFrame(

        [row],

        columns=features,

    )



    # ========================================================

    # MAKE PREDICTION

    # ========================================================



    prediction = pipeline.predict(

        X

    )[0]



    result = {

        "success": True,



        "datasetId": payload[

            "datasetId"

        ],



        "target": target,



        "taskType": task,



        "prediction": clean_value(

            prediction

        ),



        "features": features,



        "input": {

            key: clean_value(value)

            for key, value in row.items()

        },

    }



    # ========================================================

    # CLASSIFICATION PROBABILITIES

    # ========================================================



    if (

        task == "classification"

        and hasattr(

            pipeline,

            "predict_proba",

        )

    ):



        probabilities = (

            pipeline.predict_proba(X)[0]

        )



        model = pipeline.named_steps[

            "model"

        ]



        result["probabilities"] = [

            {

                "class": clean_value(

                    class_value

                ),

                "probability": round(

                    float(probability),

                    6,

                ),

            }

            for class_value, probability in zip(

                model.classes_,

                probabilities,

            )

        ]



    return result





# ============================================================

# MAIN

# ============================================================



def main():



    try:



        # ----------------------------------------------------

        # Read JSON from Node.js

        # ----------------------------------------------------



        payload = json.loads(

            sys.stdin.read()

        )



        operation = payload.get(

            "operation"

        )



        # ----------------------------------------------------

        # Train

        # ----------------------------------------------------



        if operation == "train":



            result = train(

                payload

            )



        # ----------------------------------------------------

        # Predict

        # ----------------------------------------------------



        elif operation == "predict":



            result = predict(

                payload

            )



        # ----------------------------------------------------

        # Invalid operation

        # ----------------------------------------------------



        else:



            raise ValueError(

                "Unknown ML operation."

            )



        # ----------------------------------------------------

        # Return JSON to Node.js

        # ----------------------------------------------------



        print(

            json.dumps(

                json_clean(result),

                allow_nan=False,

            )

        )



    except Exception as error:



        # ----------------------------------------------------

        # Return structured error

        # ----------------------------------------------------



        print(

            json.dumps(

                {

                    "success": False,

                    "message": str(error),

                    "details": traceback.format_exc(

                        limit=3

                    ),

                }

            )

        )



        sys.exit(1)





# ============================================================

# ENTRY POINT

# ============================================================



if __name__ == "__main__":

    main()