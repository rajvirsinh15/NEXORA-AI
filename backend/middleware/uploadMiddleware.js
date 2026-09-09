const multer = require("multer");
const path = require("path");
const fs = require("fs");

// =====================================================
// UPLOAD DIRECTORY
// =====================================================

const uploadDirectory = path.join(
    __dirname,
    "../uploads/datasets"
);

// Create directory automatically
if (!fs.existsSync(uploadDirectory)) {
    fs.mkdirSync(uploadDirectory, {
        recursive: true,
    });
}

// =====================================================
// STORAGE
// =====================================================

const storage = multer.diskStorage({

    destination: (req, file, cb) => {
        cb(null, uploadDirectory);
    },

    filename: (req, file, cb) => {

        const extension = path
            .extname(file.originalname)
            .toLowerCase();

        const originalName = path
            .basename(
                file.originalname,
                path.extname(file.originalname)
            )
            .replace(/[^a-zA-Z0-9-_]/g, "_")
            .substring(0, 100);

        const uniqueName =
            `${Date.now()}-${originalName}${extension}`;

        cb(null, uniqueName);
    },
});

// =====================================================
// ALLOWED FILE TYPES
// ONLY CSV / JSON / DOCX
// =====================================================

const allowedExtensions = [
    ".csv",
    ".json",
    ".docx",
];

// =====================================================
// FILE FILTER
// =====================================================

const fileFilter = (req, file, cb) => {

    const extension = path
        .extname(file.originalname)
        .toLowerCase();

    // Check extension
    if (!allowedExtensions.includes(extension)) {

        return cb(
            new Error(
                "Unsupported file type. Only CSV, JSON and DOCX files are allowed."
            )
        );
    }

    cb(null, true);
};

// =====================================================
// MULTER CONFIGURATION
// =====================================================

const upload = multer({

    storage,

    fileFilter,

    limits: {
        // Maximum file size = 100 MB
        fileSize: 100 * 1024 * 1024,
    },
});

// =====================================================
// EXPORT
// =====================================================

module.exports = upload;