import { Component, EventEmitter, Injector, Input, Output } from '@angular/core';
import { AppComponentBase } from '@shared/common/app-component-base';
import { MED_RECORD_DETAIL_ENTITY } from '@shared/service-proxies/service-proxies';
import { BkavInvoiceConfigOptions } from './electronic-medical-record.types';

@Component({
    selector: 'app-bkav-invoice-config-modal',
    templateUrl: './bkav-invoice-config-modal.component.html',
    styleUrls: ['./bkav-invoice-config-modal.component.scss'],
})
export class BkavInvoiceConfigModalComponent extends AppComponentBase {
    @Input() visible = false;
    @Input() mode: 'single' | 'batch' = 'single';
    @Input() processing = false;

    @Input() recordCode = '';
    @Input() patientName = '';
    @Input() selectedCount = 0;

    @Input() options: BkavInvoiceConfigOptions = {};

    @Input() recordDetails: MED_RECORD_DETAIL_ENTITY[] = [];
    @Input() totalAmount = 0;

    @Output() onClose = new EventEmitter<void>();
    @Output() onConfirm = new EventEmitter<void>();

    constructor(injector: Injector) {
        super(injector);
    }

    get isBatchMulti(): boolean {
        return this.mode === 'batch' && this.selectedCount > 1;
    }

    get isPersonalType(): boolean {
        return this.options?.invoiceType === 'personal' || this.options?.invoiceType === 'individual';
    }

    close(): void {
        if (this.processing) {
            return;
        }
        this.onClose.emit();
    }

    confirm(): void {
        if (this.processing) {
            return;
        }
        this.onConfirm.emit();
    }
}
