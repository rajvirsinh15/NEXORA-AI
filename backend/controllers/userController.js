const db = require("../config/db");

// ================= GET ALL USERS =================

exports.getAllUsers = async (req, res) => {
    try {
        const [users] = await db.query(`
            SELECT
                id,
                name,
                email,
                company_name,
                is_verified,
                role,
                status,
                created_at,
                updated_at,
                last_login
            FROM users
            ORDER BY created_at DESC
        `);

        res.json({
            success: true,
            users,
        });
    } catch (error) {
        console.error("Get users error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch users.",
        });
    }
};

// ================= GET ONE USER =================

exports.getUserById = async (req, res) => {
    try {
        const { id } = req.params;

        const [users] = await db.query(
            `
            SELECT
                id,
                name,
                email,
                company_name,
                is_verified,
                role,
                status,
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

        res.json({
            success: true,
            user: users[0],
        });
    } catch (error) {
        console.error("Get user error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch user.",
        });
    }
};

// ================= UPDATE USER =================

exports.updateUser = async (req, res) => {
    try {
        const { id } = req.params;
        const {
            name,
            email,
            company_name,
        } = req.body;

        if (!name || !email) {
            return res.status(400).json({
                success: false,
                message: "Name and email are required.",
            });
        }

        const [result] = await db.query(
            `
            UPDATE users
            SET
                name = ?,
                email = ?,
                company_name = ?
            WHERE id = ?
            `,
            [
                name,
                email,
                company_name || null,
                id,
            ]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "User not found.",
            });
        }

        res.json({
            success: true,
            message: "User updated successfully.",
        });
    } catch (error) {
        console.error("Update user error:", error);

        if (error.code === "ER_DUP_ENTRY") {
            return res.status(400).json({
                success: false,
                message: "Email is already being used.",
            });
        }

        res.status(500).json({
            success: false,
            message: "Failed to update user.",
        });
    }
};

// ================= CHANGE STATUS =================

exports.updateUserStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body;

        if (!["active", "suspended"].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Invalid account status.",
            });
        }

        if (Number(id) === Number(req.user.id)) {
            return res.status(400).json({
                success: false,
                message: "You cannot suspend your own account.",
            });
        }

        const [result] = await db.query(
            `
            UPDATE users
            SET status = ?
            WHERE id = ?
            `,
            [status, id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "User not found.",
            });
        }

        res.json({
            success: true,
            message: `User ${status} successfully.`,
        });
    } catch (error) {
        console.error("Status update error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to update user status.",
        });
    }
};

// ================= CHANGE ROLE =================

exports.updateUserRole = async (req, res) => {
    try {
        const { id } = req.params;
        const { role } = req.body;

        if (!["user", "admin"].includes(role)) {
            return res.status(400).json({
                success: false,
                message: "Invalid role.",
            });
        }

        if (Number(id) === Number(req.user.id)) {
            return res.status(400).json({
                success: false,
                message: "You cannot change your own role.",
            });
        }

        const [result] = await db.query(
            `
            UPDATE users
            SET role = ?
            WHERE id = ?
            `,
            [role, id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "User not found.",
            });
        }

        res.json({
            success: true,
            message: "User role updated successfully.",
        });
    } catch (error) {
        console.error("Role update error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to update user role.",
        });
    }
};

// ================= DELETE USER =================

exports.deleteUser = async (req, res) => {
    try {
        const { id } = req.params;

        if (Number(id) === Number(req.user.id)) {
            return res.status(400).json({
                success: false,
                message: "You cannot delete your own account.",
            });
        }

        const [result] = await db.query(
            "DELETE FROM users WHERE id = ?",
            [id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "User not found.",
            });
        }

        res.json({
            success: true,
            message: "User deleted successfully.",
        });
    } catch (error) {
        console.error("Delete user error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to delete user.",
        });
    }
};