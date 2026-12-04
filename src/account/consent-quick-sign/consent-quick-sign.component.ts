import {
  Component,
  OnInit,
  OnDestroy,
  ViewChild,
  ElementRef,
  AfterViewInit,
  HostListener,
  Injector
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AppComponentBase } from '@shared/common/app-component-base';
import {
  ProcedureConsentData,
  ProcedureRiskItem,
  ConsentSignerType
} from '@app/admin/medical/examination-components/procedure-consent-modal/procedure-consent.types';
import { ProcedureConsentSyncService } from '@app/admin/medical/examination-components/procedure-consent-modal/procedure-consent-sync.service';
import { MedConsentServiceProxy, SubmitQrSignatureInput } from '@shared/service-proxies/service-proxies';
import { firstValueFrom } from 'rxjs';

@Component({
  templateUrl: './consent-quick-sign.component.html',
  styleUrls: ['./consent-quick-sign.component.scss']
})
export class ConsentQuickSignComponent extends AppComponentBase implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('fullCanvas') fullCanvasRef!: ElementRef<HTMLCanvasElement>;

  consentData: ProcedureConsentData | null = null;
  sessionId = '';
  pinCode = '';
  isLoading = true;
  isSubmitting = false;
  errorMessage = '';
  isSignedSuccess = false;

  // Quản lý trạng thái từ chối ký & hủy phiên từ bác sĩ
  isSessionCancelled = false;
  isRefused = false;
  refusalReason = '';
  isRefusalDialogOpen = false;
  isSubmittingRefusal = false;
  private sessionCheckTimer: any = null;
  readonly quickRefusalReasons: string[] = [
    'Cần thêm thời gian suy nghĩ và bàn bạc với gia đình',
    'Chi phí điều trị chưa phù hợp tại thời điểm này',
    'Lo ngại rủi ro/đau đớn sau khi đọc tư vấn',
    'Mong muốn chuyển sang phương án điều trị khác',
    'Tình trạng sức khỏe hôm nay chưa sẵn sàng'
  ];

  // Quản lý xác thực mã PIN bảo mật
  needPinInput = false;
  pinErrorMessage = '';
  isVerifyingPin = false;

  // Quản lý chữ ký & Modal Ký Tên Toàn Màn Hình (Fullscreen Signature Modal)
  hasSignature = false;
  isFullScreenSignOpen = false;
  modalHasSignature = false;
  selectedInkColor = '#0f296b';
  readonly inkColors = [
    { label: 'Xanh mực', value: '#0f296b' },
    { label: 'Đen tuyền', value: '#0f172a' },
    { label: 'Indigo', value: '#3730a3' }
  ];
  canUndoStroke = false;

  private fullCtx: CanvasRenderingContext2D | null = null;
  private isFullDrawing = false;
  private fullLastX = 0;
  private fullLastY = 0;
  private fullMidX = 0;
  private fullMidY = 0;
  private fullLastTime = 0;
  private fullLastWidth = 3.2;
  private strokeUndoStack: ImageData[] = [];

  constructor(
    injector: Injector,
    private route: ActivatedRoute,
    private syncService: ProcedureConsentSyncService,
    private medConsentService: MedConsentServiceProxy
  ) {
    super(injector);
  }

  get currentSignStep(): number {
    if (this.isSignedSuccess) return 3;
    if (this.hasSignature && this.consentData?.isAgreed) return 3;
    if (this.consentData?.isAgreed || this.hasSignature) return 2;
    return 1;
  }

  get selectedRisks(): ProcedureRiskItem[] {
    if (!this.consentData?.risks) return [];
    const checked = this.consentData.risks.filter(r => r.selected);
    return checked.length > 0 ? checked : this.consentData.risks;
  }

  ngOnInit(): void {
    this.route.queryParams.subscribe(async params => {
      const quickSession = (params['s'] || '').trim();
      const quickPin = (params['pin'] || '').trim();
      const dataToken = params['data'] || '';
      this.sessionId = quickSession || params['sess'] || '';
      this.pinCode = quickPin;

      if (!quickSession && !dataToken && !this.sessionId) {
        this.isLoading = false;
        this.errorMessage = 'Liên kết không hợp lệ hoặc đã hết hạn (quá 5 phút). Vui lòng quét lại mã QR tại phòng khám.';
        return;
      }

      // Nếu có mã phiên ngắn ?s=...
      if (quickSession) {
        if (!quickPin) {
          // Chưa có mã PIN trên URL -> Hiển thị form nhập PIN
          this.isLoading = false;
          this.needPinInput = true;
          return;
        }

        // Đã có mã PIN trên URL -> Tự động xác thực và nạp dữ liệu ngay
        await this.loadFromCacheSession(quickSession, quickPin);
        return;
      }

      // Fallback luồng dữ liệu trực tiếp qua query param
      this.consentData = this.syncService.decodeQuickSignData(dataToken, this.sessionId);
      this.isLoading = false;

      if (!this.consentData) {
        this.errorMessage = 'Không thể tải dữ liệu phiếu cam kết. Vui lòng liên hệ nhân viên phòng khám.';
        return;
      }

      if (this.consentData?.signatureImage) {
        this.hasSignature = true;
      }
    });
  }

  async loadFromCacheSession(sessionId: string, pin: string): Promise<void> {
    this.isLoading = true;
    this.errorMessage = '';
    this.pinErrorMessage = '';
    try {
      const sessionRes: any = await firstValueFrom(
        this.medConsentService.getQrSignSession(sessionId, pin)
      );
      if (sessionRes?.consentPayloadJson) {
        this.consentData = JSON.parse(sessionRes.consentPayloadJson) as ProcedureConsentData;
        this.needPinInput = false;
        this.startSessionHeartbeat();
        if (this.consentData?.signatureImage) {
          this.hasSignature = true;
        }
      }
      if (!this.consentData) {
        this.errorMessage = 'Phiên ký đã hết hạn hoặc không tồn tại. Vui lòng yêu cầu bác sĩ tạo mã QR mới.';
      }
    } catch (err: any) {
      const msg =
        err?.error?.error?.message ||
        err?.message ||
        '';

      if (msg.includes('Mã PIN') || msg.toLowerCase().includes('pin')) {
        // Lỗi mã PIN -> Giữ form nhập PIN với thông báo lỗi
        this.needPinInput = true;
        this.pinErrorMessage = msg || 'Mã PIN xác nhận không chính xác. Vui lòng kiểm tra lại.';
      } else {
        this.errorMessage = msg || 'Mã QR đã hết hiệu lực (quá 5 phút). Vui lòng quét mã QR mới.';
      }
    } finally {
      this.isLoading = false;
    }
  }

  async onConfirmPin(): Promise<void> {
    if (!this.pinCode?.trim()) {
      this.pinErrorMessage = 'Vui lòng nhập mã PIN.';
      return;
    }
    if (!this.sessionId) {
      this.errorMessage = 'Mã phiên ký không hợp lệ.';
      return;
    }

    this.isVerifyingPin = true;
    try {
      await this.loadFromCacheSession(this.sessionId, this.pinCode.trim());
    } finally {
      this.isVerifyingPin = false;
    }
  }

  ngAfterViewInit(): void {
    // Canvas khởi tạo khi mở Modal Ký Toàn Màn Hình
  }

  // =================================================================
  // QUẢN LÝ BẢNG KÝ TÊN TOÀN MÀN HÌNH (FULLSCREEN SIGNATURE MODAL)
  // =================================================================
  openFullScreenSign(): void {
    if (this.isSignedSuccess || this.isSessionCancelled || this.isRefused) return;

    this.isFullScreenSignOpen = true;
    this.modalHasSignature = false;
    document.body.classList.add('sign-modal-open');

    setTimeout(() => {
      this.initFullScreenCanvas();
    }, 120);
  }

  closeFullScreenSign(): void {
    this.isFullScreenSignOpen = false;
    this.isFullDrawing = false;
    document.body.classList.remove('sign-modal-open');
  }

  initFullScreenCanvas(restoreImageBase64?: string): void {
    if (!this.fullCanvasRef) return;
    const canvas = this.fullCanvasRef.nativeElement;
    this.fullCtx = canvas.getContext('2d');
    if (!this.fullCtx) return;

    const parent = canvas.parentElement;
    const width = parent?.clientWidth || window.innerWidth;
    const height = parent?.clientHeight || (window.innerHeight - 150);

    const dpr = Math.max(window.devicePixelRatio || 1, 2); // Tối ưu nét sắc cho màn hình điện thoại/tablet
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    this.fullCtx.setTransform(1, 0, 0, 1, 0, 0);
    this.fullCtx.scale(dpr, dpr);

    this.fullCtx.strokeStyle = this.selectedInkColor; // Mực bút ký luxury
    this.fullCtx.fillStyle = this.selectedInkColor;
    this.fullCtx.lineWidth = 3.2;
    this.fullCtx.lineCap = 'round';
    this.fullCtx.lineJoin = 'round';

    this.clearFullScreenCanvasOnly();
    this.strokeUndoStack = [];
    this.canUndoStroke = false;

    // Khôi phục nét ký cũ nếu có hoặc sau khi xoay màn hình (giữ đúng tỷ lệ)
    const imgToRestore = restoreImageBase64 || (this.hasSignature && !this.modalHasSignature ? this.consentData?.signatureImage : null);
    if (imgToRestore) {
      const img = new Image();
      img.onload = () => {
        const ratio = Math.min(width / img.width, height / img.height, 1);
        const drawW = img.width * ratio;
        const drawH = img.height * ratio;
        const offsetX = (width - drawW) / 2;
        const offsetY = (height - drawH) / 2;
        this.fullCtx?.drawImage(img, offsetX, offsetY, drawW, drawH);
        this.modalHasSignature = true;
      };
      img.src = imgToRestore;
    }
  }

  @HostListener('window:resize')
  @HostListener('window:orientationchange')
  onWindowResize(): void {
    if (this.isFullScreenSignOpen && this.fullCanvasRef) {
      let currentData: string | undefined;
      if (this.modalHasSignature) {
        try {
          currentData = this.fullCanvasRef.nativeElement.toDataURL('image/png');
        } catch { }
      }
      setTimeout(() => {
        this.initFullScreenCanvas(currentData);
      }, 100);
    }
  }

  // Touch Events cho điện thoại & tablet trong Fullscreen Modal
  onFullTouchStart(e: TouchEvent): void {
    e.preventDefault();
    if (e.touches.length === 1) {
      const pos = this.getFullCanvasCoordinates(e.touches[0].clientX, e.touches[0].clientY);
      this.startFullDrawing(pos.x, pos.y);
    }
  }

  onFullTouchMove(e: TouchEvent): void {
    e.preventDefault();
    if (!this.isFullDrawing) return;
    if (e.touches.length === 1) {
      const pos = this.getFullCanvasCoordinates(e.touches[0].clientX, e.touches[0].clientY);
      this.drawFull(pos.x, pos.y);
    }
  }

  onFullTouchEnd(e: TouchEvent): void {
    e.preventDefault();
    this.stopFullDrawing();
  }

  // Mouse Events hỗ trợ kiểm thử trên PC
  onFullMouseDown(e: MouseEvent): void {
    const pos = this.getFullCanvasCoordinates(e.clientX, e.clientY);
    this.startFullDrawing(pos.x, pos.y);
  }

  onFullMouseMove(e: MouseEvent): void {
    if (!this.isFullDrawing) return;
    const pos = this.getFullCanvasCoordinates(e.clientX, e.clientY);
    this.drawFull(pos.x, pos.y);
  }

  onFullMouseUp(): void {
    this.stopFullDrawing();
  }

  setInkColor(color: string): void {
    this.selectedInkColor = color;
    if (this.fullCtx) {
      this.fullCtx.strokeStyle = color;
      this.fullCtx.fillStyle = color;
    }
  }

  undoLastStroke(): void {
    if (!this.fullCtx || !this.fullCanvasRef || this.strokeUndoStack.length === 0) {
      return;
    }
    const previous = this.strokeUndoStack.pop()!;
    this.fullCtx.putImageData(previous, 0, 0);
    this.canUndoStroke = this.strokeUndoStack.length > 0;
    this.modalHasSignature = this.strokeUndoStack.length > 0;
  }

  private pushUndoSnapshot(): void {
    if (!this.fullCtx || !this.fullCanvasRef) return;
    const canvas = this.fullCanvasRef.nativeElement;
    try {
      if (this.strokeUndoStack.length >= 25) {
        this.strokeUndoStack.shift();
      }
      this.strokeUndoStack.push(this.fullCtx.getImageData(0, 0, canvas.width, canvas.height));
      this.canUndoStroke = true;
    } catch { }
  }

  private startFullDrawing(x: number, y: number): void {
    this.pushUndoSnapshot();
    this.isFullDrawing = true;
    this.fullLastX = x;
    this.fullLastY = y;
    this.fullMidX = x;
    this.fullMidY = y;
    this.fullLastTime = performance.now();
    this.fullLastWidth = 3.2;

    if (this.fullCtx) {
      this.fullCtx.beginPath();
      this.fullCtx.arc(x, y, 1.5, 0, Math.PI * 2);
      this.fullCtx.fill();
    }
    this.modalHasSignature = true;
  }

  private drawFull(x: number, y: number): void {
    if (!this.fullCtx || !this.isFullDrawing) return;

    const now = performance.now();
    const dx = x - this.fullLastX;
    const dy = y - this.fullLastY;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.8) return;

    const dt = Math.max(1, now - this.fullLastTime);
    const velocity = dist / dt;
    // Nét bút mượt theo tốc độ tay: đi chậm nét đậm nhẹ, lướt nhanh nét thanh
    const targetWidth = Math.max(2.1, Math.min(4.2, 4.1 - velocity * 1.15));
    const smoothWidth = this.fullLastWidth * 0.65 + targetWidth * 0.35;

    const midX = (this.fullLastX + x) / 2;
    const midY = (this.fullLastY + y) / 2;

    this.fullCtx.strokeStyle = this.selectedInkColor;
    this.fullCtx.lineWidth = smoothWidth;
    this.fullCtx.beginPath();
    this.fullCtx.moveTo(this.fullMidX, this.fullMidY);
    this.fullCtx.quadraticCurveTo(this.fullLastX, this.fullLastY, midX, midY);
    this.fullCtx.stroke();

    this.fullLastX = x;
    this.fullLastY = y;
    this.fullMidX = midX;
    this.fullMidY = midY;
    this.fullLastTime = now;
    this.fullLastWidth = smoothWidth;
    this.modalHasSignature = true;
  }

  private stopFullDrawing(): void {
    if (this.isFullDrawing && this.fullCtx) {
      this.fullCtx.beginPath();
      this.fullCtx.moveTo(this.fullMidX, this.fullMidY);
      this.fullCtx.lineTo(this.fullLastX, this.fullLastY);
      this.fullCtx.stroke();
    }
    this.isFullDrawing = false;
  }

  private getFullCanvasCoordinates(clientX: number, clientY: number): { x: number; y: number } {
    if (!this.fullCanvasRef) return { x: 0, y: 0 };
    const canvas = this.fullCanvasRef.nativeElement;
    const rect = canvas.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top
    };
  }

  clearFullScreenSignature(): void {
    this.clearFullScreenCanvasOnly();
    this.strokeUndoStack = [];
    this.canUndoStroke = false;
    this.modalHasSignature = false;
  }

  private clearFullScreenCanvasOnly(): void {
    if (!this.fullCtx || !this.fullCanvasRef) return;
    const canvas = this.fullCanvasRef.nativeElement;
    this.fullCtx.clearRect(0, 0, canvas.width, canvas.height);
  }

  confirmFullScreenSignature(): void {
    if (!this.modalHasSignature || !this.fullCanvasRef) {
      this.notify.warn('Quý khách vui lòng ký tên vào bảng ký trước khi xác nhận.');
      return;
    }

    const canvas = this.fullCanvasRef.nativeElement;
    // Tự động cắt bỏ khoảng trắng thừa, chuẩn hóa độ phân giải sắc nét và đảm bảo < 200KB (mục tiêu < 180KB)
    const base64 = this.exportOptimizedSignature(canvas, 180 * 1024);

    if (this.consentData) {
      this.consentData.signatureImage = base64;
      this.consentData.signedAt = new Date().toISOString();
    }
    this.hasSignature = true;
    this.closeFullScreenSign();
    this.notify.info('Đã ghi nhận chữ ký! Quý khách vui lòng bấm "XÁC NHẬN KÝ ĐỒNG Ý" bên dưới để hoàn tất.');
  }

  /**
   * Tự động cắt viền trong suốt (Auto-Crop), thu gọn kích thước tối ưu (Max 800x400)
   * và nén dần nếu vượt ngưỡng cho phép để đảm bảo luôn giữ nét ký sắc nét mà dung lượng luôn < 200KB.
   */
  private exportOptimizedSignature(canvas: HTMLCanvasElement, maxBytes: number): string {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return canvas.toDataURL('image/png');
    }

    const width = canvas.width;
    const height = canvas.height;
    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;

    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;

    // 1. Quét tìm vùng bao (Bounding Box) của các nét chữ ký thực tế
    for (let y = 0; y < height; y++) {
      const rowOffset = y * width * 4;
      for (let x = 0; x < width; x++) {
        if (data[rowOffset + x * 4 + 3] > 0) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX < minX || maxY < minY) {
      return canvas.toDataURL('image/png');
    }

    // Thêm lề an toàn xung quanh chữ ký (12px - 32px)
    const pad = Math.min(32, Math.max(12, Math.round(Math.min(width, height) * 0.03)));
    const cropX = Math.max(0, minX - pad);
    const cropY = Math.max(0, minY - pad);
    const cropW = Math.min(width - cropX, (maxX - minX + 1) + pad * 2);
    const cropH = Math.min(height - cropY, (maxY - minY + 1) + pad * 2);

    // 2. Thu tỷ lệ về kích thước chuẩn in ấn / hiển thị sắc nét (tối đa 800x400)
    const maxTargetW = 800;
    const maxTargetH = 400;
    let scale = Math.min(1, maxTargetW / cropW, maxTargetH / cropH);

    const renderAtScale = (s: number, format: 'image/png' | 'image/jpeg', quality?: number): string => {
      const targetW = Math.max(1, Math.round(cropW * s));
      const targetH = Math.max(1, Math.round(cropH * s));
      const offscreen = document.createElement('canvas');
      offscreen.width = targetW;
      offscreen.height = targetH;
      const offCtx = offscreen.getContext('2d');
      if (!offCtx) return canvas.toDataURL('image/png');

      if (format === 'image/jpeg') {
        offCtx.fillStyle = '#ffffff';
        offCtx.fillRect(0, 0, targetW, targetH);
      }
      offCtx.imageSmoothingEnabled = true;
      offCtx.imageSmoothingQuality = 'high';
      offCtx.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, targetW, targetH);
      return offscreen.toDataURL(format, quality);
    };

    const getDecodedByteLength = (dataUrl: string): number => {
      const commaIdx = dataUrl.indexOf(',');
      const b64 = commaIdx >= 0 ? dataUrl.substring(commaIdx + 1) : dataUrl;
      const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
      return Math.floor((b64.length * 3) / 4) - padding;
    };

    // 3. Ưu tiên xuất PNG nền trong suốt (nhẹ và sắc nét khi chèn vào PDF y khoa)
    let result = renderAtScale(scale, 'image/png');
    while (getDecodedByteLength(result) > maxBytes && scale > 0.25) {
      scale *= 0.75;
      result = renderAtScale(scale, 'image/png');
    }

    // 4. Fallback an toàn sang JPEG nén nếu chữ ký quá dày đặc vượt ngưỡng PNG
    if (getDecodedByteLength(result) > maxBytes) {
      let quality = 0.85;
      const jpegScale = Math.min(scale, 0.75);
      result = renderAtScale(jpegScale, 'image/jpeg', quality);
      while (getDecodedByteLength(result) > maxBytes && quality > 0.4) {
        quality -= 0.15;
        result = renderAtScale(jpegScale, 'image/jpeg', quality);
      }
    }

    return result;
  }

  clearConfirmedSignature(): void {
    if (this.isSubmitting || this.isSignedSuccess) return;
    this.hasSignature = false;
    if (this.consentData) {
      this.consentData.signatureImage = undefined;
      this.consentData.signedAt = undefined;
    }
  }

  onSignerTypeChange(type: ConsentSignerType): void {
    if (!this.consentData) return;
    this.consentData.signerType = type;
    if (type === 'PATIENT') {
      this.consentData.signerName = this.consentData.patientName;
      this.consentData.relationship = 'SELF';
    } else {
      this.consentData.signerName = '';
      this.consentData.relationship = '';
    }
  }

  async onSubmitQuickSign(): Promise<void> {
    if (!this.consentData || this.isSubmitting) return;

    if (!this.consentData.isAgreed) {
      this.notify.warn('Quý khách vui lòng tích chọn ô cam kết đồng ý thực hiện.');
      return;
    }

    if (!this.hasSignature || !this.consentData.signatureImage) {
      this.notify.warn('Quý khách vui lòng mở bảng ký và ký tên trước khi xác nhận.');
      return;
    }

    if (this.consentData.signerType === 'LEGAL_REPRESENTATIVE') {
      if (!this.consentData.signerName?.trim()) {
        this.notify.warn('Vui lòng nhập họ tên người đại diện hợp pháp.');
        return;
      }
      if (!this.consentData.relationship?.trim()) {
        this.notify.warn('Vui lòng nhập quan hệ với bệnh nhân.');
        return;
      }
    }

    this.isSubmitting = true;
    try {
      const base64 = this.consentData.signatureImage;
      if (!this.consentData.signedAt) {
        this.consentData.signedAt = new Date().toISOString();
      }
      this.consentData.status = 'SIGNED';
      this.consentData.isLocked = true;
      this.consentData.integrityHash =
        'QR_VERIFIED_' + Math.random().toString(36).substring(2, 10).toUpperCase();

      if (this.sessionId) {
        const submitInput = new SubmitQrSignatureInput();
        submitInput.sessionId = this.sessionId;
        submitInput.pinCode = this.pinCode;
        submitInput.isRefused = false;
        submitInput.signatureImage = base64;
        submitInput.signerName = this.consentData.signerName || this.consentData.patientName;
        submitInput.signerRelationship = this.consentData.relationship || 'SELF';
        submitInput.signerCccd = this.consentData.signerCccd;
        submitInput.signerPhone = this.consentData.signerPhone;

        try {
          await firstValueFrom(this.medConsentService.submitQrSignature(submitInput));
        } catch (err: any) {
          const msg = err?.error?.error?.message || err?.message || '';
          if (msg.includes('hết hạn') || msg.includes('bị hủy')) {
            this.stopSessionHeartbeat();
            this.isSessionCancelled = true;
            this.errorMessage = msg || 'Phiên ký đã hết hạn hoặc đã bị hủy bởi phòng khám.';
            return;
          }
          throw err;
        }
      }

      this.stopSessionHeartbeat();
      this.syncService.notifySignedSuccess(this.consentData, this.sessionId);

      this.isSignedSuccess = true;
      this.notify.success('Ký xác nhận thành công!');
    } finally {
      this.isSubmitting = false;
    }
  }

  // =================================================================
  // QUẢN LÝ TỪ CHỐI KÝ & KIỂM TRA TRẠNG THÁI PHIÊN TỪ BÁC SĨ (HEARTBEAT)
  // =================================================================
  ngOnDestroy(): void {
    this.stopSessionHeartbeat();
    document.body.classList.remove('sign-modal-open');
  }

  private startSessionHeartbeat(): void {
    this.stopSessionHeartbeat();
    if (!this.sessionId) return;

    this.sessionCheckTimer = setInterval(async () => {
      if (this.isSignedSuccess || this.isRefused || this.isSessionCancelled || !this.sessionId) {
        this.stopSessionHeartbeat();
        return;
      }
      try {
        const status = await firstValueFrom(this.medConsentService.getQrSignStatus(this.sessionId));
        if (status.isExpired) {
          this.stopSessionHeartbeat();
          this.isSessionCancelled = true;
          this.errorMessage = 'Phiên ký đã kết thúc hoặc đã bị hủy bởi Bác sĩ/phòng khám. Quý khách không thể thực hiện ký nữa.';
        }
      } catch {
        // Lỗi mạng tạm thời, bỏ qua để tick sau kiểm tra lại
      }
    }, 3500);
  }

  private stopSessionHeartbeat(): void {
    if (this.sessionCheckTimer) {
      clearInterval(this.sessionCheckTimer);
      this.sessionCheckTimer = null;
    }
  }

  openRefuseDialog(): void {
    this.isRefusalDialogOpen = true;
  }

  closeRefuseDialog(): void {
    this.isRefusalDialogOpen = false;
  }

  selectQuickRefusalReason(reason: string): void {
    this.refusalReason = reason;
  }

  async onConfirmRefuseSign(): Promise<void> {
    if (!this.refusalReason?.trim()) {
      this.notify.warn('Vui lòng chọn hoặc nhập lý do từ chối.');
      return;
    }
    if (this.isSubmittingRefusal) return;

    this.isSubmittingRefusal = true;
    try {
      if (this.sessionId) {
        const input = new SubmitQrSignatureInput();
        input.sessionId = this.sessionId;
        input.pinCode = this.pinCode;
        input.isRefused = true;
        input.refusalReason = this.refusalReason.trim();
        await firstValueFrom(this.medConsentService.submitQrSignature(input));
      }

      this.stopSessionHeartbeat();
      this.isRefused = true;
      this.isRefusalDialogOpen = false;
      this.notify.info('Đã ghi nhận quý khách từ chối ký cam kết.');
    } catch (err: any) {
      this.notify.error(err?.error?.error?.message || err?.message || 'Không thể gửi phản hồi từ chối.');
    } finally {
      this.isSubmittingRefusal = false;
    }
  }
}