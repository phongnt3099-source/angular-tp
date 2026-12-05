import { Component, HostListener, Injector, OnInit, ViewChild } from '@angular/core';
import { appModuleAnimation } from '@shared/animations/routerTransition';
import { AppComponentBase } from '@shared/common/app-component-base';
import { CreateCustomerModalComponent } from './create-customer-modal.component';
import { CM_CUSTOMER_ENTITY, CustomerServiceProxy } from '@shared/service-proxies/service-proxies';
import { LazyLoadEvent } from 'primeng/api';
import { Paginator } from 'primeng/paginator';
import { finalize } from 'rxjs/operators';
import { Router } from '@node_modules/@angular/router';

@Component({
  templateUrl: './customer-list.component.html',
  animations: [appModuleAnimation()],
  styleUrls: ['./customer-list.component.css']
})
export class CustomerComponentsComponent extends AppComponentBase implements OnInit {

  @ViewChild('createCustomerModal', { static: true }) createCustomerModal!: CreateCustomerModalComponent;
  @ViewChild('paginator', { static: true }) paginator!: Paginator;
  alertVisible = true;
  filterInput: CM_CUSTOMER_ENTITY = new CM_CUSTOMER_ENTITY();
  viewMode: 'card' | 'table' = 'table';
  private isManualViewMode = false;

  constructor(
    injector: Injector,
    private _customerService: CustomerServiceProxy,
    private _router: Router,
  ) {
    super(injector);
  }
  ngOnInit(): void {
    this.syncViewMode();
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    if (!this.isManualViewMode) {
      this.syncViewMode();
    }
  }

  setViewMode(mode: 'card' | 'table'): void {
    this.isManualViewMode = true;
    this.viewMode = mode;
  }

  private syncViewMode(): void {
    if (typeof window !== 'undefined') {
      this.viewMode = window.innerWidth >= 1280 ? 'table' : 'card';
    }
  }
  createCustomer(): void {
    this.createCustomerModal.show();
  }
  hideAlert(): void {
    this.alertVisible = false;
  }
  viewDetail(record: CM_CUSTOMER_ENTITY): void {
    if (!this.isGranted('Pages.Common.Customer.ViewDetail')) {
      return;
    }
    this._router.navigate(['/app/admin/customer-detail', record.cuS_ID]);
  }
  getCustomer(event?: any): void {
    // 1. Reset về trang đầu nếu có filter mới
    // if (this.primengTableHelper.shouldResetPaging(event)) {
    //   this.paginator.changePage(0);
    //   return;
    // }

    this.primengTableHelper.showLoadingIndicator();

    // 2. Lấy vị trí bắt đầu (SkipCount) và số lượng bản ghi (MaxResultCount)
    const skipCount = event && event.first !== undefined
      ? event.first
      : this.primengTableHelper.getSkipCount(this.paginator, event);
    const maxResultCount = event && event.rows !== undefined
      ? event.rows
      : this.primengTableHelper.getMaxResultCount(this.paginator, event);
    this.filterInput.skipCount = skipCount;
    this.filterInput.maxResultCount = maxResultCount;
    this._customerService
      .cM_CUSTOMER_Search(
        this.filterInput)
      .pipe(finalize(() => this.primengTableHelper.hideLoadingIndicator()))
      .subscribe((result) => {
        this.primengTableHelper.totalRecordsCount = result.totalCount;
        this.primengTableHelper.records = result.items ?? [];
        this.primengTableHelper.hideLoadingIndicator();
      });
  }

  formatPhoneNumber(phone?: string): string {
    if (!phone) {
      return '-';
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
