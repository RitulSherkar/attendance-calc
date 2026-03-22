const fs = require('fs');
const PDFParser = require("pdf2json");

function parsePDF(pdfBuffer) {
    return new Promise((resolve, reject) => {
        const pdfParser = new PDFParser();
        
        pdfParser.on("pdfParser_dataError", errData => reject(errData.parserError));
        
        pdfParser.on("pdfParser_dataReady", pdfData => {
            const timetable = [];
            
            pdfData.Pages.forEach(page => {
                let inTable = false;
                let currentRow = [];
                
                page.Texts.forEach(textObj => {
                    const text = decodeURIComponent(textObj.R[0].T).trim();
                    if (!text) return;

                    // Table headers are split, usually ends with "nce" for "Attendance"
                    if (text === 'nce') {
                        inTable = true;
                        currentRow = [];
                        return;
                    }

                    if (inTable) {
                         // Sometimes "Page X of Y" or other footers appear. We can detect if text is a number to start a row
                         // But if we just push sequentially
                         currentRow.push(text);
                         
                         if (currentRow.length === 6) {
                             // Validate if the 6th element is a valid attendance string
                             // or 1st element is a valid number
                             if (/^\d+$/.test(currentRow[0])) {
                                timetable.push({
                                    srNo: currentRow[0],
                                    courseName: currentRow[1],
                                    date: currentRow[2],
                                    startTime: currentRow[3],
                                    endTime: currentRow[4],
                                    attendance: currentRow[5]
                                });
                             } else {
                                // If it doesn't look like a row, we might have hit a footer.
                                // E.g., "Page 1 of 8". We can stop table parsing for this page.
                                inTable = false;
                             }
                             currentRow = [];
                         }
                    }
                });
            });
            
            resolve(timetable);
        });

        pdfParser.parseBuffer(pdfBuffer);
    });
}

module.exports = { parsePDF };
