import { Component, EventEmitter, Injector, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { AppComponentBase } from '@shared/common/app-component-base';
import {
    CM_EMPLOYEE_ENTITY,
    ExaminationServiceProxy,
    MED_TREATMENT_PLAN_LOG_ENTITY
} from '@shared/service-proxies/service-proxies';
import { finalize } from 'rxjs/operators';
import { ExtendedTreatmentDetail } from '../examination-edit.types';
import { AppointmentPrefillOptions } from '../../../appointment-components/create-appointment-modal.component';

export type PlanActionType = 'INITIAL' | 'PROGRESS' | 'MODIFIED' | 'POSTPONED' | 'COMPLETED' | 'CANCELLED';

export interface TreatmentPlanItem {
    tpL_ID?: string;
    tenanT_ID?: number;
    tpL_EXM_ID: string;
    tpL_TD_ID: string | null;
    srV_NAME?: string;
    tpL_SESSION_NO: number;
    tpL_ACTION_TYPE: PlanActionType;
    tpL_PLANNED_DATE: string;
    tpL_TOOTH_NUMBER: string;
    tpL_CONTENT: string;
    tpL_NEXT_STEP_NOTE: string;
    tpL_REASON_CHANGE: string;
    tpL_DOCTOR_ID: string;
    doctoR_NAME?: string;
    tpL_STATUS: number;
}

@Component({
    selector: 'app-treatment-plan',
    templateUrl: './treatment-plan.component.html',
    styleUrls: ['./treatment-plan.component.scss']
})
export class TreatmentPlanComponent extends AppComponentBase implements OnChanges {
    @Input() examinationId = '';
    @Input() initialPlans: MED_TREATMENT_PLAN_LOG_ENTITY[] = [];
    @Input() treatmentDetails: ExtendedTreatmentDetail[] = [];
    @Input() listDoctors: CM_EMPLOYEE_ENTITY[] = [];
    @Input() defaultDoctorId = '';
    @Input() readOnly = false;

    // Phát sự kiện về examination-edit khi tạo mới phiếu khám (chưa có EXM_ID)
    @Output() plansChange = new EventEmitter<MED_TREATMENT_PLAN_LOG_ENTITY[]>();
    // Phát sự kiện mở modal Đặt Lịch Hẹn khi Dời lịch / Tái khám (POSTPONED)
    @Output() requestCreateAppointment = new EventEmitter<AppointmentPrefillOptions>();

    planSteps: TreatmentPlanItem[] = [];
    filteredSteps: TreatmentPlanItem[] = [];

    // Bộ lọc & Chế độ xem (Mặc định thu gọn, bấm vào header để sổ ra)
    isExpanded = false;
    autoOpenAppointmentOnPostpone = true;
    selectedServiceFilter = 'ALL'; // 'ALL' | 'GENERAL' | tD_ID
    viewLayout: 'TIMELINE' | 'BY_SERVICE' = 'TIMELINE';

    // Trạng thái Form Thêm / Sửa mốc kế hoạch
    isFormOpen = false;
    isEditMode = false;
    editingLocalIndex = -1;
    savingStep = false;

    draftStep: TreatmentPlanItem = this.createEmptyDraft();

    readonly actionTypeOptions: { value: PlanActionType; label: string; badgeClass: string; icon: string }[] = [
        { value: 'INITIAL', label: 'Lập kế hoạch ban đầu', badgeClass: 'plan-badge-initial', icon: 'fa-flag' },
        { value: 'PROGRESS', label: 'Diễn tiến điều trị', badgeClass: 'plan-badge-progress', icon: 'fa-spinner' },
        { value: 'MODIFIED', label: 'Điều chỉnh / Đổi hướng', badgeClass: 'plan-badge-modified', icon: 'fa-code-branch' },
        { value: 'POSTPONED', label: 'Dời lịch / Tái khám', badgeClass: 'plan-badge-postponed', icon: 'fa-calendar-plus' },
        { value: 'COMPLETED', label: 'Hoàn tất giai đoạn', badgeClass: 'plan-badge-completed', icon: 'fa-circle-check' },
        { value: 'CANCELLED', label: 'Ngưng hạng mục', badgeClass: 'plan-badge-cancelled', icon: 'fa-ban' }
    ];

    readonly quickContentTemplates: string[] = [
        'Khám lâm sàng, chụp phim kiểm tra & tư vấn phác đồ',
        'Gây tê, sửa soạn & đặt thuốc theo dõi',
        'Lấy dấu phục hình / Gửi Labo chế tác',
        'Thử sườn & gắn phục hình hoàn tất',
        'Cắt chỉ, kiểm tra khớp cắn & hẹn tái khám định kỳ'
    ];

    constructor(
        injector: Injector,
        private _examinationService: ExaminationServiceProxy
    ) {
        super(injector);
    }

    ngOnChanges(changes: SimpleChanges): void {
        if (changes['initialPlans'] && this.initialPlans) {
            this.planSteps = this.initialPlans
                .filter(p => Number(p.tpL_STATUS ?? 0) !== -1)
                .map(p => this.mapEntityToItem(p));
            this.applyFilter();
        }

        if (changes['treatmentDetails'] && this.planSteps.length > 0) {
            this.planSteps = this.planSteps.map(s => this.enrichStepMetadata(s));
            this.applyFilter();
        }

        if (changes['defaultDoctorId'] && !this.draftStep.tpL_DOCTOR_ID) {
            this.draftStep.tpL_DOCTOR_ID = this.defaultDoctorId;
        }
    }

    private mapEntityToItem(entity: any): TreatmentPlanItem {
        let plannedDateStr = '';
        if (entity.tpL_PLANNED_DATE) {
            plannedDateStr = typeof entity.tpL_PLANNED_DATE.toISODate === 'function'
                ? entity.tpL_PLANNED_DATE.toISODate()
                : String(entity.tpL_PLANNED_DATE).split('T')[0];
        }

        return this.enrichStepMetadata({
            tpL_ID: entity.tpL_ID || '',
            tenanT_ID: entity.tenanT_ID,
            tpL_EXM_ID: entity.tpL_EXM_ID || this.examinationId,
            tpL_TD_ID: entity.tpL_TD_ID || null,
            srV_NAME: entity.srV_NAME || '',
            tpL_SESSION_NO: Number(entity.tpL_SESSION_NO || 1),
            tpL_ACTION_TYPE: (entity.tpL_ACTION_TYPE as PlanActionType) || 'INITIAL',
            tpL_PLANNED_DATE: plannedDateStr,
            tpL_TOOTH_NUMBER: entity.tpL_TOOTH_NUMBER || '',
            tpL_CONTENT: entity.tpL_CONTENT || '',
            tpL_NEXT_STEP_NOTE: entity.tpL_NEXT_STEP_NOTE || '',
            tpL_REASON_CHANGE: entity.tpL_REASON_CHANGE || '',
            tpL_DOCTOR_ID: entity.tpL_DOCTOR_ID || this.defaultDoctorId,
            doctoR_NAME: entity.doctoR_NAME || '',
            tpL_STATUS: Number(entity.tpL_STATUS || 0)
        });
    }

    private enrichStepMetadata(step: TreatmentPlanItem): TreatmentPlanItem {
        const matchedDetail = step.tpL_TD_ID
            ? this.treatmentDetails.find(d => d.tD_ID === step.tpL_TD_ID)
            : null;
        const matchedDoctor = this.listDoctors.find(doc => doc.emP_ID === step.tpL_DOCTOR_ID);

        return {
            ...step,
            srV_NAME: matchedDetail
                ? matchedDetail.srV_NAME
                : (step.srV_NAME || 'Kế hoạch tổng quát ca khám'),
            tpL_TOOTH_NUMBER: step.tpL_TOOTH_NUMBER || matchedDetail?.tD_TOOTH_NUMBER || '',
            doctoR_NAME: matchedDoctor ? matchedDoctor.emP_NAME : (step.doctoR_NAME || '')
        };
    }

    applyFilter(): void {
        if (this.selectedServiceFilter === 'ALL') {
            this.filteredSteps = [...this.planSteps];
        } else if (this.selectedServiceFilter === 'GENERAL') {
            this.filteredSteps = this.planSteps.filter(s => !s.tpL_TD_ID);
        } else {
            this.filteredSteps = this.planSteps.filter(s => s.tpL_TD_ID === this.selectedServiceFilter);
        }
    }

    toggleExpand(): void {
        this.isExpanded = !this.isExpanded;
    }

    /**
     * Mở form thêm mới 1 mốc kế hoạch / buổi điều trị tiếp theo
     */
    openAddStepForm(preselectedTdId?: string | null, presetAction?: PlanActionType): void {
        if (this.readOnly) {
            return;
        }
        this.isExpanded = true;
        this.isEditMode = false;
        this.editingLocalIndex = -1;

        const targetTdId = preselectedTdId !== undefined
            ? preselectedTdId
            : (this.selectedServiceFilter !== 'ALL' && this.selectedServiceFilter !== 'GENERAL'
                ? this.selectedServiceFilter
                : null);

        const matchedDetail = targetTdId
            ? this.treatmentDetails.find(d => d.tD_ID === targetTdId)
            : null;

        // Kế thừa ghi chú "Bước kế tiếp" của buổi liền trước để bác sĩ thao tác nhanh
        const lastStep = this.planSteps.length > 0 ? this.planSteps[this.planSteps.length - 1] : null;
        const nextSessionNo = this.planSteps.length > 0
            ? Math.max(...this.planSteps.map(s => s.tpL_SESSION_NO || 0)) + 1
            : 1;

        this.draftStep = {
            tpL_EXM_ID: this.examinationId || '',
            tpL_TD_ID: targetTdId || null,
            tpL_SESSION_NO: nextSessionNo,
            tpL_ACTION_TYPE: presetAction || (this.planSteps.length === 0 ? 'INITIAL' : 'PROGRESS'),
            tpL_PLANNED_DATE: new Date().toISOString().split('T')[0],
            tpL_TOOTH_NUMBER: matchedDetail?.tD_TOOTH_NUMBER || lastStep?.tpL_TOOTH_NUMBER || '',
            tpL_CONTENT: lastStep?.tpL_NEXT_STEP_NOTE || '',
            tpL_NEXT_STEP_NOTE: '',
            tpL_REASON_CHANGE: '',
            tpL_DOCTOR_ID: matchedDetail?.tD_ASSIGNED_DOCTOR_ID || this.defaultDoctorId,
            tpL_STATUS: 0
        };

        this.isFormOpen = true;
    }

    /**
     * Mở form chỉnh sửa 1 mốc đã có (dùng MED_TREATMENT_PLAN_Upd)
     */
    openEditStepForm(step: TreatmentPlanItem): void {
        if (this.readOnly) {
            return;
        }
        this.isExpanded = true;
        this.isEditMode = true;
        this.editingLocalIndex = this.planSteps.indexOf(step);
        this.draftStep = { ...step };
        this.isFormOpen = true;
    }

    onDraftServiceChange(tdId: string | null): void {
        if (!tdId) return;
        const detail = this.treatmentDetails.find(d => d.tD_ID === tdId);
        if (detail) {
            this.draftStep.tpL_TOOTH_NUMBER = detail.tD_TOOTH_NUMBER || this.draftStep.tpL_TOOTH_NUMBER;
            if (detail.tD_ASSIGNED_DOCTOR_ID) {
                this.draftStep.tpL_DOCTOR_ID = detail.tD_ASSIGNED_DOCTOR_ID;
            }
        }
    }

    /**
     * Được gọi từ ExaminationEditComponent khi bấm "Lưu phiếu" để không bỏ sót mốc đang nhập dở
     */
    flushPendingDraftIfOpen(): void {
        if (this.isFormOpen && this.draftStep?.tpL_CONTENT?.trim()) {
            this.saveStep();
        }
    }

    saveStep(): void {
        if (!this.draftStep.tpL_CONTENT || !this.draftStep.tpL_CONTENT.trim()) {
            this.notify.warn('Vui lòng nhập nội dung kế hoạch / thủ thuật thực hiện!');
            return;
        }

        if (
            (this.draftStep.tpL_ACTION_TYPE === 'MODIFIED' || this.draftStep.tpL_ACTION_TYPE === 'CANCELLED') &&
            !this.draftStep.tpL_REASON_CHANGE?.trim()
        ) {
            this.notify.warn('Vui lòng ghi rõ lý do điều chỉnh hoặc ngưng kế hoạch!');
            return;
        }

        // TRƯỜNG HỢP 1: Phiếu khám đang tạo mới (chưa có EXM_ID) -> Lưu tạm trên RAM & bắn lên cha
        if (!this.examinationId) {
            const enriched = this.enrichStepMetadata({ ...this.draftStep });
            if (this.isEditMode && this.editingLocalIndex > -1) {
                this.planSteps[this.editingLocalIndex] = enriched;
            } else {
                this.planSteps.push(enriched);
            }
            this.sortAndEmitDraftPlans();
            this.isFormOpen = false;
            this.notify.info('Đã thêm vào lộ trình dự kiến (sẽ lưu cùng phiếu khám).');
            if (enriched.tpL_ACTION_TYPE === 'POSTPONED' && this.autoOpenAppointmentOnPostpone) {
                this.emitAppointmentFromStep(enriched);
            }
            return;
        }

        // TRƯỜNG HỢP 2: Phiếu khám đã lưu (có EXM_ID) -> Gọi trực tiếp MED_TREATMENT_PLAN_Ins hoặc Upd
        const payload = this.buildEntityPayload(this.draftStep);
        this.savingStep = true;

        const apiCall$ = (this.isEditMode && payload.tpL_ID)
            ? this._examinationService.mED_TREATMENT_PLAN_Upd(payload)
            : this._examinationService.mED_TREATMENT_PLAN_Ins(payload);

        apiCall$
            .pipe(finalize(() => (this.savingStep = false)))
            .subscribe({
                next: (res: any) => {
                    if (res && res.result === '0') {
                        const savedItem = this.enrichStepMetadata({
                            ...this.draftStep,
                            tpL_ID: res.id || this.draftStep.tpL_ID,
                            tpL_SESSION_NO: res.ids ? Number(res.ids) : this.draftStep.tpL_SESSION_NO
                        });

                        if (this.isEditMode && this.editingLocalIndex > -1) {
                            const targetIdx = this.planSteps.findIndex(x => x.tpL_ID === savedItem.tpL_ID);
                            if (targetIdx > -1) {
                                this.planSteps[targetIdx] = savedItem;
                            }
                            this.notify.success('Đã cập nhật mốc kế hoạch điều trị!');
                        } else {
                            this.planSteps.push(savedItem);
                            this.notify.success(`Đã ghi nhận diễn tiến điều trị (Buổi ${savedItem.tpL_SESSION_NO})!`);
                        }

                        this.planSteps.sort((a, b) => a.tpL_SESSION_NO - b.tpL_SESSION_NO);
                        this.applyFilter();
                        this.isFormOpen = false;

                        if (savedItem.tpL_ACTION_TYPE === 'POSTPONED' && this.autoOpenAppointmentOnPostpone) {
                            this.emitAppointmentFromStep(savedItem);
                        }
                    } else {
                        this.notify.error(res?.errorDesc || 'Lưu kế hoạch điều trị thất bại!');
                    }
                },
                error: () => {
                    this.notify.error('Lỗi kết nối hệ thống khi lưu kế hoạch điều trị!');
                }
            });
    }

    private buildEntityPayload(item: TreatmentPlanItem): MED_TREATMENT_PLAN_LOG_ENTITY {
        const entity = new MED_TREATMENT_PLAN_LOG_ENTITY();
        entity.tpL_ID = item.tpL_ID || '';
        entity.tpL_EXM_ID = this.examinationId;
        entity.tpL_TD_ID = item.tpL_TD_ID || null;
        entity.tpL_SESSION_NO = Number(item.tpL_SESSION_NO || 1);
        entity.tpL_ACTION_TYPE = item.tpL_ACTION_TYPE;
        entity.tpL_PLANNED_DATE = item.tpL_PLANNED_DATE ? (item.tpL_PLANNED_DATE as any) : undefined;
        entity.tpL_TOOTH_NUMBER = item.tpL_TOOTH_NUMBER || '';
        entity.tpL_CONTENT = item.tpL_CONTENT;
        entity.tpL_NEXT_STEP_NOTE = item.tpL_NEXT_STEP_NOTE || '';
        entity.tpL_REASON_CHANGE = item.tpL_REASON_CHANGE || '';
        entity.tpL_DOCTOR_ID = item.tpL_DOCTOR_ID || this.defaultDoctorId;
        entity.tpL_STATUS = Number(item.tpL_STATUS || 0);
        return entity;
    }

    private sortAndEmitDraftPlans(): void {
        this.planSteps.sort((a, b) => a.tpL_SESSION_NO - b.tpL_SESSION_NO);
        this.applyFilter();
        const entities = this.planSteps.map(s => this.buildEntityPayload(s));
        this.plansChange.emit(entities);
    }

    applyQuickTemplate(templateText: string): void {
        if (!this.draftStep.tpL_CONTENT || !this.draftStep.tpL_CONTENT.trim()) {
            this.draftStep.tpL_CONTENT = templateText;
        } else if (!this.draftStep.tpL_CONTENT.includes(templateText)) {
            this.draftStep.tpL_CONTENT = `${this.draftStep.tpL_CONTENT.trim()}; ${templateText}`;
        }
    }

    deleteStep(step: TreatmentPlanItem): void {
        if (this.readOnly) {
            return;
        }
        this.message.confirm(
            `Bạn có chắc chắn muốn xóa mốc "Buổi ${step.tpL_SESSION_NO}" khỏi kế hoạch điều trị không?`,
            'Xác nhận xóa mốc kế hoạch',
            (isConfirmed: boolean) => {
                if (!isConfirmed) return;

                // Nếu chưa lưu DB (phiếu mới hoặc nháp RAM) -> xóa trực tiếp trên mảng
                if (!this.examinationId || !step.tpL_ID) {
                    const idx = this.planSteps.indexOf(step);
                    if (idx > -1) {
                        this.planSteps.splice(idx, 1);
                    }
                    this.sortAndEmitDraftPlans();
                    this.notify.success('Đã xóa mốc khỏi kế hoạch điều trị.');
                    return;
                }

                // Nếu đã lưu DB -> cập nhật trạng thái ẩn mềm (-1) qua MED_TREATMENT_PLAN_Upd
                const payload = this.buildEntityPayload(step);
                payload.tpL_STATUS = -1;
                this.savingStep = true;

                this._examinationService.mED_TREATMENT_PLAN_Upd(payload)
                    .pipe(finalize(() => (this.savingStep = false)))
                    .subscribe({
                        next: (res: any) => {
                            if (res && res.result === '0') {
                                this.planSteps = this.planSteps.filter(s => s !== step && s.tpL_ID !== step.tpL_ID);
                                this.applyFilter();
                                this.notify.success('Đã xóa mốc kế hoạch điều trị.');
                            } else {
                                this.notify.error(res?.errorDesc || 'Không thể xóa mốc kế hoạch.');
                            }
                        },
                        error: () => {
                            this.notify.error('Lỗi kết nối hệ thống khi xóa mốc kế hoạch.');
                        }
                    });
            }
        );
    }

    emitAppointmentFromStep(step: TreatmentPlanItem): void {
        const srvLabel = step.srV_NAME && step.srV_NAME !== 'Kế hoạch tổng quát ca khám'
            ? step.srV_NAME
            : 'Tái khám / Điều trị theo kế hoạch';
        const toothPart = step.tpL_TOOTH_NUMBER ? ` (${step.tpL_TOOTH_NUMBER})` : '';
        const content = `${srvLabel}${toothPart}${step.tpL_CONTENT ? ' - ' + step.tpL_CONTENT : ''}`.slice(0, 200);
        const notesParts: string[] = [];
        if (step.tpL_REASON_CHANGE) notesParts.push(`Lý do dời: ${step.tpL_REASON_CHANGE}`);
        if (step.tpL_NEXT_STEP_NOTE) notesParts.push(`Kế hoạch: ${step.tpL_NEXT_STEP_NOTE}`);

        this.requestCreateAppointment.emit({
            doctorId: step.tpL_DOCTOR_ID || this.defaultDoctorId || undefined,
            plannedDate: step.tpL_PLANNED_DATE || undefined,
            content,
            notes: notesParts.join(' | ')
        });
    }

    getActionMeta(type: PlanActionType) {
        return this.actionTypeOptions.find(x => x.value === type) || this.actionTypeOptions[0];
    }

    getStepsByService(tdId: string): TreatmentPlanItem[] {
        return this.planSteps.filter(s => s.tpL_TD_ID === tdId);
    }

    getGeneralSteps(): TreatmentPlanItem[] {
        return this.planSteps.filter(s => !s.tpL_TD_ID);
    }

    private createEmptyDraft(): TreatmentPlanItem {
        return {
            tpL_EXM_ID: '',
            tpL_TD_ID: null,
            tpL_SESSION_NO: 1,
            tpL_ACTION_TYPE: 'INITIAL',
            tpL_PLANNED_DATE: new Date().toISOString().split('T')[0],
            tpL_TOOTH_NUMBER: '',
            tpL_CONTENT: '',
            tpL_NEXT_STEP_NOTE: '',
            tpL_REASON_CHANGE: '',
            tpL_DOCTOR_ID: '',
            tpL_STATUS: 0
        };
    }
}