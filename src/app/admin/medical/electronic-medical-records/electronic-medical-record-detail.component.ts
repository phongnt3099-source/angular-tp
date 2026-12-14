import { Component, EventEmitter, Injector, Input, OnChanges, Output, SimpleChanges, ViewChild } from '@angular/core';
import { appModuleAnimation } from '@shared/animations/routerTransition';
import { AppComponentBase } from '@shared/common/app-component-base';
import { finalize } from 'rxjs/operators';
import { DateTime } from 'luxon';
import {
    A4SheetPreferences,
    ClinicalRecordForm,
    ClinicEmrTemplate,
    ElectronicMedicalRecord,
    InvoiceSendOptions,
    SigningStatus,
    ToothConditionCode,
} from './electronic-medical-record.types';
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
import { MedicalAttachmentComponent } from '../medical-attachment/medical-attachment.component';

export { InvoiceSendOptions };

@Component({
    selector: 'electronic-medical-record-detail',
    templateUrl: './electronic-medical-record-detail.component.html',
    styleUrls: ['./electronic-medical-record-detail.component.scss'],
    animations: [appModuleAnimation()],
})
export class ElectronicMedicalRecordDetailComponent extends AppComponentBase implements OnChanges {
    @ViewChild('medicalAttachmentComp') medicalAttachmentComp?: MedicalAttachmentComponent;
    @Input() visible = false;
    @Input() recordId: string | null = null;
    @Input() record: ElectronicMedicalRecord | null = null;

    @Output() onClose = new EventEmitter<void>();
    @Output() onInvoiceChanged = new EventEmitter<void>();

    isLoading = false;
    isInvoiceLoading = false;
    isInvoiceProcessing = false;
    isHistoryLoading = false;

    detailData: EncounterDetailDto | null = null;
    currentInvoice: BkavInvoiceDto | null = null;
    invoiceHistories: BkavInvoiceHistoryDto[] = [];

    // Trạng thái chỉnh sửa & Tuỳ chỉnh hiển thị
    activeTabIndex = 0;
    isEditMode = false;
    showCustomizeMenu = false;
    treatmentViewMode: 'table' | 'card' = 'table';

    a4Prefs: A4SheetPreferences = {
        showPricing: true,
        showToothChart: true,
        showEmptySections: false,
        showInvoiceBlock: true,
        zoomLevel: 100,
    };
    private readonly A4_PREF_KEY = 'tp_emr_a4_preferences_v2';

    // Danh sách Template phòng khám xuất Aspose
    selectedTemplateCode = 'EMR_GENERAL_RHM';
    clinicTemplates: ClinicEmrTemplate[] = [
        {
            code: 'EMR_GENERAL_RHM',
            name: 'Mẫu 01: Bệnh án Ngoại trú RHM (Chuẩn BYT)',
            sections: { toothChart: true, pricing: true, invoiceBlock: true },
        },
        {
            code: 'EMR_IMPLANT_SURGERY',
            name: 'Mẫu 02: Bệnh án Phẫu thuật & Cấy ghép Implant',
            sections: { toothChart: true, pricing: true, invoiceBlock: true },
        },
        {
            code: 'EMR_QUICK_EXAM',
            name: 'Mẫu 03: Phiếu khám & Chỉ định điều trị rút gọn',
            sections: { toothChart: true, pricing: true, invoiceBlock: true },
        },
    ];

    // Sơ đồ răng chuẩn quốc tế FDI
    readonly upperRightTeeth = ['18', '17', '16', '15', '14', '13', '12', '11'];
    readonly upperLeftTeeth = ['21', '22', '23', '24', '25', '26', '27', '28'];
    readonly lowerRightTeeth = ['48', '47', '46', '45', '44', '43', '42', '41'];
    readonly lowerLeftTeeth = ['31', '32', '33', '34', '35', '36', '37', '38'];

    readonly toothConditionLegend: { code: ToothConditionCode; label: string; short: string }[] = [
        { code: 'normal', label: 'Bình thường', short: '' },
        { code: 'caries', label: 'Sâu răng (S)', short: 'S' },
        { code: 'filled', label: 'Đã trám (T)', short: 'T' },
        { code: 'endo', label: 'Điều trị tủy (N)', short: 'N' },
        { code: 'crown', label: 'Phục hình sứ (P)', short: 'P' },
        { code: 'implant', label: 'Cấy ghép Implant (I)', short: 'I' },
        { code: 'missing', label: 'Mất răng (X)', short: 'X' },
    ];

    clinicalForm: ClinicalRecordForm = this.createEmptyClinicalForm();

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
    invoicePreviewItems: BkavInvoiceItemDto[] = [];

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
        this.loadA4Preferences();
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

    get currentTemplate(): ClinicEmrTemplate {
        return this.clinicTemplates.find(t => t.code === this.selectedTemplateCode) || this.clinicTemplates[0];
    }

    get isRecordSigned(): boolean {
        const st = this.examination?.sigN_STATUS ?? this.record?.signingStatus;
        return st === 1 || String(st) === '1' || String(st) === 'S';
    }

    get hasActiveInvoice(): boolean {
        return !!(
            this.currentInvoice ||
            (this.examination?.bkaV_INVOICE_STATUS && Number(this.examination.bkaV_INVOICE_STATUS) > 0)
        );
    }

    get activeInvoiceStatusNumber(): number {
        return Number(this.currentInvoice?.status ?? this.examination?.bkaV_INVOICE_STATUS ?? 0);
    }
    get attachmentCount(): number {
        return this.medicalAttachmentComp?.currentExmFileCount
            ?? this.medicalAttachmentComp?.savedFiles?.length
            ?? 0;
    }

    ngOnChanges(changes: SimpleChanges): void {
        if (changes['visible'] && this.visible) {
            const id = this.recordId || this.record?.id || this.record?.code;
            if (id) {
                this.loadDetail(id);
            }
        }
    }

    scrollToSection(sectionId: string): void {
        const el = document.getElementById(sectionId);
        if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }

    // ===========================================================
    // Quản lý Biểu mẫu chuyên khoa RHM & Sơ đồ răng FDI
    // ===========================================================
    private createEmptyClinicalForm(): ClinicalRecordForm {
        return {
            reasonForVisit: '',
            dentalHistory: 'Chưa ghi nhận tiền sử can thiệp nha khoa bất thường.',
            extraOralExam: 'Mặt cân xứng, không sưng nề, khớp thái dương hàm vận động bình thường, hạch ngoại vi không sờ chạm.',
            intraOralExam: 'Niêm mạc miệng hồng hào, không loét trợt; lưỡi sạch; sàn miệng mềm.',
            periodontalStatus: 'Lợi hồng nhạt, ít vôi răng độ I, không chảy máu tự phát.',
            labSummary: '',
            imagingSummary: '',
            preliminaryDiagnosis: '',
            finalDiagnosis: '',
            icd10Code: '',
            treatmentPlanOverview: '',
            doctorAdvice: 'Vệ sinh răng miệng nhẹ nhàng sau ăn, chải răng đúng cách, tránh ăn đồ quá cứng/nóng lạnh trong 24h đầu. Tái khám đúng hẹn hoặc ngay khi có dấu hiệu đau nhức bất thường.',
            nextAppointmentDate: '',
            toothConditions: {},
            progressNotes: [],
        };
    }

    private populateClinicalFormFromData(res: EncounterDetailDto): void {
        const exam: any = res?.examination || {};
        const details = res?.recordDetails || [];
        const base = this.createEmptyClinicalForm();

        base.reasonForVisit = exam.reasoN_FOR_VISIT || exam.chiefComplaint || exam.note || '';
        base.dentalHistory = exam.dentaL_HISTORY || base.dentalHistory;
        base.extraOralExam = exam.extrA_ORAL_EXAM || base.extraOralExam;
        base.intraOralExam = exam.intrA_ORAL_EXAM || base.intraOralExam;
        base.periodontalStatus = exam.periodontaL_STATUS || base.periodontalStatus;
        base.labSummary = exam.laB_RESULT || (this.record?.labResults?.map(l => `${l.name}: ${l.result} ${l.unit || ''}`).join('; ') || '');
        base.imagingSummary = exam.imaginG_RESULT || (this.record?.imagingResults?.map(i => `${i.name} — ${i.conclusion}`).join('; ') || '');
        base.preliminaryDiagnosis = exam.preliminarY_DIAGNOSIS || exam.diagnosis || this.record?.diagnosis || '';
        base.finalDiagnosis = exam.finaL_DIAGNOSIS || exam.diagnosis || this.record?.diagnosis || '';
        base.icd10Code = exam.icD10 || this.record?.icd10 || '';
        base.doctorAdvice = exam.doctoR_ADVICE || base.doctorAdvice;

        if (details.length > 0) {
            base.treatmentPlanOverview = details
                .map((d, idx) => `${idx + 1}. ${d.srV_NAME}${d.tD_TOOTH_NUMBER ? ' (R' + d.tD_TOOTH_NUMBER + ')' : ''}`)
                .join('\n');

            details.forEach((d) => {
                if (d.tD_TOOTH_NUMBER) {
                    const teeth = String(d.tD_TOOTH_NUMBER)
                        .split(/[,;\s]+/)
                        .map(t => t.replace(/^R/i, '').trim())
                        .filter(Boolean);
                    teeth.forEach((t) => {
                        if (!base.toothConditions[t]) {
                            base.toothConditions[t] = 'filled';
                        }
                    });
                }
            });

            base.progressNotes = [
                {
                    date: this.formatDateTime(exam.visiT_DATE || exam.creatE_DT || new Date()),
                    content: base.finalDiagnosis || 'Khám và đánh giá tình trạng răng miệng ban đầu',
                    procedure: details.map(d => `${d.srV_NAME}${d.tD_TOOTH_NUMBER ? ' (R' + d.tD_TOOTH_NUMBER + ')' : ''}`).join(', '),
                    doctorName: exam.doctoR_NAME || this.record?.doctorName || '—',
                },
            ];
        }

        const recId = exam.recorD_ID || this.recordId;
        if (recId) {
            try {
                const draftRaw = localStorage.getItem(`tp_emr_clinical_draft_${recId}`);
                if (draftRaw) {
                    const draft = JSON.parse(draftRaw);
                    this.clinicalForm = { ...base, ...draft };
                    return;
                }
            } catch { }
        }

        this.clinicalForm = base;
    }

    onTemplateChange(templateCode: string): void {
        this.selectedTemplateCode = templateCode;
        const tpl = this.currentTemplate;
        this.a4Prefs.showToothChart = tpl.sections.toothChart;
        this.a4Prefs.showPricing = tpl.sections.pricing;
        this.a4Prefs.showInvoiceBlock = tpl.sections.invoiceBlock;
        this.saveA4Preferences();
    }

    toggleEditMode(): void {
        if (this.isEditMode) {
            this.saveClinicalDraft();
        }
        this.isEditMode = !this.isEditMode;
    }

    saveClinicalDraft(): void {
        const recId = this.examination?.recorD_ID || this.record?.code || this.recordId;
        if (!recId) return;
        try {
            localStorage.setItem(`tp_emr_clinical_draft_${recId}`, JSON.stringify(this.clinicalForm));
            this.notify.success(this.l('Đã lưu nội dung chuyên môn trên hồ sơ bệnh án!'));
        } catch { }
    }

    cycleToothCondition(tooth: string): void {
        const current = this.clinicalForm.toothConditions[tooth] || 'normal';
        const idx = this.toothConditionLegend.findIndex(item => item.code === current);
        const next = this.toothConditionLegend[(idx + 1) % this.toothConditionLegend.length].code;
        if (next === 'normal') {
            delete this.clinicalForm.toothConditions[tooth];
        } else {
            this.clinicalForm.toothConditions[tooth] = next;
        }
    }

    getToothCondition(tooth: string): ToothConditionCode {
        return this.clinicalForm.toothConditions[tooth] || 'normal';
    }

    getToothShortCode(tooth: string): string {
        const cond = this.getToothCondition(tooth);
        return this.toothConditionLegend.find(l => l.code === cond)?.short || '';
    }

    hasTreatmentOnTooth(tooth: string): boolean {
        return this.recordDetails.some(d =>
            d.tD_TOOTH_NUMBER &&
            String(d.tD_TOOTH_NUMBER)
                .split(/[,;\s]+/)
                .map(t => t.replace(/^R/i, '').trim())
                .includes(tooth)
        );
    }

    addProgressNote(): void {
        this.clinicalForm.progressNotes.push({
            date: this.formatDateTime(new Date()),
            content: '',
            procedure: '',
            doctorName: this.examination?.doctoR_NAME || this.record?.doctorName || '',
        });
    }

    removeProgressNote(index: number): void {
        this.clinicalForm.progressNotes.splice(index, 1);
    }

    // ===========================================================
    // Tuỳ chỉnh hiển thị (Lưu localStorage theo người dùng)
    // ===========================================================
    loadA4Preferences(): void {
        try {
            const saved = localStorage.getItem(this.A4_PREF_KEY);
            if (saved) {
                this.a4Prefs = { ...this.a4Prefs, ...JSON.parse(saved) };
            }
        } catch { }
    }

    saveA4Preferences(): void {
        try {
            localStorage.setItem(this.A4_PREF_KEY, JSON.stringify(this.a4Prefs));
        } catch { }
    }

    toggleA4Pref(key: keyof Omit<A4SheetPreferences, 'zoomLevel'>): void {
        this.a4Prefs[key] = !this.a4Prefs[key];
        this.saveA4Preferences();
    }

    setA4Zoom(zoom: number): void {
        this.a4Prefs.zoomLevel = zoom;
        this.saveA4Preferences();
    }

    getPatientAge(dob: any): string {
        if (!dob) return '—';
        const d = dob instanceof DateTime ? dob.toJSDate() : new Date(dob);
        if (isNaN(d.getTime())) return '—';
        const age = new Date().getFullYear() - d.getFullYear();
        return age >= 0 ? `${age} tuổi` : '—';
    }

    // ===========================================================
    // Nạp dữ liệu chi tiết hồ sơ bệnh án & HĐĐT
    // ===========================================================
    show(recordId: string, initialRecord?: any): void {
        this.recordId = recordId;
        if (initialRecord) {
            this.record = initialRecord;
        }
        this.visible = true;
        this.isEditMode = false;
        this.showCustomizeMenu = false;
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
                    this.populateClinicalFormFromData(res);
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
        this.isEditMode = false;
        this.showCustomizeMenu = false;
        this.onClose.emit();
    }

    // ===========================================================
    // BKAV e-Invoice Operations
    // ===========================================================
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
            payMethodID: 1,
            isSendEmail: !!email,
            receiverEmail: email,
            isSendSms: false,
            receiverMobile: phone,
            note: `Khám chữa bệnh điều trị nha khoa - Hồ sơ #${code}`,
        };

        const details = this.recordDetails || [];
        const totalAmount = this.examination?.totaL_AMOUNT || this.record?.totalAmount || 0;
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
                item.taxRateID = 1;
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
            this.invoicePreviewItems = [fallbackItem];
        }

        this.showCreateInvoiceModal = true;
    }

    closeCreateInvoiceModal(): void {
        this.showCreateInvoiceModal = false;
    }

    confirmCreateInvoice(): void {
        const code = this.examination?.recorD_ID || this.record?.code || this.recordId;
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
        input.billCode = (this.examination as any)?.exM_CODE || code;
        input.appointmentId = undefined;
        input.patientId = isConsumer ? undefined : this.examination?.patienT_ID;
        input.payMethodID = Number(this.invoiceOptions.payMethodID) || 1;
        input.currencyID = 'VND';
        input.exchangeRate = 1;

        if (isConsumer) {
            // Hoá đơn bán lẻ: BKAV bắt buộc có BillCode; giữ buyerName = 'Bán cho người tiêu dùng', bỏ trống thông tin người mua/nhận khác
            input.buyerName = 'Bán cho người tiêu dùng';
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
            .pipe(finalize(() => (this.isInvoiceProcessing = false)))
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
        input.reason = reason;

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

    openDeleteModal(): void {
        const invoiceId = this.currentInvoice?.id;
        if (!invoiceId) {
            this.notify.warn(this.l('Chưa có thông tin hoá đơn để xóa'));
            return;
        }
        this.showDeleteModal = true;
    }

    closeDeleteModal(): void {
        this.showDeleteModal = false;
    }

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
    // Ký số & Xuất file theo Template Aspose của phòng khám
    // ===========================================================
    signRecord(): void {
        const code = this.examination?.recorD_ID || this.record?.code || this.recordId;
        if (!code) return;

        if (this.isEditMode) {
            this.saveClinicalDraft();
            this.isEditMode = false;
        }

        if (this.currentInvoice?.status === InvoiceStatus.Created || this.examination?.bkaV_INVOICE_STATUS === 2) {
            this.publishInvoice();
            return;
        }

        if (this.currentInvoice?.status === InvoiceStatus.Published || this.examination?.bkaV_INVOICE_STATUS === 3) {
            this.notify.info(this.l('Hồ sơ & Hoá đơn điện tử đã được ký số và phát hành thành công trên hệ thống BKAV.'));
            return;
        }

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
        this.notify.info(
            this.l(`Đang chuẩn bị file PDF hồ sơ #${code} theo mẫu "${this.currentTemplate.name}" bằng Aspose...`)
        );
    }

    // ===========================================================
    // File utility helpers & UI Status Badges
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
            case InvoiceStatus.Draft:
                return 'badge-soft-status emr-status-gray';
            case InvoiceStatus.Pending:
                return 'badge-soft-status emr-status-yellow';
            case InvoiceStatus.Created:
                return 'badge-soft-status emr-status-blue';
            case InvoiceStatus.Published:
                return 'badge-soft-status emr-status-green';
            case InvoiceStatus.Cancelled:
            case InvoiceStatus.Failed:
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