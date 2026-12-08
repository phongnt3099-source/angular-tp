import { CommonModule } from '@angular/common';
import { Component, ElementRef, EventEmitter, Injector, Input, OnDestroy, OnInit, Output, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AppComponentBase } from '@shared/common/app-component-base';
import { AppBsModalModule } from '@shared/common/appBsModal/app-bs-modal.module';
import { CM_CUSTOMER_ENTITY, CustomerServiceProxy } from '@shared/service-proxies/service-proxies';
import { UtilsModule } from '@shared/utils/utils.module';
import { ModalDirective } from 'ngx-bootstrap/modal';
import { Paginator, PaginatorModule } from 'primeng/paginator';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged, finalize } from 'rxjs/operators';
import { CreateCustomerModalComponent } from './create-customer-modal.component';

@Component({
    selector: 'selectCustomerModal',
    standalone: true,
    imports: [CommonModule, FormsModule, AppBsModalModule, PaginatorModule, UtilsModule, CreateCustomerModalComponent],
    templateUrl: './select-customer-modal.component.html',
    styleUrls: ['./select-customer-modal.component.scss'],
})
export class SelectCustomerModalComponent extends AppComponentBase implements OnInit, OnDestroy {
    @ViewChild('selectCustomerModal', { static: true }) modal!: ModalDirective;
    @ViewChild('createCustomerModal', { static: true }) createCustomerModal?: CreateCustomerModalComponent;
    @ViewChild('paginator', { static: true }) paginator!: Paginator;
    @ViewChild('searchInput', { static: false }) searchInputRef?: ElementRef<HTMLInputElement>;

    @Input() title = 'Chọn khách hàng / bệnh nhân';
    @Input() subtitle = 'Tìm nhanh theo họ tên hoặc số điện thoại để nạp vào phiếu khám';

    @Output() customerSelected: EventEmitter<CM_CUSTOMER_ENTITY> = new EventEmitter<CM_CUSTOMER_ENTITY>();
    @Output() modalClose: EventEmitter<void> = new EventEmitter<void>();

    filterText = '';
    isShown = false;

    private searchSubject = new Subject<string>();
    private searchSub?: Subscription;

    constructor(injector: Injector, private _customerService: CustomerServiceProxy) {
        super(injector);
    }

    ngOnInit(): void {
        this.searchSub = this.searchSubject
            .pipe(debounceTime(350), distinctUntilChanged())
            .subscribe(() => {
                if (this.isShown) {
                    this.search();
                }
            });
    }

    ngOnDestroy(): void {
        this.searchSub?.unsubscribe();
    }

    show(initialFilter = ''): void {
        this.filterText = initialFilter;
        this.isShown = false;
        this.modal.show();
    }

    onShown(): void {
        this.isShown = true;
        this.getCustomers({
            first: 0,
            rows: this.paginator?.rows || this.primengTableHelper.defaultRecordsCountPerPage,
        });
        setTimeout(() => this.searchInputRef?.nativeElement?.focus(), 60);
    }

    onFilterInputChange(value: string): void {
        this.searchSubject.next((value || '').trim());
    }

    search(): void {
        if (this.paginator) {
            this.paginator.first = 0;
        }
        this.getCustomers({
            first: 0,
            rows: this.paginator?.rows || this.primengTableHelper.defaultRecordsCountPerPage,
        });
    }

    clearSearch(): void {
        this.filterText = '';
        this.search();
    }

    getCustomers(event?: any): void {
        if (!this.isShown) {
            return;
        }

        const skipCount =
            event && event.first !== undefined
                ? event.first
                : this.primengTableHelper.getSkipCount(this.paginator, event);
        const maxResultCount =
            event && event.rows !== undefined
                ? event.rows
                : this.primengTableHelper.getMaxResultCount(this.paginator, event);

        const filterInput = new CM_CUSTOMER_ENTITY();
        const trimmed = (this.filterText || '').trim();
        if (trimmed) {
            filterInput.cuS_PHONE = trimmed;
        }
        filterInput.skipCount = skipCount;
        filterInput.maxResultCount = maxResultCount;

        this.primengTableHelper.showLoadingIndicator();

        this._customerService
            .cM_CUSTOMER_Search(filterInput)
            .pipe(finalize(() => this.primengTableHelper.hideLoadingIndicator()))
            .subscribe((result) => {
                this.primengTableHelper.totalRecordsCount = result.totalCount;
                this.primengTableHelper.records = result.items ?? [];
            });
    }

    selectCustomer(customer: CM_CUSTOMER_ENTITY): void {
        this.customerSelected.emit(customer);
        this.close();
    }

    close(): void {
        if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
        }
        this.isShown = false;
        this.modal.hide();
        this.modalClose.emit();
    }

    openCreateCustomerModal(): void {
        this.createCustomerModal?.show();
    }

    onCustomerCreated(created?: { id?: string; phone?: string; name?: string } | null): void {
        if (created?.id) {
            this._customerService.cM_CUSTOMER_GetById(created.id).subscribe((customer) => {
                if (customer?.cuS_ID) {
                    this.selectCustomer(customer);
                } else {
                    this.search();
                }
            });
            return;
        }

        const lookupKey = (created?.phone || created?.name || '').trim();
        if (lookupKey) {
            const input = new CM_CUSTOMER_ENTITY();
            input.cuS_PHONE = lookupKey;
            input.skipCount = 0;
            input.maxResultCount = 5;
            this._customerService.cM_CUSTOMER_Search(input).subscribe((res) => {
                const matched = res?.items?.[0];
                if (matched?.cuS_ID) {
                    this.selectCustomer(matched);
                } else {
                    this.search();
                }
            });
            return;
        }

        this.search();
    }

    formatPhoneNumber(phone?: string): string {
        if (!phone) {
            return 'Chưa có SĐT';
        }
        const digits = phone.replace(/\D/g, '');
        if (digits.length === 10) {
            return `${digits.slice(0, 4)}.${digits.slice(4, 7)}.${digits.slice(7, 10)}`;
        }
        if (digits.length === 11) {
            return `${digits.slice(0, 4)}.${digits.slice(4, 7)}.${digits.slice(7, 11)}`;
        }
        return phone.trim();
    }
}
