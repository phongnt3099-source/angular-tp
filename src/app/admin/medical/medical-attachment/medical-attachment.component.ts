import { Component, HostListener, Injector, Input, OnChanges, OnDestroy, SimpleChanges } from '@angular/core';
import { HttpClient, HttpEventType, HttpRequest } from '@angular/common/http';
import { AppComponentBase } from '@shared/common/app-component-base';
import { AppConsts } from '@shared/AppConsts';
import {
    AttachmentDto,
    AttachmentServiceProxy,
    ConfirmDirectUploadInput,
    ConfirmUploadInput,
    DirectUploadedFileItem,
    LinkAttachmentsInput,
    PendingFileInput,
    RequestDirectUploadInput,
    UnlinkAttachmentInput,
    UpdateAttachmentNoteInput,
} from '@shared/service-proxies/service-proxies';
import { finalize, catchError } from 'rxjs/operators';
import { forkJoin, of, firstValueFrom } from 'rxjs';

export interface UploadingFileQueueItem {
    id: string;
    file: File;
    fileName: string;
    fileSize: number;
    note: string;
    progress: number;
    status: 'uploading' | 'ready' | 'error';
    errorMsg?: string;
    isDirect: boolean;
    fileToken?: string;
    objectPath?: string;
    secureFileName?: string;
}

@Component({
    selector: 'app-medical-attachment',
    templateUrl: './medical-attachment.component.html',
    styleUrls: ['./medical-attachment.component.scss'],
})
export class MedicalAttachmentComponent extends AppComponentBase implements OnChanges, OnDestroy {
    @Input() refId: string; // Truyền cuS_ID để theo dõi toàn bộ quá trình điều trị của khách hàng
    @Input() exmId: string = ''; // Truyền exM_ID (ở phiếu khám) hoặc recordId (ở bệnh án điện tử)
    @Input() sourceExmId: string = ''; // Tùy chọn: truyền examination.exM_ID ở màn bệnh án để nhận diện ảnh từ phiếu khám đợt này
    @Input() enableRecordLink: boolean = false; // Bật thao tác gắn / gỡ file vào hồ sơ bệnh án / phiếu khám
    @Input() layoutMode: 'default' | 'grouped' | 'attached-first' = 'default';
    @Input() refType: 'XRAY' | 'LAB_TEST' | 'CUSTOMER_DOC' | string = 'XRAY';
    @Input() title: string = 'Hình ảnh X-Quang & Xét nghiệm';
    @Input() iconClass: string = 'fas fa-x-ray';
    @Input() canUpload: boolean = true;
    @Input() canDelete: boolean = true;
    @Input() autoConfirm: boolean = true;
    @Input() collapsible: boolean = false;
    @Input() isExpanded: boolean = true;

    readonly MAX_PROXY_SIZE = 10 * 1024 * 1024;
    readonly MAX_DIRECT_SIZE = 200 * 1024 * 1024;
    readonly ACCEPTED_EXTENSIONS = '.jpg,.jpeg,.png,.pdf,.dcm,.zip';

    savedFiles: AttachmentDto[] = [];
    pendingQueue: UploadingFileQueueItem[] = [];
    isLoadingList = false;
    isConfirming = false;
    isDraggingOver = false;

    activeFilter: 'ALL' | 'CURRENT_EXM' | 'IMAGE' | 'PDF' = 'ALL';
    pickerFilter: 'ALL' | 'IMAGE' | 'PDF' = 'ALL';
    showPickerModal = false;
    showUnattachedSection = true;

    // Inline Note Editor State
    editingNoteAttachId: string | null = null;
    editingNoteDraft: string = '';
    isSavingNote = false;

    // Trạng thái tích gắn & xóa 2 tùy chọn
    linkingPaths = new Set<string>();
    deleteConfirmFile: AttachmentDto | null = null;
    isDeletingFile = false;

    private _sessionUploadedPaths = new Set<string>();
    private _currentExmPaths = new Set<string>();
    private _sourceExmPaths = new Set<string>();

    // Modal Preview
    previewModalVisible = false;
    previewFile: AttachmentDto | null = null;
    previewProxyUrl: string | null = null;

    constructor(
        injector: Injector,
        private _attachmentService: AttachmentServiceProxy,
        private _http: HttpClient,
    ) {
        super(injector);
    }

    public get hasActiveUploads(): boolean {
        return this.pendingQueue.some((x) => x.status === 'uploading');
    }

    get currentExmFileCount(): number {
        return (this.savedFiles || []).filter((f) => this.isBelongToCurrentExm(f)).length;
    }

    get attachedFiles(): AttachmentDto[] {
        return (this.savedFiles || []).filter((f) => this.isBelongToCurrentExm(f));
    }

    get unattachedFiles(): AttachmentDto[] {
        return (this.savedFiles || []).filter((f) => !this.isBelongToCurrentExm(f));
    }

    get attachedFilteredFiles(): AttachmentDto[] {
        const list = this.attachedFiles;
        if (this.activeFilter === 'IMAGE') return list.filter((f) => this.isImage(f));
        if (this.activeFilter === 'PDF') return list.filter((f) => this.isPdf(f));
        return list;
    }

    get unattachedFilteredFiles(): AttachmentDto[] {
        const list = this.unattachedFiles;
        if (this.activeFilter === 'CURRENT_EXM') return [];
        if (this.activeFilter === 'IMAGE') return list.filter((f) => this.isImage(f));
        if (this.activeFilter === 'PDF') return list.filter((f) => this.isPdf(f));
        return list;
    }

    get pickerUnattachedFiles(): AttachmentDto[] {
        const list = this.unattachedFiles;
        if (this.pickerFilter === 'IMAGE') return list.filter((f) => this.isImage(f));
        if (this.pickerFilter === 'PDF') return list.filter((f) => this.isPdf(f));
        return list;
    }

    openPickerModal(event?: Event): void {
        event?.stopPropagation();
        this.pickerFilter = 'ALL';
        this.showPickerModal = true;
    }

    closePickerModal(): void {
        this.showPickerModal = false;
    }

    toggleUnattachedSection(): void {
        this.showUnattachedSection = !this.showUnattachedSection;
    }

    get isEmrContext(): boolean {
        return this.layoutMode === 'attached-first';
    }

    get imageCount(): number {
        return (this.savedFiles || []).filter((f) => this.isImage(f)).length;
    }

    get pdfCount(): number {
        return (this.savedFiles || []).filter((f) => this.isPdf(f)).length;
    }

    get filteredSavedFiles(): AttachmentDto[] {
        const list = this.savedFiles || [];
        if (this.activeFilter === 'CURRENT_EXM') {
            return list.filter((f) => this.isBelongToCurrentExm(f));
        }
        if (this.activeFilter === 'IMAGE') return list.filter((f) => this.isImage(f));
        if (this.activeFilter === 'PDF') return list.filter((f) => this.isPdf(f));
        return list;
    }

    isBelongToCurrentExm(file: AttachmentDto): boolean {
        if (!file?.pathNew) return false;
        if (this.exmId) {
            return this._currentExmPaths.has(file.pathNew);
        }
        return this._sessionUploadedPaths.has(file.pathNew);
    }

    isFromSourceExm(file: AttachmentDto): boolean {
        if (!file?.pathNew || !this.sourceExmId || this.sourceExmId === this.exmId) return false;
        return this._sourceExmPaths.has(file.pathNew);
    }

    isLinkingFile(file: AttachmentDto): boolean {
        return !!file?.pathNew && this.linkingPaths.has(file.pathNew);
    }

    ngOnChanges(changes: SimpleChanges): void {
        if ((changes['refId'] || changes['exmId'] || changes['sourceExmId'] || changes['refType']) && this.refId) {
            this.loadFiles();
        }
    }

    ngOnDestroy(): void {
        this.revokeAllBlobUrls();
    }

    // Hỗ trợ dán ảnh trực tiếp từ Clipboard (Ctrl+V) khi đang mở khu vực này
    @HostListener('window:paste', ['$event'])
    onWindowPaste(event: ClipboardEvent): void {
        if (!this.canUpload) return;
        if (this.collapsible && !this.isExpanded) return;

        const target = event.target as HTMLElement | null;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
            return;
        }

        const items = event.clipboardData?.items;
        if (!items || items.length === 0) return;

        const pastedFiles: File[] = [];
        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            if (item.kind === 'file') {
                const rawFile = item.getAsFile();
                if (rawFile) {
                    pastedFiles.push(this.normalizePastedFile(rawFile));
                }
            }
        }

        if (pastedFiles.length > 0) {
            event.preventDefault();
            this.isExpanded = true;
            for (const f of pastedFiles) {
                this.enqueueAndUploadFile(f);
            }
        }
    }

    private normalizePastedFile(file: File): File {
        const hasValidExt = /\.(jpg|jpeg|png|pdf|dcm|zip)$/i.test(file.name || '');
        if (hasValidExt && file.name !== 'image.png') {
            return file;
        }
        const ext = file.type === 'image/jpeg' ? '.jpg' : '.png';
        const stamp = new Date().toISOString().replace(/[-:T.]/g, '').slice(0, 14);
        return new File([file], `Anh_dan_${stamp}${ext}`, { type: file.type || 'image/png' });
    }

    loadFiles(): void {
        if (!this.refId) {
            this.revokeAllBlobUrls();
            this.savedFiles = [];
            this._currentExmPaths.clear();
            this._sourceExmPaths.clear();
            return;
        }

        this.isLoadingList = true;

        const hasDistinctSourceExm = !!this.sourceExmId && this.sourceExmId !== this.exmId && this.sourceExmId !== this.refId;

        forkJoin({
            allCustomerFiles: this._attachmentService.getFiles(this.refId, this.refType),
            currentExmFiles:
                this.exmId && this.exmId !== this.refId
                    ? this._attachmentService.getFiles(this.exmId, this.refType).pipe(catchError(() => of([])))
                    : of([] as AttachmentDto[]),
            sourceExmFiles: hasDistinctSourceExm
                ? this._attachmentService.getFiles(this.sourceExmId, this.refType).pipe(catchError(() => of([])))
                : of([] as AttachmentDto[]),
        })
            .pipe(finalize(() => (this.isLoadingList = false)))
            .subscribe({
                next: ({ allCustomerFiles, currentExmFiles, sourceExmFiles }) => {
                    this.revokeAllBlobUrls();
                    this._currentExmPaths.clear();
                    this._sourceExmPaths.clear();

                    (currentExmFiles || []).forEach((f) => {
                        if (f.pathNew) {
                            this._currentExmPaths.add(f.pathNew);
                        }
                    });

                    (sourceExmFiles || []).forEach((f) => {
                        if (f.pathNew) {
                            this._sourceExmPaths.add(f.pathNew);
                        }
                    });

                    // Gộp danh sách từ cuS_ID và bổ sung các tệp cũ (nếu trước đó chỉ gắn ở exmId/sourceExmId)
                    const mergedMap = new Map<string, AttachmentDto>();
                    const addUnique = (list: AttachmentDto[]) => {
                        (list || []).forEach((f) => {
                            const key = (f.pathNew || f.fileNameNew || f.attachId || '').toLowerCase();
                            if (!key || mergedMap.has(key)) return;
                            if (f.notes) {
                                f.notes = this.decodeHtmlEntities(f.notes);
                            }
                            mergedMap.set(key, f);
                        });
                    };

                    addUnique(allCustomerFiles);
                    addUnique(currentExmFiles);
                    addUnique(sourceExmFiles);

                    this.savedFiles = Array.from(mergedMap.values());
                    this.loadImageThumbnails();
                },
                error: () => {
                    this.notify.error('Không thể tải danh sách tệp đính kèm.');
                },
            });
    }

    // =================================================================
    // TÍCH CHỌN GẮN / BỎ GẮN FILE VÀO HỒ SƠ BỆNH ÁN / PHIẾU KHÁM
    // =================================================================
    toggleLinkToCurrentRecord(file: AttachmentDto, checked: boolean, event?: Event): void {
        event?.stopPropagation();
        if (!this.canUpload || !file?.pathNew) return;

        // Trường hợp phiếu khám mới chưa lưu (chưa có exmId): đánh dấu tạm trong phiên để gắn khi lưu phiếu
        if (!this.exmId) {
            if (checked) {
                this._sessionUploadedPaths.add(file.pathNew);
                this.notify.success(this.l('Đã chọn gắn tệp vào phiếu khám này.'));
            } else {
                this._sessionUploadedPaths.delete(file.pathNew);
                this.notify.info(this.l('Đã gỡ tệp khỏi phiếu khám này.'));
            }
            return;
        }

        if (this.linkingPaths.has(file.pathNew)) return;

        const fileKey = file.pathNew;
        this.linkingPaths.add(fileKey);

        if (checked) {
            const input = new LinkAttachmentsInput();
            input.exmId = this.exmId;
            input.refType = this.refType;
            input.attachIds = [file.attachId];

            this._attachmentService
                .linkAttachmentsToExamination(input)
                .pipe(finalize(() => this.linkingPaths.delete(fileKey)))
                .subscribe({
                    next: () => {
                        this._currentExmPaths.add(fileKey);
                        this.notify.success(
                            this.l(this.isEmrContext ? 'Đã gắn tệp vào hồ sơ bệnh án.' : 'Đã gắn tệp vào phiếu khám này.')
                        );
                    },
                    error: () => {
                        this.notify.error(
                            this.l(this.isEmrContext ? 'Không thể gắn tệp vào hồ sơ bệnh án.' : 'Không thể gắn tệp vào phiếu khám.')
                        );
                    },
                });
        } else {
            const input = new UnlinkAttachmentInput();
            input.refId = this.exmId;
            input.fileNameNew = file.fileNameNew || file.pathNew;

            this._attachmentService
                .unlinkFileFromRef(input)
                .pipe(finalize(() => this.linkingPaths.delete(fileKey)))
                .subscribe({
                    next: () => {
                        this._currentExmPaths.delete(fileKey);
                        this.notify.info(
                            this.l(
                                this.isEmrContext
                                    ? 'Đã gỡ tệp khỏi bệnh án (vẫn lưu trong lịch sử bệnh nhân).'
                                    : 'Đã gỡ tệp khỏi phiếu khám (vẫn lưu trong hồ sơ khách hàng).'
                            )
                        );
                    },
                    error: () => {
                        this.notify.error(
                            this.l(this.isEmrContext ? 'Không thể gỡ tệp khỏi bệnh án.' : 'Không thể gỡ tệp khỏi phiếu khám.')
                        );
                    },
                });
        }
    }

    // =================================================================
    // GHI CHÚ LÂM SÀNG NHANH CHO TỪNG TỆP (INLINE NOTE)
    // =================================================================
    startEditNote(file: AttachmentDto, event?: Event): void {
        event?.stopPropagation();
        if (!this.canUpload) return;
        this.editingNoteAttachId = file.attachId;
        this.editingNoteDraft = file.notes || '';
    }

    cancelEditNote(event?: Event): void {
        event?.stopPropagation();
        this.editingNoteAttachId = null;
        this.editingNoteDraft = '';
    }

    saveFileNote(file: AttachmentDto, event?: Event): void {
        event?.stopPropagation();
        if (!file?.attachId || this.isSavingNote) return;

        const trimmedNote = (this.editingNoteDraft || '').trim();
        if (trimmedNote === (file.notes || '').trim()) {
            this.cancelEditNote();
            return;
        }

        this.isSavingNote = true;
        const input = new UpdateAttachmentNoteInput();
        input.attachId = file.attachId;
        input.notes = trimmedNote;

        this._attachmentService
            .updateAttachmentNote(input)
            .pipe(finalize(() => (this.isSavingNote = false)))
            .subscribe({
                next: () => {
                    file.notes = trimmedNote;
                    this.editingNoteAttachId = null;
                    this.editingNoteDraft = '';
                    this.notify.success('Đã lưu ghi chú lâm sàng.');
                },
                error: () => {
                    this.notify.error('Không thể cập nhật ghi chú.');
                },
            });
    }

    private loadImageThumbnails(): void {
        for (const file of this.savedFiles) {
            if (file.previewUrl && file.previewUrl.startsWith('blob:')) {
                URL.revokeObjectURL(file.previewUrl);
            }
            file.previewUrl = '';

            if (this.isImage(file) && file.attachId) {
                const url = `${AppConsts.remoteServiceBaseUrl}/api/services/app/Attachment/PreviewFile?attachId=${encodeURIComponent(file.attachId)}`;
                this._http.get(url, { responseType: 'blob' }).subscribe({
                    next: (blob: Blob) => {
                        if (blob && blob.size > 0) {
                            file.previewUrl = URL.createObjectURL(blob);
                        }
                    },
                    error: () => {
                        file.previewUrl = '';
                    },
                });
            }
        }
    }

    private revokeAllBlobUrls(): void {
        for (const file of this.savedFiles) {
            if (file.previewUrl && file.previewUrl.startsWith('blob:')) {
                URL.revokeObjectURL(file.previewUrl);
            }
        }
    }

    toggleExpand(): void {
        if (this.collapsible) {
            this.isExpanded = !this.isExpanded;
        }
    }

    expand(): void {
        this.isExpanded = true;
    }

    onFileSelected(event: Event): void {
        const input = event.target as HTMLInputElement;
        if (!input.files || input.files.length === 0) return;
        this.isExpanded = true;
        const selectedFiles = Array.from(input.files);
        input.value = '';
        for (const file of selectedFiles) {
            this.enqueueAndUploadFile(file);
        }
    }

    onDragOver(event: DragEvent): void {
        event.preventDefault();
        event.stopPropagation();
        if (this.canUpload) this.isDraggingOver = true;
    }

    onDragLeave(event: DragEvent): void {
        event.preventDefault();
        event.stopPropagation();
        this.isDraggingOver = false;
    }

    onFileDropped(event: DragEvent): void {
        event.preventDefault();
        event.stopPropagation();
        this.isDraggingOver = false;
        this.isExpanded = true;
        if (!this.canUpload || !event.dataTransfer?.files?.length) return;
        const droppedFiles = Array.from(event.dataTransfer.files);
        for (const file of droppedFiles) {
            this.enqueueAndUploadFile(file);
        }
    }

    private enqueueAndUploadFile(file: File): void {
        if (file.size <= 0 || file.size > this.MAX_DIRECT_SIZE) {
            this.notify.warn(`Tệp "${file.name}" vượt quá dung lượng cho phép (tối đa 200MB).`);
            return;
        }

        const isDirect = file.size > this.MAX_PROXY_SIZE;
        const item: UploadingFileQueueItem = {
            id: Math.random().toString(36).substring(2, 10),
            file,
            fileName: file.name,
            fileSize: file.size,
            note: '',
            progress: 0,
            status: 'uploading',
            isDirect,
        };

        this.pendingQueue.push(item);

        if (isDirect) {
            this.uploadDirectToMinio(item);
        } else {
            this.uploadViaBackendTemp(item);
        }
    }

    private uploadViaBackendTemp(item: UploadingFileQueueItem): void {
        const formData = new FormData();
        formData.append('file', item.file, item.file.name);

        const url = `${AppConsts.remoteServiceBaseUrl}/api/services/app/Attachment/UploadTempFile`;
        const req = new HttpRequest('POST', url, formData, { reportProgress: true });

        this._http.request<any>(req).subscribe({
            next: (event) => {
                if (event.type === HttpEventType.UploadProgress && event.total) {
                    item.progress = Math.round((100 * event.loaded) / event.total);
                } else if (event.type === HttpEventType.Response) {
                    const result = event.body?.result;
                    item.fileToken = result?.fileToken;
                    item.progress = 100;
                    item.status = 'ready';

                    if (this.autoConfirm && this.refId) {
                        this.confirmAllPending(this.refId);
                    }
                }
            },
            error: (err) => {
                item.status = 'error';
                item.errorMsg = err?.error?.error?.message || 'Lỗi tải lên tệp tạm.';
            },
        });
    }

    private uploadDirectToMinio(item: UploadingFileQueueItem): void {
        const reqInput = new RequestDirectUploadInput();
        reqInput.originalFileName = item.file.name;
        reqInput.contentType = item.file.type || 'application/octet-stream';
        reqInput.fileSize = item.file.size;
        reqInput.refType = this.refType;

        this._attachmentService.requestDirectUpload(reqInput).subscribe({
            next: (res) => {
                item.objectPath = res.objectPath;
                item.secureFileName = res.secureFileName;

                const xhr = new XMLHttpRequest();
                xhr.open('PUT', res.uploadUrl, true);
                xhr.setRequestHeader('Content-Type', item.file.type || 'application/octet-stream');

                xhr.upload.onprogress = (e) => {
                    if (e.lengthComputable) {
                        item.progress = Math.round((100 * e.loaded) / e.total);
                    }
                };

                xhr.onload = () => {
                    if (xhr.status >= 200 && xhr.status < 300) {
                        item.progress = 100;
                        item.status = 'ready';
                        if (this.autoConfirm && this.refId) {
                            this.confirmAllPending(this.refId);
                        }
                    } else {
                        item.status = 'error';
                        item.errorMsg = `MinIO từ chối tải lên (HTTP ${xhr.status}).`;
                    }
                };

                xhr.onerror = () => {
                    item.status = 'error';
                    item.errorMsg = 'Lỗi kết nối trực tiếp tới máy chủ lưu trữ.';
                };

                xhr.send(item.file);
            },
            error: (err) => {
                item.status = 'error';
                item.errorMsg = err?.error?.error?.message || 'Không được cấp phép tải lên.';
            },
        });
    }

    public async confirmAllPending(targetRefId: string, defaultNote: string = ''): Promise<void> {
        this.refId = targetRefId;
        const readyItems = this.pendingQueue.filter((x) => x.status === 'ready');
        if (readyItems.length === 0) return;

        const existingPathsBefore = !this.exmId
            ? new Set((this.savedFiles || []).map((f) => f.pathNew))
            : null;

        this.isConfirming = true;
        try {
            const proxyItems = readyItems.filter((x) => !x.isDirect);
            const directItems = readyItems.filter((x) => x.isDirect);

            // Ghi đồng thời vào cuS_ID (targetRefId) và exmId (recordId hoặc exM_ID)
            for (const p of proxyItems) {
                const input1 = new ConfirmUploadInput();
                input1.refId = targetRefId;
                input1.refType = this.refType;
                input1.exmId = this.exmId || undefined;
                input1.note = (p.note || defaultNote || '').trim();
                const dto = new PendingFileInput();
                dto.fileToken = p.fileToken;
                dto.originalFileName = p.fileName;
                dto.contentType = p.file.type || 'application/octet-stream';
                input1.files = [dto];
                await firstValueFrom(this._attachmentService.confirmUpload(input1));
            }

            for (const d of directItems) {
                const input2 = new ConfirmDirectUploadInput();
                input2.refId = targetRefId;
                input2.refType = this.refType;
                input2.exmId = this.exmId || undefined;
                input2.note = (d.note || defaultNote || '').trim();
                const dto = new DirectUploadedFileItem();
                dto.originalFileName = d.fileName;
                dto.secureFileName = d.secureFileName;
                dto.objectPath = d.objectPath;
                dto.contentType = d.file.type || 'application/octet-stream';
                input2.files = [dto];
                await firstValueFrom(this._attachmentService.confirmDirectUpload(input2));
            }

            this.pendingQueue = this.pendingQueue.filter((x) => x.status !== 'ready');

            if (!this.exmId && existingPathsBefore) {
                const updatedCustomerFiles = await firstValueFrom(
                    this._attachmentService.getFiles(targetRefId, this.refType)
                );
                (updatedCustomerFiles || [])
                    .filter((f) => f.pathNew && !existingPathsBefore.has(f.pathNew))
                    .forEach((f) => this._sessionUploadedPaths.add(f.pathNew));
            }

            this.notify.success('Đã tải lên và lưu tệp thành công!');
            this.loadFiles();
        } finally {
            this.isConfirming = false;
        }
    }

    public async bindSessionFilesToExm(newExmId: string): Promise<void> {
        if (!newExmId) return;
        this.exmId = newExmId;

        const sessionAttachIds = (this.savedFiles || [])
            .filter((f) => f.pathNew && this._sessionUploadedPaths.has(f.pathNew))
            .map((f) => f.attachId);

        if (sessionAttachIds.length === 0) {
            this.loadFiles();
            return;
        }

        await this.linkAttachIdsToExm(newExmId, sessionAttachIds);
        this._sessionUploadedPaths.clear();
        this.loadFiles();
    }

    private async linkAttachIdsToExm(targetExmId: string, attachIds: string[]): Promise<void> {
        if (!targetExmId || !attachIds || attachIds.length === 0) return;
        const linkInput = new LinkAttachmentsInput();
        linkInput.exmId = targetExmId;
        linkInput.refType = this.refType;
        linkInput.attachIds = attachIds;
        await firstValueFrom(this._attachmentService.linkAttachmentsToExamination(linkInput));
    }

    removePendingItem(id: string): void {
        this.pendingQueue = this.pendingQueue.filter((x) => x.id !== id);
    }

    // =================================================================
    // XÓA TỆP: MỞ MODAL CHỌN "XÓA KHỎI PHIẾU" HOẶC "XÓA LUÔN FILE"
    // =================================================================
    deleteSavedFile(file: AttachmentDto, event?: Event): void {
        event?.stopPropagation();
        if (!this.canDeleteFile(file)) {
            this.notify.warn('Bạn không có quyền xóa tệp lịch sử từ đợt khám khác.');
            return;
        }
        this.deleteConfirmFile = file;
    }

    closeDeleteConfirm(): void {
        if (this.isDeletingFile) return;
        this.deleteConfirmFile = null;
    }

    // Tùy chọn 1: Chỉ xóa khỏi phiếu khám / bệnh án này (giữ lại ở cuS_ID)
    confirmUnlinkFromCurrentExm(): void {
        const file = this.deleteConfirmFile;
        if (!file || !this.exmId || this.isDeletingFile) return;

        this.isDeletingFile = true;
        const input = new UnlinkAttachmentInput();
        input.refId = this.exmId;
        input.fileNameNew = file.fileNameNew || file.pathNew;

        this._attachmentService
            .unlinkFileFromRef(input)
            .pipe(finalize(() => (this.isDeletingFile = false)))
            .subscribe({
                next: () => {
                    if (file.pathNew) {
                        this._currentExmPaths.delete(file.pathNew);
                    }
                    this.deleteConfirmFile = null;
                    this.notify.success('Đã gỡ tệp khỏi phiếu / bệnh án hiện tại (vẫn lưu trong lịch sử bệnh nhân).');
                },
                error: () => {
                    this.notify.error('Không thể gỡ tệp khỏi phiếu / bệnh án.');
                },
            });
    }

    // Tùy chọn 2: Xóa vĩnh viễn tệp (xóa cả cuS_ID, mọi phiếu liên quan & MinIO)
    confirmDeletePermanently(): void {
        const file = this.deleteConfirmFile;
        if (!file || this.isDeletingFile) return;

        this.isDeletingFile = true;
        this._attachmentService
            .deleteFile(file.attachId)
            .pipe(finalize(() => (this.isDeletingFile = false)))
            .subscribe({
                next: () => {
                    if (file.previewUrl && file.previewUrl.startsWith('blob:')) {
                        URL.revokeObjectURL(file.previewUrl);
                    }
                    if (file.pathNew) {
                        this._sessionUploadedPaths.delete(file.pathNew);
                        this._currentExmPaths.delete(file.pathNew);
                        this._sourceExmPaths.delete(file.pathNew);
                    }
                    this.savedFiles = this.savedFiles.filter(
                        (f) => f.attachId !== file.attachId && (!file.pathNew || f.pathNew !== file.pathNew)
                    );
                    if (this.previewFile?.attachId === file.attachId) {
                        this.closePreview();
                    }
                    this.deleteConfirmFile = null;
                    this.notify.success('Đã xóa vĩnh viễn tệp đính kèm khỏi hệ thống.');
                },
                error: () => {
                    this.notify.error('Không thể xóa vĩnh viễn tệp đính kèm.');
                },
            });
    }

    isImage(file: AttachmentDto | null | undefined): boolean {
        if (!file) return false;
        const name = (file.fileNameNew || file.fileNameOld || '').toLowerCase();
        return /\.(jpg|jpeg|png|gif|webp|bmp)$/i.test(name);
    }

    isPdf(file: AttachmentDto | null | undefined): boolean {
        if (!file) return false;
        const name = (file.fileNameNew || file.fileNameOld || '').toLowerCase();
        return name.endsWith('.pdf');
    }

    openPreview(file: AttachmentDto, event?: Event): void {
        event?.stopPropagation();
        if (this.editingNoteAttachId === file.attachId) return;
        if (!this.isImage(file) && !this.isPdf(file)) {
            this.downloadFile(file);
            return;
        }
        this.previewFile = file;
        this.previewProxyUrl = `${AppConsts.remoteServiceBaseUrl}/api/services/app/Attachment/PreviewFile?attachId=${encodeURIComponent(file.attachId)}`;
        this.previewModalVisible = true;
    }

    closePreview(): void {
        this.previewModalVisible = false;
        this.previewFile = null;
        this.previewProxyUrl = null;
    }

    downloadFile(file: AttachmentDto, event?: Event): void {
        event?.stopPropagation();
        const url = `${AppConsts.remoteServiceBaseUrl}/api/services/app/Attachment/DownloadFile?attachId=${encodeURIComponent(file.attachId)}`;
        this._http.get(url, { responseType: 'blob' }).subscribe({
            next: (blob: Blob) => {
                const blobUrl = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = blobUrl;
                link.download = file.fileNameOld || 'download';
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                URL.revokeObjectURL(blobUrl);
            },
            error: () => {
                this.notify.error('Không thể tải tệp về máy.');
            },
        });
    }

    formatBytes(bytes: number): string {
        if (!bytes) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    formatCreateDate(dateStr?: string | null): string {
        const d = this.parseDateSafe(dateStr);
        if (!d) return '';
        const day = String(d.getDate()).padStart(2, '0');
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const year = d.getFullYear();
        return `${day}/${month}/${year}`;
    }

    getTimeAgo(dateStr?: string | null): string {
        const d = this.parseDateSafe(dateStr);
        if (!d) return '';
        const diffSeconds = Math.floor((Date.now() - d.getTime()) / 1000);
        if (diffSeconds < 60) return 'Vừa xong';
        const diffMinutes = Math.floor(diffSeconds / 60);
        if (diffMinutes < 60) return `${diffMinutes} phút trước`;
        const diffHours = Math.floor(diffMinutes / 60);
        if (diffHours < 24) return `${diffHours} giờ trước`;
        const diffDays = Math.floor(diffHours / 24);
        if (diffDays === 1) return 'Hôm qua';
        if (diffDays < 30) return `${diffDays} ngày trước`;
        const diffMonths = Math.floor(diffDays / 30);
        if (diffMonths < 12) return `${diffMonths} tháng trước`;
        return `${Math.floor(diffMonths / 12)} năm trước`;
    }

    canDeleteFile(file: AttachmentDto): boolean {
        if (!this.canDelete) return false;
        if (this.enableRecordLink) return true;
        if (this.exmId) {
            return this.isBelongToCurrentExm(file);
        }
        return true;
    }

    private decodeHtmlEntities(str: string): string {
        const txt = document.createElement('textarea');
        txt.innerHTML = str;
        return txt.value;
    }

    private parseDateSafe(dateStr?: string | null): Date | null {
        if (!dateStr) return null;
        const parsed = new Date(dateStr);
        return isNaN(parsed.getTime()) ? null : parsed;
    }
}