import {
    Component,
    Input,
    Output,
    EventEmitter,
    OnChanges,
    SimpleChanges,
    OnDestroy,
    HostListener,
    ViewChild,
    ElementRef
} from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { finalize } from 'rxjs/operators';
import * as pdfjsLib from 'pdfjs-dist';

const workerExt = pdfjsLib.version?.startsWith('3.') ? 'js' : 'mjs';
(pdfjsLib as any).GlobalWorkerOptions.workerSrc = `assets/pdfjs/pdf.worker.min.${workerExt}`;

export type PreviewFileKind = 'PDF' | 'IMAGE';

@Component({
    selector: 'app-document-preview-modal',
    templateUrl: './document-preview-modal.component.html',
    styleUrls: ['./document-preview-modal.component.scss']
})
export class DocumentPreviewModalComponent implements OnChanges, OnDestroy {
    @Input() isVisible = false;
    @Input() title = 'Xem trước tài liệu';
    @Input() subtitle = '';
    @Input() badgeText = '';
    @Input() docCode = '';
    @Input() fileKind: PreviewFileKind = 'PDF';

    @Input() proxyUrl: string | null = null;
    @Input() directImageUrl: string | null = null;

    @Input() showPrintButton = true;
    @Input() showDownloadButton = false;

    @Output() close = new EventEmitter<void>();
    @Output() downloadClick = new EventEmitter<void>();

    @ViewChild('pagesScrollContainer') pagesScrollContainer?: ElementRef<HTMLDivElement>;

    isLoading = false;
    errorMessage = '';

    // PDF State
    pdfDoc: any = null;
    pdfTotalPages = 0;
    baseFitScale = 1.0; // Tỷ lệ chuẩn để trang PDF vừa khít chiều ngang khung
    zoomLevel = 1.0;    // 1.0 = 100% vừa khít trang
    rotationDeg = 0;

    isFullscreen = false;

    // Pan / Hand Tool State
    isPanMode = false;
    isPanning = false;
    panX = 0;
    panY = 0;
    private panStartX = 0;
    private panStartY = 0;
    private panOriginX = 0;
    private panOriginY = 0;
    private scrollOriginLeft = 0;
    private scrollOriginTop = 0;

    // Image State
    resolvedImageUrl: string | null = null;
    private _createdBlobUrl: string | null = null;
    private _activePdfBlob: Blob | null = null;

    constructor(private http: HttpClient) { }

    ngOnChanges(changes: SimpleChanges): void {
        if (changes['isVisible']) {
            if (this.isVisible) {
                this.initPreview();
            } else {
                this.cleanupResources();
            }
        } else if ((changes['proxyUrl'] || changes['directImageUrl']) && this.isVisible) {
            this.initPreview();
        }
    }

    ngOnDestroy(): void {
        this.cleanupResources();
    }

    @HostListener('document:keydown.escape')
    onEscapeKey(): void {
        if (this.isVisible) {
            this.onClose();
        }
    }

    @HostListener('window:resize')
    onWindowResize(): void {
        if (this.isVisible && this.fileKind === 'PDF' && this.pdfDoc) {
            this.calculateFitWidthScale().then(() => this.renderAllPdfPages());
        }
    }

    @HostListener('document:mousemove', ['$event'])
    onDocumentMouseMove(event: MouseEvent): void {
        if (!this.isPanning) return;
        this.applyPanDelta(event.clientX - this.panStartX, event.clientY - this.panStartY);
    }

    @HostListener('document:touchmove', ['$event'])
    onDocumentTouchMove(event: TouchEvent): void {
        if (!this.isPanning || !event.touches || event.touches.length === 0) return;
        const touch = event.touches[0];
        this.applyPanDelta(touch.clientX - this.panStartX, touch.clientY - this.panStartY);
    }

    @HostListener('document:mouseup')
    @HostListener('document:touchend')
    onDocumentPanEnd(): void {
        this.isPanning = false;
    }

    private initPreview(): void {
        this.cleanupResources();
        this.errorMessage = '';
        this.baseFitScale = 1.0;
        this.zoomLevel = 1.0;
        this.rotationDeg = 0;
        this.isFullscreen = false;

        if (this.fileKind === 'IMAGE' && this.directImageUrl) {
            this.resolvedImageUrl = this.directImageUrl;
            return;
        }

        if (!this.proxyUrl) {
            this.errorMessage = 'Không tìm thấy đường dẫn tải tài liệu.';
            return;
        }

        this.isLoading = true;

        if (this.fileKind === 'PDF') {
            this.http.get(this.proxyUrl, { responseType: 'arraybuffer' })
                .pipe(finalize(() => (this.isLoading = false)))
                .subscribe({
                    next: async (buffer: ArrayBuffer) => {
                        try {
                            // 1. Lưu lại Blob gốc trước khi pdfjs-dist transfer ArrayBuffer sang Worker
                            this._activePdfBlob = new Blob([buffer], { type: 'application/pdf' });

                            // 2. Truyền bản sao buffer.slice(0) để render các trang lên Canvas
                            const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer.slice(0)) });
                            this.pdfDoc = await loadingTask.promise;
                            this.pdfTotalPages = this.pdfDoc.numPages;

                            // 3. Chờ DOM render khung chứa rồi tính tự động tỷ lệ vừa khít chiều ngang
                            setTimeout(async () => {
                                await this.calculateFitWidthScale();
                                await this.renderAllPdfPages();
                            }, 40);
                        } catch {
                            this.errorMessage = 'Tệp PDF bị lỗi định dạng hoặc không thể giải mã.';
                        }
                    },
                    error: () => {
                        this.errorMessage = 'Tệp PDF đang được khởi tạo hoặc chưa sẵn sàng. Vui lòng thử lại sau giây lát.';
                    }
                });
        } else {
            this.http.get(this.proxyUrl, { responseType: 'blob' })
                .pipe(finalize(() => (this.isLoading = false)))
                .subscribe({
                    next: (blob: Blob) => {
                        this._createdBlobUrl = URL.createObjectURL(blob);
                        this.resolvedImageUrl = this._createdBlobUrl;
                    },
                    error: () => {
                        this.errorMessage = 'Không thể tải hình ảnh từ máy chủ lưu trữ.';
                    }
                });
        }
    }

    /**
     * Tính toán tỷ lệ scale sao cho chiều rộng trang PDF vừa khít với khung modal
     */
    private async calculateFitWidthScale(): Promise<void> {
        if (!this.pdfDoc) return;
        const firstPage = await this.pdfDoc.getPage(1);
        const unscaledViewport = firstPage.getViewport({ scale: 1, rotation: this.rotationDeg });

        const containerEl = this.pagesScrollContainer?.nativeElement;
        const availableWidth = (containerEl ? containerEl.clientWidth : window.innerWidth - 80) - 48;
        const availableHeight = (containerEl ? containerEl.clientHeight : window.innerHeight - 120) - 84;

        if (availableWidth > 200 && unscaledViewport.width > 0) {
            if (this.isFullscreen && availableHeight > 200) {
                // Toàn màn hình: tự co vừa trọn 1 trang A4 trong tầm mắt (không bị tràn dọc)
                const scaleW = Math.min(availableWidth, 980) / unscaledViewport.width;
                const scaleH = availableHeight / unscaledViewport.height;
                this.baseFitScale = Math.min(scaleW, scaleH);
            } else {
                // Modal thường: vừa khít chiều ngang để đọc rõ chữ
                this.baseFitScale = Math.min(availableWidth, 940) / unscaledViewport.width;
            }
        }
    }

    async renderAllPdfPages(): Promise<void> {
        if (!this.pdfDoc) return;
        const dpr = window.devicePixelRatio || 1;
        const effectiveScale = this.baseFitScale * this.zoomLevel;

        for (let pageNum = 1; pageNum <= this.pdfTotalPages; pageNum++) {
            const canvas = document.getElementById(`shared-pdf-page-${pageNum}`) as HTMLCanvasElement;
            if (!canvas) continue;

            const page = await this.pdfDoc.getPage(pageNum);
            const viewport = page.getViewport({ scale: effectiveScale, rotation: this.rotationDeg });
            const ctx = canvas.getContext('2d')!;

            canvas.width = Math.floor(viewport.width * dpr);
            canvas.height = Math.floor(viewport.height * dpr);
            canvas.style.width = `${Math.floor(viewport.width)}px`;
            canvas.style.height = `${Math.floor(viewport.height)}px`;

            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            await page.render({ canvasContext: ctx, viewport }).promise;
        }
    }

    changeZoom(delta: number): void {
        const next = Math.min(2.5, Math.max(0.5, +(this.zoomLevel + delta).toFixed(2)));
        if (next !== this.zoomLevel) {
            this.zoomLevel = next;
            if (next <= 1.0) {
                this.panX = 0;
                this.panY = 0;
                if (this.fileKind === 'IMAGE') {
                    this.isPanMode = false;
                }
            } else if (this.fileKind === 'IMAGE') {
                this.isPanMode = true;
            }
            if (this.fileKind === 'PDF') {
                this.renderAllPdfPages();
            }
        }
    }

    resetFitWidth(): void {
        this.zoomLevel = 1.0;
        this.panX = 0;
        this.panY = 0;
        this.isPanMode = false;
        if (this.fileKind === 'PDF') {
            this.calculateFitWidthScale().then(() => this.renderAllPdfPages());
        }
    }

    togglePanMode(): void {
        this.isPanMode = !this.isPanMode;
    }

    get imageTransform(): string {
        return `translate(${this.panX}px, ${this.panY}px) scale(${this.zoomLevel}) rotate(${this.rotationDeg}deg)`;
    }

    onPanStart(event: MouseEvent | TouchEvent): void {
        const canPan = this.isPanMode || (this.fileKind === 'IMAGE' && this.zoomLevel > 1);
        if (!canPan) return;

        if (event instanceof MouseEvent) {
            if (event.button !== 0) return;
            event.preventDefault();
            this.panStartX = event.clientX;
            this.panStartY = event.clientY;
        } else if (event.touches && event.touches.length > 0) {
            this.panStartX = event.touches[0].clientX;
            this.panStartY = event.touches[0].clientY;
        } else {
            return;
        }

        this.isPanning = true;
        if (this.fileKind === 'IMAGE') {
            this.panOriginX = this.panX;
            this.panOriginY = this.panY;
        } else if (this.fileKind === 'PDF' && this.pagesScrollContainer?.nativeElement) {
            const el = this.pagesScrollContainer.nativeElement;
            this.scrollOriginLeft = el.scrollLeft;
            this.scrollOriginTop = el.scrollTop;
        }
    }

    private applyPanDelta(dx: number, dy: number): void {
        if (this.fileKind === 'IMAGE') {
            this.panX = this.panOriginX + dx;
            this.panY = this.panOriginY + dy;
        } else if (this.fileKind === 'PDF' && this.pagesScrollContainer?.nativeElement) {
            const el = this.pagesScrollContainer.nativeElement;
            el.scrollLeft = this.scrollOriginLeft - dx;
            el.scrollTop = this.scrollOriginTop - dy;
        }
    }

    rotateRight(): void {
        this.rotationDeg = (this.rotationDeg + 90) % 360;
        if (this.fileKind === 'PDF') {
            this.calculateFitWidthScale().then(() => this.renderAllPdfPages());
        }
    }

    printDocument(): void {
        if (this.fileKind === 'PDF' && this._activePdfBlob) {
            const blobUrl = URL.createObjectURL(this._activePdfBlob);
            const iframe = document.createElement('iframe');

            // Không dùng display: none vì Chrome/Edge sẽ chặn lệnh print()
            iframe.style.position = 'fixed';
            iframe.style.right = '0';
            iframe.style.bottom = '0';
            iframe.style.width = '1px';
            iframe.style.height = '1px';
            iframe.style.opacity = '0';
            iframe.style.border = 'none';
            iframe.src = blobUrl;

            document.body.appendChild(iframe);
            iframe.onload = () => {
                setTimeout(() => {
                    try {
                        iframe.contentWindow?.focus();
                        iframe.contentWindow?.print();
                    } catch (e) {
                        // Fallback mở tab mới nếu trình duyệt hạn chế print trong iframe
                        window.open(blobUrl, '_blank');
                    }

                    setTimeout(() => {
                        if (iframe.parentNode) {
                            document.body.removeChild(iframe);
                        }
                        URL.revokeObjectURL(blobUrl);
                    }, 60_000);
                }, 250);
            };
            return;
        }

        if (this.fileKind === 'IMAGE' && this.resolvedImageUrl) {
            const iframe = document.createElement('iframe');
            iframe.style.position = 'fixed';
            iframe.style.right = '0';
            iframe.style.bottom = '0';
            iframe.style.width = '1px';
            iframe.style.height = '1px';
            iframe.style.opacity = '0';
            iframe.style.border = 'none';
            document.body.appendChild(iframe);

            const doc = iframe.contentWindow?.document;
            if (doc) {
                doc.open();
                doc.write(`
          <html>
            <head>
              <style>
                @page { margin: 10mm; }
                body { margin: 0; display: flex; justify-content: center; align-items: center; }
                img { max-width: 100%; max-height: 100vh; object-fit: contain; transform: rotate(${this.rotationDeg}deg); }
              </style>
            </head>
            <body>
              <img src="${this.resolvedImageUrl}" onload="window.focus(); window.print();" />
            </body>
          </html>
        `);
                doc.close();

                setTimeout(() => {
                    if (iframe.parentNode) {
                        document.body.removeChild(iframe);
                    }
                }, 60_000);
            }
        }
    }

    toggleFullscreen(): void {
        this.isFullscreen = !this.isFullscreen;
        this.zoomLevel = 1.0;
        this.panX = 0;
        this.panY = 0;
        this.isPanMode = false;

        if (this.fileKind === 'PDF' && this.pdfDoc) {
            // Chờ DOM cập nhật kích thước container mới rồi render lại trang PDF vừa khít
            setTimeout(async () => {
                await this.calculateFitWidthScale();
                await this.renderAllPdfPages();
            }, 60);
        }
    }

    onClose(): void {
        this.cleanupResources();
        this.close.emit();
    }

    private cleanupResources(): void {
        if (this._createdBlobUrl) {
            URL.revokeObjectURL(this._createdBlobUrl);
            this._createdBlobUrl = null;
        }
        this.resolvedImageUrl = null;
        this.pdfDoc = null;
        this.pdfTotalPages = 0;
        this._activePdfBlob = null;
        this.isFullscreen = false;
        this.isPanMode = false;
        this.isPanning = false;
        this.panX = 0;
        this.panY = 0;
    }


}