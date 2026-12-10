import { CommonModule } from '@angular/common';
import { Component, ElementRef, EventEmitter, Injector, OnDestroy, Output, ViewChild, HostListener } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { AppBsModalModule } from '@shared/common/appBsModal/app-bs-modal.module';
import { UtilsModule } from '@shared/utils/utils.module';
import { SharedDropdownComponent } from '@app/components/shared-dropdown/shared-dropdown.component';
import { DatePickerComponent } from '@app/components/date-picker/date-picker.component';
import { HeaderComponent } from '@shared/components/header/header.component';
import jsQR from 'jsqr';
import {
    BarcodeFormat,
    BinaryBitmap,
    DecodeHintType,
    GlobalHistogramBinarizer,
    HTMLCanvasElementLuminanceSource,
    HybridBinarizer,
    QRCodeReader,
} from '@zxing/library';
import { AppComponentBase } from '@shared/common/app-component-base';
import {
    SubscribableEditionComboboxItemDto,
    CM_CUSTOMER_ENTITY,
    CM_RELATIONSHIP_ENTITY,
    CommonLookupServiceProxy,
    CustomerServiceProxy,
    RelationshipServiceProxy,
} from '@shared/service-proxies/service-proxies';
import { ModalDirective } from 'ngx-bootstrap/modal';
import { finalize } from 'rxjs/operators';

export interface CM_CUSTOMER_SUGGEST_ENTITY extends CM_CUSTOMER_ENTITY {
    selectedRelType?: string;
    isDropdownOpen: boolean;
    isFamilyMember?: number;
}

@Component({
    selector: 'createCustomerModal',
    standalone: true,
    imports: [
        CommonModule,
        FormsModule,
        AppBsModalModule,
        UtilsModule,
        SharedDropdownComponent,
        DatePickerComponent,
        HeaderComponent,
    ],
    templateUrl: './create-customer-modal.component.html',
    styleUrls: ['./create-customer-modal.component.css'],
    providers: [CustomerServiceProxy, RelationshipServiceProxy, CommonLookupServiceProxy],
})
export class CreateCustomerModalComponent extends AppComponentBase implements OnDestroy {
    @ViewChild('createModal', { static: true }) modal!: ModalDirective;
    @ViewChild('tenantCreateForm', { static: false }) tenantCreateForm!: NgForm;
    @ViewChild('qrVideo', { static: false }) qrVideoRef?: ElementRef<HTMLVideoElement>;
    @ViewChild('qrCanvas', { static: false }) qrCanvasRef?: ElementRef<HTMLCanvasElement>;

    @Output() modalSave: EventEmitter<any> = new EventEmitter<any>();

    active = false;
    saving = false;
    setRandomPassword = true;
    useHostDb = true;
    editions: SubscribableEditionComboboxItemDto[] = [];
    customer: CM_CUSTOMER_ENTITY = new CM_CUSTOMER_ENTITY();
    isUnlimited = false;
    isSubscriptionFieldsVisible = false;
    isSelectedEditionFree = false;
    tenantAdminPasswordRepeat = '';
    enableScanner = true;
    selectedCity = '';
    provinces: any[] = [];
    selectedWard = '';
    wards: any[] = [];
    selectedNationality = '';
    nationalities: any[] = [];
    isAutoGenerate = true;
    isLoad = false;

    // Quản lý mối quan hệ & tìm kiếm người thân
    relatedCustomers: CM_CUSTOMER_SUGGEST_ENTITY[] = [];
    isRelationLoading = false;
    isRelationSaving = false;
    isManualSearchOpen = false;
    isManualSearching = false;
    manualSearchKeyword = '';

    private readonly FAMILY_ROLES = [
        'Cha', 'Mẹ', 'Ba', 'Vợ/Chồng', 'Con', 'Con trai', 'Con gái',
        'Anh ruột', 'Chị ruột', 'Em trai', 'Em gái', 'Anh/Chị/Em',
        'Ông', 'Bà', 'Cháu', 'Chủ hộ', 'Thành viên gia đình', 'Gia đình'
    ];

    // QR CCCD Scanner state
    isScannerOpen = false;
    isScannerStarting = false;
    scannerError = '';
    scannerStatusText = 'Đưa mã QR trên góc phải CCCD vào khung hình';
    availableCameras: MediaDeviceInfo[] = [];
    activeCameraId = '';
    torchSupported = false;
    torchEnabled = false;
    digitalZoom = 1;
    screenFillLight = false;

    private qrMediaStream: MediaStream | null = null;
    private qrScanFrameId: number | null = null;
    private qrScanPassCount = 0;
    private qrLastJsDecodeTime = 0;
    private qrDetectInFlight = false;
    private qrHandlingSuccess = false;
    private barcodeDetectorInstance: any = null;
    private zxingReader: QRCodeReader | null = null;
    private zxingHints: Map<DecodeHintType, any> | null = null;

    constructor(
        injector: Injector,
        private _commonLookupService: CommonLookupServiceProxy,
        private _customerService: CustomerServiceProxy,
        private _relationshipService: RelationshipServiceProxy
    ) {
        super(injector);
    }

    @HostListener('document:click', ['$event'])
    onDocumentClick(event: MouseEvent): void {
        if (!this.relatedCustomers || this.relatedCustomers.length === 0) return;

        const target = event.target as HTMLElement;
        const isClickInsideDropdown = target.closest('.luxury-dropdown-wrapper');

        if (!isClickInsideDropdown) {
            this.relatedCustomers.forEach(x => x.isDropdownOpen = false);
        }
    }

    show(id?: string): void {
        this.isLoad = true;
        this.relatedCustomers = [];
        this.isManualSearchOpen = false;
        this.manualSearchKeyword = '';
        (this.customer as any).relationList = [];
        (this.customer as any).familY_ID = null;

        if (id) {
            this._customerService.cM_CUSTOMER_GetById(id).subscribe({
                next: (result) => {
                    this.customer = result;
                    this.selectedCity = this.customer.cuS_CITY || '';
                    this.selectedWard = this.customer.cuS_WARD || '';
                    this.selectedNationality = this.customer.cuS_NATIONALITY || '';
                    if (result['cuS_DOB']) {
                        (this.customer as any).cuS_DOB = new Date(result['cuS_DOB']);
                    }
                    this.checkDuplicatePhone(this.customer.cuS_PHONE, this.customer.cuS_ID);
                    this.refreshRelationList();
                    this.loadDropdowns();
                },
                error: () => {
                    this.isLoad = false;
                },
            });
        } else {
            this.init();
            this.loadDropdowns();
        }
        this.active = true;
        this.modal.show();
    }

    onShown(): void {
    }

    init(): void {
        this.customer = new CM_CUSTOMER_ENTITY();
        this.customer.cuS_DOB = null;
        this.customer.cuS_PHONE_OWNER = 'Chính chủ';
        this.selectedCity = this.customer.cuS_CITY = '28';
        this.selectedWard = this.customer.cuS_WARD = '71317009';
        this.selectedNationality = this.customer.cuS_NATIONALITY = 'VN';
        this.customer.cuS_ETHNICITY = 'Kinh';
        this.customer.creatE_DT = new Date() as any;
        this.customer.isHuyetAp = false;
        this.customer.isDongKinh = false;
        this.customer.isMauKhongDong = false;
        this.customer.isBenhTim = false;
        this.customer.isTieuDuongType1 = false;
        this.customer.isTieuDuongType2 = false;
        this.customer.isDiUng = false;
        this.customer.isSocPhanVe = false;
        this.customer.isStentVanh = false;
        this.customer.isDotQuy = false;
        this.customer.isLoangXuong = false;
    }

    onCityChange(cityCode: any) {
        if (cityCode) {
            this.wards = [];
            this.selectedWard = '';
            this._commonLookupService.cM_ALLCODE_DROPDOWNLIST('WARD', cityCode).subscribe((res) => {
                this.wards = res;
            });
        } else if (!this.isLoad) {
            this.wards = [];
            this.selectedWard = '';
        }
    }

    save(): void {
        this.tenantCreateForm.form.markAllAsTouched();
        this.saving = true;

        if (this.tenantCreateForm.form.invalid) {
            this.saving = false;
            return;
        }

        this.customer.cuS_CITY = this.selectedCity;
        this.customer.cuS_WARD = this.selectedWard;
        this.customer.cuS_NATIONALITY = this.selectedNationality;
        this.customer.makeR_ID = this.appSession.user.userName?.toString();
        this.customer.cuS_MEDICAL_HISTORY = this.concatMedicalHistory();

        if (this.customer.cuS_ID) {
            this._customerService
                .cM_CUSTOMER_Upd(this.customer)
                .pipe(finalize(() => (this.saving = false)))
                .subscribe((response) => {
                    if (response.result == '0') {
                        this.notify.info(this.l('Cập Nhật Thành Công'));
                        this.close();
                        this.modalSave.emit(null);
                    } else {
                        this.notify.error(this.l('Cập Nhật Thất Bại! ') + ': ' + response.errorDesc);
                    }
                });
        } else {
            this.customer.updatE_ID = this.appSession.user.userName?.toString();
            this._customerService
                .cM_CUSTOMER_Ins(this.customer)
                .subscribe({
                    next: (response) => {
                        if (response.result == '0') {
                            const newCusId = (response as any).id || (response as any).cuS_ID || this.customer.cuS_ID;
                            const createdPayload = {
                                id: newCusId,
                                phone: this.customer.cuS_PHONE,
                                name: this.customer.cuS_NAME,
                            };

                            const pendingRelations: any[] = (this.customer as any).relationList || [];
                            if (newCusId && pendingRelations.length > 0) {
                                this.persistPendingRelations(newCusId, pendingRelations, () => {
                                    this.saving = false;
                                    this.notify.info(this.l('Thêm Mới Khách Hàng & Liên Kết Thành Công'));
                                    this.close();
                                    this.modalSave.emit(createdPayload);
                                });
                            } else {
                                this.saving = false;
                                this.notify.info(this.l('Thêm Mới Thành Công'));
                                this.close();
                                this.modalSave.emit(createdPayload);
                            }
                        } else {
                            this.saving = false;
                            this.notify.error(this.l('Thêm Thất Bại! ') + ': ' + response.errorDesc);
                        }
                    },
                    error: () => {
                        this.saving = false;
                    }
                });
        }
    }

    private persistPendingRelations(newCusId: string, pendingList: any[], onComplete: () => void): void {
        let index = 0;
        const userId = this.appSession.user.userName?.toString();

        const next = () => {
            if (index >= pendingList.length) {
                onComplete();
                return;
            }
            const item = pendingList[index++];
            const targetId = item.relateD_CUS_ID || item.cuS_ID;
            const role = item.reL_TYPE;
            const isFamily = this.FAMILY_ROLES.includes(role);

            if (isFamily) {
                const payload = new CM_RELATIONSHIP_ENTITY();
                payload.cuS_ID = newCusId;
                payload.relateD_CUS_ID = targetId;
                payload.familY_ID = item.familY_ID || newCusId;
                payload.reL_TYPE = role;
                payload.makeR_ID = userId;
                this._relationshipService.cM_RELATIONSHIP_UpdateFamilyRole(payload).subscribe({
                    next: () => next(),
                    error: () => next(),
                });
            } else {
                const payload = new CM_RELATIONSHIP_ENTITY();
                payload.cuS_ID = this.customer.cuS_ID;
                payload.cuS_ID = newCusId;
                payload.relateD_CUS_ID = targetId;
                payload.reL_TYPE = role;
                payload.action = 'CONNECT';
                payload.makeR_ID = userId;
                this._relationshipService.cM_RELATIONSHIP_SaveSingle(payload).subscribe({
                    next: () => next(),
                    error: () => next(),
                });
            }
        };

        next();
    }

    concatMedicalHistory(): string {
        const medicalMap = {
            isHuyetAp: 'Huyết áp',
            isDongKinh: 'Động kinh',
            isMauKhongDong: 'Máu không đông',
            isBenhTim: 'Bệnh tim',
            isTieuDuongType1: 'Đái tháo đường type 1',
            isTieuDuongType2: 'Đái tháo đường type 2',
            isDiUng: 'Dị ứng',
            isSocPhanVe: 'Sốc phản vệ',
            isStentVanh: 'Đặt stent ĐM vành',
            isDotQuy: 'Đột quỵ',
            isLoangXuong: 'Loãng xương',
            cuS_MEDICAL_HISTORY_NOTES: this.customer.cuS_MEDICAL_HISTORY_NOTES
        };

        const selectedFromCheckboxes = Object.keys(medicalMap)
            .filter(key => this.customer[key] === true)
            .map(key => medicalMap[key]);

        if (this.customer.cuS_MEDICAL_HISTORY_NOTES && this.customer.cuS_MEDICAL_HISTORY_NOTES.trim() !== '') {
            selectedFromCheckboxes.push(this.customer.cuS_MEDICAL_HISTORY_NOTES.trim());
        }

        return selectedFromCheckboxes.join(', ');
    }

    close(): void {
        this.stopQrScanner();
        this.active = false;
        this.tenantAdminPasswordRepeat = '';
        this.modal.hide();
    }

    ngOnDestroy(): void {
        this.stopQrScanner();
    }

    toggleQrScanner(): void {
        if (this.isScannerOpen) {
            this.stopQrScanner();
        } else {
            this.startQrScanner();
        }
    }

    async startQrScanner(deviceId?: string): Promise<void> {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            this.isScannerOpen = true;
            this.isScannerStarting = false;
            this.scannerError = 'Trình duyệt không hỗ trợ mở camera trực tiếp (cần HTTPS hoặc localhost). Bạn vẫn có thể dùng nút "Tải ảnh QR" bên dưới.';
            return;
        }

        this.stopMediaStreamOnly();
        this.isScannerOpen = true;
        this.isScannerStarting = true;
        this.scannerError = '';
        this.scannerStatusText = 'Đang khởi động camera...';
        this.qrHandlingSuccess = false;
        this.qrScanPassCount = 0;
        this.torchEnabled = false;
        this.torchSupported = false;

        await new Promise((resolve) => setTimeout(resolve, 60));

        const primaryConstraints: MediaStreamConstraints = {
            video: deviceId
                ? { deviceId: { exact: deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } }
                : { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
            audio: false,
        };

        const fallbackConstraints: MediaStreamConstraints = {
            video: deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'environment' },
            audio: false,
        };

        try {
            try {
                this.qrMediaStream = await navigator.mediaDevices.getUserMedia(primaryConstraints);
            } catch {
                this.qrMediaStream = await navigator.mediaDevices.getUserMedia(fallbackConstraints);
            }

            const videoEl = this.qrVideoRef?.nativeElement;
            if (!videoEl || !this.isScannerOpen) {
                this.stopMediaStreamOnly();
                return;
            }

            videoEl.srcObject = this.qrMediaStream;
            await videoEl.play();

            const track = this.qrMediaStream.getVideoTracks()[0];
            if (track) {
                const settings = track.getSettings?.();
                if (settings?.deviceId) {
                    this.activeCameraId = settings.deviceId;
                }
                const capabilities = (track.getCapabilities?.() as any) || {};
                this.torchSupported = Boolean(capabilities.torch);

                const advConstraints: any[] = [];
                if (Array.isArray(capabilities.focusMode) && capabilities.focusMode.includes('continuous')) {
                    advConstraints.push({ focusMode: 'continuous' });
                }
                if (capabilities.exposureCompensation && typeof capabilities.exposureCompensation.max === 'number') {
                    const targetEv = Math.min(capabilities.exposureCompensation.max, 0.8);
                    if (targetEv > 0) {
                        advConstraints.push({ exposureCompensation: targetEv });
                    }
                }
                if (advConstraints.length > 0) {
                    track.applyConstraints({ advanced: advConstraints }).catch(() => { });
                }
            }

            await this.refreshAvailableCameras();
            this.initBarcodeDetector();

            this.isScannerStarting = false;
            this.scannerStatusText = 'Giữ CCCD cách camera 15–30cm cho rõ nét, đưa mã QR vào khung';
            this.scheduleNextScanFrame();
        } catch (err: any) {
            this.isScannerStarting = false;
            this.stopMediaStreamOnly();
            const errName = err?.name || '';
            if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
                this.scannerError = 'Bạn chưa cấp quyền truy cập camera. Vui lòng cho phép camera hoặc dùng nút "Tải ảnh QR".';
            } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
                this.scannerError = 'Không tìm thấy camera/webcam trên thiết bị. Bạn có thể dùng nút "Tải ảnh QR".';
            } else {
                this.scannerError = 'Không thể mở camera (' + (err?.message || 'Lỗi thiết bị') + '). Hãy thử lại hoặc tải ảnh QR.';
            }
        }
    }

    stopQrScanner(): void {
        this.isScannerOpen = false;
        this.isScannerStarting = false;
        this.scannerError = '';
        this.torchEnabled = false;
        this.torchSupported = false;
        this.digitalZoom = 1;
        this.screenFillLight = false;
        this.stopMediaStreamOnly();
    }

    toggleScreenFillLight(): void {
        this.screenFillLight = !this.screenFillLight;
    }

    cycleDigitalZoom(): void {
        this.digitalZoom = this.digitalZoom === 1 ? 1.5 : this.digitalZoom === 1.5 ? 2 : 1;
    }

    switchCamera(): void {
        if (this.availableCameras.length < 2) {
            return;
        }
        const currentIndex = this.availableCameras.findIndex((c) => c.deviceId === this.activeCameraId);
        const nextIndex = (currentIndex + 1) % this.availableCameras.length;
        const nextCam = this.availableCameras[nextIndex];
        if (nextCam?.deviceId) {
            this.startQrScanner(nextCam.deviceId);
        }
    }

    async toggleTorch(): Promise<void> {
        const track = this.qrMediaStream?.getVideoTracks()?.[0];
        if (!track || !this.torchSupported) {
            return;
        }
        const nextState = !this.torchEnabled;
        try {
            await track.applyConstraints({ advanced: [{ torch: nextState } as any] });
            this.torchEnabled = nextState;
        } catch {
            this.notify.warn(this.l('Thiết bị không hỗ trợ bật đèn flash khi đang quét.'));
        }
    }

    async onQrImageSelected(event: Event): Promise<void> {
        const input = event.target as HTMLInputElement;
        const file = input?.files?.[0];
        if (!file) {
            return;
        }

        try {
            this.scannerError = '';
            this.scannerStatusText = 'Đang giải mã QR từ ảnh...';
            const rawText = await this.decodeQrFromImageFile(file);
            if (rawText) {
                this.handleScannedQrRaw(rawText, true);
            } else {
                this.scannerStatusText = 'Không tìm thấy mã QR rõ nét trong ảnh. Hãy thử ảnh khác nét hơn.';
                this.notify.warn(this.l('Không đọc được mã QR từ ảnh đã chọn.'));
            }
        } finally {
            input.value = '';
        }
    }

    private stopMediaStreamOnly(): void {
        if (this.qrScanFrameId !== null) {
            cancelAnimationFrame(this.qrScanFrameId);
            this.qrScanFrameId = null;
        }
        if (this.qrMediaStream) {
            this.qrMediaStream.getTracks().forEach((track) => track.stop());
            this.qrMediaStream = null;
        }
        if (this.qrVideoRef?.nativeElement) {
            this.qrVideoRef.nativeElement.srcObject = null;
        }
        this.qrDetectInFlight = false;
    }

    private async refreshAvailableCameras(): Promise<void> {
        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            this.availableCameras = devices.filter((d) => d.kind === 'videoinput');
        } catch {
            this.availableCameras = [];
        }
    }

    private initBarcodeDetector(): void {
        if (this.barcodeDetectorInstance) {
            return;
        }
        const DetectorCtor = (window as any).BarcodeDetector;
        if (typeof DetectorCtor === 'function') {
            try {
                this.barcodeDetectorInstance = new DetectorCtor({ formats: ['qr_code'] });
            } catch {
                this.barcodeDetectorInstance = null;
            }
        }
    }

    private scheduleNextScanFrame(): void {
        if (!this.isScannerOpen || this.qrHandlingSuccess) {
            return;
        }
        this.qrScanFrameId = requestAnimationFrame(() => this.scanVideoFrame());
    }

    private scanVideoFrame(): void {
        if (!this.isScannerOpen || this.qrHandlingSuccess) {
            return;
        }

        const video = this.qrVideoRef?.nativeElement;
        if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
            this.scheduleNextScanFrame();
            return;
        }

        if (this.barcodeDetectorInstance && !this.qrDetectInFlight) {
            this.qrDetectInFlight = true;
            this.barcodeDetectorInstance
                .detect(video)
                .then((barcodes: any[]) => {
                    this.qrDetectInFlight = false;
                    if (!this.isScannerOpen || this.qrHandlingSuccess) {
                        return;
                    }
                    const rawValue = barcodes?.[0]?.rawValue;
                    if (rawValue) {
                        this.handleScannedQrRaw(rawValue);
                    }
                })
                .catch(() => {
                    this.qrDetectInFlight = false;
                });
        }

        const now = performance.now();
        if (now - this.qrLastJsDecodeTime >= 65) {
            this.qrLastJsDecodeTime = now;
            const passMode = this.qrScanPassCount % 4;
            this.qrScanPassCount++;
            const decoded = this.decodeVideoWithMultiPass(video, passMode);
            if (decoded) {
                this.handleScannedQrRaw(decoded);
                return;
            }
        }

        this.scheduleNextScanFrame();
    }

    private decodeVideoWithMultiPass(video: HTMLVideoElement, passMode: number): string | null {
        const canvas = this.qrCanvasRef?.nativeElement;
        if (!canvas) {
            return null;
        }
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
            return null;
        }

        const vw = video.videoWidth;
        const vh = video.videoHeight;
        const minSide = Math.min(vw, vh);

        if (passMode === 3) {
            const scale = Math.min(1, 1080 / Math.max(vw, vh));
            const tw = Math.floor(vw * scale);
            const th = Math.floor(vh * scale);
            canvas.width = tw;
            canvas.height = th;
            ctx.drawImage(video, 0, 0, tw, th);
            const imageData = ctx.getImageData(0, 0, tw, th);
            const result = jsQR(imageData.data, tw, th, { inversionAttempts: 'attemptBoth' });
            return result?.data || null;
        }

        const baseRatio = passMode === 2 ? 0.38 : 0.62 / this.digitalZoom;
        const cropSize = Math.max(120, Math.floor(minSide * Math.min(0.9, baseRatio)));
        const sx = Math.floor((vw - cropSize) / 2);
        const sy = Math.floor((vh - cropSize) / 2);
        const innerSize = passMode === 2 ? 500 : Math.min(Math.max(cropSize, 400), 640);
        const pad = 24;
        const targetSize = innerSize + pad * 2;

        canvas.width = targetSize;
        canvas.height = targetSize;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetSize, targetSize);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(video, sx, sy, cropSize, cropSize, pad, pad, innerSize, innerSize);

        const imageData = ctx.getImageData(0, 0, targetSize, targetSize);

        if (passMode === 1) {
            this.enhanceContrastAndSharpen(imageData);
            ctx.putImageData(imageData, 0, 0);
        } else if (passMode === 2) {
            this.applyAdaptiveBinaryThreshold(imageData);
            ctx.putImageData(imageData, 0, 0);
        }

        if (passMode === 1 || passMode === 2) {
            if (this.barcodeDetectorInstance && !this.qrDetectInFlight) {
                this.qrDetectInFlight = true;
                this.barcodeDetectorInstance
                    .detect(canvas)
                    .then((barcodes: any[]) => {
                        this.qrDetectInFlight = false;
                        if (!this.isScannerOpen || this.qrHandlingSuccess) {
                            return;
                        }
                        const rawValue = barcodes?.[0]?.rawValue;
                        if (rawValue) {
                            this.handleScannedQrRaw(rawValue);
                        }
                    })
                    .catch(() => {
                        this.qrDetectInFlight = false;
                    });
            }
        }

        return this.decodeCanvasWithAllJsEngines(canvas, imageData, passMode >= 1);
    }

    private decodeCanvasWithAllJsEngines(
        canvas: HTMLCanvasElement,
        imageData: ImageData,
        tryHarder: boolean
    ): string | null {
        const zxingText = this.decodeCanvasWithZxing(canvas, tryHarder);
        if (zxingText) {
            return zxingText;
        }

        const jsQrResult = jsQR(imageData.data, canvas.width, canvas.height, {
            inversionAttempts: tryHarder ? 'attemptBoth' : 'dontInvert',
        });
        return jsQrResult?.data || null;
    }

    private decodeCanvasWithZxing(canvas: HTMLCanvasElement, tryHarder: boolean): string | null {
        if (!this.zxingReader) {
            this.zxingReader = new QRCodeReader();
            this.zxingHints = new Map<DecodeHintType, any>([
                [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.QR_CODE]],
                [DecodeHintType.TRY_HARDER, true],
                [DecodeHintType.CHARACTER_SET, 'UTF-8'],
            ]);
        }

        try {
            const source = new HTMLCanvasElementLuminanceSource(canvas);
            const hybridBitmap = new BinaryBitmap(new HybridBinarizer(source));
            const result = this.zxingReader.decode(hybridBitmap, this.zxingHints!);
            if (result?.getText()) {
                return result.getText();
            }
        } catch {
        }

        if (tryHarder) {
            try {
                const source = new HTMLCanvasElementLuminanceSource(canvas);
                const globalBitmap = new BinaryBitmap(new GlobalHistogramBinarizer(source));
                const result = this.zxingReader.decode(globalBitmap, this.zxingHints!);
                if (result?.getText()) {
                    return result.getText();
                }
            } catch {
            }
        }

        return null;
    }

    private enhanceContrastAndSharpen(imageData: ImageData): void {
        const { data, width, height } = imageData;
        const len = width * height;
        const gray = new Uint8ClampedArray(len);
        const hist = new Uint32Array(256);

        for (let i = 0, p = 0; i < len; i++, p += 4) {
            const g = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
            gray[i] = g;
            hist[g]++;
        }

        const lowTarget = Math.floor(len * 0.02);
        const highTarget = Math.floor(len * 0.98);
        let acc = 0;
        let min = 0;
        let max = 255;
        for (let i = 0; i < 256; i++) {
            acc += hist[i];
            if (acc >= lowTarget) {
                min = i;
                break;
            }
        }
        acc = 0;
        for (let i = 255; i >= 0; i--) {
            acc += hist[i];
            if (len - acc <= highTarget) {
                max = i;
                break;
            }
        }

        const range = Math.max(20, max - min);
        const scale = 255 / range;
        for (let i = 0; i < len; i++) {
            const stretched = (gray[i] - min) * scale;
            gray[i] = stretched < 0 ? 0 : stretched > 255 ? 255 : stretched;
        }

        for (let y = 1; y < height - 1; y++) {
            const row = y * width;
            for (let x = 1; x < width - 1; x++) {
                const idx = row + x;
                const sharp =
                    5 * gray[idx] -
                    gray[idx - 1] -
                    gray[idx + 1] -
                    gray[idx - width] -
                    gray[idx + width];
                const v = sharp < 0 ? 0 : sharp > 255 ? 255 : sharp;
                const p = idx << 2;
                data[p] = v;
                data[p + 1] = v;
                data[p + 2] = v;
            }
        }
    }

    private applyAdaptiveBinaryThreshold(imageData: ImageData): void {
        const { data, width, height } = imageData;
        const len = width * height;
        const gray = new Uint8ClampedArray(len);
        const integral = new Int32Array(len);

        for (let y = 0; y < height; y++) {
            let rowSum = 0;
            const rowOffset = y * width;
            for (let x = 0; x < width; x++) {
                const idx = rowOffset + x;
                const p = idx << 2;
                const g = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
                gray[idx] = g;
                rowSum += g;
                integral[idx] = (y > 0 ? integral[idx - width] : 0) + rowSum;
            }
        }

        const radius = Math.max(8, Math.floor(Math.min(width, height) / 24));
        const thresholdFactor = 0.88;

        for (let y = 0; y < height; y++) {
            const y1 = Math.max(0, y - radius);
            const y2 = Math.min(height - 1, y + radius);
            const rowOffset = y * width;

            for (let x = 0; x < width; x++) {
                const x1 = Math.max(0, x - radius);
                const x2 = Math.min(width - 1, x + radius);
                const count = (x2 - x1 + 1) * (y2 - y1 + 1);

                const sum =
                    integral[y2 * width + x2] -
                    (y1 > 0 ? integral[(y1 - 1) * width + x2] : 0) -
                    (x1 > 0 ? integral[y2 * width + (x1 - 1)] : 0) +
                    (y1 > 0 && x1 > 0 ? integral[(y1 - 1) * width + (x1 - 1)] : 0);

                const idx = rowOffset + x;
                const v = gray[idx] * count < sum * thresholdFactor ? 0 : 255;
                const p = idx << 2;
                data[p] = v;
                data[p + 1] = v;
                data[p + 2] = v;
            }
        }
    }

    private async decodeQrFromImageFile(file: File): Promise<string | null> {
        const imageUrl = URL.createObjectURL(file);
        try {
            const img = await new Promise<HTMLImageElement>((resolve, reject) => {
                const el = new Image();
                el.onload = () => resolve(el);
                el.onerror = reject;
                el.src = imageUrl;
            });

            this.initBarcodeDetector();
            const canvas = this.qrCanvasRef?.nativeElement || document.createElement('canvas');
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (!ctx) {
                return null;
            }

            const scales = img.width < 500 && img.height < 500 ? [1, 2] : [1];
            for (const extraScale of scales) {
                const maxDim = 1600;
                const baseScale = Math.min(1, maxDim / Math.max(img.width, img.height)) * extraScale;
                const iw = Math.max(1, Math.floor(img.width * baseScale));
                const ih = Math.max(1, Math.floor(img.height * baseScale));
                const pad = 44;
                canvas.width = iw + pad * 2;
                canvas.height = ih + pad * 2;

                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'high';
                ctx.drawImage(img, pad, pad, iw, ih);

                const paddedRaw = await this.tryAllDecodersOnCanvas(canvas, ctx, false);
                if (paddedRaw) {
                    return paddedRaw;
                }

                const paddedSharp = await this.tryAllDecodersOnCanvas(canvas, ctx, true);
                if (paddedSharp) {
                    return paddedSharp;
                }
            }

            const maxDim = 1600;
            const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
            const tw = Math.max(1, Math.floor(img.width * scale));
            const th = Math.max(1, Math.floor(img.height * scale));
            const qx = Math.floor(tw * 0.45);
            const qw = tw - qx;
            const qh = Math.floor(th * 0.65);
            if (qw > 50 && qh > 50) {
                const pad = 44;
                canvas.width = qw + pad * 2;
                canvas.height = qh + pad * 2;
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(
                    img,
                    Math.floor(img.width * 0.45),
                    0,
                    img.width - Math.floor(img.width * 0.45),
                    Math.floor(img.height * 0.65),
                    pad,
                    pad,
                    qw,
                    qh
                );

                const cornerRaw = await this.tryAllDecodersOnCanvas(canvas, ctx, false);
                if (cornerRaw) {
                    return cornerRaw;
                }
                const cornerSharp = await this.tryAllDecodersOnCanvas(canvas, ctx, true);
                if (cornerSharp) {
                    return cornerSharp;
                }
            }

            return null;
        } finally {
            URL.revokeObjectURL(imageUrl);
        }
    }

    private async tryAllDecodersOnCanvas(
        canvas: HTMLCanvasElement,
        ctx: CanvasRenderingContext2D,
        sharpen: boolean
    ): Promise<string | null> {
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        if (sharpen) {
            this.enhanceContrastAndSharpen(imageData);
            ctx.putImageData(imageData, 0, 0);
        }

        if (this.barcodeDetectorInstance) {
            try {
                const barcodes = await this.barcodeDetectorInstance.detect(canvas);
                if (barcodes?.[0]?.rawValue) {
                    return barcodes[0].rawValue;
                }
            } catch {
            }
        }

        const directMatch = this.decodeCanvasWithAllJsEngines(canvas, imageData, true);
        if (directMatch) {
            return directMatch;
        }

        if (sharpen) {
            const adaptiveData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            this.applyAdaptiveBinaryThreshold(adaptiveData);
            ctx.putImageData(adaptiveData, 0, 0);
            return this.decodeCanvasWithAllJsEngines(canvas, adaptiveData, true);
        }

        return null;
    }

    private handleScannedQrRaw(rawText: string, fromFile = false): void {
        const parsed = this.parseCccdQrContent(rawText);
        if (!parsed) {
            this.scannerStatusText = 'Mã QR không đúng định dạng CCCD. Vui lòng đưa đúng mã QR trên CCCD.';
            if (fromFile) {
                this.notify.warn(this.l('Mã QR trong ảnh không phải định dạng CCCD hợp lệ.'));
            }
            return;
        }

        this.qrHandlingSuccess = true;
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(80);
        }

        if (parsed.cccd) {
            this.customer.cuS_CCCD = parsed.cccd;
        }
        if (parsed.fullName) {
            this.customer.cuS_NAME = this.cleanWhitespace(parsed.fullName);
            this.changeTextCase('Abc');
        }
        if (parsed.dob) {
            (this.customer as any).cuS_DOB = parsed.dob;
        }
        if (parsed.genderCode) {
            this.customer.cuS_GENDER = parsed.genderCode;
        }
        if (parsed.address) {
            this.customer.cuS_ADDRESS = parsed.address;
            this.matchProvinceAndWardFromAddress(parsed.address);
        }

        this.stopQrScanner();
        this.notify.success(
            this.l(`Đã quét CCCD thành công: ${this.customer.cuS_NAME || parsed.cccd}`)
        );
    }

    private parseCccdQrContent(rawText: string): {
        cccd: string;
        oldId: string;
        fullName: string;
        dob: Date | null;
        genderCode: number;
        address: string;
    } | null {
        if (!rawText || !rawText.includes('|')) {
            return null;
        }

        const parts = rawText.trim().split('|').map((p) => p.trim());
        if (parts.length < 6) {
            return null;
        }

        const cccd = parts[0] || '';
        if (!/^\d{9,12}$/.test(cccd)) {
            return null;
        }

        const oldId = parts[1] || '';
        const fullName = parts[2] || '';
        const dobRaw = parts[3] || '';
        const genderRaw = parts[4] || '';
        const address = parts[5] || '';

        let dob: Date | null = null;
        if (/^\d{8}$/.test(dobRaw)) {
            const day = parseInt(dobRaw.substring(0, 2), 10);
            const month = parseInt(dobRaw.substring(2, 4), 10);
            const year = parseInt(dobRaw.substring(4, 8), 10);
            const candidate = new Date(year, month - 1, day);
            if (
                candidate.getFullYear() === year &&
                candidate.getMonth() === month - 1 &&
                candidate.getDate() === day
            ) {
                dob = candidate;
            }
        }

        const normalizedGender = this.normalizeVietnameseText(genderRaw);
        let genderCode = 3;
        if (normalizedGender === 'nam' || normalizedGender === 'male') {
            genderCode = 1;
        } else if (normalizedGender === 'nu' || normalizedGender === 'female') {
            genderCode = 2;
        }

        return { cccd, oldId, fullName, dob, genderCode, address };
    }

    private matchProvinceAndWardFromAddress(address: string): void {
        if (!address || !this.provinces || this.provinces.length === 0) {
            return;
        }

        const segments = address
            .split(',')
            .map((s) => this.normalizeAdminName(s))
            .filter((s) => s.length > 0);

        if (segments.length === 0) {
            return;
        }

        let matchedProvince: any = null;
        let provinceSegIndex = -1;
        for (let i = segments.length - 1; i >= 0; i--) {
            const seg = segments[i];
            matchedProvince = this.findBestLocationMatch(seg, this.provinces);
            if (matchedProvince) {
                provinceSegIndex = i;
                break;
            }
        }

        if (!matchedProvince) {
            return;
        }

        this.selectedCity = matchedProvince.cdval;
        this.wards = [];
        this.selectedWard = '';

        const remainingSegments = segments.slice(0, provinceSegIndex).reverse();
        this._commonLookupService.cM_ALLCODE_DROPDOWNLIST('WARD', this.selectedCity).subscribe((res) => {
            this.wards = res || [];
            for (const seg of remainingSegments) {
                const matchedWard = this.findBestLocationMatch(seg, this.wards);
                if (matchedWard) {
                    this.selectedWard = matchedWard.cdval;
                    break;
                }
            }
        });
    }

    private findBestLocationMatch(normalizedSegment: string, list: any[]): any {
        if (!normalizedSegment || !list || list.length === 0) {
            return null;
        }
        const exact = list.find(
            (item) => this.normalizeAdminName(item?.content) === normalizedSegment
        );
        if (exact) {
            return exact;
        }
        return list.find((item) => {
            const itemName = this.normalizeAdminName(item?.content);
            return itemName.length > 1 && (normalizedSegment.includes(itemName) || itemName.includes(normalizedSegment));
        });
    }

    private normalizeAdminName(value: string): string {
        if (!value) {
            return '';
        }
        return this.normalizeVietnameseText(value)
            .replace(/^(tinh|thanh pho|tp\.?|quan|q\.?|huyen|h\.?|thi xa|tx\.?|phuong|p\.?|xa|thi tran|tt\.?)\s+/g, '')
            .replace(/\s+/g, ' ')
            .trim();
    }

    private normalizeVietnameseText(value: string): string {
        if (!value) {
            return '';
        }
        return value
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/đ/g, 'd')
            .trim();
    }

    changeTextCase(formatType: 'ABC' | 'Abc' | 'abc'): void {
        if (!this.customer || !this.customer.cuS_NAME) return;

        const currentName = this.cleanWhitespace(this.customer.cuS_NAME);
        if (!currentName) return;

        switch (formatType) {
            case 'ABC':
                this.customer.cuS_NAME = currentName.toUpperCase();
                break;

            case 'abc':
                this.customer.cuS_NAME = currentName.toLowerCase();
                break;

            case 'Abc':
                this.customer.cuS_NAME = currentName
                    .toLowerCase()
                    .split(' ')
                    .filter(word => word.length > 0)
                    .map((word: string) => word.charAt(0).toUpperCase() + word.slice(1))
                    .join(' ');
                break;
        }
    }

    cleanWhitespace(value: string | null | undefined): string {
        if (!value) return '';
        return value.trim().replace(/\s+/g, ' ');
    }

    checkDuplicatePhone(phone: string, current_cus_id?: string): void {
        if (!phone) {
            this.relatedCustomers = [];
            return;
        }
        const phoneTrimmed = phone.trim();
        const phonePattern = /^(0[3|5|7|8|9])+([0-9]{8})$/;

        if (!phonePattern.test(phoneTrimmed)) {
            this.relatedCustomers = [];
            return;
        }

        if (!(this.customer as any).relationList) {
            (this.customer as any).relationList = [];
        }

        this._customerService.cM_CUSTOMER_CheckPhone(phoneTrimmed, current_cus_id || this.customer.cuS_ID)
            .subscribe((result: any[]) => {
                if (result && result.length > 0) {
                    this.relatedCustomers = result.map(item => ({
                        ...item,
                        selectedRelType: item.isFamilyMember && item.reL_TYPE ? item.reL_TYPE : '',
                        isDropdownOpen: false
                    }));
                    this.syncSearchStateWithDb();
                } else {
                    this.relatedCustomers = [];
                }
            });
    }

    toggleManualSearch(): void {
        this.isManualSearchOpen = !this.isManualSearchOpen;
        if (!this.isManualSearchOpen) {
            this.manualSearchKeyword = '';
        }
    }

    searchManualCustomer(): void {
        const kw = this.manualSearchKeyword?.trim();
        if (!kw) return;

        this.isManualSearching = true;
        const searchInput: any = {
            filter: kw,
            cuS_NAME: kw,
            cuS_PHONE: kw,
            cuS_CODE: kw,
            skipCount: 0,
            maxResultCount: 15
        };

        (this._customerService as any).cM_CUSTOMER_Search(searchInput)
            .pipe(finalize(() => (this.isManualSearching = false)))
            .subscribe((res: any) => {
                const items = res?.items || res || [];
                const filtered = items.filter((x: any) => x.cuS_ID !== this.customer.cuS_ID);

                if (filtered.length === 0) {
                    this.notify.info(this.l('Không tìm thấy khách hàng phù hợp.'));
                    return;
                }

                const existingIds = new Set(this.relatedCustomers.map(x => x.cuS_ID));
                const newSuggestions = filtered
                    .filter((x: any) => !existingIds.has(x.cuS_ID))
                    .map((item: any) => ({
                        ...item,
                        isFamilyMember: item.familY_ID ? 1 : 0,
                        selectedRelType: '',
                        isDropdownOpen: false
                    }));

                this.relatedCustomers = [...newSuggestions, ...this.relatedCustomers];
                this.syncSearchStateWithDb();
            });
    }

    isCustomerConnected(cusId: any): boolean {
        const list = (this.customer as any).relationList;
        if (!list || !cusId) return false;
        return list.some((x: any) => x.relateD_CUS_ID === cusId || x.cuS_ID === cusId);
    }

    onSelectRole(rel: any, role: string): void {
        rel.selectedRelType = role;
        rel.isDropdownOpen = false;
    }

    connectCustomer(rel: any): void {
        if (!rel.selectedRelType) {
            this.notify.warn(this.l('Vui lòng chọn vai trò mối quan hệ trước khi kết nối.'));
            return;
        }

        // TRƯỜNG HỢP 1: KHÁCH HÀNG MỚI CHƯA LƯU VÀO DB -> Đưa vào hàng chờ trên UI
        if (!this.customer.cuS_ID) {
            if (!(this.customer as any).relationList) {
                (this.customer as any).relationList = [];
            }
            const list: CM_RELATIONSHIP_ENTITY[] = (this.customer as any).relationList;
            const existIdx = list.findIndex((x: any) => x.relateD_CUS_ID === rel.cuS_ID);

            const pendingNode = new CM_RELATIONSHIP_ENTITY();
            pendingNode.relateD_CUS_ID = rel.cuS_ID;
            pendingNode.cuS_ID = rel.cuS_ID;
            pendingNode.cuS_CODE = rel.cuS_CODE;
            pendingNode.cuS_NAME_TEMP = rel.cuS_NAME;
            pendingNode.reL_TYPE = rel.selectedRelType;
            pendingNode.familY_ID = this.FAMILY_ROLES.includes(rel.selectedRelType) ? (rel.familY_ID || null) : null;

            if (existIdx >= 0) {
                list[existIdx] = pendingNode;
            } else {
                list.push(pendingNode);
            }

            if (pendingNode.familY_ID) {
                (this.customer as any).familY_ID = pendingNode.familY_ID;
            }
            this.notify.info(this.l('Đã đưa vào danh sách chờ kết nối. Hệ thống sẽ lưu khi bạn bấm Lưu khách hàng.'));
            return;
        }

        // TRƯỜNG HỢP 2: KHÁCH HÀNG ĐÃ TỒN TẠI -> Gọi API lưu ngay xuống DB
        const isFamilyRole = this.FAMILY_ROLES.includes(rel.selectedRelType);
        this.isRelationSaving = true;

        if (isFamilyRole) {
            const payload = new CM_RELATIONSHIP_ENTITY();
            payload.relateD_CUS_ID = rel.cuS_ID;
            payload.familY_ID = (this.customer as any).familY_ID || this.customer.cuS_ID;
            payload.reL_TYPE = rel.selectedRelType;
            payload.makeR_ID = this.appSession.user.userName?.toString();

            this._relationshipService.cM_RELATIONSHIP_UpdateFamilyRole(payload)
                .pipe(finalize(() => (this.isRelationSaving = false)))
                .subscribe((res: any) => {
                    if (res && res.result === '0') {
                        this.notify.success(this.l('Đã đưa khách hàng vào cụm hộ gia đình.'));
                        this.refreshRelationList();
                    } else {
                        this.notify.error(res?.errorDesc || this.l('Lỗi khi đồng bộ cụm gia đình.'));
                    }
                });
        } else {
            const payload = new CM_RELATIONSHIP_ENTITY();
            payload.cuS_ID = this.customer.cuS_ID;
            payload.relateD_CUS_ID = rel.cuS_ID;
            payload.reL_TYPE = rel.selectedRelType;
            payload.action = 'CONNECT';
            payload.makeR_ID = this.appSession.user.userName?.toString();

            this._relationshipService.cM_RELATIONSHIP_SaveSingle(payload)
                .pipe(finalize(() => (this.isRelationSaving = false)))
                .subscribe((res: any) => {
                    if (res && res.result === '0') {
                        this.notify.success(this.l('Thiết lập mối quan hệ 1-1 thành công.'));
                        this.refreshRelationList();
                    } else {
                        this.notify.error(res?.errorDesc || this.l('Lỗi khi lưu quan hệ xã hội.'));
                    }
                });
        }
    }

    disconnectCustomer(rel: any): void {
        const targetCusId = rel.relateD_CUS_ID || rel.cuS_ID;
        const targetName = rel.cuS_NAME_TEMP || rel.cuS_NAME;
        const currentRole = rel.reL_TYPE || rel.selectedRelType;

        if (!targetCusId) return;

        // Nếu khách hàng chưa lưu DB -> Gỡ thẳng khỏi hàng chờ trên UI
        if (!this.customer.cuS_ID) {
            (this.customer as any).relationList = ((this.customer as any).relationList || [])
                .filter((x: any) => x.relateD_CUS_ID !== targetCusId && x.cuS_ID !== targetCusId);
            this.syncSearchStateWithDb();
            return;
        }

        if (!confirm(`Bạn có chắc chắn muốn hủy mối quan hệ [${currentRole}] với khách hàng ${targetName}?`)) {
            return;
        }

        const isFamilyRole = this.FAMILY_ROLES.includes(currentRole);
        this.isRelationSaving = true;

        if (isFamilyRole) {
            const payload = new CM_RELATIONSHIP_ENTITY();
            payload.cuS_ID = targetCusId;
            payload.makeR_ID = this.appSession.user.userName?.toString();

            this._relationshipService.cM_RELATIONSHIP_RemoveFromFamily(payload)
                .pipe(finalize(() => (this.isRelationSaving = false)))
                .subscribe((res: any) => {
                    if (res && res.result === '0') {
                        this.notify.success(this.l('Đã gỡ thành viên khỏi hộ gia đình.'));
                        this.refreshRelationList();
                    } else {
                        this.notify.error(res?.errorDesc || this.l('Gỡ thành viên thất bại.'));
                    }
                });
        } else {
            const payload = new CM_RELATIONSHIP_ENTITY();
            payload.cuS_ID = this.customer.cuS_ID;
            payload.relateD_CUS_ID = targetCusId;
            payload.reL_TYPE = currentRole;
            payload.action = 'DISCONNECT';
            payload.makeR_ID = this.appSession.user.userName?.toString();

            this._relationshipService.cM_RELATIONSHIP_SaveSingle(payload)
                .pipe(finalize(() => (this.isRelationSaving = false)))
                .subscribe((res: any) => {
                    if (res && res.result === '0') {
                        this.notify.success(this.l('Đã gỡ bỏ mối quan hệ 1-1.'));
                        this.refreshRelationList();
                    } else {
                        this.notify.error(res?.errorDesc || this.l('Gỡ liên kết thất bại.'));
                    }
                });
        }
    }

    refreshRelationList(): void {
        if (!this.customer || !this.customer.cuS_ID) return;

        this.isRelationLoading = true;

        this._relationshipService.cM_RELATIONSHIP_ById(this.customer.cuS_ID)
            .pipe(finalize(() => (this.isRelationLoading = false)))
            .subscribe({
                next: (res: any) => {
                    const list = Array.isArray(res) ? res : (res?.resultList || []);
                    (this.customer as any).relationList = list;

                    const familyNode = list.find(
                        (x: any) => x.familY_ID !== null && x.familY_ID !== ''
                    );
                    (this.customer as any).familY_ID = familyNode ? familyNode.familY_ID : null;

                    this.syncSearchStateWithDb();
                },
                error: (err) => {
                    console.error(err);
                }
            });
    }

    formatPhoneOwnerOnBlur(): void {
        let val = this.customer.cuS_PHONE_OWNER;
        if (!val) {
            this.customer.cuS_PHONE_OWNER = '';
            return;
        }

        val = val.toLowerCase().trim();
        const formatted = val.split(' ')
            .map(word => word.charAt(0).toUpperCase() + word.slice(1))
            .join(' ');

        this.customer.cuS_PHONE_OWNER = formatted;
    }

    toggleDropdown(currentRel: any): void {
        const targetState = !currentRel.isDropdownOpen;
        this.relatedCustomers.forEach(x => x.isDropdownOpen = false);
        currentRel.isDropdownOpen = targetState;
    }

    private syncSearchStateWithDb(): void {
        const list = (this.customer as any).relationList;
        if (this.relatedCustomers && this.relatedCustomers.length > 0 && list) {
            this.relatedCustomers.forEach(searchedCus => {
                const matchInDb = list.find(
                    (dbRel: any) => dbRel.relateD_CUS_ID === searchedCus.cuS_ID || dbRel.cuS_ID === searchedCus.cuS_ID
                );

                if (matchInDb) {
                    searchedCus.selectedRelType = matchInDb.reL_TYPE;
                    searchedCus.isDropdownOpen = false;
                } else if (!searchedCus.isFamilyMember) {
                    searchedCus.selectedRelType = '';
                }
            });
        }
    }

    private loadDropdowns(): void {
        this._commonLookupService.cM_ALLCODE_DROPDOWNLIST('PROVINCE', 'CITY_PROVINCE').subscribe(res => this.provinces = res);
        this._commonLookupService.cM_ALLCODE_DROPDOWNLIST('NAT', 'NATIONALITY').subscribe(res => this.nationalities = res);
        this._commonLookupService
            .cM_ALLCODE_DROPDOWNLIST('WARD', this.customer.cuS_CITY)
            .pipe(finalize(() => (this.isLoad = false)))
            .subscribe(res => {
                this.wards = res;
            });
    }
}