import { Component, HostListener, Injector, NgZone, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { appModuleAnimation } from '@shared/animations/routerTransition';
import { AppComponentBase } from '@shared/common/app-component-base';
import {
    CM_CUSTOMER_ENTITY,
    DoctorSignatureDto,
    EmployeeServiceProxy,
    EmrMasterPdfDownloadDto,
    EmrPdfJobCacheItem,
    EMRServiceProxy,
    EncounterDetailDto,
    MED_ICD10_DENTAL_ENTITY,
    MED_RECORD_DETAIL_ENTITY,
    MED_RECORD_DRAFT_ENTITY,
} from '@shared/service-proxies/service-proxies';
import { forkJoin, interval, of, Subscription } from 'rxjs';
import { catchError, finalize, switchMap, takeWhile } from 'rxjs/operators';
import { DateTime } from 'luxon';
import * as tippy from 'tippy.js';
import Swal from 'sweetalert2';
import { ToothConditionCode, TreatmentProgressNote } from './electronic-medical-record.types';
import { ReturnRecordToExamModalComponent } from './return-record-to-exam-modal.component';
import { MedicalAttachmentComponent } from '../medical-attachment/medical-attachment.component';
import { CreateCustomerModalComponent } from '../../customer-components/create-customer-modal.component';
import { FdiToothConstants, OdontogramDisplayMode } from '../fdi-tooth.constants';


const tippyDefault = (tippy as any).default || tippy;

export interface EmrSectionCollapseState {
    admin: boolean;
    anamnesis: boolean;
    clinical: boolean;
    odontogram: boolean;
    paraclinical: boolean;
    diagnosis: boolean;
    treatments: boolean;
    progress: boolean;
    advice: boolean;
}

@Component({
    templateUrl: './electronic-medical-record-edit.component.html',
    styleUrls: ['./electronic-medical-record-edit.component.scss'],
    animations: [appModuleAnimation()],
})
export class ElectronicMedicalRecordEditComponent extends AppComponentBase implements OnInit, OnDestroy {
    @ViewChild('returnExamModal') returnExamModal?: ReturnRecordToExamModalComponent;
    @ViewChild('medicalAttachmentComp') medicalAttachmentComp?: MedicalAttachmentComponent;
    @ViewChild('createCustomerModal') createCustomerModal?: CreateCustomerModalComponent;

    private activeToothTippy: any = null;
    activeToothTippyCode: string | null = null;
    private quickActionTippy: any = null;
    private initialFormSnapshot = '';
    selectedIcd10Preset = '';
    activeNavSection: keyof EmrSectionCollapseState = 'admin';

    recordId = '';
    loading = false;
    saving = false;
    zoomLevel = 100;

    detailData: EncounterDetailDto | null = null;
    dentalIcd10List: MED_ICD10_DENTAL_ENTITY[] = [];
    // Lớp 2 (khóa): Răng & mặt răng chỉ định điều trị kéo từ Phiếu khám (recordDetails)
    treatedToothSurfacesMap: Record<string, string[]> = {};
    // Lớp 1 (chỉnh được): Mặt răng tổn thương lâm sàng bác sĩ đánh dấu thêm trên Bệnh án
    clinicalToothSurfacesMap: Record<string, string[]> = {};
    recordDraft: MED_RECORD_DRAFT_ENTITY = new MED_RECORD_DRAFT_ENTITY();
    toothConditions: Record<string, ToothConditionCode> = {};
    progressNotes: TreatmentProgressNote[] = [];

    // Trạng thái thu gọn / mở rộng từng mục trên tờ bệnh án A4 (lưu theo user trên localStorage)
    private readonly SECTION_PREF_KEY = 'tp_emr_a4_edit_sections_v1';
    sections: EmrSectionCollapseState = {
        admin: true,
        anamnesis: true,
        clinical: true,
        odontogram: true,
        paraclinical: true,
        diagnosis: true,
        treatments: true,
        progress: true,
        advice: true,
    };

    // Dữ liệu biểu mẫu chuyên môn map trực tiếp 11 cột của MED_RECORD_DRAFTS
    clinicalSignsObj = {
        extraOralExam: '',
        intraOralExam: '',
        periodontalStatus: '',
    };

    // Sơ đồ răng chuẩn quốc tế FDI
    readonly OdontogramMode = OdontogramDisplayMode;
    odontogramMode: OdontogramDisplayMode = OdontogramDisplayMode.Permanent;

    readonly upperRightTeeth = FdiToothConstants.UPPER_RIGHT_PERMANENT;
    readonly upperLeftTeeth = FdiToothConstants.UPPER_LEFT_PERMANENT;
    readonly lowerRightTeeth = FdiToothConstants.LOWER_RIGHT_PERMANENT;
    readonly lowerLeftTeeth = FdiToothConstants.LOWER_LEFT_PERMANENT;

    readonly upperRightDeciduous = FdiToothConstants.UPPER_RIGHT_DECIDUOUS;
    readonly upperLeftDeciduous = FdiToothConstants.UPPER_LEFT_DECIDUOUS;
    readonly lowerRightDeciduous = FdiToothConstants.LOWER_RIGHT_DECIDUOUS;
    readonly lowerLeftDeciduous = FdiToothConstants.LOWER_LEFT_DECIDUOUS;

    readonly toothConditionLegend: { code: ToothConditionCode; label: string; short: string }[] = [
        { code: 'normal', label: 'Bình thường', short: '' },
        { code: 'caries', label: 'Sâu răng (S)', short: 'S' },
        { code: 'filled', label: 'Đã trám (T)', short: 'T' },
        { code: 'endo', label: 'Điều trị tủy (N)', short: 'N' },
        { code: 'crown', label: 'Phục hình sứ (P)', short: 'P' },
        { code: 'implant', label: 'Cấy ghép Implant (I)', short: 'I' },
        { code: 'missing', label: 'Mất răng (X)', short: 'X' },
    ];


    signing = false;
    unsigning = false;
    loadingMasterPdf = false;

    doctorSignatureInfo: {
        empId?: string;
        empName?: string;
        allowDigitalSign: boolean;
        doctorTitle?: string;
        licenseNumber?: string;
        signatureDataUrl?: string;
    } = { allowDigitalSign: false };

    emrMasterJobState: {
        status: 'NONE' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
        emrMasterId?: string;
        signedDocId?: string;
        errorMessage?: string;
    } = { status: 'NONE' };

    private pdfPollSub?: Subscription;
    private initialTargetSection: keyof EmrSectionCollapseState | null = null;

    constructor(
        injector: Injector,
        private _route: ActivatedRoute,
        private _router: Router,
        private _emrService: EMRServiceProxy,
        private _employeeService: EmployeeServiceProxy,
        private _ngZone: NgZone
    ) {
        super(injector);
        this.recordId = this._route.snapshot.paramMap.get('id') || '';
        const sectionParam = this._route.snapshot.queryParamMap.get('section') as keyof EmrSectionCollapseState | null;
        if (sectionParam && Object.prototype.hasOwnProperty.call(this.sections, sectionParam)) {
            this.initialTargetSection = sectionParam;
        }
        this.loadSectionPreferences();
    }

    ngOnInit(): void {
        if (this.recordId) {
            this.loadRecord();
        }
    }

    ngOnDestroy(): void {
        this.closeToothConditionMenu();
        this.closeQuickActionMenu();
        this.stopPdfStatusPolling();
    }

    @HostListener('window:keydown', ['$event'])
    onWindowKeydown(event: KeyboardEvent): void {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
            if (!this.isReadOnly && !this.saving && !this.loading) {
                event.preventDefault();
                this.saveClinicalRecord();
            }
        }
    }

    @HostListener('window:scroll')
    onWindowScroll(): void {
        const sectionOrder: { id: string; key: keyof EmrSectionCollapseState }[] = [
            { id: 'sec-admin', key: 'admin' },
            { id: 'sec-anamnesis', key: 'anamnesis' },
            { id: 'sec-clinical', key: 'clinical' },
            { id: 'sec-odontogram', key: 'odontogram' },
            { id: 'sec-paraclinical', key: 'paraclinical' },
            { id: 'sec-diagnosis', key: 'diagnosis' },
            { id: 'sec-treatments', key: 'treatments' },
            { id: 'sec-progress', key: 'progress' },
            { id: 'sec-advice', key: 'advice' },
        ];
        let current: keyof EmrSectionCollapseState = 'admin';
        for (const item of sectionOrder) {
            const el = document.getElementById(item.id);
            if (el) {
                const rect = el.getBoundingClientRect();
                if (rect.top <= 170) {
                    current = item.key;
                }
            }
        }
        this.activeNavSection = current;
    }

    get hasUnsavedChanges(): boolean {
        if (!this.initialFormSnapshot || this.isReadOnly) return false;
        return this.computeFormSnapshot() !== this.initialFormSnapshot;
    }

    get paperMaxWidthPx(): number {
        if (this.zoomLevel <= 90) return 1060;
        if (this.zoomLevel >= 110) return 1360;
        return 1200;
    }

    get medicalAlertTags(): string[] {
        const c = this.customer as any;
        if (!c) return [];
        const tags: string[] = [];
        if (c.isHuyetAp) tags.push('Huyết áp');
        if (c.isBenhTim) tags.push('Tim mạch');
        if (c.isDiUng) tags.push('Dị ứng');
        if (c.isMauKhongDong) tags.push('Máu khó đông');
        return tags;
    }

    private computeFormSnapshot(): string {
        const norm = (v: any): string => (v === null || v === undefined ? '' : String(v));
        return JSON.stringify({
            chief: norm(this.recordDraft?.chieF_COMPLAINT),
            medHist: norm(this.recordDraft?.medicaL_HISTORY),
            dentalHist: norm(this.recordDraft?.dentaL_HISTORY),
            paraclinical: norm(this.recordDraft?.paraclinicaL_NOTE),
            icd10: norm(this.recordDraft?.icD10_CODE),
            diagnosis: norm(this.recordDraft?.diagnosis),
            plan: norm(this.recordDraft?.treatmenT_PLAN_NOTE),
            advice: norm(this.recordDraft?.doctoR_ADVICE),
            pulse: norm(this.recordDraft?.vitaL_PULSE),
            temp: norm(this.recordDraft?.vitaL_TEMPERATURE),
            bp: norm(this.recordDraft?.vitaL_BLOOD_PRESSURE),
            resp: norm(this.recordDraft?.vitaL_RESPIRATORY_RATE),
            weight: norm(this.recordDraft?.vitaL_WEIGHT),
            height: norm(this.recordDraft?.vitaL_HEIGHT),
            bmi: norm(this.recordDraft?.vitaL_BMI),
            clinical: {
                extraOralExam: norm(this.clinicalSignsObj?.extraOralExam),
                intraOralExam: norm(this.clinicalSignsObj?.intraOralExam),
                periodontalStatus: norm(this.clinicalSignsObj?.periodontalStatus),
            },
            teeth: this.toothConditions,
            clinicalSurfaces: this.clinicalToothSurfacesMap,
            progress: this.progressNotes,
        });
    }

    get customer(): CM_CUSTOMER_ENTITY | undefined {
        return this.detailData?.customer;
    }

    get examination(): MED_RECORD_DRAFT_ENTITY | undefined {
        return this.detailData?.examination;
    }

    get recordDetails(): MED_RECORD_DETAIL_ENTITY[] {
        return this.detailData?.recordDetails || [];
    }

    get isRecordSigned(): boolean {
        const st = this.examination?.sigN_STATUS;
        return st === 1 || String(st) === '1' || String(st) === 'S';
    }

    get isReadOnly(): boolean {
        return this.isRecordSigned;
    }

    get hasActiveBkavInvoice(): boolean {
        const inv = Number(this.examination?.bkaV_INVOICE_STATUS ?? 0);
        return inv !== 0 && inv !== 4;
    }

    get isAllSectionsExpanded(): boolean {
        return Object.values(this.sections).every((v) => v);
    }

    get attachmentCount(): number {
        return this.medicalAttachmentComp?.savedFiles?.length ?? 0;
    }

    get showPermanentTeeth(): boolean {
        return this.odontogramMode === OdontogramDisplayMode.Permanent || this.odontogramMode === OdontogramDisplayMode.Mixed;
    }

    get showDeciduousTeeth(): boolean {
        return this.odontogramMode === OdontogramDisplayMode.Deciduous || this.odontogramMode === OdontogramDisplayMode.Mixed;
    }

    // =================================================================
    // NẠP DỮ LIỆU TỪ MED_RECORD_DRAFT_GetById
    // =================================================================
    get canEditCustomer(): boolean {
        return this.isGranted('Pages.Common.Customer.Update') && !!(this.customer?.cuS_ID || this.examination?.patienT_ID);
    }

    openEditCustomerModal(): void {
        const cusId = this.customer?.cuS_ID || this.examination?.patienT_ID;
        if (!this.canEditCustomer || !cusId) {
            return;
        }
        this.createCustomerModal?.show(cusId);
    }

    onCustomerUpdated(): void {
        this.loadRecord();
    }

    // 4. Nạp thông tin chữ ký bác sĩ & trạng thái EMR_MASTER trong loadRecord()
    loadRecord(): void {
        if (!this.recordId) return;
        this.loading = true;

        forkJoin({
            detail: this._emrService.mED_RECORD_DRAFT_GetById(this.recordId),
            icd10List: this._emrService.mED_ICD10_DENTAL_Dropdown(undefined).pipe(catchError(() => of([]))),
            // Gọi API lấy chữ ký mẫu bác sĩ đang đăng nhập (EmployeeServiceProxy.cM_EMPLOYEE_GetSignature)
            doctorSig: this._employeeService.cM_EMPLOYEE_GetSignature().pipe(catchError(() => of(null as DoctorSignatureDto | null))),
        })
            .pipe(finalize(() => (this.loading = false)))
            .subscribe({
                next: (res) => {
                    this.dentalIcd10List = res.icd10List || [];
                    this.detailData = res.detail;
                    this.initDraftFromResponse(res.detail);

                    if (res.doctorSig) {
                        this.doctorSignatureInfo = {
                            empId: res.doctorSig.emP_ID,
                            empName: res.doctorSig.emP_NAME,
                            allowDigitalSign: !!res.doctorSig.alloW_DIGITAL_SIGN,
                            doctorTitle: res.doctorSig.doctoR_TITLE,
                            licenseNumber: res.doctorSig.licensE_NUMBER,
                            signatureDataUrl: res.doctorSig.signaturE_DATA_URL,
                        };
                    } else {
                        this.doctorSignatureInfo = { allowDigitalSign: false };
                    }

                    // Nếu hồ sơ đã ký -> kiểm tra trạng thái file PDF trong EMR_MASTER
                    if (this.isRecordSigned) {
                        this.checkEmrMasterPdfStatus(true);
                    } else {
                        this.emrMasterJobState = { status: 'NONE' };
                        this.stopPdfStatusPolling();
                    }

                    // Nếu điều hướng từ nút "Ký số hồ sơ" ngoài danh sách -> tự mở & cuộn thẳng xuống Mục IX (Ký số)
                    if (this.initialTargetSection) {
                        const target = this.initialTargetSection;
                        this.initialTargetSection = null;
                        setTimeout(() => this.scrollToSection(`sec-${target}`, target), 150);
                    }
                },
                error: (err) => {
                    console.error('[EMR Edit] Lỗi tải hồ sơ bệnh án:', err);
                    this.notify.error(this.l('Không thể tải dữ liệu hồ sơ bệnh án điện tử.'));
                },
            });
    }

    private initDraftFromResponse(res: EncounterDetailDto): void {
        const exam = res?.examination ?? new MED_RECORD_DRAFT_ENTITY();
        const cus = res?.customer;
        const details = res?.recordDetails || [];

        this.recordDraft = exam;

        // Nếu tiền sử bệnh trên draft trống thì lấy mặc định từ hồ sơ khách hàng
        if (!this.recordDraft.medicaL_HISTORY && cus?.cuS_MEDICAL_HISTORY) {
            this.recordDraft.medicaL_HISTORY = cus.cuS_MEDICAL_HISTORY;
        }

        // 1. Parse CLINICAL_SIGNS + Dấu hiệu sinh tồn (Vital Signs)
        this.clinicalSignsObj = { extraOralExam: '', intraOralExam: '', periodontalStatus: '' };
        let savedVitals: any = null;
        if (this.recordDraft.clinicaL_SIGNS) {
            try {
                const parsed = JSON.parse(this.recordDraft.clinicaL_SIGNS);
                if (parsed && typeof parsed === 'object') {
                    this.clinicalSignsObj.extraOralExam = parsed.extraOralExam || '';
                    this.clinicalSignsObj.intraOralExam = parsed.intraOralExam || '';
                    this.clinicalSignsObj.periodontalStatus = parsed.periodontalStatus || '';
                    if (parsed.vitalSigns && typeof parsed.vitalSigns === 'object') {
                        savedVitals = parsed.vitalSigns;
                    }
                } else {
                    this.clinicalSignsObj.intraOralExam = String(this.recordDraft.clinicaL_SIGNS);
                }
            } catch {
                this.clinicalSignsObj.intraOralExam = String(this.recordDraft.clinicaL_SIGNS);
            }
        }

        // Mặc định dấu hiệu sinh tồn (bác sĩ có thể chỉnh sửa)
        this.recordDraft.vitaL_PULSE = this.recordDraft.vitaL_PULSE ?? savedVitals?.pulse ?? 80;
        this.recordDraft.vitaL_TEMPERATURE = this.recordDraft.vitaL_TEMPERATURE ?? savedVitals?.temperature ?? 36.5;
        this.recordDraft.vitaL_BLOOD_PRESSURE = this.recordDraft.vitaL_BLOOD_PRESSURE || savedVitals?.bloodPressure || '120/80';
        this.recordDraft.vitaL_RESPIRATORY_RATE = this.recordDraft.vitaL_RESPIRATORY_RATE ?? savedVitals?.respiratoryRate ?? 20;
        this.recordDraft.vitaL_WEIGHT = this.recordDraft.vitaL_WEIGHT ?? savedVitals?.weight ?? undefined;
        this.recordDraft.vitaL_HEIGHT = this.recordDraft.vitaL_HEIGHT ?? savedVitals?.height ?? undefined;
        this.recordDraft.vitaL_BMI = this.recordDraft.vitaL_BMI ?? savedVitals?.bmi ?? undefined;
        if (this.recordDraft.vitaL_BMI === undefined && this.recordDraft.vitaL_WEIGHT && this.recordDraft.vitaL_HEIGHT) {
            this.recalculateBmi();
        }

        // 2. Parse TOOTH_CHART_JSON (Lớp 1 - lâm sàng) + recordDetails (Lớp 2 - chỉ định Phiếu khám)
        const parsedTeeth: Record<string, ToothConditionCode> = {};
        const examSurfaceMap: Record<string, string[]> = {};
        const clinicalSurfaceMap: Record<string, string[]> = {};

        const tokenRegex = /R?(\d{2})\s*(?:\(([^)]+)\))?/gi;
        details.forEach((d) => {
            if (!d.tD_TOOTH_NUMBER) return;
            let match: RegExpExecArray | null;
            tokenRegex.lastIndex = 0;
            while ((match = tokenRegex.exec(String(d.tD_TOOTH_NUMBER))) !== null) {
                const toothNo = match[1];
                const surfaces = (match[2] || '')
                    .split(/[,;\s]+/)
                    .map((s) => this.normalizeSurfaceCode(s))
                    .filter(Boolean);
                if (!examSurfaceMap[toothNo]) examSurfaceMap[toothNo] = [];
                surfaces.forEach((sf) => {
                    if (!examSurfaceMap[toothNo].includes(sf)) examSurfaceMap[toothNo].push(sf);
                });
            }
        });

        if (this.recordDraft.tootH_CHART_JSON) {
            try {
                const rawChart = JSON.parse(this.recordDraft.tootH_CHART_JSON) || {};
                Object.keys(rawChart).forEach((toothNo) => {
                    const entry = rawChart[toothNo];
                    if (typeof entry === 'string') {
                        parsedTeeth[toothNo] = entry as ToothConditionCode;
                    } else if (entry && typeof entry === 'object') {
                        if (entry.condition) parsedTeeth[toothNo] = entry.condition as ToothConditionCode;
                        if (Array.isArray(entry.surfaces) && entry.surfaces.length > 0) {
                            const locked = examSurfaceMap[toothNo] || [];
                            const extra = entry.surfaces
                                .map((s: any) => this.normalizeSurfaceCode(String(s)))
                                .filter((sf: string) => !!sf && !locked.includes(sf));
                            if (extra.length > 0) {
                                clinicalSurfaceMap[toothNo] = Array.from(new Set(extra));
                            }
                        }
                    }
                });
            } catch { }
        }

        // Mặc định trạng thái 'filled' cho răng có dịch vụ đợt này nếu chưa có tình trạng riêng
        Object.keys(examSurfaceMap).forEach((toothNo) => {
            if (!parsedTeeth[toothNo]) parsedTeeth[toothNo] = 'filled';
        });

        this.treatedToothSurfacesMap = examSurfaceMap;
        this.clinicalToothSurfacesMap = clinicalSurfaceMap;
        this.toothConditions = parsedTeeth;
        this.resolveOdontogramDisplayMode();

        // 3. Parse PROGRESS_NOTES_JSON
        this.progressNotes = [];
        if (this.recordDraft.progresS_NOTES_JSON) {
            try {
                this.progressNotes = JSON.parse(this.recordDraft.progresS_NOTES_JSON) || [];
            } catch { }
        }

        this.initialFormSnapshot = this.computeFormSnapshot();
        setTimeout(() => {
            this.initialFormSnapshot = this.computeFormSnapshot();
        }, 50);
    }



    // =================================================================
    // LƯU NỘI DUNG CHUYÊN MÔN XUỐNG DB (MED_RECORD_DRAFT_Upd)
    // =================================================================
    saveClinicalRecord(afterSaveCallback?: () => void): void {
        if (!this.recordId || this.isReadOnly) return;

        // Gộp trạng thái răng (toothConditions) + mặt răng (Lớp 2 Phiếu khám + Lớp 1 Lâm sàng)
        const serializedToothChart: Record<string, { condition: ToothConditionCode; surfaces: string[] }> = {};
        const allTeeth = new Set([
            ...Object.keys(this.toothConditions || {}),
            ...Object.keys(this.treatedToothSurfacesMap || {}),
            ...Object.keys(this.clinicalToothSurfacesMap || {}),
        ]);

        allTeeth.forEach((toothNo) => {
            const cond = this.toothConditions[toothNo] || 'normal';
            const surfaces = this.getToothSurfaces(toothNo);
            if (cond !== 'normal' || surfaces.length > 0) {
                serializedToothChart[toothNo] = { condition: cond, surfaces };
            }
        });

        // Chuẩn hóa giá trị số dấu hiệu sinh tồn (tránh gửi '' vào int?/decimal? trên C#)
        const toOptionalNumber = (v: any): number | undefined => {
            if (v === null || v === undefined || v === '') return undefined;
            const n = Number(v);
            return isNaN(n) ? undefined : n;
        };
        const toOptionalInt = (v: any): number | undefined => {
            const n = toOptionalNumber(v);
            return n === undefined ? undefined : Math.round(n);
        };

        this.recordDraft.vitaL_PULSE = toOptionalInt(this.recordDraft.vitaL_PULSE);
        this.recordDraft.vitaL_TEMPERATURE = toOptionalNumber(this.recordDraft.vitaL_TEMPERATURE);
        this.recordDraft.vitaL_BLOOD_PRESSURE = this.recordDraft.vitaL_BLOOD_PRESSURE?.trim() || undefined;
        this.recordDraft.vitaL_RESPIRATORY_RATE = toOptionalInt(this.recordDraft.vitaL_RESPIRATORY_RATE);
        this.recordDraft.vitaL_WEIGHT = toOptionalNumber(this.recordDraft.vitaL_WEIGHT);
        this.recordDraft.vitaL_HEIGHT = toOptionalNumber(this.recordDraft.vitaL_HEIGHT);
        this.recordDraft.vitaL_BMI = toOptionalNumber(this.recordDraft.vitaL_BMI);

        this.recordDraft.recorD_ID = this.recordId;
        this.recordDraft.clinicaL_SIGNS = JSON.stringify({
            ...this.clinicalSignsObj,
            vitalSigns: {
                pulse: this.recordDraft.vitaL_PULSE,
                temperature: this.recordDraft.vitaL_TEMPERATURE,
                bloodPressure: this.recordDraft.vitaL_BLOOD_PRESSURE,
                respiratoryRate: this.recordDraft.vitaL_RESPIRATORY_RATE,
                weight: this.recordDraft.vitaL_WEIGHT,
                height: this.recordDraft.vitaL_HEIGHT,
                bmi: this.recordDraft.vitaL_BMI,
            },
        });
        this.recordDraft.tootH_CHART_JSON = JSON.stringify(serializedToothChart);
        this.recordDraft.progresS_NOTES_JSON = JSON.stringify(this.progressNotes || []);

        this.saving = true;
        this._emrService
            .mED_RECORD_DRAFT_Upd(this.recordDraft)
            .pipe(finalize(() => (this.saving = false)))
            .subscribe({
                next: (res: any) => {
                    if (res?.result === '0') {
                        this.initialFormSnapshot = this.computeFormSnapshot();
                        setTimeout(() => {
                            this.initialFormSnapshot = this.computeFormSnapshot();
                        }, 50);
                        if (afterSaveCallback) {
                            afterSaveCallback();
                        } else {
                            this.notify.success(this.l('Đã lưu nội dung chuyên môn hồ sơ bệnh án!'));
                            this.loadRecord();
                        }
                    } else {
                        this.notify.error(res?.errorDesc || this.l('Lưu hồ sơ bệnh án thất bại.'));
                    }
                },
                error: (err) => {
                    console.error('[EMR Edit] Save error:', err);
                    this.notify.error(err?.error?.error?.message || this.l('Có lỗi hệ thống khi lưu bệnh án.'));
                },
            });
    }

    // =================================================================
    // ĐIỀU KHIỂN THU GỌN / MỞ RỘNG MỤC TRÊN TỜ A4 & ZOOM
    // =================================================================
    toggleSection(key: keyof EmrSectionCollapseState): void {
        this.sections[key] = !this.sections[key];
        this.saveSectionPreferences();
    }

    toggleAllSections(): void {
        const target = !this.isAllSectionsExpanded;
        (Object.keys(this.sections) as (keyof EmrSectionCollapseState)[]).forEach((k) => {
            this.sections[k] = target;
        });
        this.saveSectionPreferences();
    }

    scrollToSection(sectionId: string, sectionKey?: keyof EmrSectionCollapseState): void {
        if (sectionKey) {
            this.activeNavSection = sectionKey;
            if (!this.sections[sectionKey]) {
                this.sections[sectionKey] = true;
                this.saveSectionPreferences();
            }
        }
        setTimeout(() => {
            const el = document.getElementById(sectionId);
            if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        }, 40);
    }

    setZoom(level: number): void {
        this.closeToothConditionMenu();
        this.closeQuickActionMenu();
        this.zoomLevel = Math.max(90, Math.min(110, level));
    }

    private loadSectionPreferences(): void {
        try {
            const raw = localStorage.getItem(this.SECTION_PREF_KEY);
            if (raw) {
                this.sections = { ...this.sections, ...JSON.parse(raw) };
            }
        } catch { }
    }

    private saveSectionPreferences(): void {
        try {
            localStorage.setItem(this.SECTION_PREF_KEY, JSON.stringify(this.sections));
        } catch { }
    }

    // =================================================================
    // SƠ ĐỒ RĂNG FDI & DIỄN TIẾN ĐIỀU TRỊ
    // =================================================================
    openToothConditionMenu(event: MouseEvent, tooth: string): void {
        event.stopPropagation();
        if (this.isReadOnly) return;

        const targetEl = event.currentTarget as HTMLElement | null;
        if (!targetEl) return;

        // Bấm lại đúng răng đang mở menu -> đóng gọn
        if (this.activeToothTippy && this.activeToothTippyCode === tooth) {
            this.closeToothConditionMenu();
            return;
        }

        this.closeToothConditionMenu();

        const instance = tippyDefault(targetEl, {
            content: () => this.buildToothConditionMenuElement(tooth),
            allowHTML: true,
            interactive: true,
            arrow: true,
            trigger: 'manual',
            placement: 'bottom',
            theme: 'luxury-shift odontogram-picker',
            appendTo: document.body,
            maxWidth: 260,
            offset: [0, 12],
            onHidden: (inst: any) => {
                inst.destroy();
                this._ngZone.run(() => {
                    if (this.activeToothTippy === inst) {
                        this.activeToothTippy = null;
                        this.activeToothTippyCode = null;
                    }
                });
            },
        });

        this.activeToothTippy = instance;
        this.activeToothTippyCode = tooth;
        instance.show();
    }

    closeToothConditionMenu(): void {
        if (this.activeToothTippy) {
            try {
                this.activeToothTippy.hide();
                this.activeToothTippy.destroy();
            } catch { }
            this.activeToothTippy = null;
            this.activeToothTippyCode = null;
        }
    }

    private buildToothConditionMenuElement(tooth: string): HTMLElement {
        const currentCond = this.getToothCondition(tooth);
        const allSurfaces = this.getToothSurfaces(tooth);
        const examSurfaces = this.getExamSurfaces(tooth);
        const isDeciduous = FdiToothConstants.isDeciduous(tooth);

        const container = document.createElement('div');
        container.className = 'odontogram-tippy-menu';

        const header = document.createElement('div');
        header.className = 'odontogram-tippy-header';

        const titleSpan = document.createElement('span');
        titleSpan.className = 'odontogram-tippy-title';
        titleSpan.textContent = `Răng ${tooth}${isDeciduous ? ' (Trẻ em)' : ''}`;
        header.appendChild(titleSpan);

        if (allSurfaces.length > 0) {
            const surfBadge = document.createElement('span');
            surfBadge.className = 'odontogram-tippy-surface-badge';
            surfBadge.textContent = `Mặt: ${allSurfaces.join(', ')}`;
            header.appendChild(surfBadge);
        }

        container.appendChild(header);

        const list = document.createElement('div');
        list.className = 'odontogram-tippy-list';

        this.toothConditionLegend.forEach((item) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `odontogram-tippy-item cond-${item.code}${currentCond === item.code ? ' is-selected' : ''}`;

            const left = document.createElement('span');
            left.className = 'odontogram-tippy-item-left';

            const codeBadge = document.createElement('span');
            codeBadge.className = `odontogram-tippy-code cond-${item.code}`;
            codeBadge.textContent = item.short || '—';

            const labelSpan = document.createElement('span');
            labelSpan.className = 'odontogram-tippy-label';
            labelSpan.textContent = item.label;

            left.appendChild(codeBadge);
            left.appendChild(labelSpan);
            btn.appendChild(left);

            if (currentCond === item.code) {
                const check = document.createElement('i');
                check.className = 'fa-solid fa-check odontogram-tippy-check';
                btn.appendChild(check);
            }

            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                this._ngZone.run(() => {
                    this.setToothCondition(tooth, item.code);
                    if (item.code === 'normal' || item.code === 'missing') {
                        this.closeToothConditionMenu();
                    } else if (this.activeToothTippy) {
                        this.activeToothTippy.setContent(this.buildToothConditionMenuElement(tooth));
                        this.activeToothTippy.popperInstance?.update();
                    }
                });
            });

            list.appendChild(btn);
        });

        container.appendChild(list);

        // Lớp 1 (Lâm sàng) + Lớp 2 (Khóa từ Phiếu khám): Chọn nhanh mặt răng ngay trong Tippy
        const showSurfacePicker = (currentCond !== 'normal' && currentCond !== 'missing') || examSurfaces.length > 0;
        if (showSurfacePicker) {
            const surfaceSection = document.createElement('div');
            surfaceSection.className = 'odontogram-tippy-surfaces';

            const surfHeader = document.createElement('div');
            surfHeader.className = 'odontogram-tippy-surfaces-header';

            const surfTitle = document.createElement('span');
            surfTitle.className = 'odontogram-tippy-surfaces-title';
            surfTitle.textContent = 'Mặt răng';
            surfHeader.appendChild(surfTitle);

            if (examSurfaces.length > 0) {
                const lockHint = document.createElement('span');
                lockHint.className = 'odontogram-tippy-lock-hint';
                lockHint.innerHTML = '<i class="fa-solid fa-lock"></i><span>Từ phiếu khám</span>';
                surfHeader.appendChild(lockHint);
            }

            surfaceSection.appendChild(surfHeader);

            const chipsRow = document.createElement('div');
            chipsRow.className = 'odontogram-tippy-surface-chips';

            const surfaceOptions = this.getAvailableSurfaceOptions(tooth);
            surfaceOptions.forEach((opt) => {
                const isLocked = this.isExamSurface(tooth, opt.code);
                const isClinical = this.isClinicalSurface(tooth, opt.code);

                const chip = document.createElement('button');
                chip.type = 'button';
                chip.className = `odontogram-tippy-surface-chip${isLocked ? ' is-locked' : isClinical ? ' is-active' : ''}`;
                chip.title = isLocked
                    ? `${opt.label} — Mặt chỉ định từ Phiếu khám (dùng 'Trả phiếu' để sửa)`
                    : `${opt.label} — Bấm để đánh dấu/bỏ đánh dấu`;

                if (isLocked) {
                    chip.disabled = true;
                    chip.innerHTML = `<i class="fa-solid fa-lock"></i><span>${opt.display}</span>`;
                } else {
                    chip.textContent = opt.display;
                    chip.addEventListener('click', (e) => {
                        e.stopPropagation();
                        this._ngZone.run(() => {
                            this.toggleClinicalSurface(tooth, opt.code);
                            if (this.activeToothTippy) {
                                this.activeToothTippy.setContent(this.buildToothConditionMenuElement(tooth));
                                this.activeToothTippy.popperInstance?.update();
                            }
                        });
                    });
                }

                chipsRow.appendChild(chip);
            });

            surfaceSection.appendChild(chipsRow);
            container.appendChild(surfaceSection);
        }

        return container;
    }

    setToothCondition(tooth: string, condition: ToothConditionCode): void {
        if (this.isReadOnly) return;
        if (condition === 'normal') {
            delete this.toothConditions[tooth];
            delete this.clinicalToothSurfacesMap[tooth];
        } else {
            this.toothConditions[tooth] = condition;
            if (condition === 'missing') {
                delete this.clinicalToothSurfacesMap[tooth];
            }
        }
        this.syncIntraOralExamFromOdontogram();
    }

    toggleClinicalSurface(tooth: string, surfaceCode: string): void {
        if (this.isReadOnly) return;
        const normalized = this.normalizeSurfaceCode(surfaceCode);
        if (!normalized || this.isExamSurface(tooth, normalized)) return;

        const current = this.clinicalToothSurfacesMap[tooth] || [];
        if (current.includes(normalized)) {
            const next = current.filter((s) => s !== normalized);
            if (next.length === 0) {
                delete this.clinicalToothSurfacesMap[tooth];
            } else {
                this.clinicalToothSurfacesMap[tooth] = next;
            }
        } else {
            this.clinicalToothSurfacesMap[tooth] = [...current, normalized];
        }
        this.syncIntraOralExamFromOdontogram();
    }

    private normalizeSurfaceCode(code: string): string {
        const up = String(code || '').trim().toUpperCase();
        if (!up) return '';
        if (up === 'O') return 'N';
        if (up === 'M') return 'G';
        if (up === 'D') return 'X';
        if (up === 'B' || up === 'V' || up === 'F') return 'NG';
        if (up === 'L' || up === 'P') return 'T';
        return up;
    }

    private formatSurfaceDisplay(code: string): string {
        const norm = this.normalizeSurfaceCode(code);
        return norm === 'NG' ? 'Ng' : norm;
    }

    private getAvailableSurfaceOptions(tooth: string): { code: string; display: string; label: string }[] {
        const opts: { code: string; display: string; label: string }[] = [
            { code: 'NG', display: 'Ng', label: 'Mặt ngoài' },
            { code: 'T', display: 'T', label: 'Mặt trong' },
            { code: 'G', display: 'G', label: 'Mặt gần' },
            { code: 'X', display: 'X', label: 'Mặt xa' },
        ];
        if (!this.isAnteriorTooth(tooth)) {
            opts.unshift({ code: 'N', display: 'N', label: 'Mặt nhai' });
        }
        return opts;
    }

    getExamSurfaces(tooth: string): string[] {
        return this.treatedToothSurfacesMap[tooth] || [];
    }

    isExamSurface(tooth: string, surfaceCode: string): boolean {
        const target = this.normalizeSurfaceCode(surfaceCode);
        return this.getExamSurfaces(tooth).some((s) => this.normalizeSurfaceCode(s) === target);
    }

    isClinicalSurface(tooth: string, surfaceCode: string): boolean {
        const target = this.normalizeSurfaceCode(surfaceCode);
        return (this.clinicalToothSurfacesMap[tooth] || []).some((s) => this.normalizeSurfaceCode(s) === target);
    }

    getToothCondition(tooth: string): ToothConditionCode {
        return this.toothConditions[tooth] || 'normal';
    }

    getToothShortCode(tooth: string): string {
        const cond = this.getToothCondition(tooth);
        return this.toothConditionLegend.find((x) => x.code === cond)?.short || '';
    }

    getToothConditionLabel(tooth: string): string {
        const cond = this.getToothCondition(tooth);
        return this.toothConditionLegend.find((x) => x.code === cond)?.label || 'Bình thường';
    }

    getToothTooltip(tooth: string): string {
        const parts: string[] = [`R${tooth}`];
        const cond = this.getToothCondition(tooth);
        if (cond !== 'normal') {
            parts.push(this.getToothConditionLabel(tooth));
        }
        const examSurf = this.getExamSurfaces(tooth);
        const clinicalSurf = this.clinicalToothSurfacesMap[tooth] || [];
        if (examSurf.length > 0) {
            parts.push(`Điều trị: ${examSurf.map((s) => this.formatSurfaceDisplay(s)).join(', ')}`);
        }
        if (clinicalSurf.length > 0) {
            parts.push(`Lâm sàng: ${clinicalSurf.map((s) => this.formatSurfaceDisplay(s)).join(', ')}`);
        }
        return parts.join(' • ');
    }

    hasTreatmentOnTooth(tooth: string): boolean {
        return Object.prototype.hasOwnProperty.call(this.treatedToothSurfacesMap, tooth);
    }

    getToothSurfaces(tooth: string): string[] {
        const merged = [
            ...(this.treatedToothSurfacesMap[tooth] || []),
            ...(this.clinicalToothSurfacesMap[tooth] || []),
        ].map((s) => this.formatSurfaceDisplay(s));
        return Array.from(new Set(merged));
    }

    getTreatedSurfacesLabel(tooth: string): string {
        const list = this.getToothSurfaces(tooth);
        return list.length > 0 ? list.join(',') : '';
    }

    // Helpers sơ đồ mặt răng hình vuông đồng bộ với Phiếu khám (examination-edit)
    isAnteriorTooth(tooth: string): boolean {
        const pos = Number(tooth) % 10;
        return pos >= 1 && pos <= 3;
    }

    isUpperJaw(tooth: string): boolean {
        const quad = Math.floor(Number(tooth) / 10);
        return quad === 1 || quad === 2 || quad === 5 || quad === 6;
    }

    isPatientRightSide(tooth: string): boolean {
        const quad = Math.floor(Number(tooth) / 10);
        return quad === 1 || quad === 4 || quad === 5 || quad === 8;
    }

    getTopSurfaceCode(tooth: string): string {
        return this.isUpperJaw(tooth) ? 'Ng' : 'T';
    }

    getBottomSurfaceCode(tooth: string): string {
        return this.isUpperJaw(tooth) ? 'T' : 'Ng';
    }

    getLeftSurfaceCode(tooth: string): string {
        return this.isPatientRightSide(tooth) ? 'X' : 'G';
    }

    getRightSurfaceCode(tooth: string): string {
        return this.isPatientRightSide(tooth) ? 'G' : 'X';
    }

    hasSurface(tooth: string, surfaceCode: string): boolean {
        return this.isExamSurface(tooth, surfaceCode) || this.isClinicalSurface(tooth, surfaceCode);
    }

    // Tự động tóm tắt tình trạng răng vào mục "Khám trong miệng (Mô mềm, Răng)"
    private syncIntraOralExamFromOdontogram(): void {
        const summary = this.buildOdontogramIntraOralSummary();
        const currentText = (this.clinicalSignsObj.intraOralExam || '').trim();
        const summaryLine = summary ? `Tình trạng răng: ${summary}.` : '';
        const summaryLineRegex = /^Tình trạng răng:.*$/m;

        if (summaryLineRegex.test(currentText)) {
            const updated = summaryLine
                ? currentText.replace(summaryLineRegex, summaryLine)
                : currentText
                    .replace(summaryLineRegex, '')
                    .replace(/\n{2,}/g, '\n')
                    .trim();
            this.clinicalSignsObj.intraOralExam = updated;
        } else if (summaryLine) {
            this.clinicalSignsObj.intraOralExam = currentText ? `${currentText}\n${summaryLine}` : summaryLine;
        }
    }

    buildOdontogramIntraOralSummary(): string {
        const conditionConfigs: {
            code: Exclude<ToothConditionCode, 'normal'>;
            label: string;
            manyLabel: string;
        }[] = [
                { code: 'missing', label: 'Mất răng', manyLabel: 'Mất nhiều răng' },
                { code: 'caries', label: 'Sâu răng', manyLabel: 'Sâu nhiều răng' },
                { code: 'endo', label: 'Điều trị tủy', manyLabel: 'Điều trị tủy nhiều răng' },
                { code: 'filled', label: 'Đã trám', manyLabel: 'Đã trám nhiều răng' },
                { code: 'crown', label: 'Phục hình sứ', manyLabel: 'Phục hình sứ nhiều răng' },
                { code: 'implant', label: 'Cấy ghép Implant', manyLabel: 'Cấy ghép Implant nhiều răng' },
            ];

        const orderIndex = new Map<string, number>();
        FdiToothConstants.ALL_TEETH.forEach((t, idx) => orderIndex.set(t, idx));

        const upperPerm: readonly string[] = [...this.upperRightTeeth, ...this.upperLeftTeeth];
        const lowerPerm: readonly string[] = [...this.lowerRightTeeth, ...this.lowerLeftTeeth];
        const upperDecid: readonly string[] = [...this.upperRightDeciduous, ...this.upperLeftDeciduous];
        const lowerDecid: readonly string[] = [...this.lowerRightDeciduous, ...this.lowerLeftDeciduous];

        const segments: string[] = [];

        conditionConfigs.forEach((cfg) => {
            const teeth = Object.keys(this.toothConditions || {})
                .filter((t) => this.toothConditions[t] === cfg.code)
                .sort((a, b) => (orderIndex.get(a) ?? 999) - (orderIndex.get(b) ?? 999));

            if (teeth.length === 0) return;

            const toothSet = new Set(teeth);
            const permTeeth = teeth.filter((t) => FdiToothConstants.isPermanent(t));
            const decidTeeth = teeth.filter((t) => FdiToothConstants.isDeciduous(t));

            const formatList = (arr: string[]): string =>
                arr
                    .map((t) => {
                        if (cfg.code === 'missing') return `R${t}`;
                        const surfs = this.getToothSurfaces(t);
                        return surfs.length > 0 ? `R${t} (${surfs.join(', ')})` : `R${t}`;
                    })
                    .join(', ');

            const parts: string[] = [];

            // 1. Nhóm răng vĩnh viễn
            if (permTeeth.length > 0) {
                const isFullUpper = upperPerm.every((t) => toothSet.has(t));
                const isFullLower = lowerPerm.every((t) => toothSet.has(t));

                if (isFullUpper && isFullLower) {
                    parts.push(`${cfg.label} toàn bộ 2 hàm`);
                } else if (isFullUpper) {
                    const remLower = permTeeth.filter((t) => lowerPerm.includes(t));
                    if (remLower.length === 0) {
                        parts.push(`${cfg.label} toàn hàm trên`);
                    } else if (remLower.length <= 5) {
                        parts.push(`${cfg.label} toàn hàm trên và ${formatList(remLower)}`);
                    } else {
                        parts.push(`${cfg.label} toàn hàm trên và nhiều răng hàm dưới (${remLower.length} răng)`);
                    }
                } else if (isFullLower) {
                    const remUpper = permTeeth.filter((t) => upperPerm.includes(t));
                    if (remUpper.length === 0) {
                        parts.push(`${cfg.label} toàn hàm dưới`);
                    } else if (remUpper.length <= 5) {
                        parts.push(`${cfg.label} toàn hàm dưới và ${formatList(remUpper)}`);
                    } else {
                        parts.push(`${cfg.label} toàn hàm dưới và nhiều răng hàm trên (${remUpper.length} răng)`);
                    }
                } else if (permTeeth.length <= 5) {
                    parts.push(`${cfg.label} ${formatList(permTeeth)}`);
                } else {
                    const hasUpper = permTeeth.some((t) => upperPerm.includes(t));
                    const hasLower = permTeeth.some((t) => lowerPerm.includes(t));
                    const jawScope = hasUpper && hasLower ? ' 2 hàm' : hasUpper ? ' hàm trên' : ' hàm dưới';
                    parts.push(`${cfg.manyLabel}${jawScope} (${permTeeth.length} răng)`);
                }
            }

            // 2. Nhóm răng sữa / trẻ em
            if (decidTeeth.length > 0) {
                const isFullUpperD = upperDecid.every((t) => toothSet.has(t));
                const isFullLowerD = lowerDecid.every((t) => toothSet.has(t));
                const prefix = parts.length > 0 ? 'răng sữa' : `${cfg.label} răng sữa`;

                if (isFullUpperD && isFullLowerD) {
                    parts.push(`${prefix} toàn bộ 2 hàm`);
                } else if (isFullUpperD) {
                    const remLowerD = decidTeeth.filter((t) => lowerDecid.includes(t));
                    if (remLowerD.length === 0) {
                        parts.push(`${prefix} toàn hàm trên`);
                    } else if (remLowerD.length <= 5) {
                        parts.push(`${prefix} toàn hàm trên và ${formatList(remLowerD)}`);
                    } else {
                        parts.push(`${prefix} toàn hàm trên và nhiều răng sữa hàm dưới (${remLowerD.length} răng)`);
                    }
                } else if (isFullLowerD) {
                    const remUpperD = decidTeeth.filter((t) => upperDecid.includes(t));
                    if (remUpperD.length === 0) {
                        parts.push(`${prefix} toàn hàm dưới`);
                    } else if (remUpperD.length <= 5) {
                        parts.push(`${prefix} toàn hàm dưới và ${formatList(remUpperD)}`);
                    } else {
                        parts.push(`${prefix} toàn hàm dưới và nhiều răng sữa hàm trên (${remUpperD.length} răng)`);
                    }
                } else if (decidTeeth.length <= 5) {
                    parts.push(`${prefix} ${formatList(decidTeeth)}`);
                } else {
                    parts.push(`${parts.length > 0 ? 'nhiều răng sữa' : `${cfg.manyLabel} sữa`} (${decidTeeth.length} răng)`);
                }
            }

            if (parts.length > 0) {
                segments.push(parts.join(', '));
            }
        });

        return segments.join('; ');
    }

    get treatedTeethSummaryList(): { tooth: string; surfaces: string }[] {
        return Object.keys(this.treatedToothSurfacesMap).map((tooth) => ({
            tooth,
            surfaces: this.treatedToothSurfacesMap[tooth].join(', '),
        }));
    }

    closeQuickActionMenu(): void {
        if (this.quickActionTippy) {
            try {
                this.quickActionTippy.hide();
                this.quickActionTippy.destroy();
            } catch { }
            this.quickActionTippy = null;
        }
    }

    openOdontogramQuickActionsMenu(event: MouseEvent): void {
        event.stopPropagation();
        if (this.isReadOnly) return;

        const targetEl = event.currentTarget as HTMLElement | null;
        if (!targetEl) return;

        if (this.quickActionTippy) {
            this.closeQuickActionMenu();
            return;
        }

        this.closeToothConditionMenu();

        const container = document.createElement('div');
        container.className = 'odontogram-tippy-menu';

        const header = document.createElement('div');
        header.className = 'odontogram-tippy-header';
        const title = document.createElement('span');
        title.className = 'odontogram-tippy-title';
        title.textContent = 'Đánh dấu nhanh sơ đồ răng';
        header.appendChild(title);
        container.appendChild(header);

        const list = document.createElement('div');
        list.className = 'odontogram-tippy-list';

        const actions: { label: string; icon: string; tone: string; run: () => void }[] = [
            {
                label: 'Mất răng toàn hàm trên',
                icon: 'fa-solid fa-arrow-up',
                tone: 'cond-missing',
                run: () => this.markFullArchCondition('upper', 'missing'),
            },
            {
                label: 'Mất răng toàn hàm dưới',
                icon: 'fa-solid fa-arrow-down',
                tone: 'cond-missing',
                run: () => this.markFullArchCondition('lower', 'missing'),
            },
            {
                label: 'Mất răng toàn bộ 2 hàm',
                icon: 'fa-solid fa-teeth-open',
                tone: 'cond-missing',
                run: () => this.markFullArchCondition('both', 'missing'),
            },
            {
                label: 'Xóa đánh dấu lâm sàng',
                icon: 'fa-solid fa-rotate-left',
                tone: 'cond-caries',
                run: () => this.clearClinicalOdontogramMarks(),
            },
        ];

        actions.forEach((act) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'odontogram-tippy-item';

            const left = document.createElement('span');
            left.className = 'odontogram-tippy-item-left';

            const iconBadge = document.createElement('span');
            iconBadge.className = `odontogram-tippy-code ${act.tone}`;
            iconBadge.innerHTML = `<i class="${act.icon}"></i>`;

            const lbl = document.createElement('span');
            lbl.className = 'odontogram-tippy-label';
            lbl.textContent = act.label;

            left.appendChild(iconBadge);
            left.appendChild(lbl);
            btn.appendChild(left);

            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                this._ngZone.run(() => {
                    act.run();
                    this.closeQuickActionMenu();
                });
            });

            list.appendChild(btn);
        });

        container.appendChild(list);

        this.quickActionTippy = tippyDefault(targetEl, {
            content: container,
            allowHTML: true,
            interactive: true,
            arrow: true,
            trigger: 'manual',
            placement: 'bottom-end',
            theme: 'luxury-shift odontogram-picker',
            appendTo: document.body,
            maxWidth: 260,
            offset: [0, 10],
            onHidden: (inst: any) => {
                inst.destroy();
                this._ngZone.run(() => {
                    if (this.quickActionTippy === inst) {
                        this.quickActionTippy = null;
                    }
                });
            },
        });

        this.quickActionTippy.show();
    }

    markFullArchCondition(arch: 'upper' | 'lower' | 'both', condition: ToothConditionCode): void {
        if (this.isReadOnly) return;
        const targets: string[] = [];
        if (arch === 'upper' || arch === 'both') {
            targets.push(...this.upperRightTeeth, ...this.upperLeftTeeth);
        }
        if (arch === 'lower' || arch === 'both') {
            targets.push(...this.lowerRightTeeth, ...this.lowerLeftTeeth);
        }
        targets.forEach((t) => {
            this.toothConditions[t] = condition;
            if (condition === 'missing') {
                delete this.clinicalToothSurfacesMap[t];
            }
        });
        this.syncIntraOralExamFromOdontogram();
    }

    clearClinicalOdontogramMarks(): void {
        if (this.isReadOnly) return;
        this.toothConditions = {};
        this.clinicalToothSurfacesMap = {};
        // Giữ trạng thái mặc định cho răng có chỉ định từ Phiếu khám
        Object.keys(this.treatedToothSurfacesMap || {}).forEach((toothNo) => {
            this.toothConditions[toothNo] = 'filled';
        });
        this.syncIntraOralExamFromOdontogram();
    }

    onSelectIcd10Preset(code: string): void {
        if (!code || this.isReadOnly) return;

        const found = this.dentalIcd10List.find((x) => x.icD10_CODE === code);
        const existingCodes = (this.recordDraft.icD10_CODE || '')
            .split(/[,;\s]+/)
            .map((c) => c.trim())
            .filter(Boolean);

        if (!existingCodes.some((c) => c.toUpperCase() === code.toUpperCase())) {
            existingCodes.push(code);
            this.recordDraft.icD10_CODE = existingCodes.join(', ');
        }

        if (found?.icD10_NAME) {
            const currentDiag = (this.recordDraft.diagnosis || '').trim();
            if (!currentDiag.toLowerCase().includes(found.icD10_NAME.toLowerCase())) {
                this.recordDraft.diagnosis = currentDiag
                    ? `${currentDiag}; ${found.icD10_NAME}`
                    : found.icD10_NAME;
            }
        }

        setTimeout(() => (this.selectedIcd10Preset = ''), 0);
    }

    addProgressNote(): void {
        if (this.isReadOnly) return;
        this.progressNotes.push({
            date: this.formatDateTime(new Date()),
            content: '',
            procedure: '',
            doctorName: this.recordDraft?.doctoR_NAME || this.examination?.doctoR_NAME || '',
        });
    }

    removeProgressNote(index: number): void {
        if (this.isReadOnly) return;
        this.progressNotes.splice(index, 1);
    }

    // =================================================================
    // TRẢ VỀ PHIẾU KHÁM & IN BỆNH ÁN
    // =================================================================
    openReturnToExam(): void {
        if (!this.recordId || this.isRecordSigned || this.hasActiveBkavInvoice) return;
        this.returnExamModal?.show({
            recordId: this.recordId,
            exmCode: (this.examination as any)?.exM_CODE || this.recordId,
            patientName: this.customer?.cuS_NAME || this.examination?.patienT_NAME || '',
        });
    }

    onExamReturned(evt: { recordId: string; navigated: boolean }): void {
        if (!evt.navigated) {
            this._router.navigate(['/app/admin/medical/electronic-medical-record']);
        }
    }

    printA4Sheet(): void {
        // Mở tất cả các mục trước khi in để bản in A4 không bị thiếu nội dung đang thu gọn
        const backupState = { ...this.sections };
        (Object.keys(this.sections) as (keyof EmrSectionCollapseState)[]).forEach((k) => {
            this.sections[k] = true;
        });
        setTimeout(() => {
            window.print();
            this.sections = backupState;
        }, 120);
    }

    goBackToList(): void {
        if (!this.isReadOnly && this.hasUnsavedChanges) {
            this.message.confirm(
                this.l('Hồ sơ bệnh án có thay đổi chưa lưu. Bạn có chắc chắn muốn quay lại danh sách?'),
                this.l('Chưa lưu thay đổi'),
                (isConfirmed) => {
                    if (isConfirmed) {
                        this._router.navigate(['/app/admin/medical/electronic-medical-record']);
                    }
                }
            );
            return;
        }
        this._router.navigate(['/app/admin/medical/electronic-medical-record']);
    }

    // =================================================================
    // HELPERS HIỂN THỊ
    // =================================================================
    getPatientAge(dob: any): string {
        if (!dob) return '—';
        const d = dob instanceof DateTime ? dob.toJSDate() : new Date(dob);
        if (isNaN(d.getTime())) return '—';
        const age = new Date().getFullYear() - d.getFullYear();
        return age >= 0 ? `${age} tuổi` : '—';
    }

    formatDateTime(dt: any): string {
        if (!dt) return '—';
        if (dt instanceof DateTime || (dt && typeof dt.toFormat === 'function')) {
            return dt.toFormat('dd/MM/yyyy HH:mm');
        }
        const d = new Date(dt);
        if (!isNaN(d.getTime())) {
            const dd = ('0' + d.getDate()).slice(-2);
            const mm = ('0' + (d.getMonth() + 1)).slice(-2);
            const yyyy = d.getFullYear();
            const hh = ('0' + d.getHours()).slice(-2);
            const min = ('0' + d.getMinutes()).slice(-2);
            return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
        }
        return String(dt);
    }

    setOdontogramMode(mode: OdontogramDisplayMode): void {
        this.closeToothConditionMenu();
        this.odontogramMode = mode === OdontogramDisplayMode.Deciduous ? OdontogramDisplayMode.Mixed : mode;
    }

    recalculateBmi(): void {
        const w = Number(this.recordDraft.vitaL_WEIGHT);
        const hCm = Number(this.recordDraft.vitaL_HEIGHT);
        if (w > 0 && hCm > 0) {
            const hM = hCm / 100;
            this.recordDraft.vitaL_BMI = Math.round((w / (hM * hM)) * 10) / 10;
        } else {
            this.recordDraft.vitaL_BMI = undefined;
        }
    }

    get bmiCategory(): { label: string; cls: string } | null {
        const bmi = Number(this.recordDraft.vitaL_BMI);
        if (!bmi || isNaN(bmi) || bmi <= 0) return null;
        if (bmi < 18.5) return { label: 'Thiếu cân', cls: 'bmi-under' };
        if (bmi < 23) return { label: 'Bình thường', cls: 'bmi-normal' };
        if (bmi < 25) return { label: 'Thừa cân', cls: 'bmi-over' };
        return { label: 'Béo phì', cls: 'bmi-obese' };
    }

    fillNormalClinicalTemplate(): void {
        if (this.isReadOnly) return;

        if (!this.clinicalSignsObj.extraOralExam?.trim()) {
            this.clinicalSignsObj.extraOralExam =
                'Mặt cân xứng, không sưng nề, khớp thái dương hàm vận động bình thường, hạch ngoại vi không sờ chạm.';
        }
        const currentIntra = (this.clinicalSignsObj.intraOralExam || '').trim();
        const normalSoftTissue = 'Niêm mạc miệng hồng hào, không loét trợt; lưỡi sạch; sàn miệng mềm.';
        if (!currentIntra) {
            this.clinicalSignsObj.intraOralExam = normalSoftTissue;
        } else if (/^Tình trạng răng:/i.test(currentIntra)) {
            this.clinicalSignsObj.intraOralExam = `${normalSoftTissue}\n${currentIntra}`;
        }
        if (!this.clinicalSignsObj.periodontalStatus?.trim()) {
            this.clinicalSignsObj.periodontalStatus =
                'Lợi hồng nhạt, ít vôi răng độ I, không chảy máu tự phát.';
        }
    }

    // =================================================================
    // KÝ SỐ BỆNH ÁN, HỦY CHỮ KÝ & XEM PDF CHÍNH THỨC (EMR_MASTER)
    // =================================================================
    get canSignRecord(): boolean {
        return (
            !this.isRecordSigned &&
            !this.loading &&
            !this.saving &&
            !this.signing &&
            this.doctorSignatureInfo.allowDigitalSign &&
            !!this.doctorSignatureInfo.signatureDataUrl
        );
    }

    onClickSignRecord(): void {
        if (!this.recordId || this.isRecordSigned || this.signing || this.saving) return;

        if (!this.doctorSignatureInfo.allowDigitalSign) {
            this.message.warn(this.l('Tài khoản của bạn chưa được cấp quyền ký số hồ sơ bệnh án.'));
            return;
        }

        if (!this.doctorSignatureInfo.signatureDataUrl) {
            this.message.warn(
                this.l('Bạn chưa đăng ký chữ ký mẫu. Vui lòng vào Cài đặt tài khoản để thiết lập chữ ký trước khi ký bệnh án.')
            );
            return;
        }

        if (!this.recordDraft?.diagnosis?.trim()) {
            this.scrollToSection('sec-diagnosis', 'diagnosis');
            this.message.warn(this.l('Vui lòng nhập Chẩn đoán xác định (Mục VI) trước khi ký số hồ sơ bệnh án.'));
            return;
        }

        this.message.confirm(
            this.l('Sau khi ký số, toàn bộ nội dung chuyên môn và viện phí sẽ được niêm phong toàn vẹn và xuất bản lưu trữ chính thức. Bạn có chắc chắn muốn ký xác nhận?'),
            this.l('Xác nhận ký số hồ sơ bệnh án'),
            (isConfirmed) => {
                if (!isConfirmed) return;

                if (this.hasUnsavedChanges) {
                    this.saveClinicalRecord(() => this.executeSignRecord());
                } else {
                    this.executeSignRecord();
                }
            }
        );
    }

    private executeSignRecord(): void {
        this.signing = true;
        this._emrService
            .signElectronicMedicalRecord(this.recordId)
            .pipe(finalize(() => (this.signing = false)))
            .subscribe({
                next: (res) => {
                    if (res?.result === '0') {
                        this.notify.success(this.l('Ký số hồ sơ bệnh án thành công! Hệ thống đang khởi tạo bản lưu trữ PDF...'));
                        this.emrMasterJobState = {
                            status: 'PROCESSING',
                            signedDocId: res.id,
                        };
                        this.loadRecord();
                    } else {
                        this.notify.error(res?.errorDesc || this.l('Ký số hồ sơ bệnh án thất bại.'));
                    }
                },
                error: (err: any) => {
                    console.error('[EMR Sign] Error:', err);
                    this.notify.error(err?.error?.error?.message || this.l('Có lỗi xảy ra khi ký số hồ sơ bệnh án.'));
                },
            });
    }

    onClickUnsignRecord(): void {
        if (!this.recordId || !this.isRecordSigned || this.unsigning) return;

        if (this.hasActiveBkavInvoice) {
            this.message.warn(this.l('Hồ sơ đã phát hành hóa đơn điện tử BKAV, không thể hủy chữ ký số.'));
            return;
        }

        // Nhập lý do hủy chữ ký số (bắt buộc bởi SP MED_RECORD_DRAFT_Unsign)
        Swal.fire({
            title: this.l('Hủy chữ ký số hồ sơ bệnh án'),
            text: this.l('Vui lòng nhập lý do hủy chữ ký để mở khóa chỉnh sửa chuyên môn:'),
            input: 'textarea',
            inputPlaceholder: this.l('VD: Bổ sung kết quả đọc phim X-Quang / cập nhật diễn tiến điều trị...'),
            showCancelButton: true,
            confirmButtonText: this.l('Xác nhận hủy ký'),
            cancelButtonText: this.l('Đóng'),
            confirmButtonColor: '#dc2626',
            inputValidator: (value: string) => {
                if (!value || !value.trim()) {
                    return this.l('Lý do hủy chữ ký không được để trống!');
                }
                return null;
            },
        }).then((result) => {
            if (result.isConfirmed && result.value) {
                this.executeUnsignRecord(String(result.value).trim());
            }
        });
    }

    private executeUnsignRecord(reason: string): void {
        this.unsigning = true;
        this._emrService
            .unsignElectronicMedicalRecord(this.recordId, reason)
            .pipe(finalize(() => (this.unsigning = false)))
            .subscribe({
                next: (res) => {
                    if (res?.result === '0') {
                        this.stopPdfStatusPolling();
                        this.emrMasterJobState = { status: 'NONE' };
                        this.notify.success(this.l('Đã hủy chữ ký số. Bạn có thể chỉnh sửa lại nội dung bệnh án.'));
                        this.loadRecord();
                    } else {
                        this.notify.error(res?.errorDesc || this.l('Hủy chữ ký số thất bại.'));
                    }
                },
                error: (err: any) => {
                    console.error('[EMR Unsign] Error:', err);
                    this.notify.error(err?.error?.error?.message || this.l('Có lỗi xảy ra khi hủy chữ ký số.'));
                },
            });
    }

    private normalizePdfJobStatus(raw?: string): 'NONE' | 'PROCESSING' | 'COMPLETED' | 'FAILED' {
        const up = (raw || 'NONE').toUpperCase();
        if (up === 'PROCESSING' || up === 'COMPLETED' || up === 'FAILED') {
            return up;
        }
        return 'NONE';
    }

    private checkEmrMasterPdfStatus(autoStartPoll: boolean): void {
        this._emrService.getEmrPdfJobStatus(this.recordId).pipe(catchError(() => of(null as EmrPdfJobCacheItem | null))).subscribe({
            next: (st) => {
                if (!st) return;
                const status = this.normalizePdfJobStatus(st.status);
                this.emrMasterJobState = {
                    status,
                    emrMasterId: st.emrMasterId,
                    signedDocId: st.signedDocId,
                    errorMessage: st.errorMessage,
                };

                if (status === 'PROCESSING' && autoStartPoll) {
                    this.startPdfStatusPolling();
                }
            },
        });
    }

    private startPdfStatusPolling(): void {
        this.stopPdfStatusPolling();
        let attempts = 0;

        this.pdfPollSub = interval(2500)
            .pipe(
                takeWhile(() => attempts < 36 && this.emrMasterJobState.status === 'PROCESSING'),
                switchMap(() => {
                    attempts++;
                    return this._emrService
                        .getEmrPdfJobStatus(this.recordId)
                        .pipe(catchError(() => of(null as EmrPdfJobCacheItem | null)));
                })
            )
            .subscribe((st) => {
                if (!st) return;
                const status = this.normalizePdfJobStatus(st.status);
                this.emrMasterJobState = {
                    status,
                    emrMasterId: st.emrMasterId,
                    signedDocId: st.signedDocId,
                    errorMessage: st.errorMessage,
                };

                if (status === 'COMPLETED') {
                    this.stopPdfStatusPolling();
                    this.notify.success(this.l('Hồ sơ bệnh án PDF chính thức đã được lưu trữ hoàn tất!'));
                } else if (status === 'FAILED') {
                    this.stopPdfStatusPolling();
                    this.notify.error(st.errorMessage || this.l('Xuất bản PDF bệnh án gặp sự cố.'));
                }
            });
    }

    private stopPdfStatusPolling(): void {
        if (this.pdfPollSub) {
            this.pdfPollSub.unsubscribe();
            this.pdfPollSub = undefined;
        }
    }

    viewMasterPdf(): void {
        if (!this.recordId || this.loadingMasterPdf) return;
        this.loadingMasterPdf = true;

        this._emrService
            .getLatestEmrMasterPdf(this.recordId)
            .pipe(finalize(() => (this.loadingMasterPdf = false)))
            .subscribe({
                next: (res: EmrMasterPdfDownloadDto) => {
                    if (res?.url) {
                        window.open(res.url, '_blank', 'noopener');
                    } else if (res?.base64Content) {
                        const byteChars = atob(res.base64Content);
                        const byteNumbers = new Array(byteChars.length);
                        for (let i = 0; i < byteChars.length; i++) {
                            byteNumbers[i] = byteChars.charCodeAt(i);
                        }
                        const blob = new Blob([new Uint8Array(byteNumbers)], { type: 'application/pdf' });
                        const blobUrl = URL.createObjectURL(blob);
                        window.open(blobUrl, '_blank', 'noopener');
                    } else {
                        this.notify.warn(this.l('Không tìm thấy tệp PDF chính thức trên máy chủ lưu trữ.'));
                    }
                },
                error: (err: any) => {
                    console.error('[EMR Master PDF] Error:', err);
                    this.notify.error(err?.error?.error?.message || this.l('Không thể tải tệp PDF bệnh án chính thức.'));
                },
            });
    }


    private countMarkedTeethByPattern(pattern: RegExp): number {
        const keys = new Set<string>([
            ...Object.keys(this.toothConditions || {}).filter(
                (k) => this.toothConditions[k] && this.toothConditions[k] !== 'normal'
            ),
            ...Object.keys(this.treatedToothSurfacesMap || {}),
            ...Object.keys(this.clinicalToothSurfacesMap || {}),
        ]);
        let count = 0;
        keys.forEach((k) => {
            pattern.lastIndex = 0;
            if (pattern.test(k)) count++;
        });
        return count;
    }

    private resolveOdontogramDisplayMode(): void {
        const permanentCount = this.countMarkedTeethByPattern(FdiToothConstants.PERMANENT_TOOTH_REGEX);
        const deciduousCount = this.countMarkedTeethByPattern(FdiToothConstants.DECIDUOUS_TOOTH_REGEX);

        // Bỏ chế độ răng trẻ em riêng: nếu có răng trẻ em -> nhảy thẳng vào Răng hỗn hợp
        if (deciduousCount > 0) {
            this.odontogramMode = OdontogramDisplayMode.Mixed;
            return;
        }
        if (permanentCount > 0) {
            this.odontogramMode = OdontogramDisplayMode.Permanent;
            return;
        }

        const age = this.getNumericPatientAge(this.customer?.cuS_DOB);
        if (age !== null && age <= 12) {
            this.odontogramMode = OdontogramDisplayMode.Mixed; // <= 12 tuổi: nhảy thẳng vào Răng hỗn hợp
        } else {
            this.odontogramMode = OdontogramDisplayMode.Permanent; // Trên 12 tuổi: Răng vĩnh viễn (32 răng)
        }
    }

    private getNumericPatientAge(dob: any): number | null {
        if (!dob) return null;
        const d = dob instanceof DateTime ? dob.toJSDate() : new Date(dob);
        if (isNaN(d.getTime())) return null;
        const today = new Date();
        let age = today.getFullYear() - d.getFullYear();
        const m = today.getMonth() - d.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < d.getDate())) {
            age--;
        }
        return age >= 0 ? age : null;
    }


}