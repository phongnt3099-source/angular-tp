import { Component, Injector, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { appModuleAnimation } from '@shared/animations/routerTransition';
import { AppComponentBase } from '@shared/common/app-component-base';
import {
    CM_CUSTOMER_ENTITY,
    EMRServiceProxy,
    EncounterDetailDto,
    MED_ICD10_DENTAL_ENTITY,
    MED_RECORD_DETAIL_ENTITY,
    MED_RECORD_DRAFT_ENTITY,
} from '@shared/service-proxies/service-proxies';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { DateTime } from 'luxon';
import { ToothConditionCode, TreatmentProgressNote } from './electronic-medical-record.types';
import { ReturnRecordToExamModalComponent } from './return-record-to-exam-modal.component';
import { MedicalAttachmentComponent } from '../medical-attachment/medical-attachment.component';
import { CreateCustomerModalComponent } from '../../customer-components/create-customer-modal.component';
import { FdiToothConstants, OdontogramDisplayMode } from '../fdi-tooth.constants';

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
export class ElectronicMedicalRecordEditComponent extends AppComponentBase implements OnInit {
    @ViewChild('returnExamModal') returnExamModal?: ReturnRecordToExamModalComponent;
    @ViewChild('medicalAttachmentComp') medicalAttachmentComp?: MedicalAttachmentComponent;
    @ViewChild('createCustomerModal') createCustomerModal?: CreateCustomerModalComponent;

    recordId = '';
    loading = false;
    saving = false;
    zoomLevel = 100;

    detailData: EncounterDetailDto | null = null;
    dentalIcd10List: MED_ICD10_DENTAL_ENTITY[] = [];
    treatedToothSurfacesMap: Record<string, string[]> = {};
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

    constructor(
        injector: Injector,
        private _route: ActivatedRoute,
        private _router: Router,
        private _emrService: EMRServiceProxy
    ) {
        super(injector);
        this.recordId = this._route.snapshot.paramMap.get('id') || '';
        this.loadSectionPreferences();
    }

    ngOnInit(): void {
        if (this.recordId) {
            this.loadRecord();
        }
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

    loadRecord(): void {
        if (!this.recordId) return;
        this.loading = true;

        forkJoin({
            detail: this._emrService.mED_RECORD_DRAFT_GetById(this.recordId),
            icd10List: this._emrService.mED_ICD10_DENTAL_Dropdown(undefined).pipe(catchError(() => of([]))),
        })
            .pipe(finalize(() => (this.loading = false)))
            .subscribe({
                next: (res) => {
                    this.dentalIcd10List = res.icd10List || [];
                    this.detailData = res.detail;
                    this.initDraftFromResponse(res.detail);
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

        // 1. Parse CLINICAL_SIGNS
        this.clinicalSignsObj = { extraOralExam: '', intraOralExam: '', periodontalStatus: '' };
        if (this.recordDraft.clinicaL_SIGNS) {
            try {
                const parsed = JSON.parse(this.recordDraft.clinicaL_SIGNS);
                if (parsed && typeof parsed === 'object') {
                    this.clinicalSignsObj.extraOralExam = parsed.extraOralExam || '';
                    this.clinicalSignsObj.intraOralExam = parsed.intraOralExam || '';
                    this.clinicalSignsObj.periodontalStatus = parsed.periodontalStatus || '';
                } else {
                    this.clinicalSignsObj.intraOralExam = String(this.recordDraft.clinicaL_SIGNS);
                }
            } catch {
                this.clinicalSignsObj.intraOralExam = String(this.recordDraft.clinicaL_SIGNS);
            }
        }

        // 2. Parse TOOTH_CHART_JSON + mặt răng từ recordDetails
        const parsedTeeth: Record<string, ToothConditionCode> = {};
        const surfaceMap: Record<string, string[]> = {};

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
                            surfaceMap[toothNo] = entry.surfaces.map((s: any) => String(s).trim().toUpperCase());
                        }
                    }
                });
            } catch { }
        }

        const tokenRegex = /R?(\d{2})\s*(?:\(([^)]+)\))?/gi;
        details.forEach((d) => {
            if (!d.tD_TOOTH_NUMBER) return;
            let match: RegExpExecArray | null;
            tokenRegex.lastIndex = 0;
            while ((match = tokenRegex.exec(String(d.tD_TOOTH_NUMBER))) !== null) {
                const toothNo = match[1];
                const surfaces = (match[2] || '').split(/[,;\s]+/).map(s => s.trim().toUpperCase()).filter(Boolean);
                if (!parsedTeeth[toothNo]) parsedTeeth[toothNo] = 'filled';
                if (!surfaceMap[toothNo]) surfaceMap[toothNo] = [];
                surfaces.forEach(sf => { if (!surfaceMap[toothNo].includes(sf)) surfaceMap[toothNo].push(sf); });
            }
        });

        this.treatedToothSurfacesMap = surfaceMap;
        this.toothConditions = parsedTeeth;
        this.resolveOdontogramDisplayMode();

        // 3. Parse PROGRESS_NOTES_JSON
        this.progressNotes = [];
        if (this.recordDraft.progresS_NOTES_JSON) {
            try {
                this.progressNotes = JSON.parse(this.recordDraft.progresS_NOTES_JSON) || [];
            } catch { }
        }
    }



    // =================================================================
    // LƯU NỘI DUNG CHUYÊN MÔN XUỐNG DB (MED_RECORD_DRAFT_Upd)
    // =================================================================
    saveClinicalRecord(afterSaveCallback?: () => void): void {
        if (!this.recordId || this.isReadOnly) return;

        // Gộp trạng thái răng (toothConditions) + danh sách mặt răng điều trị (treatedToothSurfacesMap)
        const serializedToothChart: Record<string, { condition: ToothConditionCode; surfaces: string[] }> = {};
        const allTeeth = new Set([
            ...Object.keys(this.toothConditions || {}),
            ...Object.keys(this.treatedToothSurfacesMap || {}),
        ]);

        allTeeth.forEach((toothNo) => {
            const cond = this.toothConditions[toothNo] || 'normal';
            const surfaces = this.treatedToothSurfacesMap[toothNo] || [];
            if (cond !== 'normal' || surfaces.length > 0) {
                serializedToothChart[toothNo] = { condition: cond, surfaces };
            }
        });

        this.recordDraft.recorD_ID = this.recordId;
        this.recordDraft.clinicaL_SIGNS = JSON.stringify(this.clinicalSignsObj);
        this.recordDraft.tootH_CHART_JSON = JSON.stringify(serializedToothChart);
        this.recordDraft.progresS_NOTES_JSON = JSON.stringify(this.progressNotes || []);

        this.saving = true;
        this._emrService
            .mED_RECORD_DRAFT_Upd(this.recordDraft)
            .pipe(finalize(() => (this.saving = false)))
            .subscribe({
                next: (res: any) => {
                    if (res?.result === '0') {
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
        if (sectionKey && !this.sections[sectionKey]) {
            this.sections[sectionKey] = true;
            this.saveSectionPreferences();
        }
        setTimeout(() => {
            const el = document.getElementById(sectionId);
            if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        }, 40);
    }

    setZoom(level: number): void {
        this.zoomLevel = Math.max(85, Math.min(115, level));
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
    cycleToothCondition(tooth: string): void {
        if (this.isReadOnly) return;
        const current = this.toothConditions[tooth] || 'normal';
        const idx = this.toothConditionLegend.findIndex((x) => x.code === current);
        const next = this.toothConditionLegend[(idx + 1) % this.toothConditionLegend.length].code;
        if (next === 'normal') {
            delete this.toothConditions[tooth];
        } else {
            this.toothConditions[tooth] = next;
        }
    }

    getToothCondition(tooth: string): ToothConditionCode {
        return this.toothConditions[tooth] || 'normal';
    }

    getToothShortCode(tooth: string): string {
        const cond = this.getToothCondition(tooth);
        return this.toothConditionLegend.find((x) => x.code === cond)?.short || '';
    }

    hasTreatmentOnTooth(tooth: string): boolean {
        return Object.prototype.hasOwnProperty.call(this.treatedToothSurfacesMap, tooth);
    }

    getTreatedSurfacesLabel(tooth: string): string {
        const list = this.treatedToothSurfacesMap[tooth];
        return list && list.length > 0 ? list.join(',') : '';
    }

    get treatedTeethSummaryList(): { tooth: string; surfaces: string }[] {
        return Object.keys(this.treatedToothSurfacesMap).map((tooth) => ({
            tooth,
            surfaces: this.treatedToothSurfacesMap[tooth].join(', '),
        }));
    }

    onSelectIcd10Preset(code: string): void {
        if (!code || this.isReadOnly) return;

        const found = this.dentalIcd10List.find((x) => x.icD10_CODE === code);
        this.recordDraft.icD10_CODE = code;

        if (found?.icD10_NAME) {
            const currentDiag = (this.recordDraft.diagnosis || '').trim();
            if (!currentDiag.toLowerCase().includes(found.icD10_NAME.toLowerCase())) {
                this.recordDraft.diagnosis = currentDiag
                    ? `${currentDiag}; ${found.icD10_NAME}`
                    : found.icD10_NAME;
            }
        }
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
        this.odontogramMode = mode;
    }

    fillNormalClinicalTemplate(): void {
        if (this.isReadOnly) return;

        if (!this.clinicalSignsObj.extraOralExam?.trim()) {
            this.clinicalSignsObj.extraOralExam =
                'Mặt cân xứng, không sưng nề, khớp thái dương hàm vận động bình thường, hạch ngoại vi không sờ chạm.';
        }
        if (!this.clinicalSignsObj.intraOralExam?.trim()) {
            this.clinicalSignsObj.intraOralExam =
                'Niêm mạc miệng hồng hào, không loét trợt; lưỡi sạch; sàn miệng mềm.';
        }
        if (!this.clinicalSignsObj.periodontalStatus?.trim()) {
            this.clinicalSignsObj.periodontalStatus =
                'Lợi hồng nhạt, ít vôi răng độ I, không chảy máu tự phát.';
        }
    }


    private countMarkedTeethByPattern(pattern: RegExp): number {
        const keys = new Set<string>([
            ...Object.keys(this.toothConditions || {}).filter(
                (k) => this.toothConditions[k] && this.toothConditions[k] !== 'normal'
            ),
            ...Object.keys(this.treatedToothSurfacesMap || {}),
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

        if (deciduousCount > 0 && permanentCount > 0) {
            this.odontogramMode = OdontogramDisplayMode.Mixed;
            return;
        }
        if (deciduousCount > 0) {
            this.odontogramMode = OdontogramDisplayMode.Deciduous;
            return;
        }
        if (permanentCount > 0) {
            this.odontogramMode = OdontogramDisplayMode.Permanent;
            return;
        }

        const age = this.getNumericPatientAge(this.customer?.cuS_DOB);
        if (age !== null) {
            if (age < 6) {
                this.odontogramMode = OdontogramDisplayMode.Deciduous; // Dưới 6 tuổi: Răng trẻ em (20 răng sữa)
            } else if (age <= 12) {
                this.odontogramMode = OdontogramDisplayMode.Mixed;     // 6 - 12 tuổi: Răng hỗn hợp (52 răng)
            } else {
                this.odontogramMode = OdontogramDisplayMode.Permanent; // Trên 12 tuổi: Răng vĩnh viễn (32 răng)
            }
        } else {
            this.odontogramMode = OdontogramDisplayMode.Permanent;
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