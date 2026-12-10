import { Component, EventEmitter, Injector, Output } from '@angular/core';
import { Router } from '@angular/router';
import { AppComponentBase } from '@shared/common/app-component-base';
import { EMRServiceProxy } from '@shared/service-proxies/service-proxies';
import { EmrPendingBadgeService } from '@app/shared/layout/nav/emr-pending-badge.service';
import { finalize } from 'rxjs/operators';

export interface ReturnToExamTarget {
    recordId: string;
    exmCode?: string;
    patientName?: string;
}

@Component({
    selector: 'app-return-record-to-exam-modal',
    templateUrl: './return-record-to-exam-modal.component.html',
    styleUrls: ['./return-record-to-exam-modal.component.scss'],
})
export class ReturnRecordToExamModalComponent extends AppComponentBase {
    @Output() returned = new EventEmitter<{ recordId: string; navigated: boolean }>();

    visible = false;
    isProcessing = false;
    target: ReturnToExamTarget | null = null;
    reason = '';
    openExamAfterReturn = true;

    constructor(
        injector: Injector,
        private _emrService: EMRServiceProxy,
        private _emrPendingBadgeService: EmrPendingBadgeService,
        private _router: Router
    ) {
        super(injector);
    }

    show(target: ReturnToExamTarget): void {
        if (!target?.recordId) {
            return;
        }
        this.target = target;
        this.reason = '';
        this.openExamAfterReturn = true;
        this.visible = true;
    }

    close(): void {
        if (this.isProcessing) {
            return;
        }
        this.visible = false;
        this.target = null;
        this.reason = '';
    }

    confirm(): void {
        const recordId = this.target?.recordId;
        const trimmedReason = (this.reason || '').trim();

        if (!recordId) {
            return;
        }
        if (trimmedReason.length < 5) {
            this.notify.warn(this.l('Vui lòng nhập lý do trả phiếu khám (tối thiểu 5 ký tự)'));
            return;
        }

        this.isProcessing = true;
        this._emrService
            .mED_RECORD_DRAFT_ReturnToExam(recordId, trimmedReason)
            .pipe(finalize(() => (this.isProcessing = false)))
            .subscribe({
                next: (res) => {
                    if (res?.result === '0') {
                        const shouldNavigate = this.openExamAfterReturn;
                        this.visible = false;
                        this.target = null;
                        this.reason = '';

                        this.notify.success(this.l('Đã mở khóa phiếu khám thành công!'));
                        this._emrPendingBadgeService.refresh();
                        this.returned.emit({ recordId, navigated: shouldNavigate });

                        if (shouldNavigate) {
                            this._router.navigate(['/app/admin/medical/examination/examination-edit', recordId]);
                        }
                    } else {
                        this.notify.error(res?.errorDesc || this.l('Không thể trả về phiếu khám.'));
                    }
                },
                error: (err) => {
                    console.error('[EMR ReturnToExam] Error:', err);
                    this.notify.error(
                        err?.error?.error?.message || this.l('Có lỗi xảy ra khi mở khóa phiếu khám.')
                    );
                },
            });
    }
}