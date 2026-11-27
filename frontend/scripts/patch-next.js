/**
 * TRIVIK ATTENDFLOW - Next.js Windows OneDrive Reparse Point Patch
 * 
 * Fixes: "Error: EINVAL: invalid argument, readlink ... app-paths-manifest.json"
 * Root cause: On Windows, OneDrive marks synced files as NTFS reparse points.
 * In Next.js recursiveDelete, Dirent.isSymbolicLink() returns true for these reparse points.
 * Next.js calls readlink without a try-catch, which throws EINVAL because the reparse point
 * is a cloud placeholder rather than a symlink.
 * 
 * This patch wraps readlink in a try/catch so Next.js falls back to normal file deletion
 * without crashing.
 */

const fs = require('fs');
const path = require('path');

const filesToPatch = [
  path.join(__dirname, '..', 'node_modules', 'next', 'dist', 'lib', 'recursive-delete.js'),
  path.join(__dirname, '..', 'node_modules', 'next', 'dist', 'esm', 'lib', 'recursive-delete.js')
];

let patchedCount = 0;

for (const filePath of filesToPatch) {
  if (!fs.existsSync(filePath)) continue;

  let content = fs.readFileSync(filePath, 'utf8');

  // Check if already patched
  if (content.includes('/* ONEDRIVE_REPARSE_PATCH */')) {
    continue;
  }

  // CommonJS pattern
  const cjsTarget = `        const isSymlink = part.isSymbolicLink();
        if (isSymlink) {
            const linkPath = await _fs.promises.readlink(absolutePath);
            try {
                const stats = await _fs.promises.stat((0, _path.isAbsolute)(linkPath) ? linkPath : (0, _path.join)((0, _path.dirname)(absolutePath), linkPath));
                isDirectory = stats.isDirectory();
            } catch  {}
        }`;

  const cjsReplacement = `        let isSymlink = part.isSymbolicLink();
        /* ONEDRIVE_REPARSE_PATCH */
        if (isSymlink) {
            let linkPath = null;
            try {
                linkPath = await _fs.promises.readlink(absolutePath);
            } catch {
                isSymlink = false;
            }
            if (linkPath) {
                try {
                    const stats = await _fs.promises.stat((0, _path.isAbsolute)(linkPath) ? linkPath : (0, _path.join)((0, _path.dirname)(absolutePath), linkPath));
                    isDirectory = stats.isDirectory();
                } catch {}
            }
        }`;

  // ESM pattern
  const esmTarget = `        const isSymlink = part.isSymbolicLink();
        if (isSymlink) {
            const linkPath = await promises.readlink(absolutePath);
            try {
                const stats = await promises.stat(isAbsolute(linkPath) ? linkPath : join(dirname(absolutePath), linkPath));
                isDirectory = stats.isDirectory();
            } catch  {}
        }`;

  const esmReplacement = `        let isSymlink = part.isSymbolicLink();
        /* ONEDRIVE_REPARSE_PATCH */
        if (isSymlink) {
            let linkPath = null;
            try {
                linkPath = await promises.readlink(absolutePath);
            } catch {
                isSymlink = false;
            }
            if (linkPath) {
                try {
                    const stats = await promises.stat(isAbsolute(linkPath) ? linkPath : join(dirname(absolutePath), linkPath));
                    isDirectory = stats.isDirectory();
                } catch {}
            }
        }`;

  if (content.includes(cjsTarget)) {
    content = content.replace(cjsTarget, cjsReplacement);
    fs.writeFileSync(filePath, content, 'utf8');
    patchedCount++;
    console.log(`[patch-next] Successfully patched ${path.basename(filePath)} (CJS)`);
  } else if (content.includes(esmTarget)) {
    content = content.replace(esmTarget, esmReplacement);
    fs.writeFileSync(filePath, content, 'utf8');
    patchedCount++;
    console.log(`[patch-next] Successfully patched ${path.basename(filePath)} (ESM)`);
  } else {
    // Regex-based fallback
    const genericRegex = /(const|let)\s+isSymlink\s*=\s*part\.isSymbolicLink\(\);\s*if\s*\(\s*isSymlink\s*\)\s*\{\s*const\s+linkPath\s*=\s*await\s+([a-zA-Z0-9_$.]+)\.readlink\(absolutePath\);/g;
    if (genericRegex.test(content)) {
      content = content.replace(genericRegex, (match, p1, p2) => {
        return `let isSymlink = part.isSymbolicLink();
        /* ONEDRIVE_REPARSE_PATCH */
        let linkPath = null;
        try {
            linkPath = await ${p2}.readlink(absolutePath);
        } catch {
            isSymlink = false;
        }
        if (linkPath) {`;
      });
      // Replace the closing catch block with extra closing brace if needed
      fs.writeFileSync(filePath, content, 'utf8');
      patchedCount++;
      console.log(`[patch-next] Successfully regex-patched ${path.basename(filePath)}`);
    }
  }
}

console.log(`[patch-next] Done. Patched ${patchedCount} files.`);
