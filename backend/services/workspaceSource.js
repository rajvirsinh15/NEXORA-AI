const fs = require("fs");
const path = require("path");
const db = require("../config/db");

function problem(message,status) {
    return Object.assign(new Error(message),{status,statusCode:status});
}

async function workspaceSource(dataset,userId,expected) {
    if (!userId || Number(dataset.user_id)!==Number(userId))
        throw problem("Dataset unavailable.",403);
    const [versions] = await db.query(
        "SELECT id, version_number, version_type, filename, storage_path, created_at FROM dataset_versions WHERE dataset_id=? AND user_id=? ORDER BY version_number DESC, id DESC LIMIT 1",
        [dataset.id,userId]);
    const version = versions[0] || null;
    const stored = version ? version.storage_path : dataset.storage_path;
    if (!stored) throw problem("Missing dataset path. Check the saved file.",404);
    let filePath = path.resolve(__dirname,"..",stored);
    let source = version ? "dataset_version" : "original";
    if (!version) {
        const p = path.parse(filePath);
        const legacy = path.join(p.dir,p.name+"-processed"+p.ext);
        if (fs.existsSync(legacy)) {filePath=legacy;source="legacy_processed_dataset";}
    }
    const sourceKey = version ? "version-"+Number(version.id) : source;
    if (expected && expected!==sourceKey)
        throw problem("The dataset version changed. Reload the page before continuing.",409);
    if (!fs.existsSync(filePath)||!fs.statSync(filePath).isFile())
        throw problem("Selected dataset file is missing. Check the saved version.",404);
    const label = version ? "Version "+version.version_number+" · "+version.version_type :
        source==="original" ? "Original upload" : "Legacy processed copy";
    return {version,filePath,source,sourceKey,label,isProcessed:source!=="original"};
}
module.exports=workspaceSource;
