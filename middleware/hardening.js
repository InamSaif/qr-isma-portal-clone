const path = require('path');

const loginAttempts = new Map();

function securityHeaders(req, res, next) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('Content-Security-Policy', "frame-ancestors 'none'");
    next();
}

function rateLimitLogin(req, res, next) {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const windowMs = 15 * 60 * 1000;
    const max = 20;
    const rec = loginAttempts.get(ip) || { count: 0, start: now };
    if (now - rec.start > windowMs) {
        rec.count = 0;
        rec.start = now;
    }
    rec.count += 1;
    loginAttempts.set(ip, rec);
    if (rec.count > max) {
        return res.status(429).json({
            success: false,
            error: 'Too many login attempts. Try again later.'
        });
    }
    next();
}

function denyPublicHtml(req, res, next) {
    if (req.path.toLowerCase().endsWith('.html')) {
        return res.status(404).end();
    }
    next();
}

function safePdfName(filename) {
    const base = path.basename(String(filename || ''));
    if (!base || base !== filename) return null;
    if (!/^port-clearance-[a-f0-9-]+\.pdf$/i.test(base) && !/^[\w.-]+\.pdf$/.test(base)) {
        return null;
    }
    if (base.includes('..')) return null;
    return base;
}

module.exports = {
    securityHeaders,
    rateLimitLogin,
    denyPublicHtml,
    safePdfName
};
