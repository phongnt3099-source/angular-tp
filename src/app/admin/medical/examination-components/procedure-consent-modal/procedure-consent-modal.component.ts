import {
  Component,
  Input,
  Output,
  EventEmitter,
  ViewChild,
  ElementRef,
  OnChanges,
  SimpleChanges,
  AfterViewInit,
  OnDestroy,
  HostListener,
  Injector
} from '@angular/core';
import { AppComponentBase } from '@shared/common/app-component-base';
import {
  CM_CUSTOMER_ENTITY,
  CM_EMPLOYEE_ENTITY,
  MED_EXAMINATION_ENTITY,
  ProcedureRiskDto,
  MedConsentServiceProxy,
  SaveSignedDocumentBatchInput,
  MedSignedDocumentDto,
  ProcedureDetailSignItem,
  SignedDocumentBatchResultDto,
  CreateQrSignSessionInput,
  QrSignStatusOutput
} from '@shared/service-proxies/service-proxies';
import { ExtendedTreatmentDetail } from '../examination-edit.types';
import {
  ProcedureConsentData,
  ProcedureRiskItem,
  RiskCategory,
  ConsentSignerType,
  ConsentStatus
} from './procedure-consent.types';

import { ProcedureConsentSyncService } from './procedure-consent-sync.service';
import { Subscription, firstValueFrom } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { QRCodeComponent } from 'angularx-qrcode';
import { buildInitialRisks, getDefaultTreatmentDescription } from './procedure-risks-data';
import { AppConsts } from '@shared/AppConsts';

@Component({
  selector: 'app-procedure-consent-modal',
  templateUrl: './procedure-consent-modal.component.html',
  styleUrls: ['./procedure-consent-modal.component.scss']
})
export class ProcedureConsentModalComponent extends AppComponentBase implements OnChanges, AfterViewInit, OnDestroy {
  @Input() isVisible = false;
  @Input() treatmentDetail: ExtendedTreatmentDetail | null = null;
  @Input() isBatchMode = false;
  @Input() treatmentDetailsList: ExtendedTreatmentDetail[] = [];
  @Input() patientInfo: CM_CUSTOMER_ENTITY | null = null;
  @Input() examination: MED_EXAMINATION_ENTITY | null = null;
  @Input() doctorList: CM_EMPLOYEE_ENTITY[] = [];
  @Input() currentDoctorId = '';

  @Output() close = new EventEmitter<void>();
  @Output() consentSaved = new EventEmitter<ProcedureConsentData>();
  @Output() batchConsentSaved = new EventEmitter<SignedDocumentBatchResultDto[]>();
  @Output() consentRefused = new EventEmitter<{ treatmentDetailId: string; reason: string }>();

  @ViewChild('signatureCanvas') signatureCanvasRef!: ElementRef<HTMLCanvasElement>;

  // Model dữ liệu phiếu đồng ý
  consentData!: ProcedureConsentData;

  // Quản lý chọn thủ thuật trong chế độ Ký hàng loạt
  selectedBatchItemIds = new Set<string>();

  // Chế độ xem: 'DOCTOR' (Bác sĩ tư vấn & chỉnh sửa), 'TABLET_SIGNING' (Bệnh nhân ký trên tablet), 'PRINT_PREVIEW'
  activeViewMode: 'DOCTOR' | 'TABLET_SIGNING' | 'PRINT_PREVIEW' = 'DOCTOR';

  // Quản lý nét ký Canvas
  private ctx: CanvasRenderingContext2D | null = null;
  private isDrawing = false;
  hasSignature = false;
  private lastX = 0;
  private lastY = 0;

  // Thêm nguy cơ tùy biến
  newCustomRiskText = '';
  newCustomRiskCategory: RiskCategory = 'COMMON';
  showAddCustomRisk = false;

  // Trạng thái tải danh mục nguy cơ từ hệ thống
  isLoadingRisks = false;
  private risksSubscription: Subscription | null = null;

  // Trạng thái lưu trữ Backend & Lỗi
  isSubmitting = false;
  saveError = '';
  isLoadingDocument = false;

  // Trạng thái tải & in file PDF chứng từ cam kết
  isDownloading = false;
  downloadingDocId: string | null = null;

  isCreatingQr = false;
  isQrExpired = false;
  qrRemainingSeconds = 300;
  private qrCountdownTimer: any = null;
  private qrPollingTimer: any = null;
  private isPollingQrStatus = false;

  isPdfPreviewOpen = false;
  consentPdfProxyUrl: string | null = null;
  previewPdfDocId: string | null = null;

  // Trạng thái thanh tiến trình xuất & lưu trữ PDF (Hangfire + Cache polling)
  isPdfGenerating = false;
  isPdfProcessVisible = false;
  isPdfCompletedBanner = false;
  pdfProcessStatus: 'IDLE' | 'PROCESSING' | 'COMPLETED' | 'ERROR' = 'IDLE';
  pdfProgressPercent = 0;
  pdfStatusText = '';
  private pdfPollingTimer: any = null;
  private pdfProgressAnimTimer: any = null;
  private pdfHideBannerTimer: any = null;

  readonly pdfSteps: { step: number; label: string }[] = [
    { step: 1, label: 'Khởi tạo' },
    { step: 2, label: 'Tạo file PDF' },
    { step: 3, label: 'Lưu trữ file' },
    { step: 4, label: 'Hoàn tất' }
  ];

  // Quản lý Dialog Từ chối
  isRefusalDialogOpen = false;
  refusalReasonText = '';
  readonly quickRefusalReasons: string[] = [
    'Bệnh nhân lo ngại rủi ro/đau đớn sau khi được tư vấn',
    'Bệnh nhân cần thêm thời gian suy nghĩ và bàn bạc với gia đình',
    'Chi phí điều trị chưa phù hợp tại thời điểm này',
    'Bệnh nhân mong muốn chuyển sang phương án điều trị thay thế khác',
    'Tình trạng sức khỏe hiện tại không đáp ứng điều kiện thực hiện thủ thuật'
  ];

  // Quản lý Gửi sang Tablet phòng khám & Quét mã QR điện thoại cá nhân
  isSendingToTablet = false;
  isQrModalOpen = false;
  qrImageUrl = '';
  qrShareUrl = '';
  qrSessionId = '';
  qrPinCode = '';
  private syncSubscription: Subscription | null = null;

  constructor(
    injector: Injector,
    private syncService: ProcedureConsentSyncService,
    private medConsentService: MedConsentServiceProxy,
    private sanitizer: DomSanitizer,
  ) {
    super(injector);
    console.log(this);

    // Lắng nghe tín hiệu khi khách hàng ký xong từ Tablet hoặc Điện thoại quét QR
    this.syncSubscription = this.syncService.consentSignedSuccess$.subscribe(async (signedData) => {
      if (this.isVisible && this.consentData && this.consentData.treatmentDetailId === signedData.treatmentDetailId) {
        // Nếu dữ liệu ký từ xa chưa được lưu trữ Backend (chưa có DOC-...)
        if (signedData.signatureImage && (!signedData.id || !signedData.id.startsWith('DOC-'))) {
          this.consentData = { ...this.consentData, ...signedData };
          this.hasSignature = true;
          this.isQrModalOpen = false;
          this.isSendingToTablet = false;
          this.activeViewMode = 'TABLET_SIGNING';
          await this.persistSignedConsent(signedData.signatureImage, this.consentData);
        } else {
          this.consentData = signedData;
          this.hasSignature = true;
          this.isQrModalOpen = false;
          this.isSendingToTablet = false;
          this.activeViewMode = 'TABLET_SIGNING';
          this.notify.success('Đã nhận chữ ký xác nhận từ thiết bị của khách hàng!');
          this.consentSaved.emit(this.consentData);
          if (signedData.id && signedData.id.startsWith('DOC-')) {
            this.showPdfProcessingBar();
            this.startPdfGenerationTracking([signedData.id], false);
          }
        }
      }
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['isVisible']) {
      if (this.isVisible && (this.treatmentDetail || this.isBatchMode)) {
        this.initConsentData();
        // Khởi tạo lại canvas sau khi modal render
        setTimeout(() => {
          this.initCanvas();
        }, 300);
      } else if (!this.isVisible) {
        this.stopAllPdfTimers();
        this.isLoadingRisks = false;
        if (this.risksSubscription) {
          this.risksSubscription.unsubscribe();
          this.risksSubscription = null;
        }
        if (this.isQrModalOpen || this.qrSessionId) {
          this.closeQrCodeModal();
        }
      }
    } else if ((changes['treatmentDetail'] || changes['treatmentDetailsList'] || changes['isBatchMode']) && this.isVisible) {
      this.initConsentData();
    }
  }

  ngAfterViewInit(): void {
    if (this.isVisible) {
      this.initCanvas();
    }
  }

  ngOnDestroy(): void {
    this.stopAllPdfTimers();
    this.stopQrCountdown();
    this.stopQrStatusPolling();
    if (this.qrSessionId) {
      const sessToCancel = this.qrSessionId;
      this.qrSessionId = '';
      this.medConsentService.invalidateQrSignSession(sessToCancel).subscribe({
        next: () => { },
        error: () => { }
      });
    }
    if (this.syncSubscription) {
      this.syncSubscription.unsubscribe();
      this.syncSubscription = null;
    }
    if (this.risksSubscription) {
      this.risksSubscription.unsubscribe();
      this.risksSubscription = null;
    }
  }

  /**
   * Đóng modal phiếu đồng ý thủ thuật
   */
  onCloseModal(): void {
    if (this.isSubmitting) {
      this.notify.warn('Hệ thống đang lưu phiếu cam kết, vui lòng chờ trong giây lát.');
      return;
    }

    this.stopAllPdfTimers();

    if (this.isRefusalDialogOpen) {
      this.closeRefusalDialog();
    }
    if (this.isQrModalOpen) {
      this.closeQrCodeModal();
    }

    this.isDrawing = false;
    this.close.emit();
  }

  isItemAlreadySigned(item: ExtendedTreatmentDetail | null | undefined): boolean {
    if (!item) return false;
    return item.consentStatus === 'SIGNED' || !!item.consenT_DOC_ID || !!item.iS_CONSENT_SIGNED;
  }

  get unsignedBatchItems(): ExtendedTreatmentDetail[] {
    return (this.treatmentDetailsList || []).filter(t => !this.isItemAlreadySigned(t));
  }

  get signedBatchItems(): ExtendedTreatmentDetail[] {
    return (this.treatmentDetailsList || []).filter(t => this.isItemAlreadySigned(t));
  }

  get isAllBatchItemsSigned(): boolean {
    const list = this.treatmentDetailsList || [];
    return list.length > 0 && this.signedBatchItems.length === list.length;
  }

  toggleBatchItem(tdId: string): void {
    if (this.consentData?.isLocked || this.consentData?.isDoctorVerified) return;
    const item = (this.treatmentDetailsList || []).find(t => t.tD_ID === tdId);
    if (!item || this.isItemAlreadySigned(item)) return;

    if (this.selectedBatchItemIds.has(tdId)) {
      this.selectedBatchItemIds.delete(tdId);
    } else {
      this.selectedBatchItemIds.add(tdId);
    }
    this.updateBatchProcedureDescription();
  }

  isBatchItemSelected(tdId: string): boolean {
    return this.selectedBatchItemIds.has(tdId);
  }

  toggleAllBatchItems(): void {
    if (this.consentData?.isLocked || this.consentData?.isDoctorVerified) return;
    const unsignedIds = this.unsignedBatchItems.map(t => t.tD_ID).filter(Boolean) as string[];
    if (unsignedIds.length === 0) return;

    if (this.selectedBatchItemIds.size === unsignedIds.length) {
      this.selectedBatchItemIds.clear();
    } else {
      this.selectedBatchItemIds.clear();
      unsignedIds.forEach(id => this.selectedBatchItemIds.add(id));
    }
    this.updateBatchProcedureDescription();
  }

  getSelectedBatchItems(): ExtendedTreatmentDetail[] {
    if (!this.isBatchMode) {
      return this.treatmentDetail ? [this.treatmentDetail] : [];
    }
    return (this.treatmentDetailsList || []).filter(
      t => t.tD_ID && this.selectedBatchItemIds.has(t.tD_ID) && !this.isItemAlreadySigned(t)
    );
  }

  private updateBatchProcedureDescription(): void {
    if (!this.isBatchMode || !this.consentData) return;
    const selected = this.getSelectedBatchItems();
    this.consentData.procedureName = `Ký cam kết hàng loạt (${selected.length} thủ thuật)`;
    this.consentData.toothNumber = selected.map(t => t.tD_TOOTH_NUMBER).filter(Boolean).join(', ');
    this.consentData.treatmentDescription = selected.map(t => `${t.srV_NAME}${t.tD_TOOTH_NUMBER ? ` (Răng ${t.tD_TOOTH_NUMBER})` : ''}`).join('; ');
  }

  private initBatchConsentData(): void {
    this.isLoadingRisks = false;
    this.selectedBatchItemIds.clear();

    const items = this.treatmentDetailsList || [];
    // Chỉ chọn các thủ thuật CHƯA KÝ
    const unsigned = items.filter(t => !this.isItemAlreadySigned(t));
    const allSigned = items.length > 0 && unsigned.length === 0;

    if (unsigned.length > 0) {
      unsigned.forEach(t => { if (t.tD_ID) this.selectedBatchItemIds.add(t.tD_ID); });
    }

    const selected = this.getSelectedBatchItems();
    let srvName = '';
    if (allSigned) {
      srvName = `Hồ sơ đã ký cam kết toàn bộ (${items.length} thủ thuật)`;
    } else if (selected.length > 0) {
      srvName = `Ký cam kết hàng loạt (${selected.length} thủ thuật)`;
    } else {
      srvName = `Ký cam kết thủ thuật`;
    }

    const toothNum = (allSigned ? items : selected).map(t => t.tD_TOOTH_NUMBER).filter(Boolean).join(', ');
    const diag = this.examination?.exM_DIAGNOSIS || 'Chỉ định điều trị nha khoa';
    const defaultDesc = (allSigned ? items : selected).map(t => `${t.srV_NAME}${t.tD_TOOTH_NUMBER ? ` (Răng ${t.tD_TOOTH_NUMBER})` : ''}`).join('; ');

    const docId = this.currentDoctorId || this.examination?.exM_DOCTOR_ID || '';
    const doctorObj = this.doctorList.find(d => d.emP_ID === docId);
    const doctorName = doctorObj?.emP_NAME || 'Bác sĩ điều trị';
    const doctorCode = doctorObj?.emP_ID || doctorObj?.useR_NAME || 'BS';

    const patName = this.patientInfo?.cuS_NAME || this.examination?.patienT_NAME || 'Người bệnh';
    const patCode = this.patientInfo?.cuS_CODE || '';
    const patAddress = this.patientInfo?.cuS_ADDRESS_FULL || this.patientInfo?.cuS_ADDRESS || '';
    const patPhone = this.patientInfo?.cuS_PHONE || '';
    let birthYear: string | number = '';
    if (this.patientInfo?.cuS_DOB) {
      birthYear = new Date(this.patientInfo.cuS_DOB).getFullYear();
    } else if (this.patientInfo?.age) {
      birthYear = new Date().getFullYear() - this.patientInfo.age;
    }

    this.consentData = {
      treatmentDetailId: `batch_${Date.now()}`,
      examinationId: this.examination?.exM_ID || '',
      procedureName: srvName,
      toothNumber: toothNum,
      diagnosis: diag,
      treatmentDescription: defaultDesc,

      doctorId: docId,
      doctorName: doctorName,
      doctorCode: doctorCode,
      isDoctorVerified: allSigned,

      patientId: this.patientInfo?.cuS_ID || '',
      patientName: patName,
      birthYear: birthYear,
      patientCode: patCode,
      address: patAddress,
      phone: patPhone,
      confirmationDate: new Date().toISOString(),

      risks: [],

      signerType: 'PATIENT',
      signerName: patName,
      relationship: 'SELF',
      signerCccd: this.patientInfo?.cuS_CCCD || '',
      signerPhone: patPhone,

      isAgreed: allSigned,
      status: allSigned ? 'SIGNED' : 'NOT_SIGNED',
      isLocked: allSigned
    };

    this.hasSignature = false;
    this.activeViewMode = 'DOCTOR';
    this.loadRisks('Chỉ định điều trị nha khoa', false);

    if (allSigned) {
      const signedDocIds = Array.from(
        new Set(this.signedBatchItems.map(i => i.consenT_DOC_ID).filter((id): id is string => !!id))
      );
      if (signedDocIds.length > 0) {
        this.startPdfGenerationTracking(signedDocIds, true);
      }
    }
  }

  /**
   * Khởi tạo hoặc load dữ liệu phiếu đồng ý thủ thuật
   */
  initConsentData(): void {
    this.resetPdfProcessState();

    if (this.isBatchMode) {
      this.initBatchConsentData();
      return;
    }

    if (!this.treatmentDetail) return;

    this.isLoadingRisks = false;

    // 1. Kiểm tra xem dòng dịch vụ đã có dữ liệu consent lưu trước đó hay chưa
    const existingConsent = (this.treatmentDetail as any).consentData as ProcedureConsentData | undefined;

    if (existingConsent) {
      this.consentData = JSON.parse(JSON.stringify(existingConsent));
      this.hasSignature = !!this.consentData.signatureImage;
      if (this.consentData.status === 'SIGNED' || this.consentData.isDoctorVerified) {
        this.activeViewMode = 'TABLET_SIGNING';
      } else {
        this.activeViewMode = 'DOCTOR';
      }
      this.isLoadingRisks = false;

      // Tra cứu lại từ DB nếu đã có mã chứng từ (DOC-...) để cập nhật sha256Hash và trạng thái niêm phong
      const docCode = this.consentData.consentCode || this.consentData.id;
      if (docCode && (docCode.startsWith('DOC-') || this.consentData.status === 'SIGNED')) {
        this.reloadSignedDocumentFromBackend(docCode);
        this.startPdfGenerationTracking([docCode], true);
      }
      return;
    }

    // 2. Thu thập thông tin cơ bản
    const srvName = this.treatmentDetail.srV_NAME || 'Thủ thuật nha khoa';
    const toothNum = this.treatmentDetail.tD_TOOTH_NUMBER || '';
    const diag = this.examination?.exM_DIAGNOSIS || 'Bệnh lý răng miệng cần can thiệp thủ thuật';

    // Xác định bác sĩ
    const docId = this.treatmentDetail.tD_ASSIGNED_DOCTOR_ID || this.currentDoctorId || this.examination?.exM_DOCTOR_ID || '';
    const doctorObj = this.doctorList.find(d => d.emP_ID === docId);
    const doctorName = doctorObj?.emP_NAME || 'Bác sĩ điều trị';
    const doctorCode = doctorObj?.emP_ID || doctorObj?.useR_NAME || 'BS';

    // Xác định thông tin người bệnh
    const patName = this.patientInfo?.cuS_NAME || this.examination?.patienT_NAME || 'Người bệnh';
    const patCode = this.patientInfo?.cuS_CODE || '';
    const patAddress = this.patientInfo?.cuS_ADDRESS_FULL || this.patientInfo?.cuS_ADDRESS || '';
    const patPhone = this.patientInfo?.cuS_PHONE || '';
    let birthYear: string | number = '';
    if (this.patientInfo?.cuS_DOB) {
      birthYear = new Date(this.patientInfo.cuS_DOB).getFullYear();
    } else if (this.patientInfo?.age) {
      birthYear = new Date().getFullYear() - this.patientInfo.age;
    }

    const defaultDesc = getDefaultTreatmentDescription(srvName, toothNum);

    // Khởi tạo model consentData trước với danh sách risks rỗng
    this.consentData = {
      treatmentDetailId: this.treatmentDetail.tD_ID || `temp_${Date.now()}`,
      examinationId: this.examination?.exM_ID || '',
      procedureName: srvName,
      toothNumber: toothNum,
      diagnosis: diag,
      treatmentDescription: defaultDesc,

      doctorId: docId,
      doctorName: doctorName,
      doctorCode: doctorCode,
      isDoctorVerified: false,

      patientId: this.patientInfo?.cuS_ID || '',
      patientName: patName,
      birthYear: birthYear,
      patientCode: patCode,
      address: patAddress,
      phone: patPhone,
      confirmationDate: new Date().toISOString(),

      risks: [], // Sẽ được cập nhật từ API Stored Procedure hoặc bộ mẫu chuẩn

      signerType: 'PATIENT',
      signerName: patName,
      relationship: 'SELF',
      signerCccd: this.patientInfo?.cuS_CCCD || '',
      signerPhone: patPhone,

      isAgreed: false,
      status: 'NOT_SIGNED',
      isLocked: false
    };

    this.hasSignature = false;
    this.activeViewMode = 'DOCTOR';

    // 3. Tải danh mục nguy cơ từ Backend qua Stored Procedure
    this.loadRisks(srvName, false);
  }

  /**
   * Tải lại thông tin chứng từ đã ký và niêm phong từ Backend ABP
   */
  reloadSignedDocumentFromBackend(docId: string): void {
    if (!docId) return;
    this.isLoadingDocument = true;
    this.medConsentService.getSignedDocumentById(docId)
      .pipe(
        finalize(() => {
          this.isLoadingDocument = false;
        })
      )
      .subscribe({
        next: (savedDoc: MedSignedDocumentDto) => {
          if (savedDoc) {
            if (savedDoc.sha256Hash) {
              this.consentData.integrityHash = savedDoc.sha256Hash;
            }
            if (savedDoc.patientSignatureData) {
              this.consentData.signatureImage = savedDoc.patientSignatureData;
              this.hasSignature = true;
            }
            if (savedDoc.documentContent) {
              this.consentData.documentContent = savedDoc.documentContent;
            }
            if (savedDoc.docStatus) {
              this.consentData.docStatus = savedDoc.docStatus;
            }
            if (savedDoc.patientSignedDt) {
              this.consentData.signedAt = (savedDoc.patientSignedDt as any)?.toISO
                ? (savedDoc.patientSignedDt as any).toISO()
                : (savedDoc.patientSignedDt as any)?.toISOString
                  ? (savedDoc.patientSignedDt as any).toISOString()
                  : String(savedDoc.patientSignedDt);
            }
            this.consentData.status = 'SIGNED';
            this.consentData.isLocked = true;
          }
        },
        error: (err) => {
          console.warn('Không thể nạp lại chi tiết chứng từ từ CSDL:', err);
        }
      });
  }

  /**
   * Chuẩn hóa danh mục rủi ro
   */
  private normalizeCategory(categoryStr?: string): RiskCategory {
    const raw = (categoryStr || '').toUpperCase().trim();
    if (raw === 'RARE_SEVERE' || raw === 'PATIENT_SPECIFIC') {
      return raw;
    }
    return 'COMMON';
  }

  /**
   * Map DTO nguy cơ từ Stored Procedure (MED_PROCEDURE_RISKS_GetConsentData) về ProcedureRiskItem
   * Áp dụng cơ chế fallback phòng thủ theo thứ tự ưu tiên
   */
  private mapRiskDtoToItem(dto: any, index: number): ProcedureRiskItem {
    const id = dto?.riskId ?? dto?.riskCode ?? `risk_${index + 1}`;

    const riskTitle = (dto?.riskTitle || '').trim();
    const riskDesc = (dto?.riskDescription || '').trim();
    let description = '';
    if (riskDesc) {
      description = riskTitle ? `${riskTitle}: ${riskDesc}` : riskDesc;
    } else {
      description = riskTitle || `Nguy cơ ${index + 1}`;
    }

    const category = this.normalizeCategory(dto?.riskCategory);

    const selected = dto?.isSelected !== undefined
      ? dto.isSelected
      : (dto?.selected !== undefined
        ? dto.selected
        : (dto?.isAutoChecked !== undefined ? dto.isAutoChecked : (dto?.isMandatory ?? false)));

    return {
      id: String(id),
      description: description,
      category: category,
      selected: !!selected,
      isMandatory: !!dto?.isMandatory
    };
  }

  /**
   * Tải danh mục nguy cơ từ API Backend (MED_PROCEDURE_RISKS_GetConsentData)
   */
  loadRisks(srvName: string, showNotify = false): void {
    const exmId = this.examination?.exM_ID || '';
    const cusId = this.patientInfo?.cuS_ID || '';

    if (this.risksSubscription) {
      this.risksSubscription.unsubscribe();
      this.risksSubscription = null;
    }

    if (exmId && cusId) {
      this.isLoadingRisks = true; // Bật cờ hiển thị spinner trên bảng nguy cơ
      this.risksSubscription = this.medConsentService.getConsentRisks(exmId, cusId)
        .pipe(
          finalize(() => {
            this.isLoadingRisks = false;
          })
        )
        .subscribe({
          next: (res: any[]) => {
            if (res && res.length > 0) {
              // Map kết quả từ Backend DTO về ProcedureRiskItem phòng thủ theo thứ tự ưu tiên
              this.consentData.risks = res.map((r, index) => this.mapRiskDtoToItem(r, index));

              if (showNotify) {
                this.notify.success('Đã tải lại danh mục nguy cơ từ hệ thống.');
              }
            } else {
              // Fallback sang hàm offline nếu DB chưa có cấu hình nguy cơ cho dịch vụ này
              this.consentData.risks = buildInitialRisks(srvName, undefined, this.patientInfo);
              if (showNotify) {
                this.notify.info('Đã tải danh mục nguy cơ mẫu chuẩn y khoa.');
              }
            }
          },
          error: (err) => {
            console.error('Không thể tải nguy cơ từ DB, chuyển sang dùng bộ mẫu mặc định:', err);
            // Fallback an toàn, tránh treo giao diện ký trên Tablet
            this.consentData.risks = buildInitialRisks(srvName, undefined, this.patientInfo);
            if (showNotify) {
              this.notify.warn('Không thể kết nối CSDL, đã áp dụng bộ nguy cơ mẫu chuẩn.');
            }
          }
        });
    } else {
      // Nếu chưa có EXM_ID (đang tạo nháp ca khám mới), dùng bộ mẫu client-side
      this.isLoadingRisks = false;
      this.consentData.risks = buildInitialRisks(srvName, undefined, this.patientInfo);
    }
  }

  /**
   * Bác sĩ tải lại danh mục nguy cơ
   */
  reloadRisks(): void {
    const srvName = this.consentData?.procedureName || this.treatmentDetail?.srV_NAME || 'Thủ thuật nha khoa';
    this.loadRisks(srvName, true);
  }

  // =================================================================
  // CANVAS SIGNATURE PAD TỐI ƯU CẢM ỨNG TABLET / IPAD / STYLUS
  // =================================================================
  initCanvas(): void {
    if (!this.signatureCanvasRef) return;
    const canvas = this.signatureCanvasRef.nativeElement;
    this.ctx = canvas.getContext('2d');
    if (!this.ctx) return;

    // Thiết lập kích thước canvas thực tế khớp với kích thước CSS hiển thị (tránh méo nét)
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    this.ctx.scale(dpr, dpr);

    // Style nét ký mô phỏng bút mực ký y tế
    this.ctx.strokeStyle = '#1e3a8a'; // Màu xanh mực ký trang trọng
    this.ctx.lineWidth = 2.5;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';

    // Nếu đã có ảnh chữ ký lưu trước đó và đang ở chế độ xem lại
    if (this.consentData?.signatureImage) {
      const img = new Image();
      img.onload = () => {
        this.ctx?.drawImage(img, 0, 0, rect.width, rect.height);
      };
      img.src = this.consentData.signatureImage as unknown as string;
      this.hasSignature = true;
    } else {
      this.clearCanvasOnly();
    }
  }

  @HostListener('window:resize')
  onResize(): void {
    if (this.isVisible && !this.consentData?.isLocked) {
      this.initCanvas();
    }
  }

  // Touch Events (iPad / Tablet)
  onTouchStart(e: TouchEvent): void {
    if (this.consentData?.isLocked) return;
    e.preventDefault();
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      const pos = this.getCanvasCoordinates(touch.clientX, touch.clientY);
      this.startDrawing(pos.x, pos.y);
    }
  }

  onTouchMove(e: TouchEvent): void {
    if (this.consentData?.isLocked || !this.isDrawing) return;
    e.preventDefault();
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      const pos = this.getCanvasCoordinates(touch.clientX, touch.clientY);
      this.draw(pos.x, pos.y);
    }
  }

  onTouchEnd(e: TouchEvent): void {
    if (this.consentData?.isLocked) return;
    e.preventDefault();
    this.stopDrawing();
  }

  // Mouse Events (PC / Laptop)
  onMouseDown(e: MouseEvent): void {
    if (this.consentData?.isLocked) return;
    const pos = this.getCanvasCoordinates(e.clientX, e.clientY);
    this.startDrawing(pos.x, pos.y);
  }

  onMouseMove(e: MouseEvent): void {
    if (this.consentData?.isLocked || !this.isDrawing) return;
    const pos = this.getCanvasCoordinates(e.clientX, e.clientY);
    this.draw(pos.x, pos.y);
  }

  onMouseUp(): void {
    if (this.consentData?.isLocked) return;
    this.stopDrawing();
  }

  onMouseLeave(): void {
    if (this.isDrawing) {
      this.stopDrawing();
    }
  }

  private startDrawing(x: number, y: number): void {
    this.isDrawing = true;
    this.lastX = x;
    this.lastY = y;
  }

  private draw(x: number, y: number): void {
    if (!this.ctx || !this.isDrawing) return;
    this.ctx.beginPath();
    this.ctx.moveTo(this.lastX, this.lastY);
    this.ctx.lineTo(x, y);
    this.ctx.stroke();
    this.lastX = x;
    this.lastY = y;
    this.hasSignature = true;
  }

  private stopDrawing(): void {
    this.isDrawing = false;
  }

  private getCanvasCoordinates(clientX: number, clientY: number): { x: number; y: number } {
    const canvas = this.signatureCanvasRef.nativeElement;
    const rect = canvas.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top
    };
  }

  /**
   * Xóa chữ ký để ký lại
   */
  clearSignature(): void {
    if (this.consentData?.isLocked) return;
    this.clearCanvasOnly();
    this.hasSignature = false;
    this.consentData.signatureImage = undefined;
  }

  private clearCanvasOnly(): void {
    if (!this.ctx || !this.signatureCanvasRef) return;
    const canvas = this.signatureCanvasRef.nativeElement;
    this.ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  // =================================================================
  // QUẢN LÝ NGUY CƠ & XÁC NHẬN TƯ VẤN CỦA BÁC SĨ
  // =================================================================
  get commonRisks(): ProcedureRiskItem[] {
    return this.consentData?.risks.filter(r => r.category === 'COMMON') || [];
  }

  get rareSevereRisks(): ProcedureRiskItem[] {
    return this.consentData?.risks.filter(r => r.category === 'RARE_SEVERE') || [];
  }

  get patientSpecificRisks(): ProcedureRiskItem[] {
    return this.consentData?.risks.filter(r => r.category === 'PATIENT_SPECIFIC') || [];
  }

  toggleRiskItem(item: ProcedureRiskItem): void {
    if (this.consentData.isLocked || this.consentData.isDoctorVerified) return;
    item.selected = !item.selected;
  }

  removeRiskItem(item: ProcedureRiskItem): void {
    if (this.consentData.isLocked || this.consentData.isDoctorVerified) return;
    this.consentData.risks = this.consentData.risks.filter(r => r.id !== item.id);
  }

  addCustomRisk(): void {
    if (this.consentData.isLocked || this.consentData.isDoctorVerified) return;
    const text = (this.newCustomRiskText || '').trim();
    if (!text) {
      this.notify.warn('Vui lòng nhập mô tả nguy cơ.');
      return;
    }

    this.consentData.risks.push({
      id: `custom_${Date.now()}`,
      description: text,
      category: this.newCustomRiskCategory,
      selected: true,
      isCustom: true
    });

    this.newCustomRiskText = '';
    this.showAddCustomRisk = false;
    this.notify.success('Đã thêm nguy cơ bổ sung.');
  }

  /**
   * Bác sĩ xác nhận đã tư vấn đầy đủ -> Khóa phần sửa rủi ro & Mở khóa vùng ký cho bệnh nhân
   */
  onDoctorConfirmConsultation(): void {
    if (this.isLoadingRisks) {
      this.notify.warn('Đang tải danh mục nguy cơ, vui lòng chờ trong giây lát.');
      return;
    }

    if (this.isBatchMode && this.getSelectedBatchItems().length === 0) {
      this.notify.warn('Vui lòng chọn ít nhất một thủ thuật trong danh sách chỉ định trước khi xác nhận tư vấn.');
      return;
    }

    const selectedRisksCount = this.consentData.risks.filter(r => r.selected).length;
    if (selectedRisksCount === 0) {
      this.notify.warn('Cần chọn ít nhất một nguy cơ dự phòng trước khi trình ký bệnh nhân.');
      return;
    }

    this.consentData.isDoctorVerified = true;
    this.consentData.doctorVerifiedAt = new Date().toISOString();
    this.consentData.status = 'DOCTOR_VERIFIED';

    this.notify.success('Bác sĩ đã xác nhận nội dung tư vấn. Đã chuyển sang chế độ Ký trên Tablet.');
    this.activeViewMode = 'TABLET_SIGNING';

    setTimeout(() => {
      this.initCanvas();
    }, 200);
  }

  /**
   * Bác sĩ muốn mở khóa để chỉnh sửa lại nguy cơ trước khi bệnh nhân ký
   */
  onDoctorReopenConsultation(): void {
    if (this.consentData.status === 'SIGNED') {
      this.notify.warn('Phiếu cam kết đã được ký và niêm phong, không thể chỉnh sửa.');
      return;
    }

    this.consentData.isDoctorVerified = false;
    this.consentData.status = 'NOT_SIGNED';
    this.activeViewMode = 'DOCTOR';
  }

  // =================================================================
  // ĐỒNG BỘ THIẾT BỊ TABLET VÀ QUÉT MÃ QR KHÔNG CẦN ĐĂNG NHẬP
  // =================================================================
  sendToTabletDevice(): void {
    if (!this.consentData) return;

    if (!this.consentData.isDoctorVerified) {
      this.consentData.isDoctorVerified = true;
      this.consentData.doctorVerifiedAt = new Date().toISOString();
      this.consentData.status = 'DOCTOR_VERIFIED';
    }

    this.isSendingToTablet = true;
    this.syncService.sendToTablet(this.consentData);
    this.notify.info('Đã gửi phiếu sang Tablet phòng khám! Nếu thiết bị kia đang mở hệ thống, modal sẽ tự động hiện lên để khách ký.');
  }

  // openQrCodeModal(): void {
  //   if (!this.consentData) return;

  //   if (!this.consentData.isDoctorVerified) {
  //     this.consentData.isDoctorVerified = true;
  //     this.consentData.doctorVerifiedAt = new Date().toISOString();
  //     this.consentData.status = 'DOCTOR_VERIFIED';
  //   }

  //   const qrInfo = this.syncService.generateQuickSignUrl(this.consentData);
  //   this.qrShareUrl = qrInfo.fullUrl;
  //   this.qrSessionId = qrInfo.sessionId;
  //   this.qrPinCode = qrInfo.pinCode;
  //   this.isQrModalOpen = true;
  // }


  closeQrCodeModal(): void {
    this.stopQrCountdown();
    this.stopQrStatusPolling();
    this.isQrModalOpen = false;

    if (this.qrSessionId) {
      const sessToCancel = this.qrSessionId;
      this.qrSessionId = '';
      this.medConsentService.invalidateQrSignSession(sessToCancel).subscribe({
        next: () => { },
        error: () => { }
      });
    }
  }

  copyQrLink(): void {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(this.qrShareUrl).then(() => {
        this.notify.success('Đã sao chép link ký vào clipboard!');
      });
    }
  }

  // =================================================================
  // NGƯỜI BỆNH KÝ & XÁC NHẬN / TỪ CHỐI
  // =================================================================
  onSignerTypeChange(type: ConsentSignerType): void {
    if (this.consentData.isLocked) return;
    this.consentData.signerType = type;
    if (type === 'PATIENT') {
      this.consentData.signerName = this.consentData.patientName;
      this.consentData.relationship = 'SELF';
    } else {
      this.consentData.signerName = '';
      this.consentData.relationship = '';
    }
  }

  /**
   * Tạo chuỗi văn bản pháp lý thuần text có cấu trúc (Deterministic Plain Text)
   * Đảm bảo tính nhất quán phục vụ tạo mã băm SHA-256 chính thống tại Backend
   */
  buildLegalDocumentText(consent?: ProcedureConsentData): string {
    const data = consent || this.consentData;
    if (!data) return '';

    const selectedRisks = (data.risks || []).filter(r => r.selected);
    const risksFormatted = selectedRisks.length > 0
      ? selectedRisks.map((r, idx) => `  ${idx + 1}. [${r.category}] ${r.description}`).join('\n')
      : '  (Không ghi nhận nguy cơ đặc biệt)';

    const signerInfo = data.signerType === 'LEGAL_REPRESENTATIVE'
      ? `Người đại diện: ${data.signerName} - Mối quan hệ: ${data.relationship || 'Đại diện hợp pháp'}${data.signerCccd ? ` - CCCD: ${data.signerCccd}` : ''}${data.signerPhone ? ` - SĐT: ${data.signerPhone}` : ''}`
      : `Người bệnh tự ký: ${data.signerName}${data.signerCccd ? ` - CCCD: ${data.signerCccd}` : ''}${data.signerPhone ? ` - SĐT: ${data.signerPhone}` : ''}`;

    const text = [
      'NHA KHOA THIỆN PHÚC - PHIẾU ĐỒNG Ý THỰC HIỆN THỦ THUẬT NHA KHOA',
      '------------------------------------------------------------',
      `Mã hồ sơ: ${data.patientCode || '---'} | Mã khám: ${data.examinationId || '---'} | Mã dịch vụ: ${data.treatmentDetailId || '---'}`,
      `Bệnh nhân: ${data.patientName} | Năm sinh: ${data.birthYear || '---'} | SĐT: ${data.phone || '---'}`,
      `Địa chỉ: ${data.address || 'Tại phòng khám'}`,
      `Chẩn đoán y khoa: ${data.diagnosis}`,
      `Bác sĩ tư vấn & thực hiện: BS. ${data.doctorName} (Mã: ${data.doctorCode || 'BS'})`,
      '------------------------------------------------------------',
      'I. NỘI DUNG THỦ THUẬT VÀ PHƯƠNG PHÁP ĐIỀU TRỊ:',
      `- Tên thủ thuật: ${data.procedureName}`,
      `- Vị trí răng can thiệp: ${data.toothNumber ? `Răng số ${data.toothNumber}` : 'Toàn hàm / Không xác định răng riêng lẻ'}`,
      `- Mô tả kỹ thuật can thiệp: ${data.treatmentDescription || 'Theo quy trình kỹ thuật chuyên môn y khoa'}`,
      '------------------------------------------------------------',
      'II. CÁC NGUY CƠ, BIẾN CHỨNG ĐÃ ĐƯỢC BÁC SĨ GIẢI THÍCH VÀ BỆNH NHÂN XÁC NHẬN:',
      risksFormatted,
      '------------------------------------------------------------',
      'III. CAM KẾT TỰ NGUYỆN CỦA NGƯỜI BỆNH / NGƯỜI ĐẠI DIỆN HỢP PHÁP:',
      '1. Tôi xác nhận đã được Bác sĩ giải thích cặn kẽ về tình trạng bệnh, mục đích, lợi ích, nguy cơ và các phương án thay thế.',
      '2. Tôi hiểu rằng y khoa không thể đảm bảo kết quả tuyệt đối 100% và chấp nhận các rủi ro đã được cảnh báo.',
      '3. Tôi cam kết tuân thủ đầy đủ y lệnh và hướng dẫn của bác sĩ trước, trong và sau can thiệp.',
      '4. Tôi tự nguyện đồng ý thực hiện thủ thuật nêu trên.',
      `Xác nhận bởi: ${signerInfo}`,
      `Trạng thái phê duyệt của Bác sĩ: ${data.isDoctorVerified ? 'ĐÃ XÁC NHẬN TƯ VẤN ĐẦY ĐỦ' : 'CHƯA XÁC NHẬN'}`
    ].join('\n');

    return text;
  }

  /**
   * Tạo văn bản pháp lý thuần text cho từng thủ thuật riêng biệt khi lưu batch
   */
  buildLegalDocumentTextForProcedure(item: ExtendedTreatmentDetail, consent?: ProcedureConsentData): string {
    const data = consent || this.consentData;
    if (!this.consentData) this.consentData = consent;
    if (!data) return '';

    const selectedRisks = (data.risks || []).filter(r => r.selected);
    const risksFormatted = selectedRisks.length > 0
      ? selectedRisks.map((r, idx) => `  ${idx + 1}. [${r.category}] ${r.description}`).join('\n')
      : '  (Không ghi nhận nguy cơ đặc biệt)';

    const signerInfo = data.signerType === 'LEGAL_REPRESENTATIVE'
      ? `Người đại diện: ${data.signerName} - Mối quan hệ: ${data.relationship || 'Đại diện hợp pháp'}${data.signerCccd ? ` - CCCD: ${data.signerCccd}` : ''}${data.signerPhone ? ` - SĐT: ${data.signerPhone}` : ''}`
      : `Người bệnh tự ký: ${data.signerName}${data.signerCccd ? ` - CCCD: ${data.signerCccd}` : ''}${data.signerPhone ? ` - SĐT: ${data.signerPhone}` : ''}`;

    const text = [
      'NHA KHOA THIỆN PHÚC - PHIẾU ĐỒNG Ý THỰC HIỆN THỦ THUẬT NHA KHOA',
      '------------------------------------------------------------',
      `Mã hồ sơ: ${data.patientCode || '---'} | Mã khám: ${data.examinationId || '---'} | Mã dịch vụ: ${item.tD_ID || '---'}`,
      `Bệnh nhân: ${data.patientName} | Năm sinh: ${data.birthYear || '---'} | SĐT: ${data.phone || '---'}`,
      `Địa chỉ: ${data.address || 'Tại phòng khám'}`,
      `Chẩn đoán y khoa: ${data.diagnosis}`,
      `Bác sĩ tư vấn & thực hiện: BS. ${data.doctorName} (Mã: ${data.doctorCode || 'BS'})`,
      '------------------------------------------------------------',
      'I. NỘI DUNG THỦ THUẬT VÀ PHƯƠNG PHÁP ĐIỀU TRỊ:',
      `- Tên thủ thuật: ${item.srV_NAME}`,
      `- Vị trí răng can thiệp: ${item.tD_TOOTH_NUMBER ? `Răng số ${item.tD_TOOTH_NUMBER}` : 'Toàn hàm / Không xác định răng riêng lẻ'}`,
      `- Mô tả kỹ thuật can thiệp: Theo phác đồ chuyên môn y khoa`,
      '------------------------------------------------------------',
      'II. CÁC NGUY CƠ, BIẾN CHỨNG ĐÃ ĐƯỢC BÁC SĨ GIẢI THÍCH VÀ BỆNH NHÂN XÁC NHẬN:',
      risksFormatted,
      '------------------------------------------------------------',
      'III. CAM KẾT TỰ NGUYỆN CỦA NGƯỜI BỆNH / NGƯỜI ĐẠI DIỆN HỢP PHÁP:',
      '1. Tôi xác nhận đã được Bác sĩ giải thích cặn kẽ về tình trạng bệnh, mục đích, lợi ích, nguy cơ và các phương án thay thế.',
      '2. Tôi hiểu rằng y khoa không thể đảm bảo kết quả tuyệt đối 100% và chấp nhận các rủi ro đã được cảnh báo.',
      '3. Tôi cam kết tuân thủ đầy đủ y lệnh và hướng dẫn của bác sĩ trước, trong và sau can thiệp.',
      '4. Tôi tự nguyện đồng ý thực hiện thủ thuật nêu trên.',
      `Xác nhận bởi: ${signerInfo}`,
      `Trạng thái phê duyệt của Bác sĩ: ${data.isDoctorVerified ? 'ĐÃ XÁC NHẬN TƯ VẤN ĐẦY ĐỦ' : 'CHƯA XÁC NHẬN'}`
    ].join('\n');

    return text;
  }

  /**
   * Tạo đối tượng SaveSignedDocumentBatchInput gửi lên API SaveSignedDocument
   */
  private async buildSignedDocumentInput(
    signatureBase64: string,
    documentContent: string,
    consent?: ProcedureConsentData
  ): Promise<SaveSignedDocumentBatchInput> {
    const data = consent || this.consentData;
    const input = new SaveSignedDocumentBatchInput();

    // === KIỂM TRA CHỮ KÝ ===
    const isValidSignature = await this.hasSignatureStroke(signatureBase64);
    if (!isValidSignature) {
      this.notify.error('Chữ ký không hợp lệ hoặc chưa có nét ký. Vui lòng ký lại!');
    }

    // 1. Gán các thông tin chung (Master)
    input.exmId = this.examination?.exM_ID || (this.treatmentDetail as any)?.exM_ID || data.examinationId || '';
    input.patientId = (this.patientInfo?.cuS_ID || this.examination?.patienT_ID || data.patientId || '').toString();
    input.doctorId = data.doctorId || this.currentDoctorId || this.examination?.exM_DOCTOR_ID || undefined;
    input.patientSignatureData = signatureBase64;
    input.signerName = data.signerName?.trim() || data.patientName;
    input.signerRelationship = data.signerType === 'PATIENT' ? 'SELF' : (data.relationship?.trim() || 'LEGAL_REPRESENTATIVE');
    input.signerCccd = data.signerCccd?.trim() || undefined;
    input.signerPhone = data.signerPhone?.trim() || undefined;
    input.signerIp = undefined;
    input.isDoctorVerified = !!data.isDoctorVerified;

    // 2. Đóng gói thông tin chi tiết (Chỉ có 1 item vì đây là luồng ký đơn lẻ)
    const item = new ProcedureDetailSignItem();
    item.treatmentDetailId = data.treatmentDetailId; // Lấy GUID của thủ thuật
    item.procedureName = data.procedureName;
    item.relevantTeeth = data.toothNumber || this.treatmentDetail?.tD_TOOTH_NUMBER || undefined;
    item.documentContent = documentContent;

    input.items = [item]; // Gói vào mảng (vì API là Batch)

    return input;
  }

  private async hasSignatureStroke(base64Str: string): Promise<boolean> {
    if (!base64Str || base64Str.trim() === '') return false;

    // 1. Kiểm tra sơ bộ độ dài chuỗi (ảnh trắng thường rất ngắn)
    // Một chữ ký thông thường thường > 1000 ký tự base64. 
    if (base64Str.length < 500) return false;

    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(false);
          return;
        }

        canvas.width = img.width;
        canvas.height = img.height;
        ctx.drawImage(img, 0, 0);

        // Lấy toàn bộ dữ liệu pixel của ảnh
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imageData.data;

        // Quét từng pixel. Pixel có alpha > 0 (không trong suốt) là có nét vẽ
        for (let i = 3; i < data.length; i += 4) {
          // data[i] là kênh Alpha (độ trong suốt). Nếu > 10 (để bỏ qua nhiễu) là có nét
          if (data[i] > 10) {
            resolve(true);
            return;
          }
        }

        // Nếu quét hết mà không có pixel nào -> Ảnh trắng/trong suốt
        resolve(false);
      };
      img.onerror = () => resolve(false); // Lỗi load ảnh
      img.src = base64Str;
    });
  }


  async persistSignedConsent(signatureBase64: string, targetConsent?: ProcedureConsentData): Promise<boolean> {
    const consent = targetConsent || this.consentData;
    if (!consent) return false;

    // =================================================================
    // TRƯỜNG HỢP 1: KÝ CAM KẾT HÀNG LOẠT (BATCH SIGNING MODE)
    // =================================================================
    if (this.isBatchMode) {
      const itemsToSign = this.getSelectedBatchItems();
      if (!itemsToSign || itemsToSign.length === 0) {
        this.notify.warn('Vui lòng chọn ít nhất một thủ thuật trong danh sách để ký cam kết.');
        return false;
      }

      this.isSubmitting = true;
      this.saveError = '';

      try {
        const batchInput = new SaveSignedDocumentBatchInput();
        batchInput.exmId = this.examination?.exM_ID || consent.examinationId || '';
        batchInput.patientId = (this.patientInfo?.cuS_ID || this.examination?.patienT_ID || consent.patientId || '').toString();
        batchInput.doctorId = consent.doctorId || this.currentDoctorId || this.examination?.exM_DOCTOR_ID || undefined;
        batchInput.patientSignatureData = signatureBase64;
        batchInput.signerName = consent.signerName?.trim() || consent.patientName;
        batchInput.signerRelationship = consent.signerType === 'PATIENT' ? 'SELF' : (consent.relationship?.trim() || 'LEGAL_REPRESENTATIVE');
        batchInput.signerCccd = consent.signerCccd?.trim() || undefined;
        batchInput.signerPhone = consent.signerPhone?.trim() || undefined;
        batchInput.signerIp = undefined;
        batchInput.isDoctorVerified = !!consent.isDoctorVerified;

        batchInput.items = itemsToSign.map(item => {
          const detailSignItem = new ProcedureDetailSignItem();
          detailSignItem.treatmentDetailId = item.tD_ID;
          detailSignItem.procedureName = item.srV_NAME;
          detailSignItem.relevantTeeth = item.tD_TOOTH_NUMBER || undefined;
          detailSignItem.documentContent = this.buildLegalDocumentTextForProcedure(item, consent);
          return detailSignItem;
        });

        // Gọi API lưu hàng loạt vào CSDL qua TVP Stored Procedure
        const results = await firstValueFrom(this.medConsentService.saveSignedDocumentBatch(batchInput));

        if (!results || results.length === 0) {
          throw new Error('Không nhận được phản hồi từ hệ thống khi lưu hàng loạt.');
        }

        consent.status = 'SIGNED';
        consent.isLocked = true;
        consent.signatureImage = signatureBase64;
        consent.signedAt = new Date().toISOString();
        this.hasSignature = true;

        this.notify.success(`Đã ký cam kết thành công cho ${results.length} thủ thuật!`);
        this.batchConsentSaved.emit(results);
        const batchDocIds = Array.from(new Set(results.map(r => r.docId).filter((id): id is string => !!id)));
        if (batchDocIds.length > 0) {
          this.showPdfProcessingBar();
          this.startPdfGenerationTracking(batchDocIds, false);
        }
        return true;
      } catch (err: any) {
        console.error('Lỗi khi lưu cam kết hàng loạt:', err);
        const errorMsg = err?.message || err?.error?.message || 'Có lỗi xảy ra khi lưu phiếu cam kết hàng loạt.';
        this.saveError = errorMsg;
        this.notify.error(errorMsg);
        return false;
      } finally {
        this.isSubmitting = false;
      }
    }

    // =================================================================
    // TRƯỜNG HỢP 2: KÝ CAM KẾT ĐƠN LẺ (SINGLE SIGNING MODE)
    // =================================================================
    this.isSubmitting = true;
    this.saveError = '';

    try {
      const legalText = this.buildLegalDocumentText(consent);
      const input = await this.buildSignedDocumentInput(signatureBase64, legalText, consent);

      // 1. Gọi API lưu chứng từ vào CSDL (Backend tự động tính SHA-256)
      const docId = await firstValueFrom(this.medConsentService.saveSignedDocument(input));

      if (!docId) {
        throw new Error('Không nhận được mã chứng từ từ hệ thống.');
      }

      // 2. Tra cứu lại chứng từ vừa lưu để lấy SHA256_HASH chính thức từ CSDL
      const savedDoc = await firstValueFrom(this.medConsentService.getSignedDocumentById(docId));

      // 3. Niêm phong và cập nhật thông tin chứng từ vào model
      consent.id = docId;
      consent.consentCode = docId;
      consent.integrityHash = savedDoc?.sha256Hash || undefined;
      consent.signatureImage = savedDoc?.patientSignatureData || signatureBase64;
      consent.documentContent = savedDoc?.documentContent || legalText;
      consent.docStatus = savedDoc?.docStatus || 'SIGNED';
      if (savedDoc?.patientSignedDt) {
        consent.signedAt = (savedDoc.patientSignedDt as any)?.toISO
          ? (savedDoc.patientSignedDt as any).toISO()
          : (savedDoc.patientSignedDt as any)?.toISOString
            ? (savedDoc.patientSignedDt as any).toISOString()
            : String(savedDoc.patientSignedDt);
      } else {
        consent.signedAt = new Date().toISOString();
      }
      consent.status = 'SIGNED';
      consent.isLocked = true;

      this.hasSignature = true;
      this.notify.success(`Ký và niêm phong phiếu thành công! (Mã chứng từ: ${docId})`);
      this.consentSaved.emit(consent);
      this.showPdfProcessingBar();
      this.startPdfGenerationTracking([docId], false);
      return true;
    } catch (err: any) {
      console.error('Lỗi khi lưu phiếu đồng ý thủ thuật:', err);
      const errorMsg = err?.message || err?.error?.message || 'Có lỗi xảy ra khi lưu phiếu cam kết lên hệ thống.';
      this.saveError = errorMsg;
      this.notify.error(errorMsg);
      return false;
    } finally {
      this.isSubmitting = false;
    }
  }

  /**
   * Bệnh nhân hoàn tất xác nhận & ký tên
   */
  async onSubmitSignature(): Promise<void> {
    if (this.isSubmitting) return;

    if (this.isBatchMode && this.getSelectedBatchItems().length === 0) {
      this.notify.warn('Vui lòng chọn ít nhất một thủ thuật chưa ký để thực hiện cam kết.');
      return;
    }

    if (this.consentData.isLocked) {
      this.notify.info('Phiếu này đã được ký và khóa.');
      return;
    }

    if (!this.consentData.isDoctorVerified) {
      this.notify.error('Bác sĩ chưa xác nhận nội dung tư vấn. Không thể ký.');
      return;
    }

    if (!this.consentData.isAgreed) {
      this.notify.warn('Bệnh nhân / Người đại diện cần tích chọn ô cam kết đã hiểu và tự nguyện đồng ý.');
      return;
    }

    if (!this.hasSignature || !this.signatureCanvasRef) {
      this.notify.warn('Vui lòng ký tên vào khung cảm ứng trước khi xác nhận.');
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

    // Lấy ảnh chữ ký Base64 PNG từ Canvas
    const canvas = this.signatureCanvasRef.nativeElement;
    const base64Signature = canvas.toDataURL('image/png');

    await this.persistSignedConsent(base64Signature);
  }

  /**
   * Mở dialog Từ chối thực hiện thủ thuật
   */
  openRefusalDialog(): void {
    if (this.consentData.isLocked) {
      this.notify.warn('Phiếu đã ký không thể từ chối.');
      return;
    }
    this.refusalReasonText = '';
    this.isRefusalDialogOpen = true;
  }

  closeRefusalDialog(): void {
    this.isRefusalDialogOpen = false;
  }

  selectQuickRefusalReason(reason: string): void {
    this.refusalReasonText = reason;
  }

  /**
   * Xác nhận từ chối thủ thuật
   */
  confirmRefusal(): void {
    const reason = (this.refusalReasonText || '').trim();
    if (!reason) {
      this.notify.warn('Vui lòng nhập hoặc chọn lý do từ chối.');
      return;
    }

    this.consentData.status = 'REJECTED';
    this.consentData.refusalReason = reason;
    this.consentData.refusedAt = new Date().toISOString();
    this.consentData.isLocked = true;

    this.isRefusalDialogOpen = false;
    this.notify.info('Đã ghi nhận bệnh nhân từ chối thực hiện thủ thuật.');

    // @todo Backend MedConsentAppService currently does not have a SaveRefusalDocument API.
    // Refusal state is handled locally and emitted to the parent component.
    this.consentRefused.emit({
      treatmentDetailId: this.consentData.treatmentDetailId,
      reason: reason
    });
    this.consentSaved.emit(this.consentData);
  }

  get formattedQrCountdown(): string {
    const mins = Math.floor(this.qrRemainingSeconds / 60);
    const secs = this.qrRemainingSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }

  async openQrCodeModal(): Promise<void> {
    if (!this.consentData || this.isCreatingQr) return;

    if (!this.consentData.isDoctorVerified) {
      this.consentData.isDoctorVerified = true;
      this.consentData.doctorVerifiedAt = new Date().toISOString();
      this.consentData.status = 'DOCTOR_VERIFIED';
    }

    this.isCreatingQr = true;
    this.isQrExpired = false;
    this.isQrModalOpen = true;
    this.qrShareUrl = '';
    this.stopQrCountdown();

    try {
      const input = new CreateQrSignSessionInput();
      input.exmId = this.examination?.exM_ID || this.consentData.examinationId || '';
      input.patientId = (this.patientInfo?.cuS_ID || this.consentData.patientId || '').toString();
      input.doctorId = this.consentData.doctorId || this.currentDoctorId || '';
      input.consentPayloadJson = JSON.stringify(this.consentData);

      const res = await firstValueFrom(this.medConsentService.createQrSignSession(input));

      this.qrSessionId = res.sessionId;
      this.qrPinCode = res.pinCode;
      this.qrShareUrl = `${window.location.origin}/quick-sign?s=${res.sessionId}&pin=${res.pinCode}`;
      this.qrRemainingSeconds = res.expireSeconds || 300;

      this.startQrCountdown();
      this.startQrStatusPolling();
    } catch (err: any) {
      console.error('Lỗi tạo phiên ký QR:', err);
      this.notify.error(err?.error?.error?.message || err?.message || 'Không thể tạo mã QR ký điện tử.');
      this.isQrModalOpen = false;
    } finally {
      this.isCreatingQr = false;
    }
  }

  // =================================================================
  // MỞ MODAL XEM TRƯỚC(PREVIEW)
  // =================================================================
  openConsentPdfPreview(targetDocId?: string): void {
    let docId = targetDocId || this.consentData?.consentCode || this.consentData?.id;
    if (!docId && this.isBatchMode) {
      const signedItem = (this.treatmentDetailsList || []).find(t => t.consenT_DOC_ID);
      if (signedItem) {
        docId = signedItem.consenT_DOC_ID;
      }
    }

    if (!docId) {
      this.notify.warn('Phiếu cam kết chưa được ký hoặc chưa có mã chứng từ để xem trước.');
      return;
    }

    this.previewPdfDocId = docId;
    this.consentPdfProxyUrl = `${AppConsts.remoteServiceBaseUrl}/api/services/app/MedConsent/PreviewConsentPdf?docId=${encodeURIComponent(docId)}`;
    this.isPdfPreviewOpen = true;
  }

  closeConsentPdfPreview(): void {
    this.isPdfPreviewOpen = false;
    this.previewPdfDocId = null;
    this.consentPdfProxyUrl = null;
  }

  // =================================================================
  // IN ẤN PHIẾU ĐỒNG Ý THỦ THUẬT (A4 / A5 CHUẨN BỘ Y TẾ)
  // =================================================================
  printConsentDocument(targetDocId?: string): void {
    if (this.isDownloading) return;

    // Lấy docId từ tham số truyền vào hoặc từ consentData hiện tại
    let docId = targetDocId || this.consentData?.consentCode || this.consentData?.id;

    // Nếu trong batch mode mà chưa có docId trực tiếp, tìm docId từ item đã ký đầu tiên trong danh sách
    if (!docId && this.isBatchMode) {
      const signedItem = (this.treatmentDetailsList || []).find(t => t.consenT_DOC_ID);
      if (signedItem) {
        docId = signedItem.consenT_DOC_ID;
      }
    }

    if (!docId) {
      this.notify.error('Không tìm thấy mã chứng từ để tải.');
      return;
    }

    this.isDownloading = true;
    this.downloadingDocId = docId;

    this.medConsentService.downloadConsentPdf(docId)
      .pipe(
        finalize(() => {
          this.isDownloading = false;
          this.downloadingDocId = null;
        })
      )
      .subscribe({
        next: (response: any) => {
          const result = response?.result || response;
          const fileBytes = result?.fileBytes;
          const fileName = result?.fileName || `PhieuCamKet_${docId}.pdf`;

          if (!fileBytes) {
            this.notify.error('Không nhận được dữ liệu file PDF từ máy chủ.');
            return;
          }

          try {
            // Giải mã Base64 thành Blob
            const byteCharacters = atob(fileBytes);
            const byteNumbers = new Array(byteCharacters.length);
            for (let i = 0; i < byteCharacters.length; i++) {
              byteNumbers[i] = byteCharacters.charCodeAt(i);
            }
            const byteArray = new Uint8Array(byteNumbers);
            const blob = new Blob([byteArray], { type: 'application/pdf' });

            // Tạo link ảo và kích hoạt tải xuống
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = fileName;
            document.body.appendChild(a);
            a.click();

            // Dọn dẹp bộ nhớ an toàn
            setTimeout(() => {
              window.URL.revokeObjectURL(url);
              document.body.removeChild(a);
            }, 150);

            this.notify.success('Tải phiếu đồng ý thủ thuật thành công!');
          } catch (e) {
            console.error('Lỗi khi giải mã và lưu file PDF:', e);
            this.notify.error('Không thể tạo file PDF từ dữ liệu tải về.');
          }
        },
        error: (err: any) => {
          console.error('Lỗi tải phiếu cam kết PDF:', err);
          const errorMsg = err?.error?.error?.message || err?.message || 'File PDF chưa sẵn sàng hoặc bạn không có quyền tải.';
          this.notify.error(errorMsg);
        }
      });
  }
  private startQrCountdown(): void {
    this.stopQrCountdown();
    this.qrCountdownTimer = setInterval(() => {
      if (this.qrRemainingSeconds > 1) {
        this.qrRemainingSeconds--;
      } else {
        this.qrRemainingSeconds = 0;
        this.isQrExpired = true;
        this.stopQrCountdown();
      }
    }, 1000);
  }

  private stopQrCountdown(): void {
    if (this.qrCountdownTimer) {
      clearInterval(this.qrCountdownTimer);
      this.qrCountdownTimer = null;
    }
  }

  private startQrStatusPolling(): void {
    this.stopQrStatusPolling();
    if (!this.qrSessionId) return;

    this.isPollingQrStatus = true;
    this.qrPollingTimer = setInterval(async () => {
      if (!this.qrSessionId || !this.isQrModalOpen || !this.isPollingQrStatus) {
        this.stopQrStatusPolling();
        return;
      }

      try {
        const status = await firstValueFrom(this.medConsentService.getQrSignStatus(this.qrSessionId));
        if (!status) return;

        if (status.isExpired) {
          this.isQrExpired = true;
          this.stopQrStatusPolling();
          this.stopQrCountdown();
          return;
        }

        if (status.isSigned) {
          this.stopQrStatusPolling();
          this.stopQrCountdown();
          await this.handleRemoteQrSigned(status);
        } else if (status.isRefused) {
          this.stopQrStatusPolling();
          this.stopQrCountdown();
          await this.handleRemoteQrRefused(status);
        }
      } catch (err: any) {
        console.warn('Lỗi kiểm tra trạng thái ký QR:', err);
      }
    }, 2000);
  }

  private stopQrStatusPolling(): void {
    this.isPollingQrStatus = false;
    if (this.qrPollingTimer) {
      clearInterval(this.qrPollingTimer);
      this.qrPollingTimer = null;
    }
  }

  private async handleRemoteQrSigned(status: QrSignStatusOutput): Promise<void> {
    const sessId = this.qrSessionId;
    this.isQrModalOpen = false;

    // Cập nhật thông tin người ký vào consentData
    if (status.signerName) {
      this.consentData.signerName = status.signerName;
    }
    if (status.signerRelationship) {
      this.consentData.relationship = status.signerRelationship;
      this.consentData.signerRelationship = status.signerRelationship;
      this.consentData.signerType = status.signerRelationship === 'SELF' ? 'PATIENT' : 'LEGAL_REPRESENTATIVE';
    }
    if (status.signerCccd) {
      this.consentData.signerCccd = status.signerCccd;
    }
    if (status.signerPhone) {
      this.consentData.signerPhone = status.signerPhone;
    }
    if (status.signatureImage) {
      this.consentData.signatureImage = status.signatureImage;
      this.hasSignature = true;
    }

    try {
      this.notify.info('Đang tiếp nhận chữ ký từ thiết bị của bệnh nhân...');
      if (status.signatureImage) {
        await this.persistSignedConsent(status.signatureImage, this.consentData);
      }
    } catch (err: any) {
      console.error('Lỗi lưu tài liệu ký QR:', err);
      this.notify.error('Đã nhận chữ ký nhưng lỗi khi lưu dữ liệu: ' + (err?.message || ''));
    } finally {
      if (sessId) {
        this.medConsentService.invalidateQrSignSession(sessId).subscribe({
          error: () => { }
        });
      }
    }
  }

  private async handleRemoteQrRefused(status: QrSignStatusOutput): Promise<void> {
    const sessId = this.qrSessionId;
    this.isQrModalOpen = false;

    const refusalReason = status.refusalReason || 'Bệnh nhân từ chối ký cam kết trên điện thoại';
    this.consentData.status = 'REJECTED';
    this.consentData.refusalReason = refusalReason;
    this.consentData.refusedAt = new Date().toISOString();
    this.consentData.isLocked = true;

    this.consentRefused.emit({
      treatmentDetailId: this.consentData.treatmentDetailId,
      reason: refusalReason
    });
    this.consentSaved.emit(this.consentData);

    this.notify.warn(`Bệnh nhân đã TỪ CHỐI ký cam kết! Lý do: ${refusalReason}`);

    if (sessId) {
      this.medConsentService.invalidateQrSignSession(sessId).subscribe({
        error: () => { }
      });
    }
  }

  private startPdfGenerationTracking(docIds: string[], isInitialOpenCheck = false): void {
    this.stopAllPdfTimers();
    if (!docIds || docIds.length === 0) return;

    let notInCacheGraceCount = 0;

    // Hàm xử lý 1 nhịp kiểm tra Cache
    const checkCacheOnce = async () => {
      if (!this.isVisible) {
        this.stopAllPdfTimers();
        return;
      }

      try {
        const res = await firstValueFrom(this.medConsentService.pollConsentPdfCacheStatus(docIds));

        switch (res?.overallStatus) {
          case 'PROCESSING':
            notInCacheGraceCount = 0;
            // Vẫn đang chạy trong Hangfire -> Đảm bảo thanh process đang bật và tiếp tục poll
            if (!this.isPdfProcessVisible) {
              this.showPdfProcessingBar();
            }
            break;

          case 'COMPLETED':
            // Hangfire báo xong qua Cache -> Ngắt polling, mở khóa nút, hiện 100% và tự đóng sau 5s
            this.stopAllPdfTimers();
            if (isInitialOpenCheck && !this.isPdfProcessVisible) {
              // Mở lại modal và đã xong sẵn -> Mở nút ngay, không cần làm phiền bằng banner
              this.isPdfGenerating = false;
            } else {
              this.completePdfProgressBar();
            }
            break;

          case 'FAILED':
            // Hangfire báo lỗi -> Ngắt polling hoàn toàn, báo lỗi rõ ràng
            this.stopAllPdfTimers();
            this.isPdfGenerating = true; // Vẫn khóa nút Xem/In vì chưa có file
            this.isPdfProcessVisible = true;
            this.isPdfCompletedBanner = false;
            this.pdfProcessStatus = 'ERROR';
            this.pdfStatusText = res.errorMessage || 'Xuất file PDF thất bại. Vui lòng thử lại.';
            this.notify.error(this.pdfStatusText);
            break;

          case 'NOT_IN_CACHE':
          default:
            // Nếu vừa mới ký xong (!isInitialOpenCheck), cho phép chờ tối đa 2 nhịp (4s) phòng trường hợp Job chưa kịp ghi Cache
            if (!isInitialOpenCheck && notInCacheGraceCount < 2) {
              notInCacheGraceCount++;
              break;
            }
            // KHÔNG CÓ TRONG CACHE -> NGỪNG HOÀN TOÀN POLLING -> GỌI DB 1 LẦN DUY NHẤT
            this.stopAllPdfTimers();
            await this.fallbackVerifyFromDatabase(docIds, isInitialOpenCheck);
            break;
        }
      } catch (err) {
        // Lỗi mạng tạm thời -> dừng polling để tránh spam server
        this.stopAllPdfTimers();
        console.warn('Lỗi kiểm tra cache PDF:', err);
      }
    };

    // Chạy kiểm tra ngay nhịp đầu tiên (0ms)
    checkCacheOnce();

    // Sau đó lặp mỗi 2 giây (chỉ chạy tiếp nếu status vẫn là PROCESSING)
    this.pdfPollingTimer = setInterval(() => {
      if (this.isPdfGenerating) {
        checkCacheOnce();
      } else {
        this.stopAllPdfTimers();
      }
    }, 2000);
  }

  /**
   * Chỉ chạy 1 lần duy nhất khi Cache trả về NOT_IN_CACHE
   */
  private async fallbackVerifyFromDatabase(docIds: string[], isInitialOpenCheck: boolean): Promise<void> {
    try {
      const existsInDb = await firstValueFrom(this.medConsentService.verifyConsentPdfExistsInDb(docIds));

      if (existsInDb) {
        // Trường hợp 1: Đã có file trong DB (do cache hết hạn 15p) -> Mở khóa nút ngay
        this.isPdfGenerating = false;
        if (isInitialOpenCheck) {
          this.isPdfProcessVisible = false;
        } else {
          this.completePdfProgressBar();
        }
      } else {
        // Trường hợp 2: Không có trong cache VÀ cũng không có trong DB -> Job trước đó đã thất bại/mất
        this.isPdfGenerating = true;
        this.isPdfProcessVisible = true;
        this.isPdfCompletedBanner = false;
        this.pdfProcessStatus = 'ERROR';
        this.pdfProgressPercent = 0;
        this.pdfStatusText = 'File PDF chưa được khởi tạo hoặc quá trình xuất trước đó bị gián đoạn.';
      }
    } catch (err) {
      console.error('Lỗi kiểm tra DB fallback:', err);
    }
  }

  get pdfActiveStep(): number {
    if (this.pdfProcessStatus === 'COMPLETED' || this.pdfProgressPercent >= 100) return 4;
    if (this.pdfProgressPercent >= 60) return 3;
    if (this.pdfProgressPercent >= 25) return 2;
    return 1;
  }

  private showPdfProcessingBar(): void {
    this.isPdfGenerating = true;
    this.isPdfProcessVisible = true;
    this.isPdfCompletedBanner = false;
    this.pdfProcessStatus = 'PROCESSING';
    this.pdfProgressPercent = 15;
    this.pdfStatusText = 'Đang khởi tạo tiến trình xuất file PDF...';

    if (!this.pdfProgressAnimTimer) {
      this.pdfProgressAnimTimer = setInterval(() => {
        if (this.pdfProgressPercent < 90) {
          this.pdfProgressPercent += 3;
          if (this.pdfProgressPercent >= 60) {
            this.pdfStatusText = 'Đang lưu trữ file PDF lên hệ thống...';
          } else if (this.pdfProgressPercent >= 25) {
            this.pdfStatusText = 'Đang tạo nội dung & chữ ký trên file PDF...';
          }
        }
      }, 500);
    }
  }

  private completePdfProgressBar(): void {
    this.stopAllPdfTimers();
    this.isPdfGenerating = false;
    this.isPdfProcessVisible = true;
    this.isPdfCompletedBanner = true;
    this.pdfProcessStatus = 'COMPLETED';
    this.pdfProgressPercent = 100;
    this.pdfStatusText = 'File PDF đã sẵn sàng để xem và in phiếu.';

    this.pdfHideBannerTimer = setTimeout(() => {
      this.isPdfProcessVisible = false;
      this.isPdfCompletedBanner = false;
      this.pdfHideBannerTimer = null;
    }, 5000);
  }

  private resetPdfProcessState(): void {
    this.stopAllPdfTimers();
    this.isPdfGenerating = false;
    this.isPdfProcessVisible = false;
    this.isPdfCompletedBanner = false;
    this.pdfProcessStatus = 'IDLE';
    this.pdfProgressPercent = 0;
    this.pdfStatusText = '';
  }

  stopAllPdfTimers(): void {
    if (this.pdfPollingTimer) {
      clearInterval(this.pdfPollingTimer);
      this.pdfPollingTimer = null;
    }
    if (this.pdfProgressAnimTimer) {
      clearInterval(this.pdfProgressAnimTimer);
      this.pdfProgressAnimTimer = null;
    }
    if (this.pdfHideBannerTimer) {
      clearTimeout(this.pdfHideBannerTimer);
      this.pdfHideBannerTimer = null;
    }
  }

}
