import express from 'express';
import cors from 'cors';
import { MongoClient, ServerApiVersion } from 'mongodb';
import { createHash } from 'crypto';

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

        // Create index on machineId for faster queries
        await licensesCollection.createIndex({ machineId: 1 }, { unique: true });
        console.log("✅ Database indexes created");
    } catch (error) {
        console.error('❌ MongoDB connection error:', error);
        console.error('Error details:', error.message);
        process.exit(1);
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
        service: 'PromptPro License Server (MongoDB)',
        version: '2.0.0',
        database: 'MongoDB Atlas',
        timestamp: new Date().toISOString()
    });
});

// Generate new license (Admin only)
app.post('/api/license/generate', async (req, res) => {
    const { machineId, duration, adminSecret } = req.body;

    if (adminSecret !== ADMIN_SECRET) {
        return res.status(403).json({ error: 'Unauthorized. Invalid admin secret.' });
    }

    if (!machineId || !duration) {
        return res.status(400).json({ error: 'Missing required fields: machineId, duration' });
    }

    const validDurations = ['1_DAY', '1_MONTH', '1_YEAR', 'LIFETIME'];
    if (!validDurations.includes(duration)) {
        return res.status(400).json({ error: 'Invalid duration. Must be: 1_DAY, 1_MONTH, 1_YEAR, or LIFETIME' });
    }

    try {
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

        // Upsert: update if exists, insert if not
        await licensesCollection.updateOne(
            { machineId },
            { $set: newLicense },
            { upsert: true }
        );

        console.log(`✅ License created for ${machineId}`);

        res.json({
            success: true,
            message: 'License generated successfully',
            license: newLicense
        });
    } catch (error) {
        console.error('Error generating license:', error);
        res.status(500).json({ error: 'Internal server error: ' + error.message });
    }
});

// Verify license (Client)
app.post('/api/license/verify', async (req, res) => {
    const { machineId } = req.body;

    if (!machineId) {
        return res.status(400).json({ valid: false, message: 'Missing machineId' });
    }

    try {
        const license = await licensesCollection.findOne({ machineId });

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
        await licensesCollection.updateOne(
            { machineId },
            { $set: { lastVerified: new Date().toISOString() } }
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

// Get license info (Client)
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

// Revoke license (Admin only)
app.delete('/api/license/revoke', async (req, res) => {
    const { machineId, adminSecret } = req.body;

    if (adminSecret !== ADMIN_SECRET) {
        return res.status(403).json({ error: 'Unauthorized. Invalid admin secret.' });
    }

    try {
        const result = await licensesCollection.updateOne(
            { machineId },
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

        console.log(`✅ License revoked for ${machineId}`);

        res.json({
            success: true,
            message: 'License revoked successfully'
        });
    } catch (error) {
        console.error('Error revoking license:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// List all licenses (Admin only)
app.post('/api/license/list', async (req, res) => {
    const { adminSecret } = req.body;

    if (adminSecret !== ADMIN_SECRET) {
        return res.status(403).json({ error: 'Unauthorized. Invalid admin secret.' });
    }

    try {
        const licenses = await licensesCollection.find({}).sort({ createdAt: -1 }).toArray();

        res.json({
            licenses: licenses.map(l => ({
                machineId: l.machineId,
                key: l.key,
                duration: l.duration,
                expiresAt: l.expiresAt,
                status: l.status,
                createdAt: l.createdAt,
                lastVerified: l.lastVerified,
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
        console.log(`🚀 License Server running on port ${PORT}`);
        console.log(`💾 Database: MongoDB Atlas (${DB_NAME})`);
        console.log(`📝 Endpoints:`);
        console.log(`   POST /api/license/generate - Generate new license`);
        console.log(`   POST /api/license/verify - Verify license`);
        console.log(`   GET  /api/license/info/:machineId - Get license info`);
        console.log(`   DELETE /api/license/revoke - Revoke license`);
        console.log(`   POST /api/license/list - List all licenses`);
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
