/**
 * server.js
 *
 * This file sets up a Node.js server for the Live LaTeX Editor application.
 * It uses Express.js for handling HTTP requests, Socket.io for real-time
 * collaboration, and child_process to execute the 'pdflatex' command for
 * compiling LaTeX documents.
 */

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const fs = require('fs').promises;
const { exec } = require('child_process');
const cors = require('cors');

// --- Initial Setup ---
const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;
const LATEX_DIR = path.join(__dirname, 'latex_build');
const TEX_FILENAME = 'document.tex';
const PDF_FILENAME = 'document.pdf';
const LOG_FILENAME = 'document.log';
const TEX_FILE_PATH = path.join(LATEX_DIR, TEX_FILENAME);
const PDF_FILE_PATH = path.join(LATEX_DIR, PDF_FILENAME);

// --- Middleware ---

// Enable Cross-Origin Resource Sharing for all routes.
app.use(cors());

// Middleware to parse raw text bodies, which is how we'll receive the LaTeX code.
app.use(express.text({ limit: '10mb', type: 'text/plain' }));

// Serve static files (HTML, CSS, client-side JS) from the 'public' directory.
app.use(express.static(path.join(__dirname, 'public')));


// --- API Endpoints ---

/**
 * GET /
 * Serves the main HTML file of the application.
 */
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

/**
 * POST /api/compile
 * Receives raw LaTeX code, saves it, and compiles it.
 * - On success, it sends the compiled PDF file directly back to the client.
 * - On failure, it sends a JSON object with the error log.
 */
app.post('/api/compile', async (req, res) => {
    const latexContent = req.body;
    if (!latexContent) {
        return res.status(400).json({ error: 'No LaTeX content provided.' });
    }

    try {
        await fs.writeFile(TEX_FILE_PATH, latexContent);

        const command = `pdflatex -interaction=nonstopmode -output-directory=${LATEX_DIR} ${TEX_FILE_PATH}`;

        exec(command, async (error, stdout, stderr) => {
            if (error) {
                console.error(`Compilation Error: ${error.message}`);
                try {
                    const logContent = await fs.readFile(path.join(LATEX_DIR, LOG_FILENAME), 'utf8');
                    res.status(400).json({ error: 'Compilation failed.', log: logContent });
                } catch (logError) {
                    console.error(`Log Read Error: ${logError.message}`);
                    res.status(500).json({ error: 'Compilation failed and log file could not be read.' });
                }
                return;
            }

            // On success, send the generated PDF file directly.
            res.sendFile(PDF_FILE_PATH, (err) => {
                if (err) {
                    console.error('PDF SendFile Error:', err);
                    res.status(500).json({ error: 'Compilation succeeded, but failed to send PDF.' });
                }
            });
        });
    } catch (writeError) {
        console.error(`File Write Error: ${writeError.message}`);
        res.status(500).json({ error: 'Failed to write .tex file to server.' });
    }
});


// --- WebSocket for Real-Time Collaboration ---

io.on('connection', (socket) => {
    console.log('A user connected:', socket.id);

    // When a client sends a 'text-change' event, broadcast it to all other clients.
    // This simple implementation sends the full document content for synchronization.
    // For production-grade applications, more efficient algorithms like Operational
    // Transforms (OT) or CRDTs are recommended to avoid race conditions and reduce payload size.
    socket.on('text-change', (data) => {
        socket.broadcast.emit('text-change', data);
    });

    socket.on('disconnect', () => {
        console.log('A user disconnected:', socket.id);
    });
});


// --- Server Initialization ---

server.listen(PORT, async () => {
    try {
        await fs.mkdir(LATEX_DIR, { recursive: true });
        console.log(`Server is running on http://localhost:${PORT}`);
        console.log(`LaTeX build directory created at: ${LATEX_DIR}`);
    } catch (error) {
        console.error('Error creating LaTeX build directory:', error);
    }
});
