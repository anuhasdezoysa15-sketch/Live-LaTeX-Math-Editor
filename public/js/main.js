/**
 * main.js
 *
 * This script handles all the frontend logic for the Live LaTeX Editor.
 * It initializes the CodeMirror editor, manages real-time collaboration via
 * Socket.io, handles the compilation requests, and controls the UI interactivity.
 */

document.addEventListener('DOMContentLoaded', () => {
    // --- Element Selectors ---
    const editorEl = document.getElementById('editor');
    const previewIframe = document.getElementById('preview-iframe');
    const statusDiv = document.getElementById('compilation-status');
    const collapseBtn = document.getElementById('collapse-sidebar-btn');
    const sidebar = document.getElementById('left-sidebar');
    const tabsContainer = document.getElementById('left-panel-tabs');
    const symbolGrid = document.getElementById('symbol-grid');
    const errorOverlay = document.getElementById('error-overlay');
    const errorLog = document.getElementById('error-log');
    const closeErrorBtn = document.getElementById('close-error-btn');

    // --- State Variables ---
    let isUpdatingFromSocket = false; // Flag to prevent event loops with Socket.io
    let currentPdfUrl = null; // To keep track of the object URL for cleanup

    // --- Utility Functions ---
    function debounce(func, delay) {
        let timeout;
        return function(...args) {
            const context = this;
            clearTimeout(timeout);
            timeout = setTimeout(() => func.apply(context, args), delay);
        };
    }

    // --- CodeMirror Editor Setup ---
    const editor = CodeMirror.fromTextArea(editorEl, {
        lineNumbers: true,
        mode: 'stex',
        theme: 'material-darker',
        lineWrapping: true,
        autofocus: true,
    });

    // --- LaTeX Compilation Logic ---

    /**
     * Sends editor content to the backend and updates the preview or error state.
     */
    const compileLaTeX = async () => {
        const content = editor.getValue();
        statusDiv.textContent = 'Compiling...';
        statusDiv.classList.remove('text-green-600', 'text-red-600');

        try {
            const response = await fetch('/api/compile', {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain' },
                body: content,
            });

            if (response.ok) {
                // On success, the response is the PDF file itself.
                statusDiv.textContent = 'Success!';
                statusDiv.classList.add('text-green-600');
                errorOverlay.classList.add('hidden'); // Hide any previous errors

                const pdfBlob = await response.blob();

                // Clean up the old PDF object URL to prevent memory leaks.
                if (currentPdfUrl) {
                    URL.revokeObjectURL(currentPdfUrl);
                }

                // Create a new object URL for the received PDF blob.
                currentPdfUrl = URL.createObjectURL(pdfBlob);
                previewIframe.src = currentPdfUrl;

            } else {
                // On failure, the response is a JSON with the error log.
                statusDiv.textContent = 'Compilation Failed';
                statusDiv.classList.add('text-red-600');
                const result = await response.json();
                errorLog.textContent = result.log;
                errorOverlay.classList.remove('hidden');
            }
        } catch (error) {
            console.error('Network or server error:', error);
            statusDiv.textContent = 'Server Error';
            statusDiv.classList.add('text-red-600');
            errorLog.textContent = 'Could not connect to the server. Please check the server logs and your connection.';
            errorOverlay.classList.remove('hidden');
        }
    };

    const debouncedCompile = debounce(compileLaTeX, 750);

    // --- Real-Time Collaboration (Socket.io) ---
    const socket = io();

    socket.on('text-change', (data) => {
        isUpdatingFromSocket = true;
        const cursorPosition = editor.getCursor();
        editor.setValue(data);
        editor.setCursor(cursorPosition);
        isUpdatingFromSocket = false;
    });

    // --- Event Listeners ---
    editor.on('change', (instance, changeObj) => {
        // The 'origin' check is more robust than a simple flag.
        if (changeObj.origin === 'setValue') {
             // This change was likely from socket.io, so we don't broadcast it again.
             // We still compile, so collaborators see the live preview update.
        }

        if (isUpdatingFromSocket) {
            return;
        }

        debouncedCompile();
        // For collaboration, only broadcast if the change was made by the user.
        if (changeObj.origin !== 'setValue') {
            socket.emit('text-change', editor.getValue());
        }
    });

    closeErrorBtn.addEventListener('click', () => {
        errorOverlay.classList.add('hidden');
    });

    collapseBtn.addEventListener('click', () => {
        sidebar.classList.toggle('w-72');
        sidebar.classList.toggle('w-0');
        const sidebarContent = sidebar.querySelector('.flex-1');
        sidebarContent.classList.toggle('hidden');
        const btnText = collapseBtn.querySelector('span:last-child');
        const btnIcon = collapseBtn.querySelector('span:first-child');
        if (sidebar.classList.contains('w-0')) {
            btnText.textContent = 'Expand';
            btnIcon.textContent = 'menu';
        } else {
            btnText.textContent = 'Collapse Sidebar';
            btnIcon.textContent = 'menu_open';
        }
    });

    tabsContainer.addEventListener('click', (e) => {
        const tabButton = e.target.closest('.tab-button');
        if (!tabButton) return;
        const tabName = tabButton.dataset.tab;
        document.querySelectorAll('.tab-button').forEach(btn => {
            btn.classList.remove('border-[var(--primary-color)]', 'text-[var(--primary-color)]', 'font-semibold');
            btn.classList.add('text-gray-500', 'font-medium');
        });
        tabButton.classList.add('border-[var(--primary-color)]', 'text-[var(--primary-color)]', 'font-semibold');
        tabButton.classList.remove('text-gray-500', 'font-medium');
        document.querySelectorAll('.tab-content').forEach(content => {
            content.classList.add('hidden');
        });
        document.getElementById(`${tabName}-content`).classList.remove('hidden');
    });

    symbolGrid.addEventListener('click', (e) => {
        const symbolButton = e.target.closest('.symbol-btn');
        if (symbolButton) {
            editor.replaceSelection(symbolButton.dataset.latex);
            editor.focus();
        }
    });

    // --- Initial Load ---
    compileLaTeX();
});
