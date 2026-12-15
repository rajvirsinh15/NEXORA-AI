# NEXORA AI — Phase 2 Regression Checklist

Test dataset: #10
Expected rows: 30

## A. Preprocessing

- [x] GET /api/preprocessing/10
- [x] POST /api/preprocessing/10
- [x] Missing-value handling
- [x] Duplicate handling
- [x] Preprocessing validation

## B. Dataset Versioning

- [x] Version 1 saved as cleaned
- [x] Version 2 saved as transformed
- [x] Version 3 saved as transformed
- [x] Original dataset preserved
- [x] Version history API returns three versions

## C. Transformations

- [x] Numeric standardization
- [x] Min-max scaling
- [x] One-hot encoding
- [x] Label encoding
- [x] Output column count verified

## D. Feature Engineering

- [x] Numeric feature creation
- [x] Date feature extraction
- [x] Conditional feature creation
- [x] New version saved
- [x] Processing report saved

## E. Retrieval

- [x] GET /api/preprocessing/10/processed
- [x] Latest version returned
- [x] Row and column counts verified

## F. Remaining Regression Checks

- [ ] Invalid dataset ID returns an appropriate error
- [ ] Dataset ownership is enforced
- [ ] Invalid column names are rejected
- [ ] Unsupported operations are rejected
- [ ] Division by zero is handled safely
- [ ] Missing values remain correctly represented
- [ ] Original files remain unchanged
- [ ] All Phase 2 modules pass regression tests

## Final Status

Phase 2 is complete only after the remaining regression checks pass.