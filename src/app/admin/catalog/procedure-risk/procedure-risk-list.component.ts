import { Component, Injector, OnInit, ViewChild } from '@angular/core';
import { appModuleAnimation } from '@shared/animations/routerTransition';
import { AppComponentBase } from '@shared/common/app-component-base';
import {
    CM_SERVICES_ENTITY,
    CM_SERVICE_TYPE_ENTITY,
    MedConsentServiceProxy,
    ProcedureRiskConfigDto,
    ServiceServiceProxy,
    ServiceTypeServiceProxy,
} from '@shared/service-proxies/service-proxies';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { CreateOrEditProcedureRiskModalComponent } from './create-or-edit-procedure-risk-modal.component';

@Component({
    templateUrl: './procedure-risk-list.component.html',
    styleUrls: ['./procedure-risk-list.component.scss'],
    animations: [appModuleAnimation()],
})
export class ProcedureRiskListComponent extends AppComponentBase implements OnInit {
    @ViewChild('riskModal') riskModal!: CreateOrEditProcedureRiskModalComponent;

    loading = false;
    allRisks: ProcedureRiskConfigDto[] = [];
    filteredRisks: ProcedureRiskConfigDto[] = [];

    serviceTypes: CM_SERVICE_TYPE_ENTITY[] = [];
    services: CM_SERVICES_ENTITY[] = [];

    // Filters
    filterText = '';
    filterCategory: 'ALL' | 'COMMON' | 'RARE_SEVERE' | 'PATIENT_SPECIFIC' = 'ALL';
    filterSeverity = 'ALL';
    filterSrvTypeId = 'ALL';
    filterStatus: 'ALL' | 'ACTIVE' | 'INACTIVE' = 'ALL';

    viewMode: 'card' | 'table' = 'card';

    // Delete confirmation modal
    showDeleteModal = false;
    deleting = false;
    riskToDelete: ProcedureRiskConfigDto | null = null;

    constructor(
        injector: Injector,
        private _medConsentService: MedConsentServiceProxy,
        private _serviceTypeService: ServiceTypeServiceProxy,
        private _serviceService: ServiceServiceProxy
    ) {
        super(injector);
    }

    ngOnInit(): void {
        this.loadInitialData();
    }

    loadInitialData(): void {
        this.loading = true;
        forkJoin({
            risks: this._medConsentService
                .getProcedureRisks(undefined, undefined, undefined, undefined, undefined)
                .pipe(catchError(() => of([] as ProcedureRiskConfigDto[]))),
            serviceTypes: this._serviceTypeService.cM_SERVICE_TYPE_Search(undefined).pipe(catchError(() => of([]))),
            services: this._serviceService.cM_SERVICES_Search(undefined).pipe(catchError(() => of([]))),
        })
            .pipe(finalize(() => (this.loading = false)))
            .subscribe((res: any) => {
                this.serviceTypes = res.serviceTypes || [];
                this.services = res.services || [];
                this.allRisks = res.risks || [];
                this.applyFilters();
            });
    }

    reloadRisks(): void {
        this.loading = true;
        this._medConsentService
            .getProcedureRisks(undefined, undefined, undefined, undefined, undefined)
            .pipe(finalize(() => (this.loading = false)))
            .subscribe({
                next: (res) => {
                    this.allRisks = res || [];
                    this.applyFilters();
                },
                error: () => {
                    this.notify.error(this.l('Không thể tải danh mục nguy cơ.'));
                },
            });
    }

    applyFilters(): void {
        const kw = (this.filterText || '').trim().toLowerCase();
        this.filteredRisks = (this.allRisks || []).filter((item) => {
            if (this.filterCategory !== 'ALL' && item.riskCategory !== this.filterCategory) {
                return false;
            }
            if (this.filterSeverity !== 'ALL' && item.riskSeverity !== this.filterSeverity) {
                return false;
            }
            if (this.filterSrvTypeId !== 'ALL' && item.srvTypeId !== this.filterSrvTypeId) {
                return false;
            }
            if (this.filterStatus === 'ACTIVE' && !item.isActive) {
                return false;
            }
            if (this.filterStatus === 'INACTIVE' && item.isActive) {
                return false;
            }
            if (kw) {
                const haystack = [
                    item.riskTitle,
                    item.riskDescription,
                    item.groupId,
                    item.keywords,
                    item.srvTypeName,
                    item.srvName,
                    item.customerFlagName,
                ]
                    .filter(Boolean)
                    .join(' ')
                    .toLowerCase();
                if (!haystack.includes(kw)) {
                    return false;
                }
            }
            return true;
        });
    }

    setCategoryFilter(cat: 'ALL' | 'COMMON' | 'RARE_SEVERE' | 'PATIENT_SPECIFIC'): void {
        this.filterCategory = cat;
        this.applyFilters();
    }

    get commonRisks(): ProcedureRiskConfigDto[] {
        return this.filteredRisks.filter((r) => r.riskCategory === 'COMMON');
    }

    get rareSevereRisks(): ProcedureRiskConfigDto[] {
        return this.filteredRisks.filter((r) => r.riskCategory === 'RARE_SEVERE');
    }

    get patientSpecificRisks(): ProcedureRiskConfigDto[] {
        return this.filteredRisks.filter((r) => r.riskCategory === 'PATIENT_SPECIFIC');
    }

    countByCategory(cat: string): number {
        return (this.allRisks || []).filter((r) => r.riskCategory === cat).length;
    }

    getSeverityLabel(sev?: string): string {
        switch ((sev || '').toUpperCase()) {
            case 'LOW':
                return 'Thấp';
            case 'MEDIUM':
                return 'Trung bình';
            case 'HIGH':
                return 'Cao';
            case 'CRITICAL':
                return 'Nghiêm trọng';
            default:
                return sev || 'Trung bình';
        }
    }

    getCategoryBadge(cat?: string): { tier: string; label: string; cls: string } {
        switch ((cat || '').toUpperCase()) {
            case 'RARE_SEVERE':
                return { tier: 'B', label: 'Ít gặp / Nghiêm trọng', cls: 'tier-b' };
            case 'PATIENT_SPECIFIC':
                return { tier: 'C', label: 'Đặc thù bệnh nền', cls: 'tier-c' };
            default:
                return { tier: 'A', label: 'Thường gặp', cls: 'tier-a' };
        }
    }

    openCreateModal(): void {
        this.riskModal.show();
    }

    openEditModal(item: ProcedureRiskConfigDto): void {
        this.riskModal.show(item.riskId, item);
    }

    openDeleteModal(item: ProcedureRiskConfigDto): void {
        this.riskToDelete = item;
        this.showDeleteModal = true;
    }

    closeDeleteModal(): void {
        if (this.deleting) return;
        this.showDeleteModal = false;
        this.riskToDelete = null;
    }

    confirmDelete(): void {
        if (!this.riskToDelete?.riskId || this.deleting) return;
        this.deleting = true;
        this._medConsentService
            .deleteProcedureRisk(this.riskToDelete.riskId)
            .pipe(finalize(() => (this.deleting = false)))
            .subscribe({
                next: () => {
                    this.notify.success(this.l('Đã xóa cấu hình nguy cơ!'));
                    this.showDeleteModal = false;
                    this.riskToDelete = null;
                    this.reloadRisks();
                },
                error: () => {
                    this.notify.error(this.l('Không thể xóa cấu hình nguy cơ.'));
                },
            });
    }
}
