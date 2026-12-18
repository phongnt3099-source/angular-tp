import { Component, Injector, OnInit, OnDestroy, ViewChild, HostListener } from '@angular/core';
import { appModuleAnimation } from '@shared/animations/routerTransition';
import { AppComponentBase } from '@shared/common/app-component-base';
import {
  CM_CUSTOMER_ENTITY,
  CustomerServiceProxy,
  ExaminationServiceProxy,
  MED_EXAMINATION_ENTITY,
  MED_TREATMENT_DETAIL_ENTITY,
  CM_SERVICES_ENTITY,
  CM_SERVICE_TYPE_ENTITY,
  ServiceServiceProxy,
  ServiceTypeServiceProxy,
  CM_EMPLOYEE_ENTITY,
  EmployeeServiceProxy,
  FIN_TRANSACTION_ENTITY,
  TransactionServiceProxy,
  MedConsentServiceProxy,
  SignedDocumentBatchResultDto,
  MED_TREATMENT_PLAN_LOG_ENTITY
} from '@shared/service-proxies/service-proxies';
import { Paginator } from 'primeng/paginator';
import { finalize, catchError, debounceTime } from 'rxjs/operators';
import { ActivatedRoute, Router } from '@angular/router';
import { CreateTransactionModalComponent } from '../../transaction-components/create-transaction-modal.component';
import { CreateAppointmentModalComponent, AppointmentPrefillOptions } from '../../appointment-components/create-appointment-modal.component';
import { NotifyService } from 'abp-ng2-module';
import { DateTime } from 'luxon';
import { CurrencyPipe } from '@angular/common';
import { forkJoin, of, Subject, Subscription } from 'rxjs';
import {
  ExtendedTreatmentDetail,
  ToothQuadrantType,
  FinancialTriggerSource,
  ADULT_TEETH_UR,
  ADULT_TEETH_UL,
  ADULT_TEETH_LL,
  ADULT_TEETH_LR,
  CHILD_TEETH_UR,
  CHILD_TEETH_UL,
  CHILD_TEETH_LL,
  CHILD_TEETH_LR
} from './examination-edit.types';
import { ProcedureConsentData } from './procedure-consent-modal/procedure-consent.types';
import { ProcedureConsentSyncService } from './procedure-consent-modal/procedure-consent-sync.service';
import { printExaminationDocument } from './examination-print.helper';
import { TreatmentPlanComponent } from './treatment-plan/treatment-plan.component';
import { MedicalAttachmentComponent } from '../medical-attachment/medical-attachment.component';
import { ExaminationDraftService, ExaminationDraftPayload } from './examination-draft.service';
import { EmrPendingBadgeService } from '@app/shared/layout/nav/emr-pending-badge.service';
import { SelectCustomerModalComponent } from '../../customer-components/select-customer-modal.component';
import { FdiToothConstants } from '../fdi-tooth.constants';

@Component({
  templateUrl: './examination-edit.component.html',
  styleUrls: ['./examination-edit.component.scss'],
  animations: [appModuleAnimation()]
})
export class ExaminationEditComponent extends AppComponentBase implements OnInit, OnDestroy {
  @ViewChild('paginator', { static: true }) paginator!: Paginator;
  @ViewChild('createTransactionModal', { static: true }) createTransactionModal!: CreateTransactionModalComponent;
  @ViewChild('createAppointmentModal', { static: true }) createAppointmentModal!: CreateAppointmentModalComponent;
  @ViewChild('selectCustomerModal', { static: true }) selectCustomerModal?: SelectCustomerModalComponent;
  @ViewChild(TreatmentPlanComponent) treatmentPlanComp?: TreatmentPlanComponent;
  @ViewChild('medicalAttachmentComp') medicalAttachmentComp?: MedicalAttachmentComponent;

  // Danh mục dịch vụ chỉ định điều trị của phiếu hiện hành
  treatmentDetails: ExtendedTreatmentDetail[] = [];
  // Lịch sử / Lộ trình kế hoạch điều trị (gắn với <app-treatment-plan>)
  treatmentPlanLogs: MED_TREATMENT_PLAN_LOG_ENTITY[] = [];

  // Quản lý tài chính dòng & tổng hóa đơn (Compound Discount)
  subTotal = 0;
  globalDiscountType: 'VND' | 'PERCENT' = 'VND';
  globalDiscountValue = 0;
  debtAmount = 0;
  totalRawBeforeDiscount = 0;

  // Quản lý Sơ đồ chọn Răng
  isToothModalOpen = false;
  toothType: ToothQuadrantType = 'ADULT';
  selectedRowForTooth: ExtendedTreatmentDetail | null = null;
  availableSurfaces: { code: string; shortLabel: string }[] = [];
  id = '';
  invoiceCreationDate = '';
  rawCreationDate: Date = new Date();
  maxCurrentDate = '';
  rawMaxCurrentDate: Date = new Date();
  patientInfo: CM_CUSTOMER_ENTITY = new CM_CUSTOMER_ENTITY();
  examination: MED_EXAMINATION_ENTITY = new MED_EXAMINATION_ENTITY();

  // Định nghĩa mã hóa danh mục răng theo quy chuẩn quốc tế FDI


  readonly chiefComplaintSuggestions: string[] = [
    'Đau răng',
    'Chảy máu răng',
    'Răng lung lay',
    'Răng mọc lệch/khấp khểnh',
    'Mất răng',
    'Muốn phục hồi răng thẩm mỹ',
    'Muốn niềng răng',
    'Muốn cắm implant/ kiểm tra implant',
    'Muốn kiểm tra răng sứ cũ',
    'Muốn trám răng',
    'Muốn nhổ răng',
    'Muốn cạo vôi răng',
    'Khám định kỳ/ Khám tổng quát tình trạng răng miệng',
  ];
  showChiefComplaintSuggestions = false;

  readonly clinicalSignSuggestions: string[] = [
    'Bệnh nhân bị đau nhức răng, đã uống thuốc nhưng chưa khỏi, hôm nay đến khám và điều trị',
    'Bệnh nhân bị đau nhức răng, chưa uống thuốc hoặc điều trị trước đó, hôm nay đến khám và điều trị',
    'Bệnh nhân bị chảy máu chân răng, hôm nay đến khám và điều trị',
    'Bệnh nhân đã mất răng lâu ngày, mong muốn được phục hồi',
    'Bệnh nhân bị mất răng do té/ngã/tai nạn, mong muốn được phục hồi',
    'Bệnh nhân có răng mọc lệch/chen chúc lâu ngày, mong muốn sắp đều',
    'Bệnh nhân thăm khám định kỳ, tổng quát tình trạng răng miệng',
    'Bệnh nhân thăm khám định kỳ theo hướng dẫn/lịch hẹn của bác sĩ trước đó',
  ];
  showClinicalSignSuggestions = false;
  clinicalSignToothLocations: Record<number, string> = {};

  readonly diagnosisSuggestionRules: { label: string; keywords: string[] }[] = [
    { label: 'Sâu ngà sâu', keywords: ['đau răng', 'đau nhức', 'trám răng', 'ê buốt'] },
    { label: 'Viêm tủy răng cấp / không hồi phục', keywords: ['đau răng', 'đau nhức', 'uống thuốc nhưng chưa khỏi'] },
    { label: 'Viêm quanh chóp răng', keywords: ['đau răng', 'đau nhức', 'uống thuốc nhưng chưa khỏi'] },
    { label: 'Viêm quanh thân răng (răng khôn mọc kẹt / lệch)', keywords: ['đau răng', 'đau nhức', 'mọc lệch', 'nhổ răng'] },
    { label: 'Mòn cổ răng / Quá cảm ngà', keywords: ['đau răng', 'ê buốt', 'trám răng'] },
    { label: 'Viêm nướu do mảng bám / cao răng', keywords: ['chảy máu', 'cạo vôi'] },
    { label: 'Viêm nha chu mạn tính', keywords: ['chảy máu', 'lung lay'] },
    { label: 'Viêm nha chu tiến triển gây tiêu xương / lung lay răng', keywords: ['lung lay', 'chảy máu'] },
    { label: 'Vôi răng độ II - III kèm viêm nướu', keywords: ['cạo vôi', 'chảy máu'] },
    { label: 'Sang chấn khớp cắn / Chấn thương răng', keywords: ['lung lay', 'té', 'ngã', 'tai nạn'] },
    { label: 'Mất răng từng phần - Chỉ định phục hình Implant / Cầu răng', keywords: ['mất răng', 'implant'] },
    { label: 'Mất răng do chấn thương - Cần đánh giá xương ổ răng', keywords: ['mất răng', 'té', 'ngã', 'tai nạn'] },
    { label: 'Sai khớp cắn - Răng mọc lệch / chen chúc', keywords: ['mọc lệch', 'khấp khểnh', 'chen chúc', 'niềng răng', 'sắp đều'] },
    { label: 'Nhiễm màu men răng / Răng thưa - Chỉ định thẩm mỹ', keywords: ['thẩm mỹ', 'phục hồi răng thẩm mỹ'] },
    { label: 'Phục hình răng sứ cũ hở bờ / đổi màu / viêm nướu quanh mão', keywords: ['răng sứ cũ'] },
    { label: 'Sâu men / Sâu ngà - Chỉ định trám thẩm mỹ Composite', keywords: ['trám răng'] },
    { label: 'Răng sâu vỡ lớn không thể bảo tồn - Chỉ định nhổ', keywords: ['nhổ răng', 'đau nhức'] },
    { label: 'Răng khôn mọc lệch / gây biến chứng - Chỉ định tiểu phẫu nhổ', keywords: ['nhổ răng', 'mọc lệch'] },
    { label: 'Cao răng / Mảng bám - Cần lấy cao răng định kỳ', keywords: ['cạo vôi', 'định kỳ'] },
    { label: 'Tình trạng răng miệng ổn định - Theo dõi định kỳ 6 tháng', keywords: ['định kỳ', 'tổng quát'] },
    { label: 'Đánh giá sau điều trị / Tái khám theo lịch hẹn', keywords: ['lịch hẹn', 'hướng dẫn'] },
  ];
  showDiagnosisSuggestions = false;
  readonly adultTeethUR = ADULT_TEETH_UR;
  readonly adultTeethUL = ADULT_TEETH_UL;
  readonly adultTeethLL = ADULT_TEETH_LL;
  readonly adultTeethLR = ADULT_TEETH_LR;

  readonly childTeethUR = CHILD_TEETH_UR;
  readonly childTeethUL = CHILD_TEETH_UL;
  readonly childTeethLL = CHILD_TEETH_LL;
  readonly childTeethLR = CHILD_TEETH_LR;

  alertVisible = true;

  // Dropdown chọn nhanh dịch vụ
  isDropdownOpen = false;
  searchKeyword = '';
  selectedTypeId: string | null = null;
  serviceTypes: CM_SERVICE_TYPE_ENTITY[] = [];
  cachedServices: CM_SERVICES_ENTITY[] = [];
  filteredServices: any[] = [];

  // Modal danh mục dịch vụ
  isServiceModalOpen = false;
  IsChange = false;
  modalSearchKeyword = '';
  selectedModalTypeId: string | null = null;
  temporarySelectedServices: any[] = [];
  filteredModalServices: any[] = [];

  // Bác sĩ điều trị & Trạng thái lưu
  selectedDoctor = '';
  listDoctors: CM_EMPLOYEE_ENTITY[] = [];
  saving = false;
  paymentLogs: FIN_TRANSACTION_ENTITY[] = [];
  isAdminBypass = false;

  // Chế độ hiển thị danh sách dịch vụ: 'card' (thẻ cảm ứng tối ưu <13 inch) hoặc 'table' (bảng chi tiết >=13 inch)
  treatmentViewMode: 'card' | 'table' = 'card';
  private isManualTreatmentViewMode = false;

  // Quản lý Phiếu Đồng Ý Thủ Thuật Nha Khoa ("Làm thủ thuật nào sẽ ký thủ thuật đó" & Ký hàng loạt)
  isConsentModalOpen = false;
  isConsentBatchMode = false;
  selectedTreatmentForConsent: ExtendedTreatmentDetail | null = null;

  // Tự động lưu nháp vào localStorage theo this.id (Debounce 1.8s + beforeunload + visibilitychange + ngOnDestroy)
  lastDraftSavedAt: Date | null = null;
  pendingRecoveryDraft: ExaminationDraftPayload | null = null;
  private isDestroyed = false;
  private draftSaveTrigger$ = new Subject<void>();
  private draftSaveSub?: Subscription;
  private baselineSnapshot = '';
  private draftCheckedOnInit = false;
  private isInitializingDraftBaseline = true;

  scrollToSection(sectionId: string): void {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  constructor(
    injector: Injector,
    private _customerService: CustomerServiceProxy,
    private _examinationService: ExaminationServiceProxy,
    private _serviceService: ServiceServiceProxy,
    private _serviceTypeService: ServiceTypeServiceProxy,
    private activeRoute: ActivatedRoute,
    private _employeeService: EmployeeServiceProxy,
    private _transactionService: TransactionServiceProxy,
    private _notifyService: NotifyService,
    private _router: Router,
    private _currencyPipe: CurrencyPipe,
    private _consentSyncService: ProcedureConsentSyncService,
    private medConsentService: MedConsentServiceProxy,
    private _examDraftService: ExaminationDraftService,
    private _emrPendingBadgeService: EmrPendingBadgeService
  ) {
    super(injector);
    this.id = this.getRouteParam('id');
  }

  ngOnInit(): void {
    this.syncTreatmentViewModeByViewport();
    this.loadData();
    this.initConsentSyncListeners();
    this.startDraftAutoSave();
  }

  get isEmrLocked(): boolean {
    const exam: any = this.examination;
    return !!(exam?.iS_EMR_LOCKED || exam?.isEmrLocked || Number(exam?.emR_SIGN_STATUS) === 1);
  }

  get emrSignStatus(): number {
    const exam: any = this.examination;
    return Number(exam?.emR_SIGN_STATUS ?? exam?.emrSignStatus ?? 0);
  }

  /**
   * Lắng nghe đồng bộ thời gian thực giữa Máy tính PC và Tablet/Điện thoại
   */
  private initConsentSyncListeners(): void {
    // 1. Khi máy tính gửi lệnh sang Tablet: nếu thiết bị này đang mở, modal tự động bung lên cho khách ký!
    this._consentSyncService.openModalOnTablet$.subscribe(consentData => {
      const row = this.treatmentDetails.find(d => d.tD_ID === consentData.treatmentDetailId);
      if (row) {
        row.consentData = consentData;
        this.openProcedureConsent(row);
      } else {
        const dummyRow = {
          tD_ID: consentData.treatmentDetailId,
          srV_NAME: consentData.procedureName,
          tD_TOOTH_NUMBER: consentData.toothNumber,
          consentData: consentData,
          consentStatus: consentData.status
        } as any;
        this.openProcedureConsent(dummyRow);
      }
      this.notify.info(`Có phiếu cam kết thủ thuật "${consentData.procedureName}" được gửi từ máy tính để khách hàng ký!`);
    });

    // 2. Khi khách hàng ký xong từ Tablet hoặc Điện thoại quét QR: tự động cập nhật ngay lập tức trên máy tính!
    this._consentSyncService.consentSignedSuccess$.subscribe(signedData => {
      const row = this.treatmentDetails.find(d => d.tD_ID === signedData.treatmentDetailId);
      if (row) {
        row.consentData = signedData;
        row.consentStatus = 'SIGNED';
        row.consentSignedAt = signedData.signedAt;
        this.notify.success(`Bệnh nhân đã ký thành công thủ thuật "${signedData.procedureName}"!`);
      }
    });
  }

  /**
   * Đóng popover giảm giá khi click ra ngoài
   */
  @HostListener('window:resize')
  onViewportResize(): void {
    if (!this.isManualTreatmentViewMode) {
      this.syncTreatmentViewModeByViewport();
    }
  }

  setTreatmentViewMode(mode: 'card' | 'table'): void {
    this.isManualTreatmentViewMode = true;
    this.treatmentViewMode = mode;
  }

  private syncTreatmentViewModeByViewport(): void {
    if (typeof window !== 'undefined') {
      this.treatmentViewMode = window.innerWidth >= 1280 ? 'table' : 'card';
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event?: MouseEvent): void {
    if (this.treatmentDetails && this.treatmentDetails.length) {
      this.treatmentDetails.forEach(d => {
        d.showDiscountPanel = false;
      });
    }
    const target = event?.target as HTMLElement | null;
    if (this.showChiefComplaintSuggestions && (!target || !target.closest('.chief-complaint-field'))) {
      this.showChiefComplaintSuggestions = false;
    }
    if (this.showClinicalSignSuggestions && (!target || !target.closest('.clinical-signs-field'))) {
      this.showClinicalSignSuggestions = false;
    }
    if (this.showDiagnosisSuggestions && (!target || !target.closest('.diagnosis-field'))) {
      this.showDiagnosisSuggestions = false;
    }
  }

  get attachmentCount(): number {
    return this.medicalAttachmentComp?.savedFiles?.length ?? 0;
  }

  openAttachmentsStudio(): void {
    this.medicalAttachmentComp?.expand();
    setTimeout(() => {
      this.scrollToSection('section-attachments');
    }, 60);
  }

  // =================================================================
  // KHỞI TẠO VÀ TẢI DỮ LIỆU
  // =================================================================
  loadData(): void {
    if (!this.id) {
      this.onSetCreateDT();
      this.saving = true;
      forkJoin({
        doctors: this._employeeService.cM_EMPLOYEE_DROPDOWNLIST('Bác Sĩ').pipe(catchError(() => of([]))),
        services: this._serviceService.cM_SERVICES_GetByType('', '').pipe(catchError(() => of([]))),
        serviceTypes: this._serviceTypeService.cM_SERVICES_GetAll().pipe(catchError(() => of([])))
      })
        .pipe(finalize(() => (this.saving = false)))
        .subscribe((res) => {
          if (this.isDestroyed) return;
          this.alertVisible = true;
          this.serviceTypes = res.serviceTypes || [];
          this.cachedServices = res.services || [];
          this.listDoctors = res.doctors || [];
          if (!this.selectedDoctor) {
            this.selectedDoctor = this.examination.exM_DOCTOR_ID = this.listDoctors.length > 0
              ? this.listDoctors.reduce((max, current) =>
                current.emP_NO > max.emP_NO ? current : max
              ).emP_ID
              : '';
          }
          setTimeout(() => this.selectCustomerModal?.show(), 80);
        });
      return;
    }

    if (this.id.startsWith('KH')) {
      this.onSetCreateDT();
      this.saving = true;
      forkJoin({
        customer: this._customerService.cM_CUSTOMER_GetById(this.id).pipe(catchError(() => of(new CM_CUSTOMER_ENTITY()))),
        doctors: this._employeeService.cM_EMPLOYEE_DROPDOWNLIST('Bác Sĩ').pipe(catchError(() => of([]))),
        services: this._serviceService.cM_SERVICES_GetByType('', '').pipe(catchError(() => of([]))),
        serviceTypes: this._serviceTypeService.cM_SERVICES_GetAll().pipe(catchError(() => of([])))
      })
        .pipe(finalize(() => (this.saving = false)))
        .subscribe((res) => {
          if (this.isDestroyed) return;
          this.patientInfo = res.customer;
          this.examination.exM_PATIENT_ID = this.id;
          this.alertVisible = true;
          this.serviceTypes = res.serviceTypes || [];
          this.cachedServices = res.services || [];
          this.listDoctors = res.doctors || [];
          if (!this.selectedDoctor) {
            this.selectedDoctor = this.examination.exM_DOCTOR_ID = this.listDoctors.length > 0
              ? this.listDoctors.reduce((max, current) =>
                current.emP_NO > max.emP_NO ? current : max
              ).emP_ID
              : '';
          }
          this.captureBaselineSnapshot();
          this.checkAndHandleDraftOnLoad();
        });
    } else if (this.id.startsWith('EXM')) {
      this.loadExaminationData(this.id);
    } else {
      this.notify.error('Không tồn tại ID');
    }
  }

  openSelectCustomerModal(): void {
    if (this.isEmrLocked) {
      return;
    }
    this.selectCustomerModal?.show();
  }

  onCustomerSelectedFromModal(customer: CM_CUSTOMER_ENTITY): void {
    if (!customer?.cuS_ID) {
      return;
    }
    this.id = customer.cuS_ID;
    this.patientInfo = customer;
    this.examination.exM_PATIENT_ID = customer.cuS_ID;

    this._customerService
      .cM_CUSTOMER_GetById(customer.cuS_ID)
      .pipe(catchError(() => of(customer)))
      .subscribe((fullCustomer) => {
        if (this.isDestroyed) return;
        this.patientInfo = fullCustomer || customer;
        this.captureBaselineSnapshot();
        this.checkAndHandleDraftOnLoad();
      });
  }

  loadExaminationData(id: string): void {
    this.saving = true;
    this.getTypeService();
    this.getDoctor();

    forkJoin({
      services: this._serviceService.cM_SERVICES_GetByType('', ''),
      examinationResult: this._examinationService.mED_EXAMINATION_GetById(id),
    })
      .pipe(finalize(() => (this.saving = false)))
      .subscribe({
        next: (res) => {
          if (this.isDestroyed) return;
          this.cachedServices = res.services || [];
          this.alertVisible = true;

          const result = res.examinationResult;
          if (!result) return;

          this.examination = result;
          if (this.examination.exM_DATE) {
            const parsedDate = new Date(this.examination.exM_DATE);
            if (!isNaN(parsedDate.getTime())) {
              this.invoiceCreationDate = parsedDate.toISOString().split('T')[0];
            }
          }

          // Map mảng dịch vụ chi tiết
          this.treatmentDetails = (result.treatmentDetails || []).map((dt: any) => {
            const unitPrice = Number(dt.tD_UNIT_PRICE || 0);
            const qty = Number(dt.tD_QUANTITY || 1);
            const discountAmt = Number(dt.tD_DISCOUNT_AMOUNT || 0);
            const finalPrice = Number(dt.tD_FINAL_PRICE || 0);
            const status = dt.tD_STATUS !== undefined ? dt.tD_STATUS : 0;

            const srvId = dt.tD_SRV_ID || '';
            const cached = this.cachedServices?.find(s => s.srV_ID === srvId);

            const discountPerUnit = qty > 0 ? Math.round(discountAmt / qty) : 0;
            const finalPricePerUnit = unitPrice - discountPerUnit;

            const row = new MED_TREATMENT_DETAIL_ENTITY() as ExtendedTreatmentDetail;
            row.tD_ID = dt.tD_ID;
            row.tD_EXM_ID = dt.tD_EXM_ID || this.examination.exM_ID;
            row.tD_SRV_ID = srvId;
            row.tD_TOOTH_NUMBER = dt.tD_TOOTH_NUMBER || dt.TD_TOOTH_NUMBER || '';
            row.tD_QUANTITY = qty;
            row.tD_UNIT_PRICE = unitPrice;
            row.tD_DISCOUNT_AMOUNT = discountAmt;
            row.tD_FINAL_PRICE = finalPrice;
            row.tD_STATUS = +status;
            row.tD_ASSIGNED_DOCTOR_ID = dt.tD_ASSIGNED_DOCTOR_ID;
            row.tD_WARRANTY_EXPIRED_DATE = dt.tD_WARRANTY_EXPIRED_DATE || '';
            row.tD_WARRANTY_START_DATE = dt.tD_WARRANTY_START_DATE || '';

            if (row.tD_STATUS === 2) {
              if (row.tD_WARRANTY_START_DATE && row.tD_WARRANTY_EXPIRED_DATE) {
                row.tD_HAS_WARRANTY = row.tD_WARRANTY_START_DATE !== row.tD_WARRANTY_EXPIRED_DATE;
              } else {
                row.tD_HAS_WARRANTY = false;
              }
            } else {
              row.tD_HAS_WARRANTY = cached ? (cached.haS_WARRANTY || false) : false;
            }

            row.srV_NAME = cached ? cached.srV_NAME : (dt.srV_NAME || 'Dịch vụ chỉ định');
            row.discountType = dt.discountType || 'VND';
            row.discountValue = Number(dt.discountValue || 0);
            row.tD_FINAL_PRICE_PER_UNIT = finalPricePerUnit;
            row.showDiscountPanel = false;
            row.displayPrice = unitPrice.toLocaleString('en-US');

            row.consenT_DOC_ID = dt.consenT_DOC_ID || dt.CONSENT_DOC_ID;
            row.consenT_STATUS = dt.consenT_STATUS || dt.CONSENT_STATUS;
            row.consenT_SIGNED_DT = dt.consenT_SIGNED_DT || dt.CONSENT_SIGNED_DT;
            row.iS_CONSENT_SIGNED = dt.iS_CONSENT_SIGNED || dt.IS_CONSENT_SIGNED || false;

            // Khôi phục trạng thái ký cam kết thủ thuật
            if (row.consenT_DOC_ID || row.iS_CONSENT_SIGNED) {
              row.consentStatus = 'SIGNED';
              row.consentSignedAt = row.consenT_SIGNED_DT
                ? (row.consenT_SIGNED_DT as any).toISO() || new Date().toISOString()
                : new Date().toISOString();
              row.consentData = {
                id: row.consenT_DOC_ID,
                consentCode: row.consenT_DOC_ID,
                status: 'SIGNED',
                isLocked: true,
                treatmentDetailId: row.tD_ID,
                examinationId: row.tD_EXM_ID,
                procedureName: row.srV_NAME,
                toothNumber: row.tD_TOOTH_NUMBER
              } as any;
            } else {
              row.consentStatus = 'NOT_SIGNED';
              row.consentData = undefined;
              row.consentSignedAt = undefined;
              row.consentRefusalReason = undefined;
            }

            return row;
          });

          // Tách phần "Giảm giá thêm" tổng
          const totalRowDiscount = this.treatmentDetails.reduce((sum, item) => sum + Number(item.tD_DISCOUNT_AMOUNT || 0), 0);
          const totalInvoiceDiscount = Number(this.examination.exM_TOTAL_DISCOUNT || 0);
          this.globalDiscountValue = (totalInvoiceDiscount - totalRowDiscount) > 0 ? (totalInvoiceDiscount - totalRowDiscount) : 0;
          this.globalDiscountType = 'VND';

          this.selectedDoctor = this.examination.exM_DOCTOR_ID;
          this.treatmentPlanLogs = result.treatmentPlans || [];
          this.getCustomer(this.examination.exM_PATIENT_ID);
          this.getPaymentLogs();
          this.calculateInvoice();
          this.captureBaselineSnapshot();
          this.checkAndHandleDraftOnLoad();
        },
        error: () => {
          this.notify.error('Lỗi tải dữ liệu phiếu khám');
        }
      });
  }

  // =================================================================
  // MODAL CHỌN DỊCH VỤ DỮ LIỆU LỚN
  // =================================================================
  openServiceModal(): void {
    if (this.isEmrLocked) {
      return;
    }
    this.isServiceModalOpen = true;
    this.modalSearchKeyword = '';
    this.selectedModalTypeId = null;
    this.temporarySelectedServices = [];
    this.filterModalServices();
  }

  closeServiceModal(): void {
    this.isServiceModalOpen = false;
  }

  selectModalType(typeId: string | null): void {
    this.selectedModalTypeId = typeId;
    this.filterModalServices();
  }

  filterModalServices(): void {
    const keyword = (this.modalSearchKeyword || '').trim().toLowerCase();
    let targetServices = this.cachedServices || [];

    if (this.selectedModalTypeId !== null) {
      targetServices = targetServices.filter(s => s.srV_TYPEID === this.selectedModalTypeId);
    }

    if (keyword) {
      this.filteredModalServices = targetServices.filter(srv => {
        const name = (srv.srV_NAME || '').toLowerCase();
        const code = (srv.srV_CODE || '').toLowerCase();
        return name.includes(keyword) || code.includes(keyword);
      });
    } else {
      this.filteredModalServices = [...targetServices];
    }
  }

  toggleSelectService(srv: any): void {
    const index = this.temporarySelectedServices.findIndex(x => x.srV_ID === srv.srV_ID);
    if (index > -1) {
      this.temporarySelectedServices.splice(index, 1);
    } else {
      this.temporarySelectedServices.push(srv);
    }
  }

  isServiceSelectedInModal(srv: any): boolean {
    return this.temporarySelectedServices.some(x => x.srV_ID === srv.srV_ID);
  }

  applySelectedServices(): void {
    this.temporarySelectedServices.forEach(srv => {
      const isAlreadyExist = this.treatmentDetails.some(x => x.tD_SRV_ID === srv.srV_ID);
      if (!isAlreadyExist) {
        this.addNewServiceRow(srv.srV_ID, srv.srV_NAME, srv.srV_PRICE, srv.haS_WARRANTY);
      }
    });
    this.closeServiceModal();
  }

  // =================================================================
  // SƠ ĐỒ CHỌN RĂNG (DENTAL TOOTH CHART)
  // =================================================================
  get isToothChartReadOnly(): boolean {
    return this.isEmrLocked || (this.selectedRowForTooth != null && +this.selectedRowForTooth.tD_STATUS !== 0);
  }

  openToothChart(row: any): void {
    this.selectedRowForTooth = row;
    this.parseToothSelectionString(row?.tD_TOOTH_NUMBER);
    this.isToothModalOpen = true;
  }

  closeToothChart(): void {
    const readOnly = this.isToothChartReadOnly;
    this.isToothModalOpen = false;
    this.selectedRowForTooth = null;
    if (!readOnly) {
      this.scheduleDraftSave();
    }
  }

  parseToothSelectionString(toothStr: string | null | undefined): void {
    this.selectedTeethList = [];
    this.toothSurfacesMap = {};
    this.activeToothForSurface = null;

    if (!toothStr || !toothStr.trim()) {
      this.updateAvailableSurfaces();
      return;
    }

    const regex = /R?(\d+)(?:\s*\(([^)]+)\))?/gi;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(toothStr)) !== null) {
      const toothNum = parseInt(match[1], 10);
      if (!isNaN(toothNum)) {
        if (!this.selectedTeethList.includes(toothNum)) {
          this.selectedTeethList.push(toothNum);
        }

        if (match[2]) {
          const normalized = match[2]
            .split(',')
            .map(s => this.normalizeSurfaceCode(s))
            .filter(s => s.length > 0);
          this.toothSurfacesMap[toothNum] = Array.from(new Set(normalized));
        } else if (!this.toothSurfacesMap[toothNum]) {
          this.toothSurfacesMap[toothNum] = [];
        }
      }
    }

    if (this.selectedTeethList.length > 0) {
      this.activeToothForSurface = this.selectedTeethList[0];
      const hasChildTooth = this.selectedTeethList.some(t => FdiToothConstants.isDeciduous(String(t)));
      this.toothType = hasChildTooth ? 'MIXED' : 'ADULT';
    }
    this.updateAvailableSurfaces();
  }

  selectUpperJaw(): void {
    if (!this.selectedRowForTooth || this.isToothChartReadOnly) return;
    const upperTeeth = this.toothType === 'ADULT'
      ? [...this.adultTeethUR, ...this.adultTeethUL]
      : [...this.adultTeethUR, ...this.adultTeethUL, ...this.childTeethUR, ...this.childTeethUL];
    this.mergeSelectedTeeth(upperTeeth);
  }

  selectLowerJaw(): void {
    if (!this.selectedRowForTooth || this.isToothChartReadOnly) return;
    const lowerTeeth = this.toothType === 'ADULT'
      ? [...this.adultTeethLR, ...this.adultTeethLL]
      : [...this.adultTeethLR, ...this.adultTeethLL, ...this.childTeethLR, ...this.childTeethLL];
    this.mergeSelectedTeeth(lowerTeeth);
  }

  selectAllTeeth(): void {
    if (!this.selectedRowForTooth || this.isToothChartReadOnly) return;
    const allTeeth = this.toothType === 'ADULT'
      ? [...this.adultTeethUR, ...this.adultTeethUL, ...this.adultTeethLR, ...this.adultTeethLL]
      : [
          ...this.adultTeethUR, ...this.adultTeethUL,
          ...this.childTeethUR, ...this.childTeethUL,
          ...this.childTeethLR, ...this.childTeethLL,
          ...this.adultTeethLR, ...this.adultTeethLL,
        ];
    this.mergeSelectedTeeth(allTeeth);
  }

  clearSelectedTeeth(): void {
    if (this.isToothChartReadOnly) return;
    this.selectedTeethList = [];
    this.toothSurfacesMap = {};
    this.activeToothForSurface = null;
    this.updateAvailableSurfaces();

    if (this.selectedRowForTooth) {
      this.selectedRowForTooth.tD_TOOTH_NUMBER = '';
      this.selectedRowForTooth.tD_QUANTITY = 1;
      this.onQuantityChange(this.selectedRowForTooth);
    }
    this.closeToothChart();
  }

  /**
   * Rút gọn hiển thị danh sách răng cho bác sĩ dễ quan sát (Toàn hàm / Hàm trên / Hàm dưới),
   * dữ liệu gốc item.tD_TOOTH_NUMBER vẫn giữ nguyên để lưu DB và xem chi tiết qua tooltip.
   */
  formatToothDisplay(toothStr: string | null | undefined): string {
    const raw = (toothStr || '').trim();
    if (!raw) {
      return this.l('Chưa chọn');
    }

    const tokens = raw.split(',').map(t => t.trim()).filter(Boolean);
    const toothNums = tokens
      .map(t => {
        const m = t.match(/\d+/);
        return m ? parseInt(m[0], 10) : NaN;
      })
      .filter(n => !isNaN(n));

    if (toothNums.length === 0) {
      return raw;
    }

    const numSet = new Set<number>(toothNums);
    const hasAll = (arr: number[]) => arr.every(n => numSet.has(n));

    const adultUpper = [...this.adultTeethUR, ...this.adultTeethUL];
    const adultLower = [...this.adultTeethLR, ...this.adultTeethLL];
    const childUpper = [...this.childTeethUR, ...this.childTeethUL];
    const childLower = [...this.childTeethLR, ...this.childTeethLL];

    const isAdultUpper = hasAll(adultUpper);
    const isAdultLower = hasAll(adultLower);
    const isChildUpper = hasAll(childUpper);
    const isChildLower = hasAll(childLower);

    const parts: string[] = [];
    const consumed = new Set<number>();

    if (isAdultUpper && isAdultLower) {
      parts.push(this.l('Toàn hàm (32 răng)'));
      adultUpper.forEach(n => consumed.add(n));
      adultLower.forEach(n => consumed.add(n));
    } else {
      if (isAdultUpper) {
        parts.push(this.l('Hàm trên (16 răng)'));
        adultUpper.forEach(n => consumed.add(n));
      }
      if (isAdultLower) {
        parts.push(this.l('Hàm dưới (16 răng)'));
        adultLower.forEach(n => consumed.add(n));
      }
    }

    if (isChildUpper && isChildLower) {
      parts.push(this.l('Toàn hàm sữa (20 răng)'));
      childUpper.forEach(n => consumed.add(n));
      childLower.forEach(n => consumed.add(n));
    } else {
      if (isChildUpper) {
        parts.push(this.l('Hàm trên sữa (10 răng)'));
        childUpper.forEach(n => consumed.add(n));
      }
      if (isChildLower) {
        parts.push(this.l('Hàm dưới sữa (10 răng)'));
        childLower.forEach(n => consumed.add(n));
      }
    }

    const remainingTokens = tokens.filter(t => {
      const m = t.match(/\d+/);
      const n = m ? parseInt(m[0], 10) : NaN;
      return isNaN(n) || !consumed.has(n);
    });

    if (parts.length > 0) {
      if (remainingTokens.length > 0) {
        const extra = remainingTokens.length > 4
          ? `${remainingTokens.slice(0, 4).join(', ')} (+${remainingTokens.length - 4})`
          : remainingTokens.join(', ');
        parts.push(extra);
      }
      return parts.join(' • ');
    }

    if (tokens.length > 5) {
      return `${tokens.slice(0, 4).join(', ')} (+${tokens.length - 4} ${this.l('răng')})`;
    }

    return raw;
  }

  toothSurfacesMap: { [tooth: number]: string[] } = {};
  selectedTeethList: number[] = [];
  activeToothForSurface: number | null = null;

  // Hỗ trợ nhấn giữ & kéo lướt trái/phải khung sơ đồ răng (cả Mobile touch lẫn chuột)
  isToothChartGrabbing = false;
  private isToothChartDragging = false;
  private toothChartDragMoved = false;
  private toothChartDragStartX = 0;
  private toothChartDragStartScrollLeft = 0;
  private suppressNextToothClick = false;

  onToothChartPointerDown(event: PointerEvent): void {
    const el = event.currentTarget as HTMLElement | null;
    if (!el) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    this.isToothChartDragging = true;
    this.toothChartDragMoved = false;
    this.toothChartDragStartX = event.clientX;
    this.toothChartDragStartScrollLeft = el.scrollLeft;
  }

  onToothChartPointerMove(event: PointerEvent): void {
    if (!this.isToothChartDragging) return;
    const el = event.currentTarget as HTMLElement | null;
    if (!el) return;

    const deltaX = event.clientX - this.toothChartDragStartX;
    if (!this.toothChartDragMoved && Math.abs(deltaX) > 6) {
      this.toothChartDragMoved = true;
      this.isToothChartGrabbing = true;
    }

    if (this.toothChartDragMoved && event.pointerType !== 'touch') {
      el.scrollLeft = this.toothChartDragStartScrollLeft - deltaX;
    }
  }

  onToothChartPointerUp(): void {
    if (!this.isToothChartDragging) return;
    if (this.toothChartDragMoved) {
      this.suppressNextToothClick = true;
      setTimeout(() => {
        this.suppressNextToothClick = false;
      }, 80);
    }
    this.isToothChartDragging = false;
    this.toothChartDragMoved = false;
    this.isToothChartGrabbing = false;
  }

  isAnteriorTooth(tooth: number): boolean {
    const pos = tooth % 10;
    return pos >= 1 && pos <= 3;
  }

  isUpperJaw(tooth: number): boolean {
    const quad = Math.floor(tooth / 10);
    return quad === 1 || quad === 2 || quad === 5 || quad === 6;
  }

  isPatientRightSide(tooth: number): boolean {
    const quad = Math.floor(tooth / 10);
    return quad === 1 || quad === 4 || quad === 5 || quad === 8;
  }

  private normalizeSurfaceCode(raw: string): string {
    const upper = raw.trim().toUpperCase();
    switch (upper) {
      case 'O':
      case 'N':
        return 'N';
      case 'F':
      case 'B':
      case 'NG':
        return 'Ng';
      case 'P':
      case 'L':
      case 'T':
        return 'T';
      case 'M':
      case 'G':
        return 'G';
      case 'D':
      case 'X':
        return 'X';
      default:
        return raw.trim();
    }
  }

  getTopSurfaceCode(tooth: number): string {
    return this.isUpperJaw(tooth) ? 'Ng' : 'T';
  }

  getTopSurfaceShort(tooth: number): string {
    return this.isUpperJaw(tooth) ? 'Ngoài' : 'Trong';
  }

  getBottomSurfaceCode(tooth: number): string {
    return this.isUpperJaw(tooth) ? 'T' : 'Ng';
  }

  getBottomSurfaceShort(tooth: number): string {
    return this.isUpperJaw(tooth) ? 'Trong' : 'Ngoài';
  }

  getLeftSurfaceCode(tooth: number): string {
    return this.isPatientRightSide(tooth) ? 'X' : 'G';
  }

  getRightSurfaceCode(tooth: number): string {
    return this.isPatientRightSide(tooth) ? 'G' : 'X';
  }

  getAvailableSurfaces(tooth: number): { code: string; shortLabel: string }[] {
    const isAnt = this.isAnteriorTooth(tooth);
    const surfaces: { code: string; shortLabel: string }[] = [
      { code: 'Ng', shortLabel: 'Mặt ngoài' },
      { code: 'T', shortLabel: 'Mặt trong' },
      { code: 'G', shortLabel: 'Mặt gần' },
      { code: 'X', shortLabel: 'Mặt xa' }
    ];

    // Chỉ răng hàm (4-8) mới thêm Mặt nhai (N)
    if (!isAnt) {
      surfaces.unshift({ code: 'N', shortLabel: 'Mặt nhai' });
    }
    return surfaces;
  }

  toggleTooth(t: number): void {
    if (this.suppressNextToothClick) {
      return;
    }
    const idx = this.selectedTeethList.indexOf(t);
    if (this.isToothChartReadOnly) {
      if (idx > -1) {
        this.activeToothForSurface = t;
        this.updateAvailableSurfaces();
      }
      return;
    }
    if (idx > -1) {
      if (this.activeToothForSurface !== t) {
        this.activeToothForSurface = t;
        this.updateAvailableSurfaces();
        return;
      }
      this.selectedTeethList.splice(idx, 1);
      delete this.toothSurfacesMap[t];
      this.activeToothForSurface = this.selectedTeethList.length > 0
        ? this.selectedTeethList[this.selectedTeethList.length - 1]
        : null;
    } else {
      this.selectedTeethList.push(t);
      this.toothSurfacesMap[t] = [];
      this.activeToothForSurface = t;
    }
    this.updateAvailableSurfaces();
    this.syncToothSelectionString();
  }

  deselectTooth(t: number, event?: Event): void {
    event?.stopPropagation();
    if (this.isToothChartReadOnly) return;
    const idx = this.selectedTeethList.indexOf(t);
    if (idx === -1) return;

    this.selectedTeethList.splice(idx, 1);
    delete this.toothSurfacesMap[t];
    if (this.activeToothForSurface === t) {
      this.activeToothForSurface = this.selectedTeethList.length > 0
        ? this.selectedTeethList[this.selectedTeethList.length - 1]
        : null;
    }
    this.updateAvailableSurfaces();
    this.syncToothSelectionString();
  }

  getToothSummaryLabel(t: number): string {
    const surfaces = this.toothSurfacesMap[t] || [];
    return surfaces.length > 0 ? `R${t} (${surfaces.join(', ')})` : `R${t}`;
  }

  isSelected(t: number): boolean {
    return this.selectedTeethList.includes(t);
  }

  getToothSurfaces(t: number): string[] {
    return this.toothSurfacesMap[t] || [];
  }

  hasSurface(t: number, code: string): boolean {
    return (this.toothSurfacesMap[t] || []).includes(code);
  }

  toggleSurface(t: number, code: string): void {
    if (!t || this.isToothChartReadOnly) return;
    const current = this.toothSurfacesMap[t] ? [...this.toothSurfacesMap[t]] : [];
    const idx = current.indexOf(code);

    if (idx > -1) {
      current.splice(idx, 1);
    } else {
      current.push(code);
    }

    // Gán object mới để Angular kích hoạt re-render ngay lập tức cho cả SVG, Chip và Mini-diagram
    this.toothSurfacesMap = {
      ...this.toothSurfacesMap,
      [t]: current
    };

    this.syncToothSelectionString();
  }

  selectAllSurfacesForTooth(t: number): void {
    const allCodes = this.getAvailableSurfaces(t).map(x => x.code);
    const current = this.toothSurfacesMap[t] || [];
    this.toothSurfacesMap[t] = current.length === allCodes.length ? [] : allCodes;
    this.syncToothSelectionString();
  }

  syncToothSelectionString(shouldSyncQuantity = true): void {
    if (!this.selectedRowForTooth) return;

    const sortedTeeth = this.selectedTeethList.slice().sort((a, b) => a - b);
    const formatted = sortedTeeth
      .map(t => {
        const surfaces = this.toothSurfacesMap[t] || [];
        return surfaces.length > 0 ? `R${t} (${surfaces.join(', ')})` : `R${t}`;
      })
      .join(', ');

    this.selectedRowForTooth.tD_TOOTH_NUMBER = formatted;

    if (shouldSyncQuantity) {
      this.selectedRowForTooth.tD_QUANTITY = sortedTeeth.length > 0 ? sortedTeeth.length : 1;
      this.onQuantityChange(this.selectedRowForTooth);
    }
  }

  trackBySurfaceCode(index: number, item: { code: string; shortLabel: string }): string {
    return item.code;
  }

  // Hàm cập nhật danh sách nút mỗi khi đổi răng đang chọn
  updateAvailableSurfaces(): void {
    if (!this.activeToothForSurface) {
      this.availableSurfaces = [];
      return;
    }
    this.availableSurfaces = this.getAvailableSurfaces(this.activeToothForSurface);
  }

  private mergeSelectedTeeth(newTeeth: number[]): void {
    if (!this.selectedRowForTooth) return;

    const resultSet = new Set<number>([...this.selectedTeethList, ...newTeeth]);
    this.selectedTeethList = Array.from(resultSet).sort((a, b) => a - b);

    newTeeth.forEach(t => {
      if (!this.toothSurfacesMap[t]) {
        this.toothSurfacesMap[t] = [];
      }
    });

    if (!this.activeToothForSurface && this.selectedTeethList.length > 0) {
      this.activeToothForSurface = this.selectedTeethList[0];
    }

    this.updateAvailableSurfaces();
    this.syncToothSelectionString(true);
  }

  // =================================================================
  // ĐỘNG CƠ TÍNH TOÁN TÀI CHÍNH & HOÁ ĐƠN (FINANCIAL ENGINE)
  // =================================================================
  executeRowFinancialCalculation(item: ExtendedTreatmentDetail, triggerSource: FinancialTriggerSource): void {
    if (!item) return;

    const qty = Number(item.tD_QUANTITY || 0);
    const unitPrice = Number(item.tD_UNIT_PRICE || 0);

    item.discountType = item.discountType || 'VND';
    item.discountValue = Number(item.discountValue) || 0;

    switch (triggerSource) {
      case 'UNIT_PRICE':
      case 'QUANTITY':
      case 'DISCOUNT': {
        let discountPerUnit = 0;
        if (item.discountType === 'PERCENT') {
          if (item.discountValue > 100) item.discountValue = 100;
          discountPerUnit = Math.round(unitPrice * (item.discountValue / 100));
        } else {
          if (item.discountValue > unitPrice) item.discountValue = unitPrice;
          discountPerUnit = item.discountValue;
        }

        item.tD_FINAL_PRICE_PER_UNIT = unitPrice - discountPerUnit;
        item.tD_FINAL_PRICE = item.tD_FINAL_PRICE_PER_UNIT * qty;
        item.tD_DISCOUNT_AMOUNT = discountPerUnit * qty;
        break;
      }
      case 'FINAL_PER_UNIT': {
        if (item.tD_FINAL_PRICE_PER_UNIT > unitPrice) item.tD_FINAL_PRICE_PER_UNIT = unitPrice;
        if (item.tD_FINAL_PRICE_PER_UNIT < 0) item.tD_FINAL_PRICE_PER_UNIT = 0;

        item.tD_FINAL_PRICE = item.tD_FINAL_PRICE_PER_UNIT * qty;
        const diffDiscountPerUnit = unitPrice - item.tD_FINAL_PRICE_PER_UNIT;
        item.tD_DISCOUNT_AMOUNT = diffDiscountPerUnit * qty;

        if (item.discountType === 'PERCENT') {
          item.discountValue = unitPrice > 0 ? Math.round((diffDiscountPerUnit / unitPrice) * 100) : 0;
        } else {
          item.discountValue = diffDiscountPerUnit;
        }
        break;
      }
    }

    this.calculateInvoice();
  }

  calculateInvoice(): void {
    // A. Tổng chưa giảm
    this.totalRawBeforeDiscount = this.treatmentDetails.reduce((sum, item) => {
      return sum + (Number(item.tD_UNIT_PRICE || 0) * Number(item.tD_QUANTITY || 0));
    }, 0);

    // B. Tổng giảm trực tiếp từ các dòng
    const totalRowDiscountAmount = this.treatmentDetails.reduce((sum, item) => {
      return sum + Number(item.tD_DISCOUNT_AMOUNT || 0);
    }, 0);

    // C. Tổng sau khi đã trừ giảm giá dòng
    this.subTotal = this.treatmentDetails.reduce((sum, item) => {
      return sum + Number(item.tD_FINAL_PRICE || 0);
    }, 0);

    // D. Giảm giá thêm toàn hóa đơn (Global Discount)
    this.globalDiscountType = this.globalDiscountType || 'VND';
    this.globalDiscountValue = Number(this.globalDiscountValue) || 0;

    let invoiceGlobalDiscountAmount = 0;
    if (this.globalDiscountType === 'PERCENT') {
      if (this.globalDiscountValue > 100) this.globalDiscountValue = 100;
      invoiceGlobalDiscountAmount = Math.round(this.subTotal * (this.globalDiscountValue / 100));
    } else {
      if (this.globalDiscountValue > this.subTotal) this.globalDiscountValue = this.subTotal;
      invoiceGlobalDiscountAmount = this.globalDiscountValue;
    }

    // E. Tổng giá giảm = Dòng + Hoá đơn
    this.examination.exM_TOTAL_DISCOUNT = totalRowDiscountAmount + invoiceGlobalDiscountAmount;

    // F. Tổng tiền phải thu
    this.examination.exM_FINAL_AMOUNT = this.totalRawBeforeDiscount - this.examination.exM_TOTAL_DISCOUNT;
    if (this.examination.exM_FINAL_AMOUNT < 0) this.examination.exM_FINAL_AMOUNT = 0;

    // G. Đồng bộ công nợ
    this.debtAmount = this.examination.exM_FINAL_AMOUNT - (this.examination.totaL_PAID || 0);
    this.scheduleDraftSave();
  }

  onGlobalDiscountValueChange(value: string): void {
    this.globalDiscountValue = this.parseFormattedNumber(value);
    this.calculateInvoice();
  }

  onGlobalDiscountTypeChange(): void {
    this.globalDiscountValue = 0;
    this.calculateInvoice();
  }

  addNewServiceRow(srvId: string, srvName: string, price: number, hasWarranty: boolean): void {
    const tempId = `TD_TEMP_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const newDetail: ExtendedTreatmentDetail = {
      tD_ID: tempId,
      tD_EXM_ID: this.examination?.exM_ID || '',
      tD_SRV_ID: srvId,
      srV_NAME: srvName,
      tD_TOOTH_NUMBER: '',
      tD_QUANTITY: 1,
      tD_UNIT_PRICE: price,
      tD_DISCOUNT_AMOUNT: 0,
      tD_FINAL_PRICE_PER_UNIT: price,
      tD_FINAL_PRICE: price,
      tD_ASSIGNED_DOCTOR_ID: this.examination.exM_DOCTOR_ID,
      tD_STATUS: 0,
      discountType: 'VND',
      discountValue: 0,
      showDiscountPanel: false,
      tD_WARRANTY_EXPIRED_DATE: '',
      tD_WARRANTY_START_DATE: '',
      tD_HAS_WARRANTY: hasWarranty,
      consentStatus: 'NOT_SIGNED'
    } as any as ExtendedTreatmentDetail;

    this.treatmentDetails.push(newDetail);
    this.calculateInvoice();
  }

  onSearchFocus(): void {
    this.isDropdownOpen = true;
    this.filterServices();
  }

  filterServices(): void {
    const keyword = this.searchKeyword.toLowerCase().trim();
    const rawFiltered = this.cachedServices.filter(srv => {
      const matchesType = this.selectedTypeId ? srv.srV_TYPEID === this.selectedTypeId : true;
      const matchesKeyword = keyword
        ? (srv.srV_NAME.toLowerCase().includes(keyword) || srv.srV_CODE.toLowerCase().includes(keyword))
        : true;
      return matchesType && matchesKeyword;
    });
    this.filteredServices = rawFiltered.slice(0, 10);
  }

  filterByServiceType(typeId: string | null): void {
    this.selectedTypeId = typeId;
    this.filterServices();
  }

  selectService(srv: any): void {
    this.addNewServiceRow(srv.srV_ID, srv.srV_NAME, srv.srV_PRICE, srv.haS_WARRANTY);
    this.searchKeyword = '';
    this.selectedTypeId = null;
    this.isDropdownOpen = false;
  }

  removeRow(index: number): void {
    if (this.isEmrLocked) {
      return;
    }
    this.treatmentDetails.splice(index, 1);
    this.calculateInvoice();
  }

  // =================================================================
  // LƯU PHIẾU KHÁM & BACKEND SYNC
  // =================================================================
  onSaveExamination(): void {
    if (this.isEmrLocked) {
      this.notify.warn('Phiếu khám đã được khóa, không thể chỉnh sửa.');
      return;
    }
    this.calculateInvoice();

    if (!this.examination.exM_PATIENT_ID) {
      this.notify.error('Vui lòng chọn khách hàng trước khi lưu phiếu!');
      return;
    }
    if (this.treatmentDetails.length === 0) {
      this.notify.error('Vui lòng chỉ định ít nhất một dịch vụ hoặc răng điều trị!');
      return;
    }
    if (this.medicalAttachmentComp?.hasActiveUploads) {
      this.notify.warn('Vui lòng chờ tệp đính kèm tải lên hoàn tất trước khi lưu phiếu!');
      return;
    }

    this.saving = true;

    const formattedDetails = this.treatmentDetails.map((item) => {
      const detail = new MED_TREATMENT_DETAIL_ENTITY();
      detail.tD_QUANTITY = Number(item.tD_QUANTITY || 0);
      detail.tD_UNIT_PRICE = Number(item.tD_UNIT_PRICE || 0);
      detail.tD_DISCOUNT_AMOUNT = Number(item.tD_DISCOUNT_AMOUNT || 0);
      detail.tD_FINAL_PRICE = Number(item.tD_FINAL_PRICE || 0);
      detail.discountType = Number(item.discountValue || 0) > 0 ? item.discountType : '';
      detail.discountValue = Number(item.discountValue || 0);
      detail.tD_STATUS = item.tD_STATUS !== undefined ? Number(item.tD_STATUS) : 0;
      detail.tD_ID = item.tD_ID || '';
      detail.tD_EXM_ID = item.tD_EXM_ID || this.examination.exM_ID;
      detail.tD_SRV_ID = item.tD_SRV_ID;
      detail.tD_TOOTH_NUMBER = item.tD_TOOTH_NUMBER;
      detail.tD_ASSIGNED_DOCTOR_ID = item.tD_ASSIGNED_DOCTOR_ID;
      detail.tD_WARRANTY_EXPIRED_DATE = item.tD_WARRANTY_EXPIRED_DATE;
      detail.tD_WARRANTY_START_DATE = item.tD_WARRANTY_START_DATE;
      return detail;
    });

    // Đảm bảo nếu bác sĩ đang nhập dở mốc kế hoạch trong form <app-treatment-plan> sẽ tự động lưu kèm
    this.treatmentPlanComp?.flushPendingDraftIfOpen();

    this.examination.treatmentDetails = formattedDetails as any;
    const pendingDraftPlans = [...(this.treatmentPlanLogs || [])];
    if (!this.examination.exM_ID) {
      this.examination.treatmentPlans = pendingDraftPlans;
    }
    this.examination.exM_DATE = this.invoiceCreationDate.toString();
    this.examination.makeR_ID = this.appSession.user.userName;
    this.examination.exM_DOCTOR_ID = this.selectedDoctor;
    this.examination.exM_TOTAL_RAW = this.totalRawBeforeDiscount;
    this.examination.exM_SUB_TOTAL = this.subTotal;

    if (!this.examination.exM_ID) {
      this._examinationService
        .mED_EXAMINATION_Ins(this.examination)
        .pipe(finalize(() => (this.saving = false)))
        .subscribe({
          next: async (result) => {
            if (result.result === '0') {
              this._examDraftService.clearDraft(this.appSession.userId, this.id);
              this.pendingRecoveryDraft = null;
              this.lastDraftSavedAt = null;
              this.examination.exM_CODE = result.ids;
              this.examination.exM_ID = result.id;
              if (this.examination.exM_ID) {
                if (this.medicalAttachmentComp) {
                  try {
                    await this.medicalAttachmentComp.bindSessionFilesToExm(this.examination.exM_ID);
                  } catch (e) {
                    console.error('Lỗi liên kết tệp đính kèm với phiếu khám:', e);
                  }
                }
                this.ensureDraftPlansSaved(this.examination.exM_ID, pendingDraftPlans);
              }
              this.captureBaselineSnapshot();
              this._emrPendingBadgeService.refresh();
              this.notify.success(this.l('Thêm mới phiếu điều trị thành công'));
            } else {
              this.notify.error('Thêm mới thất bại!.' + result.errorDesc);
            }
          },
          error: (err) => {
            this.notify.error('Đã xảy ra lỗi hệ thống trong quá trình lưu dữ liệu!');
            console.error('Lỗi API Insert Examination:', err);
          }
        });
    } else {
      this._examinationService
        .mED_EXAMINATION_Upd(this.examination)
        .pipe(finalize(() => (this.saving = false)))
        .subscribe({
          next: (result) => {
            if (result.result === '0') {
              this._examDraftService.clearDraft(this.appSession.userId, this.id);
              this.pendingRecoveryDraft = null;
              this.lastDraftSavedAt = null;
              this.captureBaselineSnapshot();
              this._emrPendingBadgeService.refresh();
              this.notify.success(this.l('Chỉnh sửa phiếu điều trị thành công'));
            } else {
              this.notify.error('Chỉnh sửa thất bại!.' + result.errorDesc);
            }
          },
          error: (err) => {
            this.notify.error('Đã xảy ra lỗi hệ thống trong quá trình lưu dữ liệu!');
            console.error('Lỗi API Update Examination:', err);
          }
        });
    }
  }

  onTreatmentPlansChange(plans: MED_TREATMENT_PLAN_LOG_ENTITY[]): void {
    this.treatmentPlanLogs = plans || [];
    this.scheduleDraftSave();
  }

  openChiefComplaintSuggestions(): void {
    if (this.isEmrLocked) {
      return;
    }
    this.showChiefComplaintSuggestions = true;
  }

  closeChiefComplaintSuggestions(): void {
    this.showChiefComplaintSuggestions = false;
  }

  get selectedChiefComplaintCount(): number {
    return this.chiefComplaintSuggestions.filter(s => this.isChiefComplaintSelected(s)).length;
  }

  private parseChiefComplaintItems(): string[] {
    const raw = (this.examination?.exM_CHIEF_COMPLAINT || '').trim();
    if (!raw) {
      return [];
    }
    return raw
      .split(/[\n,;]+/)
      .map(item => item.trim())
      .filter(Boolean);
  }

  isChiefComplaintSelected(suggestion: string): boolean {
    const target = suggestion.trim().toLowerCase();
    return this.parseChiefComplaintItems().some(item => item.toLowerCase() === target);
  }

  toggleChiefComplaintSuggestion(suggestion: string): void {
    if (!this.examination) {
      return;
    }
    const items = this.parseChiefComplaintItems();
    const target = suggestion.trim().toLowerCase();
    const existingIndex = items.findIndex(item => item.toLowerCase() === target);

    if (existingIndex >= 0) {
      items.splice(existingIndex, 1);
    } else {
      items.push(suggestion);
    }

    this.examination.exM_CHIEF_COMPLAINT = items.join(', ');
    this.scheduleDraftSave();
  }

  openClinicalSignSuggestions(): void {
    if (this.isEmrLocked) {
      return;
    }
    this.syncClinicalSignLocationsFromText();
    this.showClinicalSignSuggestions = true;
  }

  closeClinicalSignSuggestions(): void {
    this.showClinicalSignSuggestions = false;
  }

  get selectedClinicalSignCount(): number {
    return this.clinicalSignSuggestions.filter((_, idx) => this.isClinicalSignSelected(idx)).length;
  }

  private parseClinicalSignLines(): string[] {
    const raw = (this.examination?.exM_CLINICAL_SIGNS || '').trim();
    if (!raw) {
      return [];
    }
    return raw
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(Boolean);
  }

  private formatClinicalSignLine(index: number): string {
    const base = this.clinicalSignSuggestions[index];
    const loc = (this.clinicalSignToothLocations[index] || '').trim();
    return loc ? `${base} (${loc})` : base;
  }

  private findClinicalSignLineIndex(lines: string[], suggestion: string): number {
    const target = suggestion.trim().toLowerCase();
    return lines.findIndex(line => {
      const normalized = line.toLowerCase();
      return normalized === target || normalized.startsWith(`${target} (`);
    });
  }

  private syncClinicalSignLocationsFromText(): void {
    const lines = this.parseClinicalSignLines();
    this.clinicalSignSuggestions.forEach((suggestion, idx) => {
      const lineIdx = this.findClinicalSignLineIndex(lines, suggestion);
      if (lineIdx >= 0) {
        const line = lines[lineIdx];
        const rest = line.slice(suggestion.length).trim();
        if (rest.startsWith('(') && rest.endsWith(')')) {
          this.clinicalSignToothLocations[idx] = rest.slice(1, -1).trim();
        }
      }
    });
  }

  isClinicalSignSelected(index: number): boolean {
    const lines = this.parseClinicalSignLines();
    return this.findClinicalSignLineIndex(lines, this.clinicalSignSuggestions[index]) >= 0;
  }

  toggleClinicalSignSuggestion(index: number): void {
    if (!this.examination) {
      return;
    }
    const lines = this.parseClinicalSignLines();
    const suggestion = this.clinicalSignSuggestions[index];
    const existingIdx = this.findClinicalSignLineIndex(lines, suggestion);

    if (existingIdx >= 0) {
      lines.splice(existingIdx, 1);
    } else {
      lines.push(this.formatClinicalSignLine(index));
    }

    this.examination.exM_CLINICAL_SIGNS = lines.join('\n');
    this.scheduleDraftSave();
  }

  onClinicalSignLocationChange(index: number, value: string): void {
    this.clinicalSignToothLocations[index] = value;
    if (!this.examination) {
      return;
    }
    const lines = this.parseClinicalSignLines();
    const existingIdx = this.findClinicalSignLineIndex(lines, this.clinicalSignSuggestions[index]);
    if (existingIdx >= 0) {
      lines[existingIdx] = this.formatClinicalSignLine(index);
      this.examination.exM_CLINICAL_SIGNS = lines.join('\n');
      this.scheduleDraftSave();
    }
  }

  openDiagnosisSuggestions(): void {
    if (this.isEmrLocked) {
      return;
    }
    this.showDiagnosisSuggestions = true;
  }

  closeDiagnosisSuggestions(): void {
    this.showDiagnosisSuggestions = false;
  }

  get hasDiagnosisContext(): boolean {
    return !!(
      (this.examination?.exM_CHIEF_COMPLAINT || '').trim() ||
      (this.examination?.exM_CLINICAL_SIGNS || '').trim()
    );
  }

  get rankedDiagnosisSuggestions(): { label: string; isRecommended: boolean }[] {
    const contextText = `${this.examination?.exM_CHIEF_COMPLAINT || ''} ${this.examination?.exM_CLINICAL_SIGNS || ''}`.toLowerCase();
    const scored = this.diagnosisSuggestionRules.map(rule => {
      const score = contextText.trim()
        ? rule.keywords.reduce((acc, kw) => (contextText.includes(kw) ? acc + 1 : acc), 0)
        : 0;
      return {
        label: rule.label,
        score,
        isRecommended: score > 0,
      };
    });

    return scored
      .sort((a, b) => b.score - a.score)
      .map(({ label, isRecommended }) => ({ label, isRecommended }));
  }

  get selectedDiagnosisCount(): number {
    return this.diagnosisSuggestionRules.filter(r => this.isDiagnosisSelected(r.label)).length;
  }

  trackByDiagnosisLabel(_index: number, item: { label: string }): string {
    return item.label;
  }

  private parseDiagnosisItems(): string[] {
    const raw = (this.examination?.exM_DIAGNOSIS || '').trim();
    if (!raw) {
      return [];
    }
    return raw
      .split(/[\n,;]+/)
      .map(item => item.trim())
      .filter(Boolean);
  }

  isDiagnosisSelected(label: string): boolean {
    const target = label.trim().toLowerCase();
    return this.parseDiagnosisItems().some(item => item.toLowerCase() === target);
  }

  toggleDiagnosisSuggestion(label: string): void {
    if (!this.examination) {
      return;
    }
    const items = this.parseDiagnosisItems();
    const target = label.trim().toLowerCase();
    const existingIdx = items.findIndex(item => item.toLowerCase() === target);

    if (existingIdx >= 0) {
      items.splice(existingIdx, 1);
    } else {
      items.push(label);
    }

    this.examination.exM_DIAGNOSIS = items.join(', ');
    this.scheduleDraftSave();
  }

  onRequestAppointmentFromPlan(prefill: AppointmentPrefillOptions): void {
    const cusId = this.patientInfo?.cuS_ID || this.examination?.exM_PATIENT_ID || '';
    if (!cusId) {
      this.notify.warn('Chưa xác định được thông tin bệnh nhân để đặt lịch hẹn.');
      return;
    }
    this.createAppointmentModal.show(cusId, undefined, prefill);
  }

  private ensureDraftPlansSaved(exmId: string, pendingPlans: MED_TREATMENT_PLAN_LOG_ENTITY[]): void {
    if (!pendingPlans || pendingPlans.length === 0) {
      this.loadExaminationData(exmId);
      return;
    }

    this._examinationService.mED_TREATMENT_PLAN_GetByExmId(exmId)
      .pipe(catchError(() => of([])))
      .subscribe((existingPlans) => {
        if (existingPlans && existingPlans.length > 0) {
          this.loadExaminationData(exmId);
        } else {
          // Trường hợp SP MED_EXAMINATION_INS chưa tự động lưu mảng TreatmentPlans -> gọi lưu bổ sung từng mốc
          const saveCalls = pendingPlans.map(plan => {
            const payload = MED_TREATMENT_PLAN_LOG_ENTITY.fromJS(plan);
            payload.tpL_EXM_ID = exmId;
            return this._examinationService.mED_TREATMENT_PLAN_Ins(payload).pipe(catchError(() => of(null)));
          });
          forkJoin(saveCalls).subscribe(() => {
            this.loadExaminationData(exmId);
          });
        }
      });
  }

  // =================================================================
  // THANH TOÁN & GIAO DỊCH
  // =================================================================
  openReceiptModal(): void {
    this.createTransactionModal.transactionForm.fT_TYPE = 1;
    this.createTransactionModal.transactionForm.fT_EXM_ID = this.examination.exM_ID;
    this.createTransactionModal.selectedExm = this.examination.exM_ID;
    this.createTransactionModal.transactionForm.notes = this.examination.exM_CODE;
    this.createTransactionModal.transactionForm.patienT_ID = this.examination.exM_PATIENT_ID;
    this.createTransactionModal.selectedPatient = this.examination.exM_PATIENT_ID;
    this.createTransactionModal.transactionForm.categorY_ID = '1';
    this.createTransactionModal.selectedCategory = '1';
    this.createTransactionModal.show();
  }

  goBack(): void {
    this._router.navigate(['/app/admin', 'customer-list']);
  }

  getRouteParam(key: string): any {
    return (this.activeRoute.params as any).value[key];
  }

  getCustomer(id: string): void {
    this._customerService
      .cM_CUSTOMER_GetById(id)
      .pipe(finalize(() => (this.alertVisible = true)))
      .subscribe((result) => {
        this.patientInfo = result;
        this.examination.exM_PATIENT_ID = id;
      });
  }

  getTypeService(): void {
    this._serviceTypeService
      .cM_SERVICES_GetAll()
      .pipe(finalize(() => (this.alertVisible = true)))
      .subscribe((result) => {
        this.serviceTypes = result;
      });
  }

  getService(): void {
    this._serviceService
      .cM_SERVICES_GetByType('', '')
      .pipe(finalize(() => (this.alertVisible = true)))
      .subscribe((result) => {
        this.cachedServices = result;
      });
  }

  getDoctor(): void {
    this._employeeService.cM_EMPLOYEE_DROPDOWNLIST('Bác Sĩ').subscribe(res => {
      this.listDoctors = res;
      if (!this.selectedDoctor) {
        this.selectedDoctor = this.examination.exM_DOCTOR_ID = this.listDoctors.length > 0
          ? this.listDoctors.reduce((max, current) =>
            current.emP_NO > max.emP_NO ? current : max
          ).emP_ID
          : '';
      }
    });
  }

  getPaymentLogs(): void {
    this._transactionService.fIN_TRANSACTION_GetLogByExm(this.examination.exM_ID).subscribe(res => {
      this.paymentLogs = res;
    });
  }

  hideAlert(): void {
    this.alertVisible = false;
  }

  // =================================================================
  // SỰ KIỆN TRÊN LƯỚI CHI TIẾT ĐIỀU TRỊ
  // =================================================================
  onQuantityChange(item: ExtendedTreatmentDetail): void {
    if (!item.tD_QUANTITY || item.tD_QUANTITY < 1) item.tD_QUANTITY = 1;
    this.executeRowFinancialCalculation(item, 'QUANTITY');
  }

  onDiscountValueChange(item: ExtendedTreatmentDetail, value: string): void {
    item.discountValue = this.parseFormattedNumber(value);
    this.executeRowFinancialCalculation(item, 'DISCOUNT');
  }

  onDiscountTypeChange(item: ExtendedTreatmentDetail): void {
    item.discountValue = 0;
    item.tD_DISCOUNT_AMOUNT = 0;
    this.executeRowFinancialCalculation(item, 'DISCOUNT');
  }

  onFinalPricePerUnitChange(item: ExtendedTreatmentDetail, value: string): void {
    item.tD_FINAL_PRICE_PER_UNIT = this.parseFormattedNumber(value);
    this.executeRowFinancialCalculation(item, 'FINAL_PER_UNIT');
  }

  onStatusChange(item: ExtendedTreatmentDetail): void {
    if (item.tD_STATUS !== 0) {
      item.showDiscountPanel = false;
    }

    if (item.tD_STATUS === 2) {
      const hasWarranty = this.cachedServices.find(x => x.srV_ID === item.tD_SRV_ID)?.haS_WARRANTY;
      if (!hasWarranty) {
        const nowIso = DateTime.local().toISODate();
        item.tD_WARRANTY_START_DATE = nowIso;
        item.tD_WARRANTY_EXPIRED_DATE = nowIso;
        this.scheduleDraftSave();
        return;
      }

      if (!item.tD_WARRANTY_EXPIRED_DATE ||
        item.tD_WARRANTY_EXPIRED_DATE === '01/01/1900 00:00:00' ||
        item.tD_WARRANTY_EXPIRED_DATE.includes('1900')) {
        item.tD_WARRANTY_START_DATE = DateTime.local().toISODate();
        const srvOrigin = this.cachedServices?.find(x => x.srV_ID === item.tD_SRV_ID);
        const warrantyMonths = Number(srvOrigin?.warrantY_PERIOD || 0);

        if (warrantyMonths > 0) {
          item.tD_WARRANTY_EXPIRED_DATE = DateTime.local().plus({ months: warrantyMonths }).toISODate();
        } else {
          item.tD_WARRANTY_EXPIRED_DATE = DateTime.local().toISODate();
        }
      }
    } else {
      const nowIso = DateTime.local().toISODate();
      item.tD_WARRANTY_START_DATE = nowIso;
      item.tD_WARRANTY_EXPIRED_DATE = nowIso;
    }
    this.scheduleDraftSave();
  }

  convertMonthsToYears(input: any | number | undefined | null): string {
    let months = 0;

    if (input && typeof input === 'object') {
      if (+input.tD_STATUS === 2) {
        if (!input.tD_WARRANTY_EXPIRED_DATE) {
          return 'Có bảo hành';
        }

        const startDate = input.tD_WARRANTY_START_DATE
          ? this.parseToLuxon(input.tD_WARRANTY_START_DATE).startOf('day')
          : DateTime.local().startOf('day');

        const expiredDate = this.parseToLuxon(input.tD_WARRANTY_EXPIRED_DATE).startOf('day');

        if (!startDate.isValid || !expiredDate.isValid) {
          return 'Có bảo hành';
        }

        const diffInMonths = expiredDate.diff(startDate, 'months').months;
        months = Math.max(0, Math.round(diffInMonths));
      } else {
        const srvOrigin = this.cachedServices?.find(x => x.srV_ID === input.tD_SRV_ID);
        months = Number(srvOrigin?.warrantY_PERIOD || 0);
        if (months <= 0) return 'Có bảo hành';
      }
    } else {
      months = Number(input || 0);
      if (months <= 0) return 'Có bảo hành';
    }

    if (months <= 0) return 'Có bảo hành';

    const years = Math.floor(months / 12);
    const remainingMonths = months % 12;

    if (years > 0 && remainingMonths > 0) {
      return `${years} năm ${remainingMonths} th`;
    } else if (years > 0) {
      return `${years} năm`;
    } else {
      return `${months} tháng`;
    }
  }

  onWarrantyDateChange(newDateStr: string, item: any): void {
    if (!newDateStr) return;

    item.tD_WARRANTY_EXPIRED_DATE = newDateStr;
    const today = DateTime.local().startOf('day');
    const newExpiredDate = DateTime.fromISO(newDateStr).startOf('day');

    if (newExpiredDate < today) {
      this.notify.warn('Ngày hết hạn bảo hành không được nhỏ hơn ngày hiện tại!');
      return;
    }

    const diffInMonths = newExpiredDate.diff(today, 'months').months;
    item.warrantY_PERIOD = Math.max(0, Math.round(diffInMonths));
    this.scheduleDraftSave();
  }

  toggleDiscountPanel(item: ExtendedTreatmentDetail, event: Event): void {
    event.stopPropagation();
    if (+item.tD_STATUS === 0) {
      this.treatmentDetails.forEach(d => {
        if (d !== item) d.showDiscountPanel = false;
      });
      item.showDiscountPanel = !item.showDiscountPanel;
    }
  }

  private formatLocalDateYmd(d: Date): string {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  onSetCreateDT(): void {
    const today = new Date();
    this.rawMaxCurrentDate = today;
    this.maxCurrentDate = this.formatLocalDateYmd(today);

    if (this.examination && this.examination.exM_DATE) {
      this.rawCreationDate = new Date(this.examination.exM_DATE);
      this.invoiceCreationDate = !isNaN(this.rawCreationDate.getTime())
        ? this.formatLocalDateYmd(this.rawCreationDate)
        : this.maxCurrentDate;
    } else {
      this.rawCreationDate = today;
      this.invoiceCreationDate = this.maxCurrentDate;

      if (this.examination) {
        this.examination.exM_DATE = today.toString();
      }
    }
  }

  onCreationDateChange(newDateStr: string): void {
    if (!newDateStr) return;
    const parts = newDateStr.split('-').map((n) => parseInt(n, 10));
    const now = new Date();
    let selectedDate =
      parts.length === 3 && parts.every((n) => !isNaN(n))
        ? new Date(parts[0], parts[1] - 1, parts[2], now.getHours(), now.getMinutes(), now.getSeconds())
        : new Date(newDateStr);

    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    if (selectedDate.getTime() > todayEnd.getTime()) {
      selectedDate = now;
      this.invoiceCreationDate = this.formatLocalDateYmd(now);
      this.notify.warn(this.l('Không thể chọn ngày lùi vượt quá ngày hiện tại.'));
    }

    this.rawCreationDate = selectedDate;
    this.examination.exM_DATE = selectedDate.toString();
    this.scheduleDraftSave();
  }

  triggerDatePickerClick(pickerEl?: HTMLInputElement): void {
    const picker = pickerEl || document.querySelector<HTMLInputElement>('.invisible-absolute-date-picker');
    if (picker && !picker.disabled) {
      if (typeof (picker as any).showPicker === 'function') {
        try {
          (picker as any).showPicker();
          return;
        } catch {
          // Fallback bên dưới nếu trình duyệt chặn showPicker
        }
      }
      picker.focus();
      picker.click();
    }
  }

  onGridPriceRawChange(rawValue: string, item: ExtendedTreatmentDetail): void {
    if (!item) return;
    const cleanNumber = Number(String(rawValue).replace(/[^0-9]/g, '')) || 0;
    item.tD_UNIT_PRICE = cleanNumber;
    item.displayPrice = cleanNumber.toLocaleString('en-US');
    this.executeRowFinancialCalculation(item, 'UNIT_PRICE');
  }

  onGridPriceBlur(item: any): void {
    if (item) delete item.displayPrice;
  }

  // =================================================================
  // QUẢN TRỊ VIÊN & NHẬT KÝ THU TIỀN
  // =================================================================
  toggleAdminBypass(): void {
    this.isAdminBypass = !this.isAdminBypass;
    if (this.isAdminBypass) {
      this.notify.info(this.l('Đã mở khóa toàn bộ lịch sử giao dịch dưới quyền Quản trị viên.'));
    }
  }

  editLog(log: FIN_TRANSACTION_ENTITY): void {
    this.createTransactionModal.transactionForm = log;
    this.createTransactionModal.selectedCategory = log.categorY_ID;
    this.createTransactionModal.selectedExm = log.fT_EXM_ID;
    this.createTransactionModal.show(log);
    this.isAdminBypass = false;
  }

  deleteLog(log: any, index: number): void {
    this.message.confirm(
      this.l('Bạn có chắc chắn muốn xóa lượt thanh toán trị giá {0} đ này?', this.formatNumber(log.totaL_AMOUNT)),
      this.l('Cảnh báo hệ thống'),
      (isConfirmed) => {
        if (isConfirmed) {
          this.saving = true;
          this._transactionService.fIN_TRANSACTION_Del(log.fT_ID, this.appSession.user.userName).subscribe({
            next: (res) => {
              if (res && res.result === '0') {
                this._notifyService.success('Xóa chứng từ và cập nhật công nợ thành công!');
                this.loadData();
              } else {
                this._notifyService.error(res.errorDesc || 'Xóa thất bại, vui lòng thử lại!');
              }
              this.saving = false;
            },
            error: (err) => {
              this.saving = false;
              this._notifyService.error('Có lỗi hệ thống xảy ra khi kết nối API xóa!');
              console.error(err);
            }
          });
        }
      }
    );
  }

  formatNumber(value: number | undefined | null): string {
    if (value === undefined || value === null) return '';
    return value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  /**
   * Gọi Helper in ấn hoá đơn chuyên biệt khổ A5
   */
  printExamination(): void {
    printExaminationDocument(
      this.examination,
      this.treatmentDetails,
      this.patientInfo,
      this.globalDiscountValue,
      this.totalRawBeforeDiscount,
      (val) => this.formatMoney(val),
      (phone) => this.formatPhoneNumber(phone)
    );
  }

  // =================================================================
  // QUẢN LÝ PHIẾU ĐỒNG Ý THỦ THUẬT NHA KHOA ("LÀM THỦ THUẬT NÀO SẼ KÝ THỦ THUẬT ĐÓ")
  // =================================================================
  isTreatmentConsentSigned(item: ExtendedTreatmentDetail): boolean {
    return item?.consentStatus === 'SIGNED' || !!item?.consenT_DOC_ID || !!item?.iS_CONSENT_SIGNED;
  }

  get signedConsentCount(): number {
    if (!this.treatmentDetails) return 0;
    return this.treatmentDetails.filter(d => this.isTreatmentConsentSigned(d)).length;
  }

  get totalConsentTreatments(): number {
    return this.treatmentDetails ? this.treatmentDetails.length : 0;
  }

  get isAllConsentSigned(): boolean {
    const total = this.totalConsentTreatments;
    return total > 0 && this.signedConsentCount === total;
  }

  get consentHeaderButtonText(): string {
    const total = this.totalConsentTreatments;
    if (total === 0) {
      return this.l('Ký cam kết');
    }
    const signed = this.signedConsentCount;
    if (this.isAllConsentSigned) {
      return `${this.l('Đã ký cam kết')} (${signed}/${total})`;
    }
    return `${this.l('Ký cam kết')} (${signed}/${total})`;
  }

  /**
   * Mở Phiếu Đồng Ý Ký Cam Kết Cho Tất Cả Chỉ Định Của Phiếu Khám
   */
  openBatchConsentModal(): void {
    if (!this.examination?.exM_ID) {
      this.notify.warn('Vui lòng lưu phiếu khám trước khi thực hiện ký cam kết!');
      return;
    }

    if (!this.treatmentDetails || this.treatmentDetails.length === 0) {
      this.notify.warn('Chưa có dịch vụ/thủ thuật nào trong phiếu khám để ký cam kết.');
      return;
    }

    const hasUnsavedRows = this.treatmentDetails.some(d => !d.tD_ID || d.tD_ID.startsWith('TD_TEMP_'));
    if (hasUnsavedRows) {
      this.notify.warn('Có dịch vụ mới chưa được lưu. Vui lòng bấm "Lưu phiếu khám" trước khi ký cam kết để hệ thống cấp mã thủ thuật chính thức!');
      return;
    }

    this.isConsentBatchMode = true;
    this.selectedTreatmentForConsent = null;
    this.isConsentModalOpen = true;
  }

  /**
   * Mở Phiếu Đồng Ý Thủ Thuật Nha Khoa ("Làm thủ thuật nào sẽ ký thủ thuật đó")
   */
  openProcedureConsent(item: ExtendedTreatmentDetail): void {
    if (!item) return;

    this.isConsentBatchMode = false;

    if (!item.tD_ID || item.tD_ID.startsWith('TD_TEMP_')) {
      this.notify.error('Phiếu chưa được lưu. Vui lòng lưu phiếu để tiếp tục.');
      return;
    }

    this.selectedTreatmentForConsent = item;

    const docId = item.consenT_DOC_ID;

    // TRƯỜNG HỢP 1: Thủ thuật đã được ký trên Database -> Tải chi tiết chữ ký & nội dung
    if (docId) {
      // Nếu đã có sẵn nét chữ ký trong bộ nhớ RAM thì mở luôn
      if (item.consentData && item.consentData.signatureImage) {
        this.isConsentModalOpen = true;
        return;
      }

      this.saving = true;
      this.medConsentService.getSignedDocumentById(docId)
        .pipe(finalize(() => (this.saving = false)))
        .subscribe({
          next: (doc: any) => {
            // Parse nội dung JSON văn bản cam kết nếu có
            let parsedRisks: any[] = [];
            let parsedTreatmentDesc = '';

            try {
              if (doc.documentContent) {
                const contentObj = JSON.parse(doc.documentContent);
                if (contentObj.agreedRisks) {
                  parsedRisks = contentObj.agreedRisks;
                } else if (contentObj.confirmedRisks) {
                  parsedRisks = contentObj.confirmedRisks;
                }
                parsedTreatmentDesc = contentObj.treatmentDescription || '';
              }
            } catch (e) {
              console.warn('Không thể parse documentContent JSON:', e);
            }

            const signedAtIso = doc.patientSignedDt
              ? (typeof doc.patientSignedDt.toISO === 'function'
                ? doc.patientSignedDt.toISO()
                : new Date(doc.patientSignedDt).toISOString())
              : new Date().toISOString();

            // Khôi phục đầy đủ dữ liệu cho Modal hiển thị
            const consentData: ProcedureConsentData = {
              id: doc.docId || doc.id || docId,
              consentCode: doc.docId || doc.id || docId,
              treatmentDetailId: item.tD_ID,
              examinationId: doc.exmId || this.examination?.exM_ID || '',
              procedureName: item.srV_NAME,
              toothNumber: doc.relevantTeeth || item.tD_TOOTH_NUMBER || '',
              diagnosis: this.examination?.exM_DIAGNOSIS || '',
              treatmentDescription: parsedTreatmentDesc || this.examination?.exM_CLINICAL_SIGNS || '',

              doctorId: doc.doctorId || this.selectedDoctor,
              doctorName: doc.doctorName || this.listDoctors.find(d => d.emP_ID === this.selectedDoctor)?.emP_NAME || 'Bác sĩ điều trị',
              doctorCode: doc.doctorId || 'BS',
              isDoctorVerified: doc.isDoctorVerified ?? true,
              doctorVerifiedAt: signedAtIso,

              patientId: doc.patientId || this.patientInfo?.cuS_ID || '',
              patientName: doc.patientName || this.patientInfo?.cuS_NAME || '',
              birthYear: this.patientInfo?.cuS_DOB ? new Date(this.patientInfo.cuS_DOB).getFullYear() : (this.patientInfo?.age ? new Date().getFullYear() - this.patientInfo.age : ''),
              patientCode: this.patientInfo?.cuS_CODE || '',
              address: this.patientInfo?.cuS_ADDRESS_FULL || this.patientInfo?.cuS_ADDRESS || '',
              phone: doc.patientPhone || this.patientInfo?.cuS_PHONE || '',
              confirmationDate: signedAtIso,

              risks: parsedRisks.length > 0 ? parsedRisks : [],

              signerType: (doc.signerRelationship && doc.signerRelationship !== 'SELF') ? 'LEGAL_REPRESENTATIVE' : 'PATIENT',
              signerName: doc.signerName || doc.patientName || '',
              relationship: doc.signerRelationship || 'Bản thân',
              signerCccd: doc.signerCccd || '',
              signerPhone: doc.signerPhone || doc.patientPhone || '',

              isAgreed: true,
              signatureImage: doc.patientSignatureData, // Chuỗi Base64 PNG chữ ký thực tế
              signedAt: signedAtIso,
              status: 'SIGNED',
              isLocked: true,
              integrityHash: doc.sha256Hash
            };

            item.consentData = consentData;
            item.consentStatus = 'SIGNED';
            item.consentSignedAt = signedAtIso;

            this.isConsentModalOpen = true;
          },
          error: (err: any) => {
            console.error('Lỗi nạp chi tiết chứng từ cam kết:', err);
            // Fallback mở modal ở trạng thái cơ bản nếu API gặp sự cố
            this.isConsentModalOpen = true;
          }
        });
      return;
    }

    // TRƯỜNG HỢP 2: Thủ thuật chưa ký -> Mở modal để Bác sĩ duyệt & Ký Tablet
    this.isConsentModalOpen = true;
  }

  closeProcedureConsent(): void {
    this.isConsentModalOpen = false;
    this.isConsentBatchMode = false;
    this.selectedTreatmentForConsent = null;
  }

  onBatchConsentSaved(results: SignedDocumentBatchResultDto[]): void {
    if (!results || results.length === 0) {
      this.closeProcedureConsent();
      return;
    }

    let successCount = 0;
    results.forEach(res => {
      if (res.docId && res.tD_ID) {
        const row = this.treatmentDetails.find(d =>
          d.tD_ID && d.tD_ID.toLowerCase() === res.tD_ID.toLowerCase()
        );
        if (row) {
          row.consenT_DOC_ID = res.docId;
          row.consentStatus = 'SIGNED';
          row.iS_CONSENT_SIGNED = true;
          row.consentSignedAt = new Date().toISOString();
          successCount++;
        }
      }
    });

    this.notify.success(`Đã ký cam kết thành công cho ${successCount} thủ thuật!`);
    this.closeProcedureConsent();
  }

  onConsentSaved(consentData: ProcedureConsentData): void {
    if (this.selectedTreatmentForConsent) {
      const docId = consentData.id || consentData.consentCode;
      this.selectedTreatmentForConsent.consentData = consentData;
      this.selectedTreatmentForConsent.consentStatus = consentData.status;
      this.selectedTreatmentForConsent.consentSignedAt = consentData.signedAt;
      this.selectedTreatmentForConsent.consentRefusalReason = consentData.refusalReason;
      this.selectedTreatmentForConsent.consenT_DOC_ID = docId;
      this.selectedTreatmentForConsent.iS_CONSENT_SIGNED = (consentData.status === 'SIGNED');
    }
    this.closeProcedureConsent();
  }

  onConsentRefused(event: { treatmentDetailId: string; reason: string }): void {
    if (this.selectedTreatmentForConsent) {
      this.selectedTreatmentForConsent.consentStatus = 'REJECTED';
      this.selectedTreatmentForConsent.consentRefusalReason = event.reason;
    }
  }

  formatPhoneNumber(phone: string | null | undefined): string {
    if (!phone) return '-';
    const cleanPhone = phone.replace(/\s+/g, '');
    if (cleanPhone.length === 10) {
      return cleanPhone.replace(/(\d{4})(\d{3})(\d{3})/, '$1.$2.$3');
    }
    if (cleanPhone.length === 11) {
      return cleanPhone.replace(/(\d{4})(\d{4})(\d{3})/, '$1.$2.$3');
    }
    return cleanPhone;
  }


  private formatMoney(value: number): string {
    return this._currencyPipe.transform(value, 'VND', '', '1.0-0') || '0';
  }

  private parseFormattedNumber(value: string | number): number {
    if (value === null || value === undefined) return 0;
    if (typeof value === 'number') return value;
    const cleanString = value.toString().replace(/,/g, '');
    const parsed = parseInt(cleanString, 10);
    return isNaN(parsed) ? 0 : parsed;
  }

  private parseToLuxon(dateStr: string | null | undefined): DateTime {
    if (!dateStr) return DateTime.local();
    const cleanStr = dateStr.trim();

    if (cleanStr.includes('/')) {
      let parsed = DateTime.fromFormat(cleanStr, 'dd/MM/yyyy HH:mm:ss');
      if (parsed.isValid) return parsed;
      parsed = DateTime.fromFormat(cleanStr, 'MM/dd/yyyy HH:mm:ss');
      if (parsed.isValid) return parsed;
    }

    if (cleanStr.includes('-')) {
      let parsed = DateTime.fromFormat(cleanStr, 'yyyy-MM-dd HH:mm:ss');
      if (parsed.isValid) return parsed;
      parsed = DateTime.fromISO(cleanStr);
      if (parsed.isValid) return parsed;
    }

    return DateTime.local();
  }

  // =================================================================
  // TỰ ĐỘNG LƯU NHÁP VÀO LOCALSTORAGE (DEBOUNCE + BEFOREUNLOAD + VISIBILITYCHANGE)
  // =================================================================
  ngOnDestroy(): void {
    this.isDestroyed = true;
    this.pendingRecoveryDraft = null;
    this.draftSaveSub?.unsubscribe();
    this.draftSaveTrigger$.complete();
    if (!this.saving && !this.isInitializingDraftBaseline && this.hasUnsavedChanges()) {
      this.saveDraftToLocalStorage();
    }
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.isInitializingDraftBaseline && this.hasUnsavedChanges()) {
      this.saveDraftToLocalStorage();
      event.returnValue = true;
    }
  }

  @HostListener('document:visibilitychange')
  onVisibilityChange(): void {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      if (!this.saving && !this.isInitializingDraftBaseline && this.hasUnsavedChanges()) {
        this.saveDraftToLocalStorage();
      }
    }
  }

  private startDraftAutoSave(): void {
    this.draftSaveSub?.unsubscribe();
    this.draftSaveSub = this.draftSaveTrigger$
      .pipe(debounceTime(1800))
      .subscribe(() => {
        if (!this.saving && !this.isInitializingDraftBaseline && this.hasUnsavedChanges()) {
          this.saveDraftToLocalStorage();
        }
      });
  }

  scheduleDraftSave(): void {
    if (this.isInitializingDraftBaseline || this.saving || this.isEmrLocked) return;
    this.draftSaveTrigger$.next();
  }

  private buildCurrentSnapshotObject(): any {
    return {
      invoiceCreationDate: this.invoiceCreationDate || '',
      selectedDoctor: this.selectedDoctor || '',
      globalDiscountType: this.globalDiscountType,
      globalDiscountValue: Number(this.globalDiscountValue || 0),
      examination: {
        exM_ID: this.examination?.exM_ID || '',
        exM_CODE: this.examination?.exM_CODE || '',
        exM_PATIENT_ID: this.examination?.exM_PATIENT_ID || '',
        exM_DOCTOR_ID: this.selectedDoctor || this.examination?.exM_DOCTOR_ID || '',
        exM_CHIEF_COMPLAINT: this.examination?.exM_CHIEF_COMPLAINT || '',
        exM_CLINICAL_SIGNS: this.examination?.exM_CLINICAL_SIGNS || '',
        exM_DIAGNOSIS: this.examination?.exM_DIAGNOSIS || '',
        exM_NOTE: this.examination?.exM_NOTE || '',
        exM_PULSE: this.examination?.exM_PULSE,
        exM_BLOOD_PRESSURE: this.examination?.exM_BLOOD_PRESSURE || '',
        exM_STATUS: this.examination?.exM_STATUS
      },
      treatmentDetails: (this.treatmentDetails || []).map(d => ({
        tD_ID: d.tD_ID || '',
        tD_EXM_ID: d.tD_EXM_ID || '',
        tD_SRV_ID: d.tD_SRV_ID || '',
        srV_NAME: d.srV_NAME || '',
        tD_TOOTH_NUMBER: d.tD_TOOTH_NUMBER || '',
        tD_QUANTITY: Number(d.tD_QUANTITY || 1),
        tD_UNIT_PRICE: Number(d.tD_UNIT_PRICE || 0),
        tD_DISCOUNT_AMOUNT: Number(d.tD_DISCOUNT_AMOUNT || 0),
        tD_FINAL_PRICE: Number(d.tD_FINAL_PRICE || 0),
        tD_FINAL_PRICE_PER_UNIT: Number(d.tD_FINAL_PRICE_PER_UNIT || 0),
        discountType: d.discountType || 'VND',
        discountValue: Number(d.discountValue || 0),
        tD_STATUS: +(d.tD_STATUS ?? 0),
        tD_ASSIGNED_DOCTOR_ID: d.tD_ASSIGNED_DOCTOR_ID || '',
        tD_HAS_WARRANTY: !!d.tD_HAS_WARRANTY,
        tD_WARRANTY_START_DATE: d.tD_WARRANTY_START_DATE || '',
        tD_WARRANTY_EXPIRED_DATE: d.tD_WARRANTY_EXPIRED_DATE || ''
      })),
      treatmentPlanLogs: this.treatmentPlanLogs || [],
      pendingPlanDraft: (this.treatmentPlanComp?.isFormOpen && this.treatmentPlanComp?.draftStep?.tpL_CONTENT?.trim())
        ? { ...this.treatmentPlanComp.draftStep }
        : null
    };
  }

  private captureBaselineSnapshot(): void {
    try {
      this.baselineSnapshot = JSON.stringify(this.buildCurrentSnapshotObject());
    } catch {
      this.baselineSnapshot = '';
    }
    this.isInitializingDraftBaseline = false;
  }

  hasUnsavedChanges(): boolean {
    if (this.isEmrLocked || !this.baselineSnapshot || !this.id) return false;
    try {
      const current = JSON.stringify(this.buildCurrentSnapshotObject());
      return current !== this.baselineSnapshot;
    } catch {
      return false;
    }
  }

  private saveDraftToLocalStorage(): void {
    if (!this.id) return;
    const snapshot = this.buildCurrentSnapshotObject();
    const baseRoute = (this._router.url || '').split('?')[0] || `/app/admin/medical/examination-edit/${this.id}`;
    const payload: ExaminationDraftPayload = {
      draftKey: this.id,
      routeUrl: baseRoute,
      userId: this.appSession.userId || 0,
      savedAt: new Date().toISOString(),
      patientName: this.patientInfo?.cuS_NAME || '',
      patientCode: this.patientInfo?.cuS_CODE || '',
      exmCode: this.examination?.exM_CODE || '',
      invoiceCreationDate: snapshot.invoiceCreationDate,
      selectedDoctor: snapshot.selectedDoctor,
      globalDiscountType: snapshot.globalDiscountType,
      globalDiscountValue: snapshot.globalDiscountValue,
      examination: snapshot.examination,
      treatmentDetails: snapshot.treatmentDetails,
      treatmentPlanLogs: snapshot.treatmentPlanLogs,
      pendingPlanDraft: snapshot.pendingPlanDraft
    };
    this._examDraftService.saveDraft(payload);
    this.lastDraftSavedAt = new Date();
  }

  private checkAndHandleDraftOnLoad(): void {
    if (this.isDestroyed || this.draftCheckedOnInit || !this.id) return;
    this.draftCheckedOnInit = true;

    if (this.isEmrLocked) {
      this._examDraftService.clearDraft(this.appSession.userId, this.id);
      return;
    }

    const draft = this._examDraftService.getDraftByKey(this.appSession.userId, this.id);
    if (!draft) return;
    this.pendingRecoveryDraft = draft;
  }

  confirmRestoreDraft(): void {
    const draft = this.pendingRecoveryDraft;
    if (!draft) return;
    this.pendingRecoveryDraft = null;
    this.applyDraftRecovery(draft);
  }

  dismissAndClearDraft(): void {
    this.pendingRecoveryDraft = null;
    this._examDraftService.clearDraft(this.appSession.userId, this.id);
    this.lastDraftSavedAt = null;
    this.notify.info(this.l('Đã xóa dữ liệu nháp chưa lưu.'));
  }

  hideRecoveryBanner(): void {
    this.pendingRecoveryDraft = null;
  }

  private applyDraftRecovery(draft: ExaminationDraftPayload): void {
    if (!draft) return;

    if (draft.invoiceCreationDate) {
      this.invoiceCreationDate = draft.invoiceCreationDate;
    }
    if (draft.selectedDoctor) {
      this.selectedDoctor = draft.selectedDoctor;
    }
    this.globalDiscountType = draft.globalDiscountType || 'VND';
    this.globalDiscountValue = Number(draft.globalDiscountValue || 0);

    if (draft.examination) {
      this.examination.exM_CHIEF_COMPLAINT = draft.examination.exM_CHIEF_COMPLAINT;
      this.examination.exM_CLINICAL_SIGNS = draft.examination.exM_CLINICAL_SIGNS;
      this.examination.exM_DIAGNOSIS = draft.examination.exM_DIAGNOSIS;
      this.examination.exM_NOTE = draft.examination.exM_NOTE;
      this.examination.exM_PULSE = draft.examination.exM_PULSE;
      this.examination.exM_BLOOD_PRESSURE = draft.examination.exM_BLOOD_PRESSURE;
      if (draft.examination.exM_STATUS !== undefined) {
        this.examination.exM_STATUS = draft.examination.exM_STATUS;
      }
    }

    if (Array.isArray(draft.treatmentDetails)) {
      const serverDetailsMap = new Map<string, ExtendedTreatmentDetail>();
      (this.treatmentDetails || []).forEach(existing => {
        if (existing?.tD_ID) {
          serverDetailsMap.set(existing.tD_ID, existing);
        }
      });

      this.treatmentDetails = draft.treatmentDetails.map((dt: any) => {
        const row = new MED_TREATMENT_DETAIL_ENTITY() as ExtendedTreatmentDetail;
        Object.assign(row, dt);

        // Giữ lại trạng thái ký cam kết từ server cho các dòng dịch vụ đã tồn tại trên phiếu EXM...
        const serverItem = row.tD_ID ? serverDetailsMap.get(row.tD_ID) : undefined;
        if (serverItem) {
          row.consenT_DOC_ID = serverItem.consenT_DOC_ID;
          row.consenT_STATUS = serverItem.consenT_STATUS;
          row.consenT_SIGNED_DT = serverItem.consenT_SIGNED_DT;
          row.iS_CONSENT_SIGNED = serverItem.iS_CONSENT_SIGNED;
          row.consentStatus = serverItem.consentStatus;
          row.consentData = serverItem.consentData;
          row.consentSignedAt = serverItem.consentSignedAt;
          row.consentRefusalReason = serverItem.consentRefusalReason;
        }

        row.showDiscountPanel = false;
        row.displayPrice = Number(row.tD_UNIT_PRICE || 0).toLocaleString('en-US');
        return row;
      });
    }

    if (Array.isArray(draft.treatmentPlanLogs)) {
      this.treatmentPlanLogs = draft.treatmentPlanLogs.map((p: any) => MED_TREATMENT_PLAN_LOG_ENTITY.fromJS(p));
    }

    if (draft.pendingPlanDraft && this.treatmentPlanComp) {
      this.treatmentPlanComp.isExpanded = true;
      this.treatmentPlanComp.isFormOpen = true;
      this.treatmentPlanComp.draftStep = { ...draft.pendingPlanDraft };
    }

    this.calculateInvoice();
    this.lastDraftSavedAt = new Date(draft.savedAt);
    this.notify.success(this.l('Đã khôi phục toàn bộ dữ liệu phiếu khám dang dở!'));
  }

  discardLocalDraft(): void {
    this._examDraftService.clearDraft(this.appSession.userId, this.id);
    this.lastDraftSavedAt = null;
    this.notify.info(this.l('Đã xóa bản nháp cục bộ.'));
  }
}
