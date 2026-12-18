
import { IBatchInvoiceOptions, IBkavCreateInvoiceInput } from '@shared/service-proxies/service-proxies';

export enum SigningStatus {
    Unsigned = 'N', // Chưa ký
    Pending = 'P', // Chờ ký
    Signed = 'S', // Đã ký
}

export enum InvoiceStatus {
    NotCreated = 0, // Chưa tạo
    Created = 1, // Đã tạo
    Issued = 2, // Đã phát hành
}

export interface ElectronicMedicalRecord {
    id: string;
    code: string; // Mã hồ sơ
    createdDate: string; // ISO date string
    department: string; // Khoa/Phòng

    // Thông tin bệnh nhân
    patientName: string;
    patientId: string;
    patientDob: string; // Ngày sinh
    patientGender: 'Nam' | 'Nữ';
    patientNationalId: string; // CCCD
    patientInsurance: string; // BHYT
    patientPhone: string;
    patientAddress: string;

    // Thông tin khám bệnh
    doctorName: string;
    examinationDate: string;
    diagnosis: string;
    icd10: string;

    // Kết quả CLS
    labResults: LabResult[];
    imagingResults: ImagingResult[];

    // Đơn thuốc
    prescriptions: Prescription[];

    // Ký số
    signingStatus: SigningStatus;
    signatures: Signature[];

    // Hoá đơn điện tử
    invoiceStatus: InvoiceStatus;
    invoiceInfo?: InvoiceInfo;

    // Tiện ích
    totalAmount: number; // Tổng tiền (VNĐ)
}

export interface LabResult {
    name: string; // Tên xét nghiệm
    result: string; // Kết quả
    reference: string; // Giá trị tham chiếu
    unit: string; // Đơn vị
    note?: string; // Ghi chú
    classification?: string; // Phân loại (nếu có)
}

export interface ImagingResult {
    name: string; // Tên chẩn đoán hình ảnh
    description: string; // Mô tả
    conclusion: string; // Kết luận
}

export interface Prescription {
    medicineName: string;
    dosage: string; // Liều dùng (vd: "Sáng 1 viên, Chiều 1 viên")
    quantity: number; // Số lượng
    unit: string; // Đơn vị (viên, chai,...)
    note?: string; // Ghi chú
}

export interface Signature {
    signerName: string; // Họ tên người ký
    role: string; // Vai trò (Bác sĩ điều trị, Trưởng khoa,...)
    signedDate?: string; // Ngày ký (nếu đã ký)
    status: SigningStatus;
}

export interface InvoiceInfo {
    invoiceNumber: string; // Số hoá đơn
    issuedDate: string; // Ngày phát hành
    taxCode?: string; // Mã số thuế
    totalAmount: number; // Tổng tiền sau thuế
}

export interface A4SheetPreferences {
    showPricing: boolean;
    showToothChart?: boolean;
    showEmptySections?: boolean;
    showInvoiceBlock: boolean;
    zoomLevel: number;
}

export type BkavInvoiceTargetType = 'consumer' | 'personal' | 'individual' | 'company';

export interface InvoiceSendOptions
    extends Pick<
        IBkavCreateInvoiceInput,
        | 'buyerName'
        | 'buyerTaxCode'
        | 'buyerUnitName'
        | 'buyerAddress'
        | 'buyerBankAccount'
        | 'payMethodID'
        | 'receiverEmail'
        | 'receiverMobile'
        | 'note'
    > {
    // FE-only / UI override fields (không có trong IBkavCreateInvoiceInput hoặc khác kiểu dữ liệu)
    invoiceDate: string; // YYYY-MM-DD (IBkavCreateInvoiceInput.invoiceDate là DateTime)
    invoiceType: BkavInvoiceTargetType;
    isSendEmail: boolean;
    isSendSms: boolean;
    autoPublish?: boolean;
}

export interface BatchCreateInvoiceOptions extends Omit<IBatchInvoiceOptions, 'invoiceDate' | 'invoiceType'> {
    // FE-only / UI override fields (không có trong IBatchInvoiceOptions hoặc khác kiểu dữ liệu)
    invoiceDate: string; // YYYY-MM-DD (IBatchInvoiceOptions.invoiceDate là DateTime | undefined)
    invoiceType: BkavInvoiceTargetType;
    receiverEmail?: string | null;
    receiverMobile?: string | null;
    buyerName?: string | null;
    buyerTaxCode?: string | null;
    buyerAddress?: string | null;
}

export type BkavInvoiceConfigOptions = Partial<InvoiceSendOptions> & Partial<BatchCreateInvoiceOptions>;


export interface BatchInvoiceProgress {
    processed: number;
    total: number;
    percent: number;
    succeeded: number;
    failed: number;
    message?: string;
}

export type ToothConditionCode = 'normal' | 'caries' | 'filled' | 'endo' | 'crown' | 'implant' | 'missing';

export interface TreatmentProgressNote {
    date: string;
    content: string;
    procedure: string;
    doctorName: string;
}

export interface ClinicalRecordForm {
    reasonForVisit: string;
    dentalHistory: string;
    extraOralExam: string;
    intraOralExam: string;
    periodontalStatus: string;
    labSummary: string;
    imagingSummary: string;
    preliminaryDiagnosis: string;
    finalDiagnosis: string;
    icd10Code: string;
    treatmentPlanOverview: string;
    doctorAdvice: string;
    nextAppointmentDate: string;
    toothConditions: Record<string, ToothConditionCode>;
    progressNotes: TreatmentProgressNote[];
}


export interface ClinicEmrTemplate {
    code: string;
    name: string;
    sections: {
        toothChart: boolean;
        pricing: boolean;
        invoiceBlock: boolean;
    };
}

// =============================================================================
// Danh sách phòng ban (Khoa/Phòng) cho filter dropdown
// =============================================================================
export const MOCK_DEPARTMENTS = [
    { value: 'ALL', label: 'Tất cả khoa/phòng' },
    { value: 'Khoa Răng Hàm Mặt', label: 'Khoa Răng Hàm Mặt' },
    { value: 'Khoa Nha chu', label: 'Khoa Nha chu' },
    { value: 'Khoa Nội nha', label: 'Khoa Nội nha' },
    { value: 'Khoa Phục hình', label: 'Khoa Phục hình' },
    { value: 'Khoa Phục hình tháo lắp', label: 'Khoa Phục hình tháo lắp' },
    { value: 'Khoa Chỉnh nha', label: 'Khoa Chỉnh nha' },
    { value: 'Khoa Cấy ghép', label: 'Khoa Cấy ghép' },
    { value: 'Khoa Tiểu phẩm ngoại trú', label: 'Khoa Tiểu phẩm ngoại trú' },
    { value: 'Khoa Răng trẻ em', label: 'Khoa Răng trẻ em' },
];