const db=require("../config/db");
const jwt = require("jsonwebtoken");

const verifyToken = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        if (
            !authHeader ||
            !authHeader.startsWith("Bearer ")
        ) {
            return res.status(401).json({
                success: false,
                message: "Authentication required.",
            });
        }

        const token = authHeader.split(" ")[1];

        if (!token) {
            
            
            
            return res.status(401).json({
                success: false,
                message: "Token missing.",
            });
        }

        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );
        
        
        
        

        let rows;
        try {
            [rows]=await db.execute("SELECT id FROM users WHERE id=? AND status='active' AND is_verified=1",[decoded.id]);
        }catch{return res.sendStatus(503)}
        if(!rows.length)return res.status(401).json({message:"Account unavailable."});
        req.user = {...decoded,role:"user"};

        next();

    } catch (error) {
        console.error(
            "Token verification error:",
            error.message
        );

        return res.status(401).json({
            success: false,
            message: "Invalid or expired token.",
        });
    }
};

module.exports = verifyToken;