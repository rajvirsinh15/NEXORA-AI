const db = require("../config/db");

// =====================================================
// GET ALL USERS
// =====================================================

exports.getUsers = async (req, res) => {
    try {
        const [users] = await db.query(`
            SELECT
                id,
                name,
                email,
                company_name,
                role,
                status,
                is_verified,
                created_at,
                updated_at,
                last_login
            FROM users
            ORDER BY created_at DESC
        `);

        return res.json({
            success: true,
            count: users.length,
            users,
        });

    } catch (error) {
        console.error(
            "Get users error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Failed to fetch users.",
        });
    }
};

// =====================================================
// GET USER STATISTICS
// =====================================================

exports.getUserStats = async (req, res) => {
    try {
        const [[stats]] = await db.query(`
            SELECT
                COUNT(*) AS total_users,

                SUM(
                    status = 'active'
                ) AS active_users,

                SUM(
                    status = 'suspended'
                ) AS suspended_users,

                SUM(
                    is_verified = 1
                ) AS verified_users,

                SUM(
                    role = 'admin'
                ) AS admin_users,

                SUM(
                    role = 'user'
                ) AS normal_users

            FROM users
        `);

        return res.json({
            success: true,
            stats,
        });

    } catch (error) {
        console.error(
            "Get user stats error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Failed to fetch statistics.",
        });
    }
};

// =====================================================
// GET SINGLE USER
// =====================================================

exports.getUser = async (req, res) => {
    try {
        const { id } = req.params;

        const [users] = await db.query(
            `
            SELECT
                id,
                name,
                email,
                company_name,
                role,
                status,
                is_verified,
                created_at,
                updated_at,
                last_login
            FROM users
            WHERE id = ?
            `,
            [id]
        );

        if (users.length === 0) {
            return res.status(404).json({
                success: false,
                message: "User not found.",
            });
        }

        return res.json({
            success: true,
            user: users[0],
        });

    } catch (error) {
        console.error(
            "Get user error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Failed to fetch user.",
        });
    }
};

// =====================================================
// UPDATE USER
// =====================================================

exports.updateUser = async (req, res) => {
    try {
        const { id } = req.params;

        const {
            name,
            email,
            company_name,
            role,
            status,
            is_verified,
        } = req.body;

        // Prevent admin from accidentally
        // changing their own admin role
        if (
            Number(id) === Number(req.user.id) &&
            role &&
            role !== "admin"
        ) {
            return res.status(400).json({
                success: false,
                message:
                    "You cannot remove your own admin role.",
            });
        }

        if (
            role &&
            !["user", "admin"].includes(role)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid role.",
            });
        }

        if (
            status &&
            !["active", "suspended"].includes(status)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid status.",
            });
        }

        await db.query(
            `
            UPDATE users
            SET
                name = ?,
                email = ?,
                company_name = ?,
                role = ?,
                status = ?,
                is_verified = ?
            WHERE id = ?
            `,
            [
                name,
                email,
                company_name || null,
                role,
                status,
                is_verified ? 1 : 0,
                id,
            ]
        );

        return res.json({
            success: true,
            message: "User updated successfully.",
        });

    } catch (error) {
        console.error(
            "Update user error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Failed to update user.",
        });
    }
};

// =====================================================
// SUSPEND USER
// =====================================================

exports.suspendUser = async (req, res) => {
    try {
        const { id } = req.params;

        if (Number(id) === Number(req.user.id)) {
            return res.status(400).json({
                success: false,
                message:
                    "You cannot suspend yourself.",
            });
        }

        await db.query(
            `
            UPDATE users
            SET status = 'suspended'
            WHERE id = ?
            `,
            [id]
        );

        return res.json({
            success: true,
            message: "User suspended successfully.",
        });

    } catch (error) {
        console.error(
            "Suspend user error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Failed to suspend user.",
        });
    }
};

// =====================================================
// ACTIVATE USER
// =====================================================

exports.activateUser = async (req, res) => {
    try {
        const { id } = req.params;

        await db.query(
            `
            UPDATE users
            SET status = 'active'
            WHERE id = ?
            `,
            [id]
        );

        return res.json({
            success: true,
            message: "User activated successfully.",
        });

    } catch (error) {
        console.error(
            "Activate user error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Failed to activate user.",
        });
    }
};

// =====================================================
// DELETE USER
// =====================================================

exports.deleteUser = async (req, res) => {
    try {
        const { id } = req.params;

        // Never allow admin to delete themselves
        if (Number(id) === Number(req.user.id)) {
            return res.status(400).json({
                success: false,
                message:
                    "You cannot delete your own account.",
            });
        }

        const [result] = await db.query(
            `
            DELETE FROM users
            WHERE id = ?
            `,
            [id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "User not found.",
            });
        }

        return res.json({
            success: true,
            message: "User deleted successfully.",
        });

    } catch (error) {
        console.error(
            "Delete user error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Failed to delete user.",
        });
    }
};