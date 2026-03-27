class PDFMerger {
    // Configuración
    constructor() {
        this.files = [];
        this.draggingId = null;
        this.mergedBlobUrl = null;
        this.maxUploadBytes = 300 * 1024 * 1024;
        const filesContainer = document.getElementById('files-container');
        this.mergeUrl = filesContainer?.dataset?.mergeUrl || '/pdf/unir';
        this.init();
    }

    // Inicialización
    init() {
        this.setupEventListeners();
    }

    setupEventListeners() {
        const dropZone = document.getElementById('drop-zone');
        const fileInput = document.getElementById('pdf_files');
        const selectBtn = document.getElementById('select-btn');
        const mergeBtn = document.getElementById('merge-btn');
        const cancelBtn = document.getElementById('cancel-btn');

        selectBtn.addEventListener('click', () => fileInput.click());
        dropZone.addEventListener('click', () => fileInput.click());
        fileInput.addEventListener('change', (e) => this.handleFiles(e.target.files));

        dropZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropZone.classList.add('border-primario/60', 'bg-primario/5');
        });

        dropZone.addEventListener('dragleave', () => {
            dropZone.classList.remove('border-primario/60', 'bg-primario/5');
        });

        dropZone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropZone.classList.remove('border-primario/60', 'bg-primario/5');
            this.handleFiles(e.dataTransfer.files);
        });

        mergeBtn.addEventListener('click', () => this.mergeFiles());
        cancelBtn.addEventListener('click', () => this.reset());
    }

    // Estado visual
    setFlash(message, variant = 'error') {
        const flash = document.getElementById('flash');
        const flashText = document.getElementById('flash-text');
        if (!flash || !flashText) return;

        flashText.textContent = message || '';

        if (variant === 'success') {
            flash.className = 'rounded-xl border border-verde/60 bg-verde/10 p-4 shadow-sm';
            flashText.className = 'text-sm text-verde';
        } else {
            flash.className = 'rounded-xl border border-rojo/60 bg-rojo/10 p-4 shadow-sm';
            flashText.className = 'text-sm text-rojo';
        }

        if (message) {
            flash.classList.remove('hidden');
        } else {
            flash.classList.add('hidden');
        }
    }

    updateUI() {
        const filesList = document.getElementById('files-list');
        const filesContainer = document.getElementById('files-container');
        const mergeBtn = document.getElementById('merge-btn');
        const dropZone = document.getElementById('drop-zone');
        const selectBtn = document.getElementById('select-btn');
        const actionButtons = document.getElementById('action-buttons');
        const resultButtons = document.getElementById('result-buttons');
        const downloadBtn = document.getElementById('download-btn');

        if (this.mergedBlobUrl) {
            actionButtons.classList.add('hidden');
            resultButtons.classList.remove('hidden');
            filesList.classList.remove('hidden');
            dropZone.classList.add('hidden');
            downloadBtn.href = this.mergedBlobUrl;
            return;
        }

        if (this.files.length > 0) {
            filesList.classList.remove('hidden');
            dropZone.classList.add('hidden');
            actionButtons.classList.remove('hidden');
            resultButtons.classList.add('hidden');
            selectBtn.className = 'px-6 py-3 bg-primario/20 text-texto rounded-lg hover:bg-primario/30 transition-colors';
            this.renderFiles(filesContainer);
            mergeBtn.disabled = this.files.length < 2;
            mergeBtn.className = this.files.length >= 2
                ? 'px-6 py-3 bg-primario text-white rounded-lg hover:bg-primario-suave transition-colors'
                : 'px-6 py-3 bg-borde/20 text-texto-suave rounded-lg cursor-not-allowed transition-colors disabled:opacity-50';
        } else {
            filesList.classList.add('hidden');
            dropZone.classList.remove('hidden');
            actionButtons.classList.remove('hidden');
            resultButtons.classList.add('hidden');
            mergeBtn.disabled = true;
            mergeBtn.className = 'px-6 py-3 bg-borde/20 text-texto-suave rounded-lg cursor-not-allowed transition-colors disabled:opacity-50';
            selectBtn.className = 'px-6 py-3 bg-primario text-white rounded-lg hover:bg-primario-suave transition-colors';
        }
    }

    renderFiles(filesContainer) {
        filesContainer.innerHTML = '';
        this.files.forEach((fileData, index) => {
            const fileElement = document.createElement('div');
            fileElement.className = 'group flex flex-col items-stretch p-2 bg-fondo rounded-lg border border-borde/40 w-full';
            fileElement.setAttribute('draggable', 'true');
            fileElement.dataset.fileId = String(fileData.id);
            fileElement.innerHTML = `
                <div class="relative w-full h-32 rounded-md border border-borde/40 bg-fondo-superficie overflow-hidden flex items-center justify-center">
                    ${fileData.previewUrl
                        ? `<img src="${fileData.previewUrl}" alt="Vista previa" class="w-full h-full object-cover" />`
                        : `<div class="text-xs text-texto-suave px-2 text-center">PDF</div>`}
                    <span class="absolute top-1 text-xs font-medium text-texto bg-fondo/80 rounded-md" style="left: 0.25rem; padding: 0.125rem 0.375rem;">${index + 1}</span>
                    <button type="button" aria-label="Eliminar" title="Eliminar"
                        class="remove-file absolute top-1 right-1 w-6 h-6 rounded-md bg-fondo/80 text-texto hover:bg-fondo flex items-center justify-center leading-none"
                        data-file-id="${fileData.id}">X</button>
                </div>
                <div class="mt-2 w-full">
                    <p class="text-xs font-medium truncate" title="${this.escapeHtml(fileData.name)}">${this.escapeHtml(fileData.name)}</p>
                    <p class="text-xs text-texto-suave">${fileData.size}</p>
                </div>
            `;

            fileElement.querySelector('.remove-file').addEventListener('click', (e) => {
                e.stopPropagation();
                this.removeFile(fileData.id);
            });

            fileElement.addEventListener('dragstart', (e) => this.onDragStart(e));
            fileElement.addEventListener('dragover', (e) => this.onDragOver(e));
            fileElement.addEventListener('drop', (e) => this.onDrop(e));
            fileElement.addEventListener('dragend', () => this.onDragEnd());

            filesContainer.appendChild(fileElement);
        });
    }

    // Gestión de archivos
    handleFiles(fileList) {
        const validFiles = Array.from(fileList).filter(file =>
            file.type === 'application/pdf' && file.name.toLowerCase().endsWith('.pdf')
        );

        if (validFiles.length === 0) {
            this.setFlash('Por favor selecciona solo archivos PDF válidos', 'error');
            return;
        }

        validFiles.forEach(file => {
            const fileId = Date.now() + Math.random();
            this.files.push({
                id: fileId,
                file: file,
                name: file.name,
                size: this.formatFileSize(file.size),
                bytes: file.size,
                previewUrl: null
            });

            this.generatePreview(fileId).catch(() => {});
        });

        this.updateUI();
    }

    removeFile(fileId) {
        const fileToRemove = this.files.find(f => f.id === fileId);
        if (fileToRemove?.previewUrl) {
            try {
                URL.revokeObjectURL(fileToRemove.previewUrl);
            } catch (_) {}
        }
        this.files = this.files.filter(f => f.id !== fileId);
        this.updateUI();
    }

    reset() {
        this.setFlash('', 'error');
        this.files.forEach(f => {
            if (f.previewUrl) {
                try {
                    URL.revokeObjectURL(f.previewUrl);
                } catch (_) {}
            }
        });

        if (this.mergedBlobUrl) {
            try {
                URL.revokeObjectURL(this.mergedBlobUrl);
            } catch (_) {}
        }

        const fileInput = document.getElementById('pdf_files');
        fileInput.value = '';
        this.files = [];
        this.draggingId = null;
        this.mergedBlobUrl = null;
        this.updateUI();
    }

    // Ordenamiento
    onDragStart(e) {
        const id = e.currentTarget?.dataset?.fileId;
        if (!id) return;
        this.draggingId = Number(id);
        e.dataTransfer.effectAllowed = 'move';
        e.currentTarget.classList.add('opacity-60');
    }

    onDragOver(e) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        const target = e.currentTarget;
        target.classList.add('ring-2', 'ring-primario/40');
    }

    onDrop(e) {
        e.preventDefault();
        const target = e.currentTarget;
        target.classList.remove('ring-2', 'ring-primario/40');

        const targetId = Number(target?.dataset?.fileId);
        if (!this.draggingId || !targetId || this.draggingId === targetId) return;

        const fromIndex = this.files.findIndex(f => f.id === this.draggingId);
        const toIndex = this.files.findIndex(f => f.id === targetId);
        if (fromIndex < 0 || toIndex < 0) return;

        const [moved] = this.files.splice(fromIndex, 1);
        this.files.splice(toIndex, 0, moved);
        this.updateUI();
    }

    onDragEnd() {
        this.draggingId = null;
        const filesContainer = document.getElementById('files-container');
        filesContainer.querySelectorAll('[data-file-id]').forEach(el => {
            el.classList.remove('opacity-60', 'ring-2', 'ring-primario/40');
        });
    }

    // Vista previa
    async generatePreview(fileId) {
        const fileData = this.files.find(f => f.id === fileId);
        if (!fileData) return;
        if (!window.pdfjsLib) return;

        if (!window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
            window.pdfjsLib.GlobalWorkerOptions.workerSrc = '/static/js/pdf.min.js';
        }

        const arrayBuffer = await fileData.file.arrayBuffer();
        let pdf;
        try {
            pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        } catch (e) {
            return;
        }

        let page;
        try {
            page = await pdf.getPage(1);
        } catch (e) {
            return;
        }

        const viewport = page.getViewport({ scale: 0.9 });
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);

        try {
            await page.render({ canvasContext: context, viewport }).promise;
        } catch (e) {
            return;
        }

        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        if (!blob) return;
        const url = URL.createObjectURL(blob);

        if (fileData.previewUrl) {
            try {
                URL.revokeObjectURL(fileData.previewUrl);
            } catch (_) {}
        }
        fileData.previewUrl = url;
        this.updateUI();
    }

    // Unión de PDFs
    async mergeFiles() {
        if (this.files.length < 2) {
            this.setFlash('Debes seleccionar al menos 2 archivos PDF', 'error');
            return;
        }

        const totalBytes = this.files.reduce((sum, f) => sum + (f.bytes || 0), 0);
        if (totalBytes > this.maxUploadBytes) {
            this.setFlash('El tamaño total de los archivos excede el límite permitido. Reduce el tamaño total o une en varias tandas.', 'error');
            return;
        }

        const formData = new FormData();
        this.files.forEach(fileData => {
            formData.append('pdf_files', fileData.file);
        });

        try {
            const mergeBtn = document.getElementById('merge-btn');
            const selectBtn = document.getElementById('select-btn');
            const actionButtons = document.getElementById('action-buttons');
            this.setFlash('', 'error');
            mergeBtn.disabled = true;
            mergeBtn.textContent = 'Procesando...';
            selectBtn.disabled = true;
            selectBtn.classList.add('opacity-60', 'cursor-not-allowed');

            const result = await this.sendMergeRequest(formData);
            if (result.ok) {
                const blob = result.blob;
                if (!blob || blob.size === 0) {
                    throw new Error('El PDF resultante llegó vacío');
                }

                const maxInputBytes = Math.max(...this.files.map(f => f.bytes || 0));
                if (maxInputBytes > 0 && blob.size < maxInputBytes) {
                    console.warn('Advertencia: el PDF unido es más pequeño que el PDF más grande de entrada.');
                }

                if (this.mergedBlobUrl) {
                    try {
                        URL.revokeObjectURL(this.mergedBlobUrl);
                    } catch (_) {}
                }
                this.mergedBlobUrl = window.URL.createObjectURL(blob);
                actionButtons.classList.add('hidden');
                this.updateUI();
                this.setFlash('PDF unido correctamente. Ya puedes descargarlo.', 'success');
            } else {
                this.setFlash('Error al unir los archivos: ' + (result.errorText || `HTTP ${result.status}`), 'error');
            }
        } catch (error) {
            this.setFlash('Error de conexión: ' + (error?.message || 'Failed to fetch'), 'error');
        } finally {
            const mergeBtn = document.getElementById('merge-btn');
            mergeBtn.textContent = 'Unir PDFs';
            const selectBtn = document.getElementById('select-btn');
            selectBtn.disabled = false;
            selectBtn.classList.remove('opacity-60', 'cursor-not-allowed');
            this.updateUI();
        }
    }

    // Utilidades
    sendMergeRequest(formData) {
        return new Promise((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            xhr.open('POST', this.mergeUrl, true);
            xhr.responseType = 'blob';
            xhr.timeout = 600000;

            xhr.onload = async () => {
                const status = xhr.status || 0;
                if (status >= 200 && status < 300) {
                    resolve({ ok: true, status, blob: xhr.response });
                    return;
                }
                let errorText = '';
                try {
                    if (xhr.response instanceof Blob) {
                        errorText = await xhr.response.text();
                    } else if (xhr.responseText) {
                        errorText = xhr.responseText;
                    }
                } catch (_) {}
                resolve({ ok: false, status, errorText });
            };

            xhr.onerror = () => reject(new Error('Failed to fetch'));
            xhr.onabort = () => reject(new Error('La solicitud fue cancelada'));
            xhr.ontimeout = () => reject(new Error('Tiempo de espera agotado'));

            xhr.send(formData);
        });
    }

    formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    escapeHtml(str) {
        return String(str)
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;')
            .replaceAll('"', '&quot;')
            .replaceAll("'", '&#039;');
    }
}

// Bootstrap
document.addEventListener('DOMContentLoaded', () => {
    new PDFMerger();
});
