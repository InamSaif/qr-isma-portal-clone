const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const path = require('path');
const fs = require('fs').promises;

require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;
const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT}`;

app.set('trust proxy', 1);

const { protect } = require('./middleware/auth');
const { securityHeaders, denyPublicHtml, safePdfName } = require('./middleware/hardening');

app.use(securityHeaders);
app.use(cors({
    origin: false,
    credentials: true
}));
app.use(express.json({ limit: '200kb' }));
app.use(express.urlencoded({ extended: true, limit: '200kb' }));
app.use(cookieParser());

// CSS/JS only — do not expose register.html or other HTML via static
app.use('/public', denyPublicHtml, express.static(path.join(__dirname, 'public'), {
    index: false,
    dotfiles: 'deny'
}));

// Create necessary directories
async function setupDirectories() {
    const dirs = ['storage', 'temp', 'public'];
    for (const dir of dirs) {
        try {
            await fs.mkdir(path.join(__dirname, dir), { recursive: true });
        } catch (error) {
            console.error(`Error creating ${dir} directory:`, error);
        }
    }
}

// Connect to MongoDB
const connectDB = async () => {
    try {
        const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/qr-engine';
        await mongoose.connect(MONGODB_URI);
        console.log('✅ MongoDB connected successfully');
    } catch (error) {
        console.error('❌ MongoDB connection error:', error);
        process.exit(1);
    }
};

// Import routes
const authRoutes = require('./routes/auth');
const documentRoutes = require('./routes/documents');

// Mount routes
app.use('/api/auth', authRoutes);
app.use('/api/documents', documentRoutes);

const { generatePortClearancePDF } = require('./utils/pdfGenerator');

async function sendStoredPdf(req, res) {
    try {
        const filename = safePdfName(req.params.filename);
        if (!filename) {
            return res.status(400).json({ success: false, error: 'Invalid file' });
        }
        const filePath = path.join(__dirname, 'storage', filename);
        if (!filePath.startsWith(path.join(__dirname, 'storage'))) {
            return res.status(400).json({ success: false, error: 'Invalid file' });
        }
        await fs.access(filePath);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
        res.sendFile(filePath);
    } catch (error) {
        res.status(404).json({ success: false, error: 'PDF not found' });
    }
}

app.post('/api/generate-port-clearance', protect, async (req, res) => {
    try {
        const formData = req.body;
        if (!formData.SERIAL_NO && !formData.PERMIT_NUMBER) {
            return res.status(400).json({
                success: false,
                error: 'SERIAL_NO or PERMIT_NUMBER is required'
            });
        }
        const result = await generatePortClearancePDF(formData, BASE_URL);
        res.json({
            success: true,
            message: 'Port Clearance PDF generated successfully',
            data: {
                filename: result.filename,
                pdfUrl: result.pdfUrl,
                qrCodeUrl: result.qrCodeUrl
            }
        });
    } catch (error) {
        console.error('Error generating PDF:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/download/:filename', protect, sendStoredPdf);
app.get('/pdfs/:filename', protect, sendStoredPdf);

app.get('/robots.txt', (req, res) => {
    res.type('text/plain');
    res.sendFile(path.join(__dirname, 'public', 'robots.txt'));
});

app.get('/.well-known/security.txt', (req, res) => {
    res.type('text/plain');
    res.send('Contact: staff via the operator of this clearance portal\nPreferred-Languages: en\n');
});

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'home.html'));
});

// Serve frontend pages
app.get('/login', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

app.get('/register', (req, res) => {
    res.status(404).end();
});

app.get('/dashboard', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

// Serve frontend page for QR Certificate Validation without relying on express.static strictly
app.get('/view/:cerId', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'view.html'));
});

app.get('/view', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'view.html'));
});

// Start server
const startServer = async () => {
    await setupDirectories();
    await connectDB();
    
    app.listen(PORT, () => {
        console.log(`\n🚀 QR Engine Server is running!`);
        console.log(`📍 Local: http://localhost:${PORT}`);
        console.log(`📄 Login: http://localhost:${PORT}/login`);
        console.log(`📊 Dashboard: http://localhost:${PORT}/dashboard`);
        console.log(`🗄️  Database: ${mongoose.connection.name}`);
        console.log(`\nReady to generate Port Clearance PDFs!\n`);
    });
};

startServer();

module.exports = app;

