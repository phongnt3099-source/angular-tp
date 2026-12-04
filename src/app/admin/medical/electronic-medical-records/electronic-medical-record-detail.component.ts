import { Component, EventEmitter, Injector, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { appModuleAnimation } from '@shared/animations/routerTransition';
import { AppComponentBase } from '@shared/common/app-component-base';
import { finalize } from 'rxjs/operators';
import { DateTime } from 'luxon';
import {
    ElectronicMedicalRecord,
    SigningStatus,
} from './mock-data';
import {
    BkavCancelInvoiceInput,
    BkavCreateInvoiceInput,
    BkavInvoiceDto,
    BkavInvoiceHistoryDto,
    BkavInvoiceItemDto,
    CM_CUSTOMER_ENTITY,
    EMRServiceProxy,
    EncounterDetailDto,
    InvoiceServiceProxy,
    InvoiceStatus,
    MED_RECORD_DETAIL_ENTITY,
    MED_RECORD_DRAFT_ENTITY,
} from '@shared/service-proxies/service-proxies';

export interface InvoiceSendOptions {
    invoiceDate: string; // YYYY-MM-DD
    invoiceType: 'consumer' | 'personal' | 'individual' | 'company';
    buyerName: string;
    buyerTaxCode: string;
    buyerUnitName: string;
    buyerAddress: string;
    buyerBankAccount: string;
    payMethodID: number;
    isSendEmail: boolean;
    receiverEmail: string;
    isSendSms: boolean;
    receiverMobile: string;
    note: string;
    autoPublish?: boolean;
}

/**
 * Component chi tiết hồ sơ bệnh án điện tử, hiển thị dạng sidebar (PrimeNG Sidebar).
 * - Kết nối trực tiếp API EMR: mED_RECORD_DRAFT_GetById
 * - Tích hợp đầy đủ các chức năng nghiệp vụ của HĐĐT BKAV qua InvoiceServiceProxy:
 *   1. Khởi tạo hoá đơn điện tử (Create)
 *   2. Xem hoá đơn trực tuyến trên BKAV (GetViewerLink)
 *   3. Tải file PDF bản thể hiện (GetPdf)
 *   4. Tải file XML dữ liệu gốc thuế (GetXml)
 *   5. Đồng bộ trạng thái từ BKAV & Tổng cục Thuế CQT (SyncStatusWithCqt)
 *   6. Phát hành hoá đơn điện tử (Publish)
 *   7. Hủy hoá đơn điện tử kèm lý do (Cancel)
 *   8. Gửi lại Email hoá đơn (ResendEmail)
 *   9. Tra cứu lịch sử xử lý hoá đơn BKAV (GetHistory)
 */
@Component({
    selector: 'electronic-medical-record-detail',
    templateUrl: './electronic-medical-record-detail.component.html',
    styleUrls: ['./electronic-medical-record-detail.component.scss'],
    animations: [appModuleAnimation()],
})
export class ElectronicMedicalRecordDetailComponent extends AppComponentBase implements OnChanges {
    @Input() visible = false;
    @Input() recordId: string | null = null;
    @Input() record: ElectronicMedicalRecord | null = null;

    @Output() onClose = new EventEmitter<void>();
    @Output() onInvoiceChanged = new EventEmitter<void>();

    activeTabIndex = 0;
    isLoading = false;
    isInvoiceLoading = false;
    isInvoiceProcessing = false;
    isHistoryLoading = false;

    detailData: EncounterDetailDto | null = null;
    currentInvoice: BkavInvoiceDto | null = null;
    invoiceHistories: BkavInvoiceHistoryDto[] = [];

    // Modals state
    showCreateInvoiceModal = false;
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

    showCancelModal = false;
    cancelReason = '';
    showResendEmailModal = false;
    resendEmailAddress = '';
    showHistoryModal = false;

    // Delete Modal State
    showDeleteModal = false;
    isDeleteInvoiceProcessing = false;

    SigningStatus = SigningStatus;
    InvoiceStatus = InvoiceStatus;

    constructor(
        injector: Injector,
        private _emrService: EMRServiceProxy,
        private _invoiceService: InvoiceServiceProxy,
    ) {
        super(injector);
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

    ngOnChanges(changes: SimpleChanges): void {
        if (changes['visible'] && this.visible) {
            const id = this.recordId || this.record?.id || this.record?.code;
            if (id) {
                this.loadDetail(id);
            }
        }
    }

    /**
     * Mở sidebar và tự động nạp dữ liệu từ backend qua mED_RECORD_DRAFT_GetById
     */
    show(recordId: string, initialRecord?: any): void {
        this.recordId = recordId;
        if (initialRecord) {
            this.record = initialRecord;
        }
        this.visible = true;
        this.activeTabIndex = 0;
        this.loadDetail(recordId);
    }

    loadDetail(id: string): void {
        if (!id) return;
        this.isLoading = true;
        this.currentInvoice = null;

        this._emrService
            .mED_RECORD_DRAFT_GetById(id)
            .pipe(finalize(() => (this.isLoading = false)))
            .subscribe({
                next: (res) => {
                    this.detailData = res;
                    const hasInvoice = res.examination?.bkaV_INVOICE_STATUS && Number(res.examination.bkaV_INVOICE_STATUS) > 0;
                    if (hasInvoice) {
                        this.loadInvoiceInfo(id);
                    } else {
                        this.currentInvoice = null;
                        this.isInvoiceLoading = false;
                    }
                },
                error: (err) => {
                    console.error('[EMR Detail] Lỗi khi nạp chi tiết hồ sơ:', err);
                },
            });
    }

    /**
     * Nạp dữ liệu HĐĐT tương ứng từ backend qua InvoiceServiceProxy
     */
    loadInvoiceInfo(recordCode: string): void {
        if (!recordCode) return;
        this.isInvoiceLoading = true;

        this._invoiceService
            .getList(
                recordCode,
                undefined,
                undefined,
                undefined,
                undefined,
                undefined,
                undefined,
                undefined,
                undefined,
                0,
                1
            )
            .pipe(finalize(() => (this.isInvoiceLoading = false)))
            .subscribe({
                next: (res) => {
                    if (res && res.items && res.items.length > 0) {
                        this.currentInvoice = res.items[0];
                        if (this.examination) {
                            this.examination.bkaV_INVOICE_STATUS = this.currentInvoice.status;
                            if (this.currentInvoice.bkavInvoiceNo) {
                                this.examination.bkaV_INVOICE_NO = this.currentInvoice.bkavInvoiceNo.toString();
                            }
                            if (this.currentInvoice.bkavMTC) {
                                this.examination.bkaV_INVOICE_CODE = this.currentInvoice.bkavMTC;
                            }
                        }
                    } else {
                        this.currentInvoice = null;
                    }
                },
                error: (err) => {
                    console.error('[EMR Invoice] Lỗi khi nạp hoá đơn:', err);
                    this.currentInvoice = null;
                },
            });
    }

    close(): void {
        this.visible = false;
        this.onClose.emit();
    }

    // ===========================================================
    // BKAV e-Invoice Operations
    // ===========================================================

    /**
     * 1. Khởi tạo hoá đơn điện tử BKAV (Mở bảng tuỳ chọn trước khi gửi ký số)
     */
    createInvoice(): void {
        const code = this.examination?.recorD_ID || this.record?.code || this.recordId;
        if (!code) {
            this.notify.warn(this.l('Không tìm thấy mã hồ sơ bệnh án'));
            return;
        }

        if (
            this.currentInvoice &&
            this.currentInvoice.status !== InvoiceStatus.Draft &&
            this.currentInvoice.status !== InvoiceStatus.Failed
        ) {
            this.notify.info(this.l('Hồ sơ bệnh án này đã có hoá đơn điện tử trên hệ thống'));
            return;
        }

        this.openCreateInvoiceModal();
    }

    openCreateInvoiceModal(): void {
        const code = this.examination?.recorD_ID || this.record?.code || this.recordId;
        if (!code) {
            this.notify.warn(this.l('Không tìm thấy mã hồ sơ bệnh án'));
            return;
        }

        const buyerName = this.customer?.cuS_NAME || this.examination?.patienT_NAME || this.record?.patientName || 'Khách vãng lai';
        const hasTaxCode = !!(this.examination?.cuS_TAX_CODE || (this.customer as any)?.cuS_TAX_CODE);
        const buyerTax = this.examination?.cuS_TAX_CODE || (this.customer as any)?.cuS_TAX_CODE || this.customer?.cuS_CCCD || '';
        const address = this.customer?.cuS_ADDRESS_FULL || this.customer?.cuS_ADDRESS || this.record?.patientAddress || '';
        const email = this.customer?.cuS_EMAIL || '';
        const phone = this.customer?.cuS_PHONE || this.record?.patientPhone || '';

        this.invoiceOptions = {
            invoiceDate: new Date().toISOString().substring(0, 10),
            invoiceType: hasTaxCode ? 'company' : 'personal',
            buyerName: buyerName,
            buyerTaxCode: buyerTax,
            buyerUnitName: hasTaxCode ? buyerName : '',
            buyerAddress: address,
            buyerBankAccount: '',
            payMethodID: 1, // Tiền mặt
            isSendEmail: !!email,
            receiverEmail: email,
            isSendSms: false,
            receiverMobile: phone,
            note: `Khám chữa bệnh điều trị nha khoa - Hồ sơ #${code}`,
        };

        this.showCreateInvoiceModal = true;
    }

    closeCreateInvoiceModal(): void {
        this.showCreateInvoiceModal = false;
    }

    confirmCreateInvoice(): void {
        const code = this.examination?.recorD_ID || this.record?.code || this.recordId;
        if (!code) return;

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

        if (this.invoiceOptions.isSendEmail && !this.invoiceOptions.receiverEmail?.trim()) {
            this.notify.warn(this.l('Vui lòng nhập địa chỉ email nhận hoá đơn'));
            return;
        }

        if (this.invoiceOptions.isSendSms && !this.invoiceOptions.receiverMobile?.trim()) {
            this.notify.warn(this.l('Vui lòng nhập số điện thoại nhận tin nhắn SMS tra cứu'));
            return;
        }

        this.isInvoiceProcessing = true;
        const input = new BkavCreateInvoiceInput();

        // 1. Ngày lập hoá đơn
        if (this.invoiceOptions.invoiceDate) {
            const parsed = DateTime.fromISO(this.invoiceOptions.invoiceDate);
            input.invoiceDate = parsed.isValid ? parsed : DateTime.now();
        } else {
            input.invoiceDate = DateTime.now();
        }

        input.billCode = code;
        input.appointmentId = undefined;
        input.patientId = this.examination?.patienT_ID;
        const isConsumer = this.invoiceOptions.invoiceType === 'consumer';
        input.buyerName = isConsumer ? 'Bán cho người tiêu dùng' : (this.invoiceOptions.buyerName?.trim() || 'Khách hàng');
        input.buyerTaxCode = isConsumer ? '' : (this.invoiceOptions.buyerTaxCode?.trim() || '');
        input.buyerUnitName = (!isConsumer && this.invoiceOptions.invoiceType === 'company' && this.invoiceOptions.buyerUnitName?.trim())
            ? this.invoiceOptions.buyerUnitName.trim()
            : '';
        input.buyerAddress = isConsumer ? '' : (this.invoiceOptions.buyerAddress?.trim() || '');
        input.buyerBankAccount = this.invoiceOptions.buyerBankAccount?.trim() || '';
        input.payMethodID = Number(this.invoiceOptions.payMethodID) || 1;

        // 2. Kênh nhận hoá đơn (Email / SMS)
        if (this.invoiceOptions.isSendEmail && this.invoiceOptions.isSendSms) {
            input.receiveTypeID = 3; // Email + SMS
        } else if (this.invoiceOptions.isSendEmail) {
            input.receiveTypeID = 1; // Chỉ Email
        } else if (this.invoiceOptions.isSendSms) {
            input.receiveTypeID = 2; // Chỉ SMS
        } else {
            input.receiveTypeID = 4; // Không gửi thông báo
        }

        input.receiverEmail = this.invoiceOptions.isSendEmail ? this.invoiceOptions.receiverEmail?.trim() : '';
        input.receiverMobile = this.invoiceOptions.isSendSms ? this.invoiceOptions.receiverMobile?.trim() : '';
        input.receiverName = input.buyerName;
        input.receiverAddress = input.buyerAddress;
        input.currencyID = 'VND';
        input.exchangeRate = 1;
        input.note = this.invoiceOptions.note?.trim() || `Hoá đơn dịch vụ nha khoa theo hồ sơ #${code}`;

        // 3. Chi tiết dịch vụ khám chữa bệnh
        const details = this.recordDetails || [];
        const totalAmount = this.examination?.totaL_AMOUNT || this.record?.totalAmount || 0;
        if (details.length > 0) {
            input.items = details.map((d, index) => {
                const item = new BkavInvoiceItemDto();
                // item.id = d.recorD_ID || `DV${index + 1}`;
                item.itemName = d.srV_NAME || `Dịch vụ điều trị ${index + 1}`;
                item.unitName = d.srV_UNIT || 'Lần';
                item.qty = d.quantity || 1;
                item.price = d.uniT_PRICE || 0;
                item.amount = d.linE_TOTAL || d.finaL_PRICE || ((d.quantity || 1) * (d.uniT_PRICE || 0));
                item.taxRateID = 1; // Không chịu thuế VAT
                item.taxRate = d.vaT_RATE || 0;
                item.taxAmount = d.vaT_AMOUNT || 0;
                item.isDiscount = false;
                item.isIncrease = false;
                item.itemTypeID = 0;
                item.dentalServiceId = d.srV_CODE;
                item.dentalServiceName = d.srV_NAME ?? item.itemName;
                return item;
            });
        } else {
            const fallbackItem = new BkavInvoiceItemDto();
            fallbackItem.id = 'DV_FALLBACK';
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
            input.items = [fallbackItem];
        }

        this._invoiceService
            .create(input)
            .pipe(finalize(() => {
                this.isInvoiceProcessing = false;
            }))
            .subscribe({
                next: (res) => {
                    this.currentInvoice = res;
                    if (this.examination) {
                        this.examination.bkaV_INVOICE_STATUS = res.status;
                        this.examination.bkaV_INVOICE_NO = res.bkavInvoiceNo?.toString();
                        this.examination.bkaV_INVOICE_CODE = res.bkavMTC || res.bkavInvoiceGUID;
                    }

                    this.showCreateInvoiceModal = false;
                    this.notify.success(this.l('Khởi tạo hoá đơn trên BKAV thành công (Chưa phát hành)!'));
                    this.onInvoiceChanged.emit();
                },
                error: (err) => {
                    console.error('[EMR Invoice] Lỗi khởi tạo HĐĐT:', err);
                },
            });
    }

    /**
     * 2. Xem trực tuyến hoá đơn trên hệ thống BKAV
     */
    viewInvoiceOnline(): void {
        const invoiceId = this.currentInvoice?.id;
        if (!invoiceId) {
            this.notify.warn(this.l('Chưa có thông tin mã hoá đơn điện tử'));
            return;
        }

        this.isInvoiceProcessing = true;
        this._invoiceService
            .getViewerLink(invoiceId)
            .pipe(finalize(() => (this.isInvoiceProcessing = false)))
            .subscribe({
                next: (link) => {
                    if (link) {
                        window.open(link, '_blank');
                    } else {
                        this.notify.warn(this.l('BKAV không trả về đường dẫn xem hoá đơn trực tuyến'));
                    }
                },
                error: (err) => {
                    console.error('[EMR Invoice] Lỗi lấy link xem HĐĐT:', err);
                },
            });
    }

    /**
     * 3. Tải file PDF hoá đơn có chữ ký số
     */
    downloadPdf(): void {
        const invoiceId = this.currentInvoice?.id;
        if (!invoiceId) {
            this.notify.warn(this.l('Chưa có thông tin hoá đơn'));
            return;
        }

        this.isInvoiceProcessing = true;
        this._invoiceService
            .getPdf(invoiceId)
            .pipe(finalize(() => (this.isInvoiceProcessing = false)))
            .subscribe({
                next: (fileDto) => {
                    if (fileDto && fileDto.content) {
                        const fileName = fileDto.fileName || `Invoice_${this.currentInvoice?.bkavInvoiceNo || 'BKAV'}.pdf`;
                        this.downloadBase64File(fileDto.content, fileName, 'application/pdf');
                        this.notify.success(this.l('Tải file PDF hoá đơn thành công!'));
                    } else {
                        this.notify.warn(this.l('Không nhận được nội dung file PDF từ BKAV'));
                    }
                },
                error: (err) => {
                    console.error('[EMR Invoice] Lỗi tải file PDF:', err);
                },
            });
    }

    /**
     * 4. Tải file XML dữ liệu gốc gửi thuế
     */
    downloadXml(): void {
        const invoiceId = this.currentInvoice?.id;
        if (!invoiceId) {
            this.notify.warn(this.l('Chưa có thông tin hoá đơn'));
            return;
        }

        this.isInvoiceProcessing = true;
        this._invoiceService
            .getXml(invoiceId)
            .pipe(finalize(() => (this.isInvoiceProcessing = false)))
            .subscribe({
                next: (fileDto) => {
                    if (fileDto && fileDto.content) {
                        const fileName = fileDto.fileName || `Invoice_${this.currentInvoice?.bkavInvoiceNo || 'BKAV'}.xml`;
                        this.downloadBase64File(fileDto.content, fileName, 'application/xml');
                        this.notify.success(this.l('Tải file XML hoá đơn thành công!'));
                    } else {
                        this.notify.warn(this.l('Không nhận được nội dung file XML từ BKAV'));
                    }
                },
                error: (err) => {
                    console.error('[EMR Invoice] Lỗi tải file XML:', err);
                },
            });
    }

    /**
     * 5. Đồng bộ trạng thái & Mã CQT từ BKAV (CmdType 850)
     */
    syncStatusWithCqt(): void {
        const invoiceId = this.currentInvoice?.id;
        if (!invoiceId) {
            this.notify.warn(this.l('Chưa có thông tin hoá đơn để đồng bộ'));
            return;
        }

        this.isInvoiceProcessing = true;
        this._invoiceService
            .syncStatusWithCqt(invoiceId)
            .pipe(finalize(() => (this.isInvoiceProcessing = false)))
            .subscribe({
                next: (res) => {
                    this.currentInvoice = res;
                    if (this.examination) {
                        this.examination.bkaV_INVOICE_STATUS = res.status;
                        if (res.bkavInvoiceNo) this.examination.bkaV_INVOICE_NO = res.bkavInvoiceNo.toString();
                        if (res.bkavMTC) this.examination.bkaV_INVOICE_CODE = res.bkavMTC;
                    }
                    const cqtCode = res.taxAuthorityCode ? ` (Mã CQT: ${res.taxAuthorityCode})` : '';
                    this.notify.success(this.l(`Đồng bộ trạng thái từ BKAV & CQT thành công!${cqtCode}`));
                    this.onInvoiceChanged.emit();
                },
                error: (err) => {
                    console.error('[EMR Invoice] Lỗi đồng bộ trạng thái CQT:', err);
                },
            });
    }

    /**
     * 6. Phát hành hoá đơn điện tử (Publish)
     */
    publishInvoice(): void {
        const invoiceId = this.currentInvoice?.id;
        if (!invoiceId) {
            this.notify.warn(this.l('Chưa có thông tin hoá đơn'));
            return;
        }

        this.message.confirm(
            this.l('Bạn có chắc chắn muốn phát hành hoá đơn điện tử này lên hệ thống BKAV không?'),
            this.l('Phát hành hoá đơn điện tử'),
            (isConfirmed) => {
                if (!isConfirmed) return;

                this.isInvoiceProcessing = true;
                this._invoiceService
                    .publish(invoiceId)
                    .pipe(finalize(() => (this.isInvoiceProcessing = false)))
                    .subscribe({
                        next: (res) => {
                            this.notify.success(this.l('Phát hành hoá đơn điện tử BKAV thành công!'));
                            this.currentInvoice = res;
                            if (this.examination) {
                                this.examination.bkaV_INVOICE_STATUS = res.status;
                            }
                            this.onInvoiceChanged.emit();
                        },
                        error: (err) => {
                            console.error('[EMR Invoice] Lỗi phát hành HĐĐT:', err);
                        },
                    });
            }
        );
    }

    /**
     * 7. Hủy hoá đơn điện tử kèm lý do (Cancel)
     */
    openCancelModal(): void {
        if (!this.currentInvoice?.id) {
            this.notify.warn(this.l('Chưa có thông tin hoá đơn để hủy'));
            return;
        }
        this.cancelReason = '';
        this.showCancelModal = true;
    }

    closeCancelModal(): void {
        this.showCancelModal = false;
        this.cancelReason = '';
    }

    confirmCancelInvoice(): void {
        const reason = this.cancelReason?.trim();
        if (!reason) {
            this.notify.warn('Vui lòng nhập lý do hủy hóa đơn');
            return;
        }

        if (reason.length < 10 || reason.length > 500) {
            this.notify.warn('Lý do hủy phải từ 10 đến 500 ký tự');
            return;
        }


        const invoiceId = this.currentInvoice?.id;
        if (!invoiceId) return;

        this.isInvoiceProcessing = true;
        const input = new BkavCancelInvoiceInput();
        input.reason = this.cancelReason.trim();

        this._invoiceService
            .cancel(invoiceId, input)
            .pipe(
                finalize(() => {
                    this.isInvoiceProcessing = false;
                    this.showCancelModal = false;
                })
            )
            .subscribe({
                next: (res) => {
                    this.notify.success(this.l('Hủy hoá đơn điện tử BKAV thành công!'));
                    this.currentInvoice = res;
                    if (this.examination) {
                        this.examination.bkaV_INVOICE_STATUS = res.status;
                    }
                    this.onInvoiceChanged.emit();
                },
                error: (err) => {
                    console.error('[EMR Invoice] Lỗi hủy HĐĐT:', err);
                },
            });
    }

    /**
     * Kiểm tra hoá đơn có thể xoá được hay không (Chỉ ở trạng thái Draft hoặc Created)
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
     * Mở modal xác nhận xoá hoá đơn
     */
    openDeleteModal(): void {
        const invoiceId = this.currentInvoice?.id;
        if (!invoiceId) {
            this.notify.warn(this.l('Chưa có thông tin hoá đơn để xóa'));
            return;
        }
        this.showDeleteModal = true;
    }

    /**
     * Đóng modal xác nhận xoá hoá đơn
     */
    closeDeleteModal(): void {
        this.showDeleteModal = false;
    }

    /**
     * Xác nhận xoá hoá đơn điện tử BKAV qua API DELETE /api/app/invoice/{id}
     */
    confirmDeleteInvoice(): void {
        const invoiceId = this.currentInvoice?.id;
        if (!invoiceId) {
            this.notify.warn(this.l('Không tìm thấy mã hoá đơn để xóa.'));
            return;
        }

        this.isDeleteInvoiceProcessing = true;

        this._invoiceService
            .delete(invoiceId)
            .pipe(
                finalize(() => {
                    this.isDeleteInvoiceProcessing = false;
                    this.showDeleteModal = false;
                })
            )
            .subscribe({
                next: () => {
                    this.notify.success(this.l('Xóa hóa đơn thành công'));
                    this.currentInvoice = null;
                    if (this.examination) {
                        this.examination.bkaV_INVOICE_STATUS = 0;
                        this.examination.bkaV_INVOICE_NO = undefined;
                        this.examination.bkaV_INVOICE_CODE = undefined;
                    }
                    this.onInvoiceChanged.emit();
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

    /**
     * 8. Gửi lại Email thông báo hoá đơn (ResendEmail)
     */
    openResendEmailModal(): void {
        if (!this.currentInvoice?.id) {
            this.notify.warn(this.l('Chưa có thông tin hoá đơn'));
            return;
        }
        this.resendEmailAddress = this.customer?.cuS_EMAIL || this.currentInvoice.receiverEmail || '';
        this.showResendEmailModal = true;
    }

    closeResendEmailModal(): void {
        this.showResendEmailModal = false;
        this.resendEmailAddress = '';
    }

    confirmResendEmail(): void {
        if (!this.resendEmailAddress || !this.resendEmailAddress.trim()) {
            this.notify.warn(this.l('Vui lòng nhập địa chỉ email người nhận'));
            return;
        }

        const invoiceId = this.currentInvoice?.id;
        if (!invoiceId) return;

        this.isInvoiceProcessing = true;
        this._invoiceService
            .resendEmail(invoiceId, this.resendEmailAddress.trim())
            .pipe(
                finalize(() => {
                    this.isInvoiceProcessing = false;
                    this.showResendEmailModal = false;
                })
            )
            .subscribe({
                next: () => {
                    this.notify.success(this.l(`Đã gửi lại email hoá đơn thành công đến ${this.resendEmailAddress}!`));
                },
                error: (err) => {
                    console.error('[EMR Invoice] Lỗi gửi lại email:', err);
                },
            });
    }

    /**
     * 9. Xem lịch sử xử lý hoá đơn BKAV (GetHistory)
     */
    viewHistory(): void {
        const invoiceId = this.currentInvoice?.id;
        if (!invoiceId) {
            this.notify.warn(this.l('Chưa có thông tin hoá đơn'));
            return;
        }

        this.isHistoryLoading = true;
        this.showHistoryModal = true;

        this._invoiceService
            .getHistory(invoiceId)
            .pipe(finalize(() => (this.isHistoryLoading = false)))
            .subscribe({
                next: (histories) => {
                    this.invoiceHistories = histories || [];
                },
                error: (err) => {
                    console.error('[EMR Invoice] Lỗi tải lịch sử HĐĐT:', err);
                },
            });
    }

    closeHistoryModal(): void {
        this.showHistoryModal = false;
        this.invoiceHistories = [];
    }

    // ===========================================================
    // Ký số & Các chức năng hồ sơ
    // ===========================================================
    signRecord(): void {
        const code = this.examination?.recorD_ID || this.record?.code || this.recordId;
        if (!code) return;

        // Nếu đã có hoá đơn ở trạng thái Created (2) -> Hỏi để phát hành & ký số
        if (this.currentInvoice?.status === InvoiceStatus.Created || this.examination?.bkaV_INVOICE_STATUS === 2) {
            this.publishInvoice();
            return;
        }

        // Nếu đã phát hành / hoàn tất ký số
        if (this.currentInvoice?.status === InvoiceStatus.Published || this.examination?.bkaV_INVOICE_STATUS === 3) {
            this.notify.info(this.l('Hồ sơ & Hoá đơn điện tử đã được ký số và phát hành thành công trên hệ thống BKAV.'));
            return;
        }

        // Nếu chưa tạo hoá đơn -> Mở bảng tuỳ chọn để cấu hình và ký số gửi BKAV
        this.openCreateInvoiceModal();
    }

    printRecord(): void {
        const code = this.examination?.recorD_ID || this.record?.code || this.recordId;
        if (!code) return;
        window.print();
    }

    exportRecordPdf(): void {
        const code = this.examination?.recorD_ID || this.record?.code || this.recordId;
        if (!code) return;
        this.notify.info(`Đang chuẩn bị file PDF hồ sơ bệnh án #${code}...`);
    }

    // ===========================================================
    // File utility helpers
    // ===========================================================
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

    // ===========================================================
    // UI Helpers & Status Badges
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

    getPaymentStatusClass(status: any): string {
        const s = Number(status);
        if (s === 1) {
            return 'badge-soft-status emr-status-green';
        }
        return 'badge-soft-status emr-status-yellow';
    }

    getPaymentStatusLabel(status: any): string {
        const s = Number(status);
        if (s === 1) {
            return this.l('Đã thanh toán');
        }
        return this.l('Chưa thanh toán');
    }

    hasMedicalAlerts(customer?: CM_CUSTOMER_ENTITY): boolean {
        if (!customer) return false;
        return !!(
            customer.isHuyetAp ||
            customer.isBenhTim ||
            customer.isTieuDuongType1 ||
            customer.isTieuDuongType2 ||
            customer.isDiUng ||
            customer.isMauKhongDong ||
            customer.isSocPhanVe ||
            customer.isDongKinh ||
            customer.isStentVanh ||
            customer.isDotQuy ||
            customer.isLoangXuong ||
            customer.cuS_MEDICAL_HISTORY
        );
    }

    getMedicalAlerts(customer?: CM_CUSTOMER_ENTITY): string[] {
        if (!customer) return [];
        const alerts: string[] = [];
        if (customer.isHuyetAp) alerts.push('Huyết áp cao');
        if (customer.isBenhTim) alerts.push('Bệnh tim mạch');
        if (customer.isTieuDuongType1) alerts.push('Tiểu đường Type 1');
        if (customer.isTieuDuongType2) alerts.push('Tiểu đường Type 2');
        if (customer.isDiUng) alerts.push('Dị ứng');
        if (customer.isMauKhongDong) alerts.push('Máu khó đông');
        if (customer.isSocPhanVe) alerts.push('Tiền sử sốc phản vệ');
        if (customer.isDongKinh) alerts.push('Động kinh');
        if (customer.isStentVanh) alerts.push('Đặt Stent mạch vành');
        if (customer.isDotQuy) alerts.push('Tiền sử đột quỵ');
        if (customer.isLoangXuong) alerts.push('Loãng xương');
        if (customer.cuS_MEDICAL_HISTORY && !alerts.includes(customer.cuS_MEDICAL_HISTORY)) {
            alerts.push(customer.cuS_MEDICAL_HISTORY);
        }
        return alerts;
    }

    formatDateTime(dt: any): string {
        if (!dt) return '—';
        if (dt instanceof DateTime || (dt && typeof dt.toFormat === 'function')) {
            return dt.toFormat('dd/MM/yyyy HH:mm');
        }
        if (typeof dt === 'string') {
            const parsed = DateTime.fromISO(dt);
            if (parsed.isValid) {
                return parsed.toFormat('dd/MM/yyyy HH:mm');
            }
            const d = new Date(dt);
            if (!isNaN(d.getTime())) {
                const day = ('0' + d.getDate()).slice(-2);
                const month = ('0' + (d.getMonth() + 1)).slice(-2);
                const year = d.getFullYear();
                const hours = ('0' + d.getHours()).slice(-2);
                const minutes = ('0' + d.getMinutes()).slice(-2);
                return `${day}/${month}/${year} ${hours}:${minutes}`;
            }
        }
        if (dt instanceof Date && !isNaN(dt.getTime())) {
            const day = ('0' + dt.getDate()).slice(-2);
            const month = ('0' + (dt.getMonth() + 1)).slice(-2);
            const year = dt.getFullYear();
            const hours = ('0' + dt.getHours()).slice(-2);
            const minutes = ('0' + dt.getMinutes()).slice(-2);
            return `${day}/${month}/${year} ${hours}:${minutes}`;
        }
        return String(dt);
    }
}