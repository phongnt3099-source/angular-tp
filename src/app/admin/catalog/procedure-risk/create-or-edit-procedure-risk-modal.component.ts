import { Component, EventEmitter, Injector, Input, Output } from '@angular/core';
import { AppComponentBase } from '@shared/common/app-component-base';
import {
    CM_SERVICES_ENTITY,
    CM_SERVICE_TYPE_ENTITY,
    CreateOrUpdateProcedureRiskInput,
    MedConsentServiceProxy,
    ProcedureRiskConfigDto,
} from '@shared/service-proxies/service-proxies';
import { Observable } from 'rxjs';
import { finalize } from 'rxjs/operators';

@Component({
    selector: 'app-create-or-edit-procedure-risk-modal',
    templateUrl: './create-or-edit-procedure-risk-modal.component.html',
    styleUrls: ['./create-or-edit-procedure-risk-modal.component.scss'],
})
export class CreateOrEditProcedureRiskModalComponent extends AppComponentBase {
    @Input() serviceTypes: CM_SERVICE_TYPE_ENTITY[] = [];
    @Input() services: CM_SERVICES_ENTITY[] = [];
    @Output() modalSave = new EventEmitter<void>();

    visible = false;
    loading = false;
    saving = false;
    isEditMode = false;

    form: CreateOrUpdateProcedureRiskInput = new CreateOrUpdateProcedureRiskInput();

    readonly categories = [
        {
            value: 'COMMON',
            tier: 'A',
            title: 'Thường gặp',
            subtitle: 'Phản ứng sinh lý lành tính',
            tone: 'tier-a',
        },
        {
            value: 'RARE_SEVERE',
            tier: 'B',
            title: 'Ít gặp / Nghiêm trọng',
            subtitle: 'Cần theo dõi & xử trí y khoa',
            tone: 'tier-b',
        },
        {
            value: 'PATIENT_SPECIFIC',
            tier: 'C',
            title: 'Đặc thù bệnh nền',
            subtitle: 'Theo tiền sử bệnh lý khách hàng',
            tone: 'tier-c',
        },
    ];

    readonly severities = [
        { value: 'LOW', label: 'Thấp' },
        { value: 'MEDIUM', label: 'Trung bình' },
        { value: 'HIGH', label: 'Cao' },
        { value: 'CRITICAL', label: 'Nghiêm trọng' },
    ];

    readonly groupPresets = [
        { value: 'GENERAL', label: 'GENERAL - Áp dụng chung' },
        { value: 'SURGERY', label: 'SURGERY - Tiểu phẫu / Nhổ răng' },
        { value: 'IMPLANT', label: 'IMPLANT - Cấy ghép Implant' },
        { value: 'ENDO', label: 'ENDO - Nội nha / Điều trị tủy' },
        { value: 'PROSTHO', label: 'PROSTHO - Phục hình răng sứ' },
        { value: 'ORTHO', label: 'ORTHO - Chỉnh nha / Niềng răng' },
        { value: 'PERIO', label: 'PERIO - Nha chu' },
    ];

    readonly comorbidityFlags = [
        { value: '', label: '-- Không gắn cờ bệnh nền --' },
        { value: 'isHuyetAp', label: 'isHuyetAp (Tăng huyết áp)' },
        { value: 'isBenhTim', label: 'isBenhTim (Bệnh tim mạch)' },
        { value: 'isTieuDuongType1', label: 'isTieuDuongType1 (Tiểu đường Type 1)' },
        { value: 'isTieuDuongType2', label: 'isTieuDuongType2 (Tiểu đường Type 2)' },
        { value: 'isMauKhongDong', label: 'isMauKhongDong (Rối loạn đông máu)' },
        { value: 'isDiUng', label: 'isDiUng (Dị ứng thuốc / vật liệu)' },
        { value: 'isDongKinh', label: 'isDongKinh (Động kinh)' },
    ];

    constructor(
        injector: Injector,
        private _medConsentService: MedConsentServiceProxy
    ) {
        super(injector);
    }

    get filteredServices(): CM_SERVICES_ENTITY[] {
        if (!this.form.srvTypeId) {
            return this.services || [];
        }
        return (this.services || []).filter((s) => s.srV_TYPEID === this.form.srvTypeId);
    }

    show(riskId?: string, preset?: ProcedureRiskConfigDto): void {
        this.visible = true;
        this.isEditMode = !!riskId;
        this.resetForm();

        if (preset) {
            this.patchFromDto(preset);
            return;
        }

        if (riskId) {
            this.loading = true;
            this._medConsentService
                .getProcedureRiskById(riskId)
                .pipe(finalize(() => (this.loading = false)))
                .subscribe({
                    next: (dto) => {
                        if (dto) {
                            this.patchFromDto(dto);
                        }
                    },
                    error: () => {
                        this.notify.error(this.l('Không thể tải thông tin nguy cơ.'));
                    },
                });
        }
    }

    close(): void {
        if (this.saving) return;
        this.visible = false;
    }

    onServiceTypeChanged(): void {
        if (this.form.srvId) {
            const stillValid = this.filteredServices.some((s) => s.srV_ID === this.form.srvId);
            if (!stillValid) {
                this.form.srvId = undefined;
            }
        }
    }

    save(): void {
        if (!this.form.riskTitle?.trim()) {
            this.notify.warn(this.l('Vui lòng nhập tiêu đề nguy cơ.'));
            return;
        }
        if (!this.form.riskDescription?.trim()) {
            this.notify.warn(this.l('Vui lòng nhập mô tả chi tiết nguy cơ.'));
            return;
        }

        const payload = new CreateOrUpdateProcedureRiskInput();
        payload.riskId = this.isEditMode ? this.form.riskId : undefined;
        payload.srvTypeId = this.form.srvTypeId || undefined;
        payload.srvId = this.form.srvId || undefined;
        payload.groupId = (this.form.groupId || 'GENERAL').trim();
        payload.keywords = this.form.keywords?.trim() || undefined;
        payload.customerFlagName =
            this.form.riskCategory === 'PATIENT_SPECIFIC'
                ? this.form.customerFlagName?.trim() || undefined
                : undefined;
        payload.riskCategory = this.form.riskCategory || 'COMMON';
        payload.riskSeverity = this.form.riskSeverity || 'MEDIUM';
        payload.riskTitle = this.form.riskTitle.trim();
        payload.riskDescription = this.form.riskDescription.trim();
        payload.isMandatory = !!this.form.isMandatory;
        payload.isAutoChecked = !!this.form.isAutoChecked;
        payload.isActive = !!this.form.isActive;
        payload.lstOdr = Number(this.form.lstOdr) || 0;

        this.saving = true;
        const req$: Observable<any> = this.isEditMode
            ? this._medConsentService.updateProcedureRisk(payload)
            : this._medConsentService.createProcedureRisk(payload);

        req$.pipe(finalize(() => (this.saving = false))).subscribe({
            next: () => {
                this.notify.success(
                    this.l(this.isEditMode ? 'Cập nhật cấu hình nguy cơ thành công!' : 'Thêm mới cấu hình nguy cơ thành công!')
                );
                this.visible = false;
                this.modalSave.emit();
            },
            error: () => {
                this.notify.error(this.l('Lưu cấu hình nguy cơ thất bại.'));
            },
        });
    }

    private resetForm(): void {
        this.form = new CreateOrUpdateProcedureRiskInput();
        this.form.groupId = 'GENERAL';
        this.form.riskCategory = 'COMMON';
        this.form.riskSeverity = 'MEDIUM';
        this.form.isMandatory = true;
        this.form.isAutoChecked = true;
        this.form.isActive = true;
        this.form.lstOdr = 0;
        this.form.customerFlagName = '';
    }

    private patchFromDto(dto: ProcedureRiskConfigDto): void {
        this.form.riskId = dto.riskId;
        this.form.srvTypeId = dto.srvTypeId || undefined;
        this.form.srvId = dto.srvId || undefined;
        this.form.groupId = dto.groupId || 'GENERAL';
        this.form.keywords = dto.keywords || '';
        this.form.customerFlagName = dto.customerFlagName || '';
        this.form.riskCategory = dto.riskCategory || 'COMMON';
        this.form.riskSeverity = dto.riskSeverity || 'MEDIUM';
        this.form.riskTitle = dto.riskTitle || '';
        this.form.riskDescription = dto.riskDescription || '';
        this.form.isMandatory = dto.isMandatory;
        this.form.isAutoChecked = dto.isAutoChecked;
        this.form.isActive = dto.isActive;
        this.form.lstOdr = dto.lstOdr ?? 0;
    }
}
