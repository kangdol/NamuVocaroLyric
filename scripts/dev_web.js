const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 8080;
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const DATA = path.join(ROOT, 'data');

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.woff2': 'font/woff2',
    '.woff': 'font/woff',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.txt': 'text/plain; charset=utf-8'
};

const server = http.createServer((req, res) => {
    let reqPath;
    try {
        reqPath = decodeURIComponent((req.url || '/').split('?')[0]);
    } catch (_) {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('400 Bad Request');
        return;
    }
    if (reqPath === '/' || reqPath === '') reqPath = '/index.html';

    let baseDir;
    let relPath;
    if (reqPath.startsWith('/data/')) {
        baseDir = DATA;
        relPath = reqPath.slice('/data/'.length);
    } else if (reqPath === '/patchnotes.json') {
        baseDir = DATA;
        relPath = 'patchnotes.json';
    } else {
        baseDir = SRC;
        relPath = reqPath.replace(/^\/+/, '');
    }

    const safeBase = path.resolve(baseDir);
    const filePath = path.resolve(safeBase, relPath);
    if (filePath !== safeBase && !filePath.startsWith(safeBase + path.sep)) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('403 Forbidden');
        return;
    }

    fs.readFile(filePath, (err, data) => {
        if (err) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end(`404 Not Found: ${reqPath}`);
            return;
        }
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, {
            'Content-Type': MIME[ext] || 'application/octet-stream',
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Access-Control-Allow-Origin': '*'
        });
        res.end(data);
    });
});

server.listen(PORT, () => {
    console.log(`\n==================================================`);
    console.log(`  NamuVocaroLyric Local Web Server running!`);
    console.log(`  URL: http://localhost:${PORT}/`);
    console.log(`==================================================\n`);
});
