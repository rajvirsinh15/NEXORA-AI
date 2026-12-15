# Nexora AI interview walkthrough

## Opening

“I built Nexora AI to help someone go from a raw CSV to a result they can check. I keep the original upload, save a cleaned version and use that version for analytics, model training and reporting. The assistant can interpret everyday questions while the backend computes the numbers.”

## Three-minute demonstration

1. **Prepare** — Open the sales review sample. Show the 122 original rows, two duplicate rows and three blanks. After removing duplicates and filling numeric blanks with medians, verify 120 rows and five fields. Explain that a repeated business transaction can be legitimate, so a user should review duplicates first.
2. **Explore** — In Visualizations choose City, Revenue and Sum. Ask “How much did each city contribute to revenue?” Check Ahmedabad 401,726, Surat 359,328 and Vadodara 334,032. Together they sum to 1,095,086.
3. **Explain AI** — Ask “Why did you select Gradient Boosting instead of Random Forest?” Show the saved comparison. A Local badge means the local handler answered. Use Test Groq to demonstrate the API connection separately. Try an unrelated question and confirm that Nexora stays within scope.
4. **Evaluate** — Show the saved revenue regressor and make a prediction with 10 units, price 500 and a 5% discount. The formula gives 4,750. Discuss any difference from the model estimate.
5. **Export** — Open Reports, select the sample, download the PDF and check its version, counts and model page.

## Likely questions

**Which AI model do you use?**

The verified chat configuration used openai/gpt-oss-20b through Groq for optional language interpretation. Check the current model in Test Groq. The local prediction model in this example is a scikit-learn Gradient Boosting Regressor. These components have different jobs.

**How do you keep results grounded?**

The backend checks access to the selected dataset. The assistant maps supported questions to allowed operations, validates intent and calculates locally. It can misunderstand a question, so check the source, aggregation and row count. This workflow uses tool routing and structured data calculations. It does not require a vector database.

**Why Gradient Boosting?**

In the demonstrated split, its R² was 0.9643, ahead of Random Forest at 0.9412 and Linear Regression at 0.7769. Gradient boosting adds trees sequentially to reduce earlier errors. The comparison selected a model using 24 evaluation rows after training on 96. Scores may differ after retraining. R² measures explained variation and MAE measures average absolute error in target units.

**What would you improve?**

Revenue in this sample was derived from units, price and discount. Use the formula for known inputs. For actual forecasting, collect dated observations, use only information available before prediction, fit imputation on training data, use time-based validation and reserve a final untouched test period. The current exercise demonstrates the pipeline and has limited evidence for future performance.

**What happens if Groq is offline?**

Supported local questions still work. For an unmatched request, use explicit field names or a suggested question. The one-second waiting indicator is a UI choice and does not measure AI inference time.
