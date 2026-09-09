const router = require("express").Router();

const verifyToken = require("../middleware/verifyToken");

const {
    getUsers,
    getUserStats,
    getUser,
    updateUser,
    suspendUser,
    activateUser,
    deleteUser,
} = require("../controllers/adminController");

// =====================================================
// ADMIN ROLE CHECK
// =====================================================

const requireAdmin = (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Authentication required.",
        });
    }

    if (req.user.role !== "admin") {
        return res.status(403).json({
            success: false,
            message: "Admin access required.",
        });
    }

    next();
};

// =====================================================
// ADMIN USER MANAGEMENT
// =====================================================

// Get all users
router.get(
    "/",
    verifyToken,
    requireAdmin,
    getUsers
);

// Get user statistics
router.get(
    "/stats",
    verifyToken,
    requireAdmin,
    getUserStats
);

// Get single user
router.get(
    "/:id",
    verifyToken,
    requireAdmin,
    getUser
);

// Update user
router.put(
    "/:id",
    verifyToken,
    requireAdmin,
    updateUser
);

// Suspend user
router.patch(
    "/:id/suspend",
    verifyToken,
    requireAdmin,
    suspendUser
);

// Activate user
router.patch(
    "/:id/activate",
    verifyToken,
    requireAdmin,
    activateUser
);

// Delete user
router.delete(
    "/:id",
    verifyToken,
    requireAdmin,
    deleteUser
);

module.exports = router;