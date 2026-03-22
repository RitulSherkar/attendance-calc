const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { parsePDF } = require('./parser');

const app = express();
const PORT = process.env.PORT || 3000;

// Setup multer for PDF uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, 'uploads/');
    },
    filename: (req, file, cb) => {
        cb(null, Date.now() + path.extname(file.originalname));
    }
});
const upload = multer({ storage: storage });

// Serve static files from 'public' directory
app.use(express.static('public'));

app.post('/api/upload', upload.single('pdfFile'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No PDF file uploaded' });
        }

        const pdfPath = req.file.path;
        
        // Extract timetable using our parser
        const timetable = await parsePDF(pdfPath);

        // Store as a dataset
        const datasetPath = path.join(__dirname, 'dataset.json');
        
        // For simplicity, we just overwrite the dataset. In a real app we might append.
        fs.writeFileSync(datasetPath, JSON.stringify(timetable, null, 2));

        // Delete the uploaded PDF after processing to keep it clean
        fs.unlinkSync(pdfPath);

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

app.listen(PORT, () => {
    console.log(`Server running optimally on http://localhost:${PORT}`);
});
