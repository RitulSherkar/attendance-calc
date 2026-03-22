const express = require('express');
const multer = require('multer');
const { parsePDF } = require('./parser');

const app = express();
const PORT = process.env.PORT || 3000;

// Setup multer for memory storage (Vercel completely read-only serverless compatible)
const upload = multer({ storage: multer.memoryStorage() });

// Serve static files from 'public' directory
app.use(express.static('public'));

app.post('/api/upload', upload.single('pdfFile'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No PDF file uploaded' });
        }

        // Extract timetable directly from memory buffer
        const timetable = await parsePDF(req.file.buffer);

        res.json({
            message: 'PDF successfully parsed',
            totalRows: timetable.length,
            timetable: timetable
        });

    } catch (err) {
        console.error("Server Error:", err);
        res.status(500).json({ error: 'Failed to process the PDF file' });
    }
});

if (process.env.NODE_ENV !== 'production') {
    app.listen(PORT, () => {
        console.log(`Server running optimally on http://localhost:${PORT}`);
    });
}

// Export for Vercel
module.exports = app;
