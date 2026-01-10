import express from 'express';
import cors from 'cors';
import { readFileSync, writeFileSync } from 'fs';
import { createHash } from 'crypto';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;
// Use /data for Render Disk mount, fallback to local for development
const DB_PATH = process.env.NODE_ENV === 'production' ? '/data/db.json' : join(__dirname, 'db.json');

// Middleware
app.use(cors());
app.use(express.json());

// ============================================================================
// DATABASE HELPERS
// ============================================================================

function readDB() {
    try {
        const data = readFileSync(DB_PATH, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        console.error('Error reading database:', error);
        return { licenses: [], settings: { adminSecret: 'CHANGE_THIS_SECRET_KEY_ADMIN_2026' } };
    }
}

function writeDB(data) {
    try {
        writeFileSync(DB_PATH, JSON.stringify(data, null, 2), 'utf8');
        return true;
    } catch (error) {
        console.error('Error writing database:', error);
        return false;
    }
}

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

function generateLicenseKey(machineId, duration) {
    const hash = createHash('sha256')
        .update(machineId + duration + Date.now().toString())
        .digest('hex')
        .substring(0, 16)
        .toUpperCase();

    return `LIC-${hash.substring(0, 4)}-${hash.substring(4, 8)}-${hash.substring(8, 12)}-${hash.substring(12, 16)}`;
}

function calculateExpiration(duration) {
    const now = new Date();
    switch (duration) {
        case '1_DAY':
            return new Date(now.getTime() + 24 * 60 * 60 * 1000);
        case '1_MONTH':
            return new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
        case '1_YEAR':
            return new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
        case 'LIFETIME':
            return new Date('2099-12-31T23:59:59Z');
        default:
            return new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000); // Default 1 month
    }
}

// ============================================================================
// API ENDPOINTS
// ============================================================================

// Health check
app.get('/', (req, res) => {
    res.json({
        status: 'ok',
        service: 'PromptPro License Server',
        version: '1.0.0',
        timestamp: new Date().toISOString()
    });
});

// Generate new license (Admin only)
app.post('/api/license/generate', (req, res) => {
    const { machineId, duration, adminSecret } = req.body;

    // Validate admin secret
    const db = readDB();
    if (adminSecret !== db.settings.adminSecret) {
        return res.status(403).json({ error: 'Unauthorized. Invalid admin secret.' });
    }

    // Validate input
    if (!machineId || !duration) {
        return res.status(400).json({ error: 'Missing required fields: machineId, duration' });
    }

    const validDurations = ['1_DAY', '1_MONTH', '1_YEAR', 'LIFETIME'];
    if (!validDurations.includes(duration)) {
        return res.status(400).json({ error: 'Invalid duration. Must be: 1_DAY, 1_MONTH, 1_YEAR, or LIFETIME' });
    }

    // Check if license already exists for this machine
    const existingIndex = db.licenses.findIndex(l => l.machineId === machineId);

    const licenseKey = generateLicenseKey(machineId, duration);
    const expiresAt = calculateExpiration(duration);

    const newLicense = {
        machineId,
        key: licenseKey,
        duration,
        expiresAt: expiresAt.toISOString(),
        status: 'active',
        createdAt: new Date().toISOString(),
        lastVerified: new Date().toISOString()
    };

    if (existingIndex >= 0) {
        // Update existing license
        db.licenses[existingIndex] = newLicense;
    } else {
        // Add new license
        db.licenses.push(newLicense);
    }

    writeDB(db);

    res.json({
        success: true,
        message: 'License generated successfully',
        license: newLicense
    });
});

// Verify license (Client)
app.post('/api/license/verify', (req, res) => {
    const { machineId } = req.body;

    if (!machineId) {
        return res.status(400).json({ valid: false, message: 'Missing machineId' });
    }

    const db = readDB();
    const license = db.licenses.find(l => l.machineId === machineId);

    if (!license) {
        return res.status(404).json({
            valid: false,
            message: 'No license found for this machine. Please contact admin to get a license.'
        });
    }

    if (license.status !== 'active') {
        return res.status(403).json({
            valid: false,
            message: 'License has been revoked. Please contact admin.'
        });
    }

    const now = new Date();
    const expiresAt = new Date(license.expiresAt);

    if (now > expiresAt) {
        return res.status(403).json({
            valid: false,
            message: 'License has expired. Please contact admin to renew.'
        });
    }

    // Update last verified time
    license.lastVerified = new Date().toISOString();
    writeDB(db);

    const timeRemaining = expiresAt - now;
    const daysRemaining = Math.ceil(timeRemaining / (1000 * 60 * 60 * 24));

    res.json({
        valid: true,
        message: 'License is valid',
        license: {
            key: license.key,
            duration: license.duration,
            expiresAt: license.expiresAt,
            daysRemaining: license.duration === 'LIFETIME' ? 'Unlimited' : daysRemaining
        }
    });
});

// Get license info (Client)
app.get('/api/license/info/:machineId', (req, res) => {
    const { machineId } = req.params;

    const db = readDB();
    const license = db.licenses.find(l => l.machineId === machineId);

    if (!license) {
        return res.status(404).json({ error: 'License not found' });
    }

    const now = new Date();
    const expiresAt = new Date(license.expiresAt);
    const timeRemaining = expiresAt - now;
    const daysRemaining = Math.ceil(timeRemaining / (1000 * 60 * 60 * 24));

    res.json({
        machineId: license.machineId,
        key: license.key,
        duration: license.duration,
        status: license.status,
        expiresAt: license.expiresAt,
        daysRemaining: license.duration === 'LIFETIME' ? 'Unlimited' : daysRemaining,
        createdAt: license.createdAt
    });
});

// Revoke license (Admin only)
app.delete('/api/license/revoke', (req, res) => {
    const { machineId, adminSecret } = req.body;

    const db = readDB();
    if (adminSecret !== db.settings.adminSecret) {
        return res.status(403).json({ error: 'Unauthorized. Invalid admin secret.' });
    }

    const license = db.licenses.find(l => l.machineId === machineId);
    if (!license) {
        return res.status(404).json({ error: 'License not found' });
    }

    license.status = 'revoked';
    license.revokedAt = new Date().toISOString();
    writeDB(db);

    res.json({
        success: true,
        message: 'License revoked successfully'
    });
});

// List all licenses (Admin only)
app.post('/api/license/list', (req, res) => {
    const { adminSecret } = req.body;

    const db = readDB();
    if (adminSecret !== db.settings.adminSecret) {
        return res.status(403).json({ error: 'Unauthorized. Invalid admin secret.' });
    }

    res.json({
        licenses: db.licenses,
        total: db.licenses.length
    });
});

// ============================================================================
// START SERVER
// ============================================================================

app.listen(PORT, () => {
    console.log(`≡ƒÜÇ License Server running on port ${PORT}`);
    console.log(`≡ƒÆ╛ Database: ${DB_PATH}`);
    console.log(`≡ƒô¥ Endpoints:`);
    console.log(`   POST /api/license/generate - Generate new license`);
    console.log(`   POST /api/license/verify - Verify license`);
    console.log(`   GET  /api/license/info/:machineId - Get license info`);
    console.log(`   DELETE /api/license/revoke - Revoke license`);
    console.log(`   POST /api/license/list - List all licenses`);
});
