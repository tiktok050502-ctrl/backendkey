import express from 'express';
import cors from 'cors';
import { MongoClient, ServerApiVersion } from 'mongodb';
import { createHash, randomBytes } from 'crypto';

const app = express();
const PORT = process.env.PORT || 3000;

// MongoDB connection string - use environment variable in production
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb+srv://admin:Thaoma@cluster0.ihhcirh.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0';
const DB_NAME = 'promptpro_licenses';
const ADMIN_SECRET = process.env.ADMIN_SECRET || 'CHANGE_THIS_SECRET_KEY_ADMIN_2026';

// Middleware
app.use(cors());
app.use(express.json());

// MongoDB Client with proper configuration
const client = new MongoClient(MONGODB_URI, {
    serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
    },
    connectTimeoutMS: 30000,
    socketTimeoutMS: 30000,
});

let db;
let licensesCollection;

// Connect to MongoDB
async function connectDB() {
    try {
        await client.connect();
        console.log("✅ Connected to MongoDB Atlas!");

        db = client.db(DB_NAME);
        licensesCollection = db.collection('licenses');

        // FIXED: Create indexes safely (skip if exists)
        try {
            await licensesCollection.createIndex({ key: 1 }, { unique: true });
            console.log("✅ Index created: key");
        } catch (e) {
            if (e.code !== 85 && e.code !== 86) throw e;
            console.log("⚠️ Index 'key' already exists, skipping");
        }

        try {
            // Drop old unique machineId index if exists
            await licensesCollection.dropIndex("machineId_1");
            console.log("🗑️ Dropped old machineId index");
        } catch (e) {
            // Index doesn't exist, that's fine
        }

        try {
            // Create non-unique machineId index (for hybrid system)
            await licensesCollection.createIndex({ machineId: 1 });
            console.log("✅ Index created: machineId");
        } catch (e) {
            if (e.code !== 85 && e.code !== 86) throw e;
            console.log("⚠️ Index 'machineId' already exists, skipping");
        }

        try {
            await licensesCollection.createIndex({ key: 1, machineId: 1 });
            console.log("✅ Index created: key+machineId");
        } catch (e) {
            if (e.code !== 85 && e.code !== 86) throw e;
            console.log("⚠️ Index 'key+machineId' already exists, skipping");
        }

        console.log("✅ Database indexes ready");
    } catch (error) {
        console.error('❌ MongoDB connection error:', error);
        console.error('Error details:', error.message);
        process.exit(1);
    }
}

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

// Generate random license key (no machineId needed)
function generateLicenseKey() {
    const randomStr = randomBytes(6).toString('hex').toUpperCase();
    return `PROMPT-${randomStr.substring(0, 4)}-${randomStr.substring(4, 8)}-${randomStr.substring(8, 12)}`;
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
            return new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    }
}

// ============================================================================
// API ENDPOINTS
// ============================================================================

// Health check
app.get('/', (req, res) => {
    res.json({
        status: 'ok',
        service: 'PromptPro License Server (Hybrid System)',
        version: '3.0.0',
        database: 'MongoDB Atlas',
        timestamp: new Date().toISOString()
    });
});

// 1. Generate new license KEY (Admin only) - NO machineId required
app.post('/api/license/generate', async (req, res) => {
    const { duration, adminSecret } = req.body;

    if (adminSecret !== ADMIN_SECRET) {
        return res.status(403).json({ error: 'Unauthorized. Invalid admin secret.' });
    }

    if (!duration) {
        return res.status(400).json({ error: 'Missing required field: duration' });
    }

    const validDurations = ['1_DAY', '1_MONTH', '1_YEAR', 'LIFETIME'];
    if (!validDurations.includes(duration)) {
        return res.status(400).json({ error: 'Invalid duration. Must be: 1_DAY, 1_MONTH, 1_YEAR, or LIFETIME' });
    }

    try {
        const licenseKey = generateLicenseKey();
        const expiresAt = calculateExpiration(duration);

        const newLicense = {
            key: licenseKey,
            duration,
            expiresAt: expiresAt.toISOString(),
            status: 'pending',
            machineId: null,
            createdAt: new Date().toISOString(),
            activatedAt: null,
            lastValidated: null
        };

        await licensesCollection.insertOne(newLicense);

        console.log(`✅ License key generated: ${licenseKey}`);

        res.json({
            success: true,
            message: 'License key generated successfully',
            key: licenseKey,
            duration,
            expiresAt: expiresAt.toISOString(),
            status: 'pending'
        });
    } catch (error) {
        console.error('Error generating license:', error);
        res.status(500).json({ error: 'Internal server error: ' + error.message });
    }
});

// 2. Activate license (User) - Auto-bind machineId
app.post('/api/license/activate', async (req, res) => {
    const { key, machineId } = req.body;

    if (!key || !machineId) {
        return res.status(400).json({
            success: false,
            message: 'Missing required fields: key, machineId'
        });
    }

    try {
        const license = await licensesCollection.findOne({ key });

        if (!license) {
            return res.status(404).json({
                success: false,
                message: 'Invalid license key'
            });
        }

        if (license.status === 'revoked') {
            return res.status(403).json({
                success: false,
                message: 'License has been revoked by admin'
            });
        }

        const now = new Date();
        const expiresAt = new Date(license.expiresAt);
        if (now > expiresAt) {
            return res.status(403).json({
                success: false,
                message: 'License has expired'
            });
        }

        if (license.machineId && license.machineId !== machineId) {
            return res.status(403).json({
                success: false,
                message: 'License already activated on another machine'
            });
        }

        const updateData = {
            status: 'active',
            lastValidated: new Date().toISOString()
        };

        if (!license.machineId) {
            updateData.machineId = machineId;
            updateData.activatedAt = new Date().toISOString();
        }

        await licensesCollection.updateOne(
            { key },
            { $set: updateData }
        );

        const timeRemaining = expiresAt - now;
        const daysRemaining = Math.ceil(timeRemaining / (1000 * 60 * 60 * 24));

        console.log(`✅ License activated: ${key} → ${machineId}`);

        res.json({
            success: true,
            message: 'License activated successfully',
            license: {
                key: license.key,
                machineId: machineId,
                duration: license.duration,
                expiresAt: license.expiresAt,
                daysRemaining: license.duration === 'LIFETIME' ? 'Unlimited' : daysRemaining,
                status: 'active'
            }
        });
    } catch (error) {
        console.error('Error activating license:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error: ' + error.message
        });
    }
});

// 3. Verify license (Client)
app.post('/api/license/verify', async (req, res) => {
    const { key, machineId } = req.body;

    if (!key || !machineId) {
        return res.status(400).json({
            valid: false,
            message: 'Missing required fields: key, machineId'
        });
    }

    try {
        const license = await licensesCollection.findOne({ key, machineId });

        if (!license) {
            return res.status(404).json({
                valid: false,
                message: 'License not found or invalid machine'
            });
        }

        if (license.status === 'revoked') {
            return res.status(403).json({
                valid: false,
                message: 'License has been revoked'
            });
        }

        const now = new Date();
        const expiresAt = new Date(license.expiresAt);

        if (now > expiresAt) {
            return res.status(403).json({
                valid: false,
                message: 'License has expired'
            });
        }

        await licensesCollection.updateOne(
            { key, machineId },
            { $set: { lastValidated: new Date().toISOString() } }
        );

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
    } catch (error) {
        console.error('Error verifying license:', error);
        res.status(500).json({ valid: false, message: 'Internal server error' });
    }
});

// Get license info
app.get('/api/license/info/:machineId', async (req, res) => {
    const { machineId } = req.params;

    try {
        const license = await licensesCollection.findOne({ machineId });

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
    } catch (error) {
        console.error('Error getting license info:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Revoke license
app.delete('/api/license/revoke', async (req, res) => {
    const { key, adminSecret } = req.body;

    if (adminSecret !== ADMIN_SECRET) {
        return res.status(403).json({ error: 'Unauthorized. Invalid admin secret.' });
    }

    if (!key) {
        return res.status(400).json({ error: 'Missing required field: key' });
    }

    try {
        const result = await licensesCollection.updateOne(
            { key },
            {
                $set: {
                    status: 'revoked',
                    revokedAt: new Date().toISOString()
                }
            }
        );

        if (result.matchedCount === 0) {
            return res.status(404).json({ error: 'License not found' });
        }

        console.log(`✅ License revoked: ${key}`);

        res.json({
            success: true,
            message: 'License revoked successfully'
        });
    } catch (error) {
        console.error('Error revoking license:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// List all licenses
app.post('/api/license/list', async (req, res) => {
    const { adminSecret } = req.body;

    if (adminSecret !== ADMIN_SECRET) {
        return res.status(403).json({ error: 'Unauthorized. Invalid admin secret.' });
    }

    try {
        const licenses = await licensesCollection.find({}).sort({ createdAt: -1 }).toArray();

        res.json({
            licenses: licenses.map(l => ({
                key: l.key,
                machineId: l.machineId,
                duration: l.duration,
                expiresAt: l.expiresAt,
                status: l.status,
                createdAt: l.createdAt,
                activatedAt: l.activatedAt,
                lastValidated: l.lastValidated,
                revokedAt: l.revokedAt
            })),
            total: licenses.length
        });
    } catch (error) {
        console.error('Error listing licenses:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// ============================================================================
// START SERVER
// ============================================================================

connectDB().then(() => {
    app.listen(PORT, () => {
        console.log(`🚀 License Server (Hybrid) running on port ${PORT}`);
        console.log(`💾 Database: MongoDB Atlas (${DB_NAME})`);
        console.log(`📝 Endpoints:`);
        console.log(`   POST /api/license/generate - Generate key (admin)`);
        console.log(`   POST /api/license/activate - Activate & bind (user)`);
        console.log(`   POST /api/license/verify - Verify license`);
        console.log(`   GET  /api/license/info/:machineId - Get info`);
        console.log(`   DELETE /api/license/revoke - Revoke (admin)`);
        console.log(`   POST /api/license/list - List all (admin)`);
    });
}).catch(error => {
    console.error('Failed to start server:', error);
    process.exit(1);
});

// Graceful shutdown
process.on('SIGINT', async () => {
    console.log('\n🛑 Shutting down gracefully...');
    await client.close();
    process.exit(0);
});
