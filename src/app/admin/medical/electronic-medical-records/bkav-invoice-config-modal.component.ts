import { Component, EventEmitter, Injector, Input, Output } from '@angular/core';
import { AppComponentBase } from '@shared/common/app-component-base';
import { BkavInvoiceItemDto, MED_RECORD_DETAIL_ENTITY } from '@shared/service-proxies/service-proxies';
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

    @Input() items: BkavInvoiceItemDto[] = [];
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

    get computedTotalAmount(): number {
        if (this.items && this.items.length > 0) {
            return this.items.reduce((sum, item) => sum + (Number(item.amount) || 0) + (Number(item.taxAmount) || 0), 0);
        }
        return this.totalAmount || 0;
    }

    get hasAmountDifference(): boolean {
        return this.totalAmount > 0 && Math.round(this.computedTotalAmount) !== Math.round(this.totalAmount);
    }

    formatMoney(value: number | undefined | null): string {
        const num = Math.max(0, Math.round(Number(value) || 0));
        return num.toLocaleString('en-US');
    }

    onPriceInput(event: Event, item: BkavInvoiceItemDto): void {
        item.price = this.parseAndFormatMoneyInput(event);
        this.onItemQtyOrPriceChange(item);
    }

    onAmountInput(event: Event, item: BkavInvoiceItemDto): void {
        item.amount = this.parseAndFormatMoneyInput(event);
        this.onItemAmountChange(item);
    }

    private parseAndFormatMoneyInput(event: Event): number {
        const inputEl = event.target as HTMLInputElement;
        const raw = inputEl.value || '';
        const cursorPos = inputEl.selectionStart ?? raw.length;
        const digitsBeforeCursor = raw.slice(0, cursorPos).replace(/\D/g, '').length;

        const digitsOnly = raw.replace(/\D/g, '');
        const num = digitsOnly ? parseInt(digitsOnly, 10) : 0;
        const formatted = num.toLocaleString('en-US');

        inputEl.value = formatted;

        let newPos = 0;
        let seenDigits = 0;
        while (newPos < formatted.length && seenDigits < digitsBeforeCursor) {
            if (/\d/.test(formatted[newPos])) {
                seenDigits++;
            }
            newPos++;
        }
        inputEl.setSelectionRange(newPos, newPos);
        return num;
    }

    onItemQtyOrPriceChange(item: BkavInvoiceItemDto): void {
        const qty = Math.max(0, Number(item.qty) || 0);
        const price = Math.max(0, Number(item.price) || 0);
        item.amount = Math.round(qty * price);
        item.taxAmount = item.taxRate ? Math.round((item.amount * item.taxRate) / 100) : 0;
    }

    onItemAmountChange(item: BkavInvoiceItemDto): void {
        const amount = Math.max(0, Number(item.amount) || 0);
        const qty = Number(item.qty) || 0;
        item.amount = amount;
        if (qty > 0) {
            item.price = Math.round(amount / qty);
        }
        item.taxAmount = item.taxRate ? Math.round((amount * item.taxRate) / 100) : 0;
    }

    addItem(): void {
        if (!this.items) {
            this.items = [];
        }
        const newItem = new BkavInvoiceItemDto();
        newItem.itemName = '';
        newItem.unitName = 'Lần';
        newItem.qty = 1;
        newItem.price = 0;
        newItem.amount = 0;
        newItem.taxRateID = 1;
        newItem.taxRate = 0;
        newItem.taxAmount = 0;
        newItem.isDiscount = false;
        newItem.isIncrease = false;
        newItem.itemTypeID = 0;
        this.items.push(newItem);
    }

    removeItem(index: number): void {
        if (!this.items || this.items.length <= 1) {
            return;
        }
        this.items.splice(index, 1);
    }

    trackByIndex(index: number): number {
        return index;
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
