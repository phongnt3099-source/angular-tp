import { ChangeDetectorRef, Component, ElementRef, HostListener, Injector, NgZone, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { appModuleAnimation } from '@shared/animations/routerTransition';
import { AppComponentBase } from '@shared/common/app-component-base';
import { Paginator } from 'primeng/paginator';
import { Table } from 'primeng/table';
import { LazyLoadEvent } from 'primeng/api';
import { Subscription } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { DateTime } from 'luxon';
import {
    BatchCreateInvoiceOptions,
    BatchInvoiceProgress,
    ElectronicMedicalRecord,
    InvoiceSendOptions,
    SigningStatus,
    MOCK_DEPARTMENTS,
} from './electronic-medical-record.types';
import { ElectronicMedicalRecordDetailComponent } from './electronic-medical-record-detail.component';
import { EmrPendingBadgeService } from '@app/shared/layout/nav/emr-pending-badge.service';
import {
    BatchCreateInvoiceRequest,
    BatchInvoiceOptions,
    BkavCancelInvoiceInput,
    BkavCreateInvoiceInput,
    BkavInvoiceItemDto,
    CommonLookupServiceProxy,
    EMRServiceProxy,
    EncounterDetailDto,
    InvoiceServiceProxy,
    InvoiceStatus,
    MED_RECORD_DRAFT_ENTITY,
} from '@shared/service-proxies/service-proxies';
import { ReturnRecordToExamModalComponent } from './return-record-to-exam-modal.component';

@Component({
    templateUrl: './electronic-medical-record-list.component.html',
    styleUrls: ['./electronic-medical-record-list.component.scss'],
    animations: [appModuleAnimation()],
})
export class ElectronicMedicalRecordListComponent extends AppComponentBase implements OnInit, OnDestroy {
    @ViewChild('dataTable', { static: true }) dataTable!: Table;
    @ViewChild('paginator', { static: true }) paginator!: Paginator;
    @ViewChild('actionMenuEl') actionMenuEl?: ElementRef<HTMLElement>;
    @ViewChild('detailDrawer') detailDrawer?: ElectronicMedicalRecordDetailComponent;
    @ViewChild('returnExamModal') returnExamModal?: ReturnRecordToExamModalComponent;

    activeActionRecord: any = null;
    selectedRecordId: string | null = null;
    actionMenuTop = 0;
    actionMenuLeft = 0;
    signingStatus: any[] = [];
    invoiceStatus: any[] = [];
    selectedSigningStatus: string | null = null;
    viewMode: 'card' | 'table' = 'table';
    private isManualViewMode = false;

    // Filter state
    filterInput: {
        keyword: string;
        department: string;
        signingStatus: any; // 255 = tất cả
        invoiceStatus: any; // 255 = tất cả
        fromDate: string;
        toDate: string;
    } = {
            keyword: '',
            department: 'ALL',
            signingStatus: 255,
            invoiceStatus: 255,
            fromDate: this.formatDate(new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)),
            toDate: this.formatDate(new Date()),
        };

    // Phòng ban
    departments = MOCK_DEPARTMENTS;

    // Trạng thái enum (để dùng trong template)
    InvoiceStatus = InvoiceStatus;

    // Bulk action
    selectedRecords: any[] = [];

    // Detail sidebar
    detailVisible = false;
    selectedDetailRecord: ElectronicMedicalRecord | null = null;
    private actionMenuTrigger: HTMLElement | null = null;
    private readonly actionMenuWidth = 292;
    private readonly actionMenuHeight = 466;

    // Modal Hủy hoá đơn
    showCancelModal = false;
    cancelReason = '';
    selectedCancelRecord: any = null;
    selectedCancelInvoiceId: string | null = null;
    isCancelProcessing = false;

    // Modal Xóa hoá đơn
    showDeleteModal = false;
    isDeleteProcessing = false;
    selectedDeleteRecord: any = null;
    selectedDeleteInvoiceId: string | null = null;

    // Modal Tuỳ chọn khởi tạo & Ký số BKAV
    showCreateInvoiceModal = false;
    isInvoiceProcessing = false;
    selectedRecordForInvoice: any = null;
    selectedRecordDetail: EncounterDetailDto | null = null;
    invoiceOptions: InvoiceSendOptions = {
        invoiceDate: new Date().toISOString().substring(0, 10),
        invoiceType: 'personal',
        buyerName: '',
        buyerTaxCode: '',
        buyerUnitName: '',
        buyerAddress: '',
        buyerBankAccount: '',
        payMethodID: 1,
        isSendEmail: true,
        receiverEmail: '',
        isSendSms: false,
        receiverMobile: '',
        note: '',
    };
    invoicePreviewItems: BkavInvoiceItemDto[] = [];
    invoiceTotalAmount = 0;

    // Background Batch Invoice State & Modal
    batchInvoiceProcessing = false;
    batchProgress: BatchInvoiceProgress | null = null;
    showBatchInvoiceModal = false;
    batchInvoiceOptions: BatchCreateInvoiceOptions = {
        invoiceDate: new Date().toISOString().substring(0, 10),
        invoiceType: 'consumer',
        payMethodID: 1,
        receiveTypeID: 1,
        isSendEmail: true,
        receiverEmail: '',
        isSendSms: false,
        receiverMobile: '',
        note: '',
        companyUnitName: '',
        companyTaxCode: '',
        companyAddress: '',
        buyerName: '',
        buyerTaxCode: '',
        buyerAddress: '',
    };
    signalRSub: Subscription = new Subscription();
    pendingRecordsCount = 0;
    private hasInitialPendingCount = false;
    private batchResetTimer: any = null;
    private isBatchFinished = false;




    constructor(
        injector: Injector,
        private _commonLookupService: CommonLookupServiceProxy,
        private _emrService: EMRServiceProxy,
        private _invoiceService: InvoiceServiceProxy,
        private _cdr: ChangeDetectorRef,
        private _ngZone: NgZone,
        private _emrPendingBadgeService: EmrPendingBadgeService
    ) {
        super(injector);
    }

    @HostListener('document:click')
    onOutsideClick(): void {
        if (this.activeActionRecord) this.closeActionMenu();
    }

    @HostListener('document:keydown.escape', ['$event'])
    onActionEscape(event: KeyboardEvent): void {
        if (!this.activeActionRecord) return;
        event.preventDefault();
        this.closeActionMenu(true);
    }

    @HostListener('window:resize')
    @HostListener('window:scroll')
    onViewportChange(): void {
        if (this.activeActionRecord) this.closeActionMenu();
    }

    toggleActionMenu(event: MouseEvent, record: any): void {
        event.stopPropagation();
        const trigger = event.currentTarget as HTMLElement;
        const currentId = this.activeActionRecord?.recorD_ID || this.activeActionRecord?.id;
        const targetId = record.recorD_ID || record.id;
        if (currentId && targetId && currentId === targetId) {
            this.closeActionMenu();
            return;
        }

        const rect = trigger.getBoundingClientRect();
        const gap = 8;
        const margin = 12;
        const availableBelow = window.innerHeight - rect.bottom - margin;
        const availableAbove = rect.top - margin;
        const openAbove = availableBelow < this.actionMenuHeight && availableAbove > availableBelow;

        this.actionMenuLeft = Math.max(margin, Math.min(
            rect.right - this.actionMenuWidth,
            window.innerWidth - this.actionMenuWidth - margin
        ));
        this.actionMenuTop = openAbove
            ? Math.max(margin, rect.top - this.actionMenuHeight - gap)
            : Math.max(margin, Math.min(rect.bottom + gap, window.innerHeight - this.actionMenuHeight - margin));

        this.actionMenuTrigger = trigger;
        this.activeActionRecord = record;
        setTimeout(() => this.actionMenuEl?.nativeElement.querySelector<HTMLElement>('[role="menuitem"]')?.focus());
    }

    closeActionMenu(restoreFocus = false): void {
        const trigger = this.actionMenuTrigger;
        this.activeActionRecord = null;
        this.actionMenuTrigger = null;
        if (restoreFocus && trigger) setTimeout(() => trigger.focus());
    }

    onActionMenuKeydown(event: KeyboardEvent): void {
        const items = Array.from(this.actionMenuEl?.nativeElement.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
        if (!items.length) return;
        const index = items.indexOf(document.activeElement as HTMLElement);
        let next = index;
        if (event.key === 'ArrowDown') next = (index + 1) % items.length;
        else if (event.key === 'ArrowUp') next = (index - 1 + items.length) % items.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = items.length - 1;
        else return;
        event.preventDefault();
        items[next].focus();
    }

    ngOnInit(): void {
        this.syncViewMode();
        this.loadDropdowns();
        this.registerSignalREvents();
        this._emrPendingBadgeService.init();
        this.signalRSub.add(
            this._emrPendingBadgeService.pendingCount$.subscribe((count) => {
                const changed = this.hasInitialPendingCount && count !== this.pendingRecordsCount;
                this.pendingRecordsCount = count;
                this.hasInitialPendingCount = true;
                this._cdr.markForCheck();
                if (changed && !this.batchInvoiceProcessing && !this.showBatchInvoiceModal && !this.showCancelModal && !this.showDeleteModal) {
                    this.getRecords();
                }
            })
        );
    }

    get isPendingQuickFilterActive(): boolean {
        return (
            String(this.filterInput.invoiceStatus) === '0' &&
            !this.filterInput.fromDate &&
            !this.filterInput.toDate
        );
    }

    togglePendingQuickFilter(): void {
        if (this.isPendingQuickFilterActive) {
            this.filterInput.invoiceStatus = 255;
            this.filterInput.signingStatus = 255;
            this.filterInput.fromDate = this.formatDate(new Date(Date.now() - 7 * 24 * 60 * 60 * 1000));
            this.filterInput.toDate = this.formatDate(new Date());
        } else {
            this.filterInput.keyword = '';
            this.filterInput.signingStatus = 255;
            this.filterInput.invoiceStatus = '0';
            this.filterInput.fromDate = '';
            this.filterInput.toDate = '';
        }
        this.refreshList();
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

    /**
     * Lấy danh sách hồ sơ bệnh án theo bộ lọc và phân trang từ API mED_RECORD_DRAFT_Search
     */
    getRecords(event?: LazyLoadEvent): void {
        this.closeActionMenu();

        if (this.primengTableHelper.shouldResetPaging(event)) {
            this.paginator.changePage(0);
            return;
        }

        this.primengTableHelper.showLoadingIndicator();

        const input = new MED_RECORD_DRAFT_ENTITY();
        input.skipCount = this.primengTableHelper.getSkipCount(this.paginator, event);
        input.maxResultCount = this.primengTableHelper.getMaxResultCount(this.paginator, event);
        input.sorting = this.primengTableHelper.getSorting(this.dataTable);

        input.keywords = (this.filterInput.keyword || '').trim();

        if (
            this.filterInput.signingStatus !== 255 &&
            this.filterInput.signingStatus !== '255' &&
            this.filterInput.signingStatus !== 'ALL' &&
            this.filterInput.signingStatus !== '' &&
            this.filterInput.signingStatus !== null &&
            this.filterInput.signingStatus !== undefined
        ) {
            input.signinG_STATUS = String(this.filterInput.signingStatus);
        }

        if (
            this.filterInput.invoiceStatus !== 255 &&
            this.filterInput.invoiceStatus !== '255' &&
            this.filterInput.invoiceStatus !== 'ALL' &&
            this.filterInput.invoiceStatus !== '' &&
            this.filterInput.invoiceStatus !== null &&
            this.filterInput.invoiceStatus !== undefined
        ) {
            input.invoicE_STATUS = String(this.filterInput.invoiceStatus);
        }

        if (this.filterInput.fromDate) {
            input.froM_DATE = this.filterInput.fromDate;
        }
        if (this.filterInput.toDate) {
            input.tO_DATE = this.filterInput.toDate;
        }

        this._emrService
            .mED_RECORD_DRAFT_Search(input)
            .pipe(finalize(() => this.primengTableHelper.hideLoadingIndicator()))
            .subscribe({
                next: (result) => {
                    this.primengTableHelper.totalRecordsCount = result.totalCount;
                    this.primengTableHelper.records = result.items || [];
                },
                error: (err) => {
                    this.primengTableHelper.hideLoadingIndicator();
                    console.error('[EMR List] Search error:', err);
                }
            });
    }

    /**
     * Làm mới hoặc tìm kiếm lại danh sách (về trang đầu)
     */
    refreshList(): void {
        this._emrPendingBadgeService.refresh();
        if (this.paginator) {
            this.paginator.changePage(0);
        } else {
            this.getRecords();
        }
    }

    /**
     * Reset toàn bộ bộ lọc về mặc định
     */
    resetFilter(): void {
        this.filterInput = {
            keyword: '',
            department: 'ALL',
            signingStatus: 255,
            invoiceStatus: 255,
            fromDate: this.formatDate(new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)),
            toDate: this.formatDate(new Date()),
        };
        this.refreshList();
    }

    // ===========================================================
    // UI helpers
    // ===========================================================
    getSigningStatusClass(status: any): string {
        switch (status) {
            case 'N':
            case 0:
            case '0':
                return 'badge-soft-status emr-status-gray';
            case 'P':
            case 2:
            case '2':
                return 'badge-soft-status emr-status-yellow';
            case 'S':
            case 1:
            case '1':
                return 'badge-soft-status emr-status-green';
            default:
                return 'badge-soft-status emr-status-gray';
        }
    }

    getSigningStatusLabel(status: any): string {
        switch (status) {
            case 'N':
            case 0:
            case '0':
                return this.l('Chưa ký');
            case 'P':
            case 2:
            case '2':
                return this.l('Chờ ký');
            case 'S':
            case 1:
            case '1':
                return this.l('Đã ký');
            default:
                return this.l('Chưa ký');
        }
    }

    getInvoiceStatusClass(status: any): string {
        const s = Number(status);
        switch (s) {
            case InvoiceStatus.Draft: // 0
                return 'badge-soft-status emr-status-gray';
            case InvoiceStatus.Pending: // 1
                return 'badge-soft-status emr-status-yellow';
            case InvoiceStatus.Created: // 2
                return 'badge-soft-status emr-status-blue';
            case InvoiceStatus.Published: // 3
                return 'badge-soft-status emr-status-green';
            case InvoiceStatus.Cancelled: // 4
                return 'badge-soft-status emr-status-red';
            case InvoiceStatus.Failed: // 5
                return 'badge-soft-status emr-status-red';
            default:
                return 'badge-soft-status emr-status-gray';
        }
    }

    getInvoiceStatusLabel(status: any): string {
        const s = Number(status);
        switch (s) {
            case 0: return this.l('Khởi tạo');
            case 1: return this.l('Chờ tạo hóa đơn');
            case 2: return this.l('Đã tạo, chờ cấp số hóa đơn');
            case 3: return this.l('Đã phát hành');
            case 4: return this.l('Đã hủy hóa đơn');
            case 5: return this.l('Lỗi từ Bkav');
            default:
                return this.l('Không xác định');
        }
    }

    // ===========================================================
    // Actions
    // ===========================================================
    viewDetail(record: any): void {
        const recordId = record.recorD_ID || record.code;
        this.selectedRecordId = recordId;
        const detailRecord = this.mapToDetailRecord(record);
        this.selectedDetailRecord = detailRecord;

        if (this.detailDrawer && recordId) {
            this.detailDrawer.show(recordId, detailRecord);
        } else {
            this.detailVisible = true;
        }
    }

    private mapToDetailRecord(item: any): ElectronicMedicalRecord {
        const isSigned = item.sigN_STATUS === 1 || item.sigN_STATUS === '1' || item.sigN_STATUS === 'S';
        const isPending = item.sigN_STATUS === 2 || item.sigN_STATUS === '2' || item.sigN_STATUS === 'P';
        const signingStatus = isSigned ? SigningStatus.Signed : (isPending ? SigningStatus.Pending : SigningStatus.Unsigned);

        return {
            id: item.recorD_ID || item.id || '',
            code: item.recorD_ID || item.code || '',
            createdDate: item.creatE_DT || item.createdDate || new Date().toISOString(),
            department: item.department || 'Khoa Răng Hàm Mặt',
            patientName: item.cuS_NAME || item.patientName || '—',
            patientId: item.cuS_ID || item.patientId || '',
            patientDob: item.cuS_DOB || item.patientDob || '',
            patientGender: item.cuS_GENDER === 1 ? 'Nam' : 'Nữ',
            patientNationalId: item.cuS_NATIONALITY || item.patientNationalId || '',
            patientInsurance: item.patientInsurance || '',
            patientPhone: item.cuS_PHONE || item.patientPhone || '',
            patientAddress: item.cuS_ADDRESS || item.patientAddress || '',
            doctorName: item.doctoR_NAME || item.doctorName || '',
            examinationDate: item.visiT_DATE || item.examinationDate || '',
            diagnosis: item.diagnosis || '',
            icd10: item.icd10 || '',
            labResults: item.labResults || [],
            imagingResults: item.imagingResults || [],
            prescriptions: item.prescriptions || [],
            signingStatus: signingStatus,
            signatures: item.signatures || [],
            invoiceStatus: (item.bkaV_INVOICE_STATUS ?? item.invoiceStatus ?? InvoiceStatus.Draft) as any,
            invoiceInfo: item.bkaV_INVOICE_NO ? {
                invoiceNumber: item.bkaV_INVOICE_NO,
                invoiceDate: item.bkaV_SENT_DT || item.creatE_DT || '',
                subTotal: item.totaL_SERVICE_AMOUNT || item.totaL_AMOUNT || 0,
                vat: item.totaL_VAT || 0,
                totalAmount: item.totaL_AMOUNT || 0,
            } : item.invoiceInfo,
            totalAmount: item.totaL_AMOUNT || item.totalAmount || 0,
        };
    }

    onDetailClosed(): void {
        this.detailVisible = false;
        this.selectedDetailRecord = null;
        this.selectedRecordId = null;
    }

    onInvoiceUpdatedFromDetail(): void {
        this.refreshList();
    }

    signRecord(record: any, event?: Event): void {
        event?.stopPropagation();
        const code = record.recorD_ID || record.code;
        if (!code) return;

        // Nếu đã có hoá đơn ở trạng thái Created (2) -> Hỏi phát hành & ký số
        // if (record.bkaV_INVOICE_STATUS === 2 || record.invoiceStatus === 2) {
        //     this.publishInvoice(record, event);
        //     return;
        // }

        // Nếu đã phát hành / ký số thành công
        if (record.bkaV_INVOICE_STATUS === 3 || record.invoiceStatus === 3) {
            this.notify.info(this.l('Hồ sơ & Hoá đơn điện tử này đã được ký số và phát hành thành công trên hệ thống BKAV.'));
            return;
        }

        // Nếu chưa có hoá đơn -> Mở bảng tuỳ chọn để khởi tạo hoá đơn BKAV
        this.createInvoice(record, event);
    }

    // ===========================================================
    // BKAV e-Invoice Operations from List
    // ===========================================================

    /**
     * Khởi tạo hoá đơn điện tử BKAV từ dòng danh sách (Mở bảng tuỳ chọn trước khi gửi)
     */
    createInvoice(record: any, event?: Event): void {
        event?.stopPropagation();
        const code = record.recorD_ID || record.code;
        if (!code) {
            this.notify.warn(this.l('Không tìm thấy mã hồ sơ bệnh án'));
            return;
        }

        if (record.bkaV_INVOICE_STATUS && record.bkaV_INVOICE_STATUS > 0) {
            this.notify.info(this.l('Hồ sơ bệnh án này đã có hoá đơn điện tử'));
            return;
        }

        this.selectedRecordForInvoice = record;
        this.primengTableHelper.showLoadingIndicator();

        this._emrService.mED_RECORD_DRAFT_GetById(code)
            .pipe(finalize(() => this.primengTableHelper.hideLoadingIndicator()))
            .subscribe({
                next: (detail) => {
                    this.selectedRecordDetail = detail;
                    const customer = detail.customer;
                    const exam = detail.examination;
                    const details = detail.recordDetails || [];
                    const patientName = customer?.cuS_NAME || exam?.patienT_NAME || record.cuS_NAME || record.patientName || 'Khách vãng lai';
                    const hasTaxCode = !!(exam?.cuS_TAX_CODE || (customer as any)?.cuS_TAX_CODE);
                    const buyerTax = exam?.cuS_TAX_CODE || (customer as any)?.cuS_TAX_CODE || customer?.cuS_CCCD || '';
                    const address = customer?.cuS_ADDRESS_FULL || customer?.cuS_ADDRESS || record.cuS_ADDRESS || '';
                    const email = customer?.cuS_EMAIL || '';
                    const phone = customer?.cuS_PHONE || record.cuS_PHONE || '';
                    const totalAmount = exam?.totaL_AMOUNT || record.totaL_AMOUNT || record.totalAmount || 0;

                    this.invoiceTotalAmount = totalAmount;

                    if (details.length > 0) {
                        this.invoicePreviewItems = details.map((d, index) => {
                            const item = new BkavInvoiceItemDto();
                            const qty = d.quantity || 1;
                            const amount = d.linE_TOTAL ?? d.finaL_PRICE ?? (qty * (d.uniT_PRICE || 0));
                            item.itemName = d.srV_NAME || `Dịch vụ điều trị ${index + 1}`;
                            item.unitName = d.srV_UNIT || 'Lần';
                            item.qty = qty;
                            item.amount = amount;
                            item.price = qty > 0 ? Math.round(amount / qty) : (d.uniT_PRICE || 0);
                            item.taxRateID = 1; // Không chịu thuế VAT (0%)
                            item.taxRate = d.vaT_RATE || 0;
                            item.taxAmount = d.vaT_AMOUNT || 0;
                            item.isDiscount = false;
                            item.isIncrease = false;
                            item.itemTypeID = 0;
                            item.dentalServiceId = d.srV_ID;
                            item.dentalServiceName = d.srV_NAME || item.itemName;
                            return item;
                        });
                    } else {
                        const fallbackItem = new BkavInvoiceItemDto();
                        fallbackItem.itemName = 'Khám và điều trị nha khoa';
                        fallbackItem.unitName = 'Gói';
                        fallbackItem.qty = 1;
                        fallbackItem.price = totalAmount;
                        fallbackItem.amount = totalAmount;
                        fallbackItem.taxRateID = 1;
                        fallbackItem.taxRate = 0;
                        fallbackItem.taxAmount = 0;
                        fallbackItem.isDiscount = false;
                        fallbackItem.isIncrease = false;
                        fallbackItem.itemTypeID = 0;
                        this.invoicePreviewItems = [fallbackItem];
                    }

                    this.invoiceOptions = {
                        invoiceDate: new Date().toISOString().substring(0, 10),
                        invoiceType: hasTaxCode ? 'company' : 'personal',
                        buyerName: patientName,
                        buyerTaxCode: buyerTax,
                        buyerUnitName: hasTaxCode ? patientName : '',
                        buyerAddress: address,
                        buyerBankAccount: '',
                        payMethodID: 1, // Tiền mặt
                        isSendEmail: !!email,
                        receiverEmail: email,
                        isSendSms: false,
                        receiverMobile: phone,
                        note: `Hoá đơn dịch vụ nha khoa theo hồ sơ`,
                    };

                    this.showCreateInvoiceModal = true;
                },
                error: (err) => {
                    console.error('[EMR Invoice] Lỗi tải chi tiết hồ sơ:', err);
                },
            });
    }

    closeCreateInvoiceModal(): void {
        this.showCreateInvoiceModal = false;
        this.selectedRecordForInvoice = null;
        this.selectedRecordDetail = null;
    }

    confirmCreateInvoice(): void {
        const record = this.selectedRecordForInvoice;
        const code = record?.recorD_ID || record?.code;
        if (!code) return;

        const isConsumer = this.invoiceOptions.invoiceType === 'consumer';

        if (this.invoiceOptions.invoiceType === 'company') {
            if (!this.invoiceOptions.buyerUnitName?.trim()) {
                this.notify.warn(this.l('Vui lòng nhập tên công ty / đơn vị nhận hoá đơn'));
                return;
            }
            if (!this.invoiceOptions.buyerTaxCode?.trim()) {
                this.notify.warn(this.l('Vui lòng nhập mã số thuế công ty'));
                return;
            }
        } else if (this.invoiceOptions.invoiceType === 'personal' || (this.invoiceOptions.invoiceType as any) === 'individual') {
            if (!this.invoiceOptions.buyerName || !this.invoiceOptions.buyerName.trim()) {
                this.notify.warn(this.l('Vui lòng nhập họ tên người mua hàng'));
                return;
            }
        }

        if (!isConsumer) {
            if (this.invoiceOptions.isSendEmail && !this.invoiceOptions.receiverEmail?.trim()) {
                this.notify.warn(this.l('Vui lòng nhập địa chỉ email nhận hoá đơn'));
                return;
            }

            if (this.invoiceOptions.isSendSms && !this.invoiceOptions.receiverMobile?.trim()) {
                this.notify.warn(this.l('Vui lòng nhập số điện thoại nhận tin nhắn SMS tra cứu'));
                return;
            }
        }

        if (!this.invoicePreviewItems || this.invoicePreviewItems.length === 0) {
            this.notify.warn(this.l('Vui lòng thêm ít nhất 1 dịch vụ cho hoá đơn'));
            return;
        }

        for (let i = 0; i < this.invoicePreviewItems.length; i++) {
            const it = this.invoicePreviewItems[i];
            if (!it.itemName?.trim()) {
                this.notify.warn(this.l(`Vui lòng nhập tên dịch vụ ở dòng ${i + 1}`));
                return;
            }
            if (!it.qty || Number(it.qty) <= 0) {
                this.notify.warn(this.l(`Số lượng ở dòng ${i + 1} phải lớn hơn 0`));
                return;
            }
            if (Number(it.amount) < 0 || Number(it.price) < 0) {
                this.notify.warn(this.l(`Đơn giá / thành tiền ở dòng ${i + 1} không hợp lệ`));
                return;
            }
        }

        this.isInvoiceProcessing = true;
        const input = new BkavCreateInvoiceInput();

        if (this.invoiceOptions.invoiceDate) {
            const parsed = DateTime.fromISO(this.invoiceOptions.invoiceDate);
            input.invoiceDate = parsed.isValid ? parsed : DateTime.now();
        } else {
            input.invoiceDate = DateTime.now();
        }

        input.billID = code;
        input.billCode = record?.exM_CODE || (this.selectedRecordDetail?.examination as any)?.exM_CODE || '';
        input.appointmentId = undefined;
        input.patientId = undefined;
        input.payMethodID = Number(this.invoiceOptions.payMethodID) || 1;
        input.currencyID = 'VND';
        input.exchangeRate = 1;

        if (isConsumer) {
            input.buyerName = 'Bán cho người tiêu dùng';
            input.billCode = '';
            input.buyerTaxCode = undefined;
            input.buyerUnitName = undefined;
            input.buyerAddress = undefined;
            input.buyerBankAccount = undefined;
            input.receiveTypeID = 4;
            input.receiverEmail = undefined;
            input.receiverMobile = undefined;
            input.receiverName = undefined;
            input.receiverAddress = undefined;
            input.note = undefined;
        } else {
            input.buyerName = this.invoiceOptions.buyerName?.trim() || 'Khách hàng';
            input.buyerTaxCode = this.invoiceOptions.buyerTaxCode?.trim() || undefined;
            input.buyerUnitName =
                this.invoiceOptions.invoiceType === 'company' && this.invoiceOptions.buyerUnitName?.trim()
                    ? this.invoiceOptions.buyerUnitName.trim()
                    : undefined;
            input.buyerAddress = this.invoiceOptions.buyerAddress?.trim() || undefined;
            input.buyerBankAccount = this.invoiceOptions.buyerBankAccount?.trim() || undefined;

            if (this.invoiceOptions.isSendEmail && this.invoiceOptions.isSendSms) {
                input.receiveTypeID = 3;
            } else if (this.invoiceOptions.isSendEmail) {
                input.receiveTypeID = 1;
            } else if (this.invoiceOptions.isSendSms) {
                input.receiveTypeID = 2;
            } else {
                input.receiveTypeID = 4;
            }

            input.receiverEmail = this.invoiceOptions.isSendEmail ? this.invoiceOptions.receiverEmail?.trim() : undefined;
            input.receiverMobile = this.invoiceOptions.isSendSms ? this.invoiceOptions.receiverMobile?.trim() : undefined;
            input.receiverName = input.buyerName;
            input.receiverAddress = input.buyerAddress;
            input.note = this.invoiceOptions.note?.trim() || `Hoá đơn dịch vụ nha khoa theo hồ sơ #${code}`;
        }
        input.items = this.invoicePreviewItems.map((it) => {
            const normalized = BkavInvoiceItemDto.fromJS(it);
            normalized.itemName = it.itemName?.trim() || '';
            normalized.unitName = it.unitName?.trim() || 'Lần';
            normalized.qty = Number(it.qty) || 1;
            normalized.price = Number(it.price) || 0;
            normalized.amount = Number(it.amount) || 0;
            normalized.taxRateID = it.taxRateID || 1;
            normalized.taxRate = Number(it.taxRate) || 0;
            normalized.taxAmount = Number(it.taxAmount) || 0;
            normalized.dentalServiceName = it.dentalServiceName || normalized.itemName;
            return normalized;
        });

        this._invoiceService
            .create(input)
            .pipe(finalize(() => {
                this.isInvoiceProcessing = false;
            }))
            .subscribe({
                next: (res) => {
                    this.showCreateInvoiceModal = false;
                    this.notify.success(this.l(`Khởi tạo hoá đơn trên BKAV #${res.bkavInvoiceNo || ''} thành công (Chưa phát hành)!`));
                    this.refreshList();
                },
                error: (err) => {
                    console.error('[EMR Invoice] Lỗi khởi tạo HĐĐT:', err);
                },
            });
    }

    /**
     * Xem hoá đơn trực tuyến trên BKAV e-Invoice
     */
    viewInvoiceOnline(record: any, event?: Event): void {
        event?.stopPropagation();
        const code = record.recorD_ID || record.code;
        if (!code) return;

        this.primengTableHelper.showLoadingIndicator();
        this._invoiceService
            .getList(code, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, 0, 1)
            .subscribe({
                next: (res) => {
                    if (res && res.items && res.items.length > 0 && res.items[0].id) {
                        this._invoiceService
                            .getViewerLink(res.items[0].id)
                            .pipe(finalize(() => this.primengTableHelper.hideLoadingIndicator()))
                            .subscribe({
                                next: (link) => {
                                    if (link) {
                                        window.open(link, '_blank');
                                    } else {
                                        this.notify.warn(this.l('Không lấy được đường dẫn xem hoá đơn từ BKAV'));
                                    }
                                },
                                error: (err) => {
                                    console.error('[EMR Invoice] GetViewerLink error:', err);
                                },
                            });
                    } else {
                        this.primengTableHelper.hideLoadingIndicator();
                        this.notify.warn(this.l('Chưa tìm thấy hoá đơn tương ứng trên hệ thống'));
                    }
                },
                error: (err) => {
                    this.primengTableHelper.hideLoadingIndicator();
                    console.error('[EMR Invoice] GetList error:', err);
                },
            });
    }

    /**
     * Tải file PDF hoá đơn từ BKAV
     */
    downloadInvoicePdf(record: any, event?: Event): void {
        event?.stopPropagation();
        const code = record.recorD_ID || record.code;
        if (!code) return;

        this.primengTableHelper.showLoadingIndicator();
        this._invoiceService
            .getList(code, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, 0, 1)
            .subscribe({
                next: (res) => {
                    if (res && res.items && res.items.length > 0 && res.items[0].id) {
                        const invoice = res.items[0];
                        this._invoiceService
                            .getPdf(invoice.id)
                            .pipe(finalize(() => this.primengTableHelper.hideLoadingIndicator()))
                            .subscribe({
                                next: (fileDto) => {
                                    if (fileDto && fileDto.content) {
                                        this.downloadBase64File(
                                            fileDto.content,
                                            fileDto.fileName || `Invoice_${invoice.bkavInvoiceNo || 'BKAV'}.pdf`,
                                            'application/pdf'
                                        );
                                        this.notify.success(this.l('Tải file PDF hoá đơn thành công!'));
                                    } else {
                                        this.notify.warn(this.l('Không nhận được nội dung file PDF từ BKAV'));
                                    }
                                },
                                error: (err) => {
                                    console.error('[EMR Invoice] GetPdf error:', err);
                                },
                            });
                    } else {
                        this.primengTableHelper.hideLoadingIndicator();
                        this.notify.warn(this.l('Chưa tìm thấy hoá đơn điện tử của hồ sơ này'));
                    }
                },
                error: (err) => {
                    this.primengTableHelper.hideLoadingIndicator();
                    console.error('[EMR Invoice] GetList error:', err);
                },
            });
    }

    /**
     * Đồng bộ trạng thái & Mã CQT từ BKAV
     */
    syncInvoiceStatus(record: any, event?: Event): void {
        event?.stopPropagation();
        const code = record.recorD_ID || record.code;
        if (!code) return;

        this.primengTableHelper.showLoadingIndicator();
        this._invoiceService
            .getList(code, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, 0, 1)
            .subscribe({
                next: (res) => {
                    if (res && res.items && res.items.length > 0 && res.items[0].id) {
                        this._invoiceService
                            .syncStatusWithCqt(res.items[0].id)
                            .pipe(finalize(() => this.primengTableHelper.hideLoadingIndicator()))
                            .subscribe({
                                next: (syncRes) => {
                                    const cqtCode = syncRes.taxAuthorityCode ? ` (Mã CQT: ${syncRes.taxAuthorityCode})` : '';
                                    this.notify.success(this.l(`Đồng bộ trạng thái từ BKAV & CQT thành công!${cqtCode}`));
                                    this.refreshList();
                                },
                                error: (err) => {
                                    console.error('[EMR Invoice] SyncStatus error:', err);
                                },
                            });
                    } else {
                        this.primengTableHelper.hideLoadingIndicator();
                        this.notify.warn(this.l('Chưa tìm thấy hoá đơn để đồng bộ'));
                    }
                },
                error: (err) => {
                    this.primengTableHelper.hideLoadingIndicator();
                    console.error('[EMR Invoice] GetList error:', err);
                },
            });
    }

    /**
     * Phát hành hoá đơn điện tử
     */
    // publishInvoice(record: any, event?: Event): void {
    //     event?.stopPropagation();
    //     const code = record.recorD_ID || record.code;
    //     if (!code) return;

    //     this.message.confirm(
    //         this.l(`Bạn có chắc chắn muốn phát hành hoá đơn điện tử cho hồ sơ #${code} không?`),
    //         this.l('Phát hành hoá đơn điện tử'),
    //         (isConfirmed) => {
    //             if (!isConfirmed) return;

    //             this.primengTableHelper.showLoadingIndicator();
    //             this._invoiceService
    //                 .getList(code, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, 0, 1)
    //                 .subscribe({
    //                     next: (res) => {
    //                         if (res && res.items && res.items.length > 0 && res.items[0].id) {
    //                             this._invoiceService
    //                                 .publish(res.items[0].id)
    //                                 .pipe(finalize(() => this.primengTableHelper.hideLoadingIndicator()))
    //                                 .subscribe({
    //                                     next: () => {
    //                                         this.notify.success(this.l('Phát hành hoá đơn điện tử BKAV thành công!'));
    //                                         this.refreshList();
    //                                     },
    //                                     error: (err) => {
    //                                         console.error('[EMR Invoice] Publish error:', err);
    //                                     },
    //                                 });
    //                         } else {
    //                             this.primengTableHelper.hideLoadingIndicator();
    //                             this.notify.warn(this.l('Không tìm thấy hoá đơn để phát hành'));
    //                         }
    //                     },
    //                     error: (err) => {
    //                         this.primengTableHelper.hideLoadingIndicator();
    //                         console.error('[EMR Invoice] GetList error:', err);
    //                     },
    //                 });
    //         }
    //     );
    // }

    /**
     * Hủy hoá đơn điện tử
     */
    openCancelInvoiceModal(record: any, event?: Event): void {
        event?.stopPropagation();
        const code = record.recorD_ID || record.code;
        if (!code) return;

        this.selectedCancelRecord = record;
        this.cancelReason = '';
        this.primengTableHelper.showLoadingIndicator();

        this._invoiceService
            .getList(code, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, 0, 1)
            .pipe(finalize(() => this.primengTableHelper.hideLoadingIndicator()))
            .subscribe({
                next: (res) => {
                    if (res && res.items && res.items.length > 0 && res.items[0].id) {
                        this.selectedCancelInvoiceId = res.items[0].id;
                        this.showCancelModal = true;
                    } else {
                        this.notify.warn(this.l('Không tìm thấy hoá đơn để hủy'));
                    }
                },
                error: (err) => {
                    console.error('[EMR Invoice] GetList error:', err);
                },
            });
    }

    closeCancelModal(): void {
        this.showCancelModal = false;
        this.selectedCancelRecord = null;
        this.selectedCancelInvoiceId = null;
        this.cancelReason = '';
    }

    confirmCancelInvoice(): void {
        if (!this.cancelReason || !this.cancelReason.trim()) {
            this.notify.warn(this.l('Vui lòng nhập lý do hủy hoá đơn'));
            return;
        }

        if (!this.selectedCancelInvoiceId) return;

        this.isCancelProcessing = true;
        const input = new BkavCancelInvoiceInput();
        input.reason = this.cancelReason.trim();

        this._invoiceService
            .cancel(this.selectedCancelInvoiceId, input)
            .pipe(
                finalize(() => {
                    this.isCancelProcessing = false;
                    this.closeCancelModal();
                })
            )
            .subscribe({
                next: () => {
                    this.notify.success(this.l('Hủy hoá đơn điện tử BKAV thành công!'));
                    this.refreshList();
                },
                error: (err) => {
                    console.error('[EMR Invoice] Cancel error:', err);
                },
            });
    }

    /**
     * Kiểm tra hoá đơn có thể xoá được hay không (Draft = 0 hoặc Created = 2)
     */
    canDeleteInvoice(status?: any): boolean {
        if (status === null || status === undefined) return false;
        return (
            status === InvoiceStatus.Draft ||
            status === InvoiceStatus.Created ||
            status === 'Draft' ||
            status === 'Created' ||
            status === 0 ||
            status === 2 ||
            status === '0' ||
            status === '2'
        );
    }

    /**
     * Mở modal xác nhận xoá hoá đơn từ danh sách
     */
    openDeleteInvoiceModal(record: any, event?: Event): void {
        event?.stopPropagation();
        const code = record.recorD_ID || record.code;
        if (!code) return;

        this.selectedDeleteRecord = record;
        this.primengTableHelper.showLoadingIndicator();

        this._invoiceService
            .getList(code, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, 0, 1)
            .pipe(finalize(() => this.primengTableHelper.hideLoadingIndicator()))
            .subscribe({
                next: (res) => {
                    if (res && res.items && res.items.length > 0 && res.items[0].id) {
                        this.selectedDeleteInvoiceId = res.items[0].id;
                        this.showDeleteModal = true;
                        this._cdr.markForCheck();
                    } else {
                        this.notify.warn(this.l('Không tìm thấy hoá đơn để xóa'));
                    }
                },
                error: (err) => {
                    console.error('[EMR Invoice] GetList error:', err);
                    this.notify.error(this.l('Không thể tải thông tin hoá đơn để xóa'));
                },
            });
    }

    /**
     * Đóng modal xác nhận xoá hoá đơn
     */
    closeDeleteModal(): void {
        this.showDeleteModal = false;
        this.selectedDeleteRecord = null;
        this.selectedDeleteInvoiceId = null;
        this._cdr.markForCheck();
    }

    /**
     * Xác nhận xoá hoá đơn điện tử BKAV qua API DELETE /api/app/invoice/{id}
     */
    confirmDeleteInvoice(): void {
        if (!this.selectedDeleteInvoiceId) {
            this.notify.warn(this.l('Không tìm thấy mã hoá đơn để xóa.'));
            return;
        }

        this.isDeleteProcessing = true;

        this._invoiceService
            .delete(this.selectedDeleteInvoiceId)
            .pipe(
                finalize(() => {
                    this.isDeleteProcessing = false;
                    this.closeDeleteModal();
                    this._cdr.markForCheck();
                })
            )
            .subscribe({
                next: () => {
                    this.notify.success(this.l('Xóa hóa đơn thành công'));
                    this.refreshList();
                },
                error: (err) => {
                    console.error('[EMR Invoice] Lỗi xóa HĐĐT:', err);
                    const errorMsg =
                        err?.error?.error?.message ||
                        err?.error?.message ||
                        err?.message ||
                        this.l('Lỗi xóa Bkav: Không thể xóa hóa đơn. Vui lòng thử lại sau.');
                    this.notify.error(errorMsg);
                },
            });
    }

    printRecord(record: any, event?: Event): void {
        event?.stopPropagation();
        this.viewDetail(record);
        setTimeout(() => window.print(), 500);
    }

    exportRecordPdf(record: any, event?: Event): void {
        event?.stopPropagation();
        const code = record.recorD_ID || record.code;
        this.notify.info(`Đang chuẩn bị file PDF hồ sơ bệnh án #${code}...`);
    }

    // ===========================================================
    // Bulk actions
    // ===========================================================
    bulkSign(): void {
        if (!this.selectedRecords.length) {
            this.notify.warn(this.l('Vui lòng chọn ít nhất một hồ sơ để ký số.'));
            return;
        }
        const codes = this.selectedRecords.map((r) => r.recorD_ID || r.code);
        this.notify.info(`Ký số hàng loạt ${codes.length} hồ sơ (Chức năng ký số chứng thư số)`);
    }

    /**
     * Tạo hoá đơn hàng loạt cho các hồ sơ chưa có HĐĐT (Mở Modal cấu hình trước khi gửi)
     */
    bulkCreateInvoice(): void {
        // Chặn nếu đang có tiến trình xử lý
        if (this.batchInvoiceProcessing) {
            this.notify.warn(this.l('Đang có tiến trình tạo hoá đơn đang chạy. Vui lòng chờ hoàn tất.'));
            return;
        }

        if (!this.selectedRecords || !this.selectedRecords.length) {
            this.notify.warn(this.l('Vui lòng chọn ít nhất một hồ sơ để tạo hoá đơn.'));
            return;
        }

        // Lọc danh sách hồ sơ chưa có hoá đơn BKAV
        const uncreatedRecords = this.selectedRecords.filter(
            (r) => !r.bkaV_INVOICE_STATUS || r.bkaV_INVOICE_STATUS === 0 || r.bkaV_INVOICE_STATUS === '0'
        );

        if (!uncreatedRecords.length) {
            this.notify.info(this.l('Tất cả các hồ sơ đã chọn đều đã có hoá đơn điện tử.'));
            return;
        }

        // Khởi tạo các giá trị mặc định cho modal cấu hình
        const isSingle = uncreatedRecords.length === 1;
        const singleRecord = isSingle ? uncreatedRecords[0] : null;

        this.batchInvoiceOptions = {
            invoiceDate: new Date().toISOString().substring(0, 10),
            invoiceType: 'consumer',
            payMethodID: 1,
            receiveTypeID: 1,
            isSendEmail: true,
            receiverEmail: isSingle ? (singleRecord?.email || '') : '',
            isSendSms: false,
            receiverMobile: isSingle ? (singleRecord?.customeR_PHONE || singleRecord?.phone || singleRecord?.phoneNumber || '') : '',
            note: isSingle
                ? `Hoá đơn dịch vụ nha khoa theo hồ sơ #${singleRecord?.recorD_ID || singleRecord?.code}`
                : `Tạo hoá đơn hàng loạt cho ${uncreatedRecords.length} hồ sơ`,
            companyUnitName: '',
            companyTaxCode: '',
            companyAddress: '',
            buyerName: isSingle ? (singleRecord?.customeR_NAME || singleRecord?.patientName || '') : '',
            buyerTaxCode: '',
            buyerAddress: isSingle ? (singleRecord?.address || '') : '',
        };

        // Mở Modal cấu hình thay vì dùng hàm confirm()
        this.showBatchInvoiceModal = true;
        this._cdr.markForCheck();
    }

    /**
     * Đóng modal cấu hình tạo hoá đơn hàng loạt
     */
    closeBatchInvoiceModal(): void {
        this.showBatchInvoiceModal = false;
        this._cdr.markForCheck();
    }

    /**
     * Xác nhận và gửi yêu cầu tạo hoá đơn hàng loạt qua Background Job
     */
    confirmBatchCreateInvoice(): void {
        const uncreatedRecords = this.selectedRecords.filter(
            (r) => !r.bkaV_INVOICE_STATUS || r.bkaV_INVOICE_STATUS === 0 || r.bkaV_INVOICE_STATUS === '0'
        );

        if (!uncreatedRecords.length) {
            this.notify.warn(this.l('Không tìm thấy hồ sơ nào chưa có hoá đơn để xử lý.'));
            this.showBatchInvoiceModal = false;
            return;
        }

        if (this.batchInvoiceOptions.invoiceType === 'company') {
            if (!this.batchInvoiceOptions.companyTaxCode?.trim()) {
                this.notify.warn(this.l('Vui lòng nhập Mã số thuế công ty.'));
                return;
            }
        }

        const isCompany = this.batchInvoiceOptions.invoiceType === 'company';
        const isConsumer = this.batchInvoiceOptions.invoiceType === 'consumer';

        const recordIds = uncreatedRecords.map((r) => r.recorD_ID || r.code || r.id).filter((id): id is string => !!id);
        const options = BatchInvoiceOptions.fromJS({
            invoiceDate: this.batchInvoiceOptions.invoiceDate,
            invoiceType: this.batchInvoiceOptions.invoiceType,
            payMethodID: this.batchInvoiceOptions.payMethodID || 1,
            receiveTypeID: this.batchInvoiceOptions.receiveTypeID || 1,
            isSendEmail: !!this.batchInvoiceOptions.isSendEmail,
            receiverEmail: this.batchInvoiceOptions.receiverEmail?.trim() || null,
            isSendSms: !!this.batchInvoiceOptions.isSendSms,
            receiverMobile: this.batchInvoiceOptions.receiverMobile?.trim() || null,
            note: this.batchInvoiceOptions.note?.trim() || `Tạo hoá đơn hàng loạt cho ${recordIds.length} hồ sơ`,
            companyUnitName: isCompany ? (this.batchInvoiceOptions.companyUnitName?.trim() || null) : null,
            companyTaxCode: isCompany ? (this.batchInvoiceOptions.companyTaxCode?.trim() || null) : null,
            companyAddress: isCompany ? (this.batchInvoiceOptions.companyAddress?.trim() || null) : null,
            buyerName: isConsumer ? null : (this.batchInvoiceOptions.buyerName?.trim() || null),
            buyerTaxCode: isConsumer ? null : (this.batchInvoiceOptions.buyerTaxCode?.trim() || null),
            buyerAddress: isConsumer ? null : (this.batchInvoiceOptions.buyerAddress?.trim() || null),
        });
        const req = new BatchCreateInvoiceRequest({
            recordIds: recordIds,
            options: options,
        });

        this.showBatchInvoiceModal = false;
        this.batchInvoiceProcessing = true;
        this.isBatchFinished = false;

        this.batchProgress = {
            processed: 0,
            total: recordIds.length,
            percent: 0,
            succeeded: 0,
            failed: 0,
            message: this.l('Đang gửi yêu cầu khởi tạo tiến trình xử lý ngầm...'),
        };
        this._cdr.markForCheck();

        this._invoiceService
            .batchCreateInvoice(req)
            .subscribe({
                next: (res) => {
                    this.notify.info(
                        this.l(`Đã đưa ${res?.totalRecords || recordIds.length} hồ sơ vào hàng đợi xử lý ngầm. Tiến trình sẽ được cập nhật tự động.`)
                    );
                    // KHÔNG xóa selectedRecords ở đây, chờ khi Completed mới xóa (để phòng hờ lỗi)

                    if (res && res.batchId) {
                        this.startBatchSafetyNet(res.batchId);
                    } else {
                        // Nếu BE không trả về batchId (lỗi ngầm), tự tắt loading
                        this.batchInvoiceProcessing = false;
                        this.batchProgress = null;
                    }
                    this._cdr.markForCheck();
                },
                error: (err) => {
                    this.batchInvoiceProcessing = false;
                    this.batchProgress = null;
                    this._cdr.markForCheck();
                    console.error('[EMR Batch Create Invoice] Lỗi gửi yêu cầu batch:', err);

                    // Dùng icon lỗi
                    this.notify.error(`<i class="fa-solid fa-circle-xmark me-1"></i> ${this.l('Không thể khởi tạo tiến trình tạo hoá đơn hàng loạt. Vui lòng thử lại sau.')}`);
                },
            });
    }

    private progressEventHandler = (data: any) => {
        this._ngZone.run(() => {
            const message = typeof data === 'string' ? data : (data?.message || data?.properties?.Message || data);
            this.handleBatchProgress(message);
        });
    };

    private completedEventHandler = (data: any) => {
        this._ngZone.run(() => {
            const message = typeof data === 'string' ? data : (data?.message || data?.properties?.Message);
            const status = data?.status;
            this.handleBatchCompleted(message, data?.severity, status);
        });
    };

    private abpNotificationHandler = (userNotification: any) => {
        this._ngZone.run(() => {
            const notification = userNotification?.notification;
            if (!notification) return;

            const notificationName = notification.notificationName;
            const message = notification.data?.message || notification.data?.properties?.Message;

            if (notificationName === 'App.Batch.Progress') {
                this.handleBatchProgress(message);
            } else if (notificationName === 'App.Batch.Completed') {
                const status = notification.data?.status;
                this.handleBatchCompleted(message, notification.severity, status);
            }
        });
    };

    /**
     * Đăng ký lắng nghe sự kiện SignalR từ Backend
     */
    private registerSignalREvents(): void {
        // 1. Lắng nghe thông báo real-time chuẩn của ABP qua AbpCommonHub / notification system
        abp.event.on('abp.notifications.received', this.abpNotificationHandler);

        // 2. Lắng nghe trực tiếp event "App.Batch.Progress"
        abp.event.on('App.Batch.Progress', this.progressEventHandler);

        // 3. Lắng nghe trực tiếp event "App.Batch.Completed"
        abp.event.on('App.Batch.Completed', this.completedEventHandler);

        // 4. Lắng nghe trên SignalR hub nếu hub connection đã sẵn sàng
        const commonHub = (abp as any)?.signalr?.hubs?.common;
        if (commonHub?.on) {
            commonHub.on('App.Batch.Progress', this.progressEventHandler);
            commonHub.on('App.Batch.Completed', this.completedEventHandler);
        }

        // Quản lý unsubscription tập trung qua signalRSub
        this.signalRSub.add(() => {
            abp.event.off('abp.notifications.received', this.abpNotificationHandler);
            abp.event.off('App.Batch.Progress', this.progressEventHandler);
            abp.event.off('App.Batch.Completed', this.completedEventHandler);
            if (commonHub?.off) {
                commonHub.off('App.Batch.Progress', this.progressEventHandler);
                commonHub.off('App.Batch.Completed', this.completedEventHandler);
            }
        });
    }

    /**
     * Cập nhật tiến trình từ chuỗi message nhận qua SignalR
     */
    private handleBatchProgress(data: any): void {
        if (!data) return;
        const parsed = this.parseProgressMessage(data);
        if (parsed) {
            this.batchInvoiceProcessing = true;
            this.batchProgress = parsed;
            this._cdr.markForCheck();
        }
    }

    /**
     * Parse chuỗi format từ Backend: "20/50 (40%) - Thành công: 18, Lỗi: 2"
     */
    parseProgressMessage(data: any): BatchInvoiceProgress | null {
        if (!data) return null;

        if (typeof data === 'object' && typeof data.processed === 'number' && typeof data.total === 'number') {
            return {
                processed: data.processed,
                total: data.total,
                percent: typeof data.percent === 'number' ? data.percent : (data.total > 0 ? Math.round((data.processed / data.total) * 100) : 0),
                succeeded: typeof data.succeeded === 'number' ? data.succeeded : data.processed,
                failed: typeof data.failed === 'number' ? data.failed : 0,
                message: data.message || `${data.processed}/${data.total}`,
            };
        }

        const message = typeof data === 'string' ? data : (data?.message || data?.properties?.Message || String(data));

        // Pattern regex: "20/50 (40%) - Thành công: 18, Lỗi: 2"
        const regexWithKeywords = /(\d+)\s*\/\s*(\d+)(?:\s*\(([\d.]+)%\))?.*?Thành công:\s*(\d+).*?Lỗi:\s*(\d+)/i;
        const matchKeywords = message.match(regexWithKeywords);
        if (matchKeywords) {
            const processed = parseInt(matchKeywords[1], 10);
            const total = parseInt(matchKeywords[2], 10);
            const percent = matchKeywords[3] ? Math.round(parseFloat(matchKeywords[3])) : (total > 0 ? Math.round((processed / total) * 100) : 0);
            const succeeded = parseInt(matchKeywords[4], 10);
            const failed = parseInt(matchKeywords[5], 10);
            return { processed, total, percent, succeeded, failed, message };
        }

        // Fallback 1: Chung có dạng (\d+)/(\d+) (X%) ... (\d+) ... (\d+)
        const matchGeneral = message.match(/(\d+)\s*\/\s*(\d+)(?:\s*\(([\d.]+)%\))?.*?(\d+).*?(\d+)/);
        if (matchGeneral) {
            const processed = parseInt(matchGeneral[1], 10);
            const total = parseInt(matchGeneral[2], 10);
            const percent = matchGeneral[3] ? Math.round(parseFloat(matchGeneral[3])) : (total > 0 ? Math.round((processed / total) * 100) : 0);
            const succeeded = parseInt(matchGeneral[4], 10);
            const failed = parseInt(matchGeneral[5], 10);
            return { processed, total, percent, succeeded, failed, message };
        }

        // Fallback 2: Dạng đơn giản X/Y
        const matchSimple = message.match(/(\d+)\s*\/\s*(\d+)/);
        if (matchSimple) {
            const processed = parseInt(matchSimple[1], 10);
            const total = parseInt(matchSimple[2], 10);
            const percent = total > 0 ? Math.round((processed / total) * 100) : 0;
            return {
                processed,
                total,
                percent,
                succeeded: processed,
                failed: 0,
                message,
            };
        }

        return null;
    }

    /**
     * Xử lý khi hoàn tất batch từ Backend
     */
    private handleBatchCompleted(message?: string, severity?: number, status?: string | number): void {
        // 1. Chống gọi trùng lặp
        if (!this.batchInvoiceProcessing && !this.batchProgress) return;

        this.batchInvoiceProcessing = false;
        this.isBatchFinished = true;
        this.stopBatchSafetyNet();

        // 2. Xác định trạng thái dựa vào Status (Ưu tiên số 1) hoặc Severity (Ưu tiên số 2)
        let isFailed = false;

        if (status !== undefined && status !== null) {
            // Nếu có Status, kiểm tra xem có phải Failed không
            const s = status.toString().toLowerCase();
            isFailed = s === 'failed' || s === 'partialfailed' || s === '3' || s === '4';
        } else {
            // Nếu không có Status (do SignalR cũ), fallback dựa vào Severity hoặc số lượng Failed
            isFailed = (severity === 2 || (this.batchProgress && this.batchProgress.failed > 0) || false);
        }

        if (this.batchProgress) {
            this.batchProgress.percent = 100;
            if (message) {
                this.batchProgress.message = message;
            }

            if (isFailed && this.batchProgress.failed === 0) {
                this.batchProgress.failed = this.batchProgress.total;
                this.batchProgress.succeeded = 0;
            }
        }
        const hasIcon = message?.includes('<i class="fa-solid');

        // Severity: 2 = Warn, 1 = Success. Nếu isFailedMessage = true thì cũng coi như Warn/Error
        if (isFailed) {
            const warnMsg = message || this.l('Quá trình tạo hoá đơn hàng loạt hoàn tất với một số lỗi.');
            this.notify.error(hasIcon ? warnMsg : `<i class="fa-solid fa-circle-xmark me-1"></i> ${warnMsg}`);
        } else {
            const successMsg = message || this.l('Đã hoàn tất tạo hoá đơn hàng loạt thành công.');
            this.notify.success(hasIcon ? successMsg : `<i class="fa-solid fa-circle-check me-1"></i> ${successMsg}`);
        }

        // Tự động ẩn thanh tiến trình sau 5 giây (theo yêu cầu)
        if (this.batchResetTimer) {
            clearTimeout(this.batchResetTimer);
        }
        this.batchResetTimer = setTimeout(() => {
            this._ngZone.run(() => {
                this.batchProgress = null;
                this.batchResetTimer = null;
                this._cdr.markForCheck();
            });
        }, 5000);

        this.selectedRecords = [];
        this.refreshList();
        this._cdr.markForCheck();
    }

    override ngOnDestroy(): void {
        if (this.batchResetTimer) {
            clearTimeout(this.batchResetTimer);
            this.batchResetTimer = null;
        }

        if (this.signalRSub) {
            this.signalRSub.unsubscribe();
        }

        super.ngOnDestroy();
    }

    /**
     * Đồng bộ hoá đơn đang chờ từ hệ thống BKAV & CQT
     */
    bulkSyncPendingInvoices(): void {
        this.primengTableHelper.showLoadingIndicator();
        this._invoiceService
            .syncPendingInvoices(undefined)
            .pipe(finalize(() => this.primengTableHelper.hideLoadingIndicator()))
            .subscribe({
                next: (count) => {
                    this.notify.success(this.l('Đã đồng bộ trạng thái hoá đơn từ BKAV & CQT thành công!'));
                    this.refreshList();
                },
                error: (err) => {
                    console.error('[EMR Invoice] Lỗi syncPendingInvoices:', err);
                },
            });
    }

    exportExcel(): void {
        this.notify.info(this.l('Đang xuất danh sách hồ sơ bệnh án ra Excel...'));
    }

    bulkPrint(): void {
        if (!this.selectedRecords.length) {
            this.notify.warn(this.l('Vui lòng chọn ít nhất một hồ sơ để in.'));
            return;
        }
        window.print();
    }

    // ===========================================================
    // Utility
    // ===========================================================
    private formatDate(d: Date): string {
        const yyyy = d.getFullYear();
        const mm = ('0' + (d.getMonth() + 1)).slice(-2);
        const dd = ('0' + d.getDate()).slice(-2);
        return `${yyyy}-${mm}-${dd}`;
    }

    private downloadBase64File(content: string, fileName: string, mimeType: string): void {
        if (!content) return;
        try {
            const byteCharacters = atob(content);
            const byteNumbers = new Array(byteCharacters.length);
            for (let i = 0; i < byteCharacters.length; i++) {
                byteNumbers[i] = byteCharacters.charCodeAt(i);
            }
            const byteArray = new Uint8Array(byteNumbers);
            const blob = new Blob([byteArray], { type: mimeType });
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = fileName;
            link.click();
            window.URL.revokeObjectURL(url);
        } catch (e) {
            const link = document.createElement('a');
            link.href = `data:${mimeType};base64,${content}`;
            link.download = fileName;
            link.click();
        }
    }
    //Modal trả về 
    canReturnToExam(record: any): boolean {
        const signSt = record?.sigN_STATUS ?? record?.signingStatus;
        const isSigned = signSt === 1 || String(signSt) === '1' || String(signSt) === 'S';
        const invSt = Number(record?.bkaV_INVOICE_STATUS ?? record?.invoiceStatus ?? 0);
        return !isSigned && (invSt === 0 || invSt === 4);
    }

    openReturnToExam(record: any): void {
        this.returnExamModal.show({
            recordId: record.recorD_ID || record.code,
            exmCode: record.exM_CODE || record.recorD_ID,
            patientName: record.cuS_NAME || record.patientName,
        });
    }

    onExamReturned(evt: { recordId: string; navigated: boolean }): void {
        if (!evt.navigated) {
            this.refreshList();
        }
    }

    private loadDropdowns(): void {
        this._commonLookupService.cM_ALLCODE_DROPDOWNLIST('SIGN', 'SIGNING_STATUS').subscribe((res) => {
            this.signingStatus = res;
        });
        this._commonLookupService.cM_ALLCODE_DROPDOWNLIST('INV', 'INVOICE_STATUS').subscribe((res) => {
            this.invoiceStatus = res;
        });
    }

    // ===========================================================
    // LƯỚI AN TOÀN BATCH INVOICE (POLLING & WATCHDOG)
    // ===========================================================
    private batchPollingTimer: any = null;
    private batchWatchdogTimer: any = null;
    private readonly BATCH_TIMEOUT_MS = 16 * 60 * 1000; // 16 phút
    private readonly BATCH_POLL_INTERVAL_MS = 10 * 1000; // 10 giây

    private startBatchSafetyNet(batchId: string): void {
        this.stopBatchSafetyNet();

        this.batchPollingTimer = setInterval(() => {
            if (!this.batchInvoiceProcessing) {
                this.stopBatchSafetyNet();
                return;
            }
            this._invoiceService.getBatchStatus(batchId).subscribe({
                next: (status) => {
                    if (status && this.isTerminalStatus(status.status)) {
                        this.handleBatchTerminal(status);
                    }
                },
                error: (err) => console.warn('[Batch Polling] Lỗi lấy trạng thái', err)
            });
        }, this.BATCH_POLL_INTERVAL_MS);

        this.batchWatchdogTimer = setTimeout(() => {
            if (this.batchInvoiceProcessing) {
                this.batchInvoiceProcessing = false;
                this.batchProgress = {
                    ...this.batchProgress,
                    percent: 100,
                    message: `<i class="fa-solid fa-clock text-warning me-1"></i> ${this.l('Quá thời gian chờ (16 phút). Vui lòng kiểm tra lại danh sách!')}`,
                    failed: (this.batchProgress?.failed ?? 0) + 1,
                };
                this.notify.error(`<i class="fa-solid fa-circle-xmark me-1"></i> ${this.l('Hết thời gian chờ phản hồi từ máy chủ. Vui lòng tải lại danh sách.')}`);
                this.stopBatchSafetyNet();
                this.refreshList();
                this._cdr.markForCheck();
            }
        }, this.BATCH_TIMEOUT_MS);
    }

    private stopBatchSafetyNet(): void {
        if (this.batchPollingTimer) { clearInterval(this.batchPollingTimer); this.batchPollingTimer = null; }
        if (this.batchWatchdogTimer) { clearTimeout(this.batchWatchdogTimer); this.batchWatchdogTimer = null; }
    }

    private isTerminalStatus(s: number | string): boolean {
        // 0=Queued, 1=Processing, 2=Completed, 3=Failed, 4=PartialFailed (tuỳ enum BE)
        return s === 2 || s === 3 || s === 4 || s === 'Completed' || s === 'Failed' || s === 'PartialFailed';
    }

    private handleBatchTerminal(statusData: any): void {
        if (!this.batchInvoiceProcessing) return;
        this.stopBatchSafetyNet();

        const isSuccess = statusData.status === 'Completed' || statusData.status === 2;

        // Xử lý chuỗi message hiển thị
        let msg = '';
        if (statusData.errorMessage) {
            msg = `<i class="fa-solid fa-circle-xmark text-danger me-1"></i> ${statusData.errorMessage}`;
        } else if (isSuccess) {
            msg = `<i class="fa-solid fa-circle-check text-success me-1"></i> ${this.l('Hoàn tất')}: ${statusData.successCount}/${statusData.totalCount}`;
        } else {
            msg = `<i class="fa-solid fa-triangle-exclamation text-warning me-1"></i> ${this.l('Hoàn tất với một số lỗi')}.`;
        }

        this.handleBatchCompleted(
            statusData.errorMessage || `Đã xử lý xong ${statusData.totalCount} hồ sơ.`,
            undefined,
            statusData.status
        );
    }
}