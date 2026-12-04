/**
 * Mock data tĩnh cho trang "Hồ sơ bệnh án điện tử".
 * TODO: Sau khi tích hợp API, thay thế toàn bộ file này bằng service proxy tương ứng.
 */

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

// =============================================================================
// 15 bản ghi mẫu - Dữ liệu tiếng Việt cho Nha khoa Thiên Phúc
// =============================================================================
export const MOCK_ELECTRONIC_MEDICAL_RECORDS: ElectronicMedicalRecord[] = [
    {
        id: 'EMR-2025-0001',
        code: 'HSBA-2025-0001',
        createdDate: '2025-09-25T08:30:00',
        department: 'Khoa Răng Hàm Mặt',
        patientName: 'Nguyễn Văn An',
        patientId: 'KH-0001',
        patientDob: '1985-03-15',
        patientGender: 'Nam',
        patientNationalId: '079085001234',
        patientInsurance: 'DN-4012345678901',
        patientPhone: '0901.235.111',
        patientAddress: 'Tổ 25, Khu phố Phước Kiểng, Nhơn Trạch, Đồng Nai',
        doctorName: 'BS. Trần Minh Quân',
        examinationDate: '2025-09-25',
        diagnosis: 'Viêm nha chu mạn tính toàn hàm',
        icd10: 'K05.3',
        labResults: [
            { name: 'Công thức máu', result: 'Bình thường', reference: '4.0-11.0', unit: '10⁹/L' },
            { name: 'Đường huyết lúc đói', result: '5.4', reference: '3.9-6.4', unit: 'mmol/L' },
            { name: 'Chỉ số nha chu CPI', result: '3', reference: '0-2', unit: 'Điểm' },
        ],
        imagingResults: [
            { name: 'X-quang Panorama', description: 'Toàn cảnh hai hàm răng', conclusion: 'Mất xương ổ răng vùng răng cối lớn hàm dưới' },
        ],
        prescriptions: [
            { medicineName: 'Amoxicillin 500mg', dosage: 'Sáng 1 viên, Chiều 1 viên', quantity: 14, unit: 'viên' },
            { medicineName: 'Metronidazole 250mg', dosage: 'Sáng 1 viên, Chiều 1 viên', quantity: 14, unit: 'viên' },
            { medicineName: 'Nước súc miệng Chlorhexidine 0.12%', dosage: 'Súc miệng 2 lần/ngày', quantity: 1, unit: 'chai' },
        ],
        signingStatus: SigningStatus.Signed,
        signatures: [
            { signerName: 'Trần Minh Quân', role: 'Bác sĩ điều trị', signedDate: '2025-09-25T16:45:00', status: SigningStatus.Signed },
            { signerName: 'Lê Hoàng Nam', role: 'Trưởng khoa', signedDate: '2025-09-26T08:15:00', status: SigningStatus.Signed },
        ],
        invoiceStatus: InvoiceStatus.Issued,
        invoiceInfo: {
            invoiceNumber: 'HDDT-2025-0001',
            issuedDate: '2025-09-26T09:00:00',
            taxCode: '3603xxxxxx',
            totalAmount: 3500000,
        },
        totalAmount: 3500000,
    },
    {
        id: 'EMR-2025-0002',
        code: 'HSBA-2025-0002',
        createdDate: '2025-10-01T09:15:00',
        department: 'Khoa Phục hình',
        patientName: 'Trần Thị Bích Hà',
        patientId: 'KH-0002',
        patientDob: '1992-07-22',
        patientGender: 'Nữ',
        patientNationalId: '079192007654',
        patientInsurance: '',
        patientPhone: '0902.456.222',
        patientAddress: 'Phường Long Bình, TP. Biên Hoà, Đồng Nai',
        doctorName: 'BS. Phạm Thuỷ Tiên',
        examinationDate: '2025-10-01',
        diagnosis: 'Mất răng cối lớn hàm trên phải (răng 16, 17)',
        icd10: 'K08.1',
        labResults: [],
        imagingResults: [
            { name: 'X-quang quanh chóp răng 16, 17', description: 'Vùng răng cối lớn hàm trên phải', conclusion: 'Tiêu xương vùng ổ răng đã nhổ' },
        ],
        prescriptions: [
            { medicineName: 'Paracetamol 500mg', dosage: 'Uống khi đau, tối đa 3 viên/ngày', quantity: 10, unit: 'viên' },
        ],
        signingStatus: SigningStatus.Pending,
        signatures: [
            { signerName: 'Phạm Thuỷ Tiên', role: 'Bác sĩ điều trị', signedDate: '2025-10-01T11:00:00', status: SigningStatus.Signed },
            { signerName: 'Lê Hoàng Nam', role: 'Trưởng khoa', status: SigningStatus.Pending },
        ],
        invoiceStatus: InvoiceStatus.Created,
        invoiceInfo: {
            invoiceNumber: 'HDDT-2025-0002',
            issuedDate: '2025-10-02T10:00:00',
            totalAmount: 28000000,
        },
        totalAmount: 28000000,
    },
    {
        id: 'EMR-2025-0003',
        code: 'HSBA-2025-0003',
        createdDate: '2025-10-02T14:00:00',
        department: 'Khoa Chỉnh nha',
        patientName: 'Lê Quốc Đạt',
        patientId: 'KH-0003',
        patientDob: '2005-11-08',
        patientGender: 'Nam',
        patientNationalId: '079205012345',
        patientInsurance: '',
        patientPhone: '0903.789.333',
        patientAddress: 'Phường Hòa Bình, TP. Biên Hoà, Đồng Nai',
        doctorName: 'BS. Nguyễn Khánh Linh',
        examinationDate: '2025-10-02',
        diagnosis: 'Lệch lạc khớp cắn hạng II, chen chúc răng cửa hàm dưới',
        icd10: 'K07.3',
        labResults: [
            { name: 'Mẫu hàm thạch cao chỉnh nha', result: 'Phân tích xong', reference: '', unit: 'Mẫu' },
        ],
        imagingResults: [
            { name: 'X-quang sọ nghiêng (Cephalometric)', description: 'Phân tích khớp cắn', conclusion: 'Góc ANB = 6°, hạng II' },
            { name: 'X-quang Panorama', description: 'Toàn cảnh hai hàm', conclusion: 'Có đủ răng vĩnh viễn, không có răng ngầm' },
        ],
        prescriptions: [],
        signingStatus: SigningStatus.Unsigned,
        signatures: [
            { signerName: 'Nguyễn Khánh Linh', role: 'Bác sĩ điều trị', status: SigningStatus.Pending },
            { signerName: 'Lê Hoàng Nam', role: 'Trưởng khoa', status: SigningStatus.Unsigned },
        ],
        invoiceStatus: InvoiceStatus.NotCreated,
        totalAmount: 45000000,
    },
    {
        id: 'EMR-2025-0004',
        code: 'HSBA-2025-0004',
        createdDate: '2025-10-04T10:30:00',
        department: 'Khoa Nha chu',
        patientName: 'Phạm Thị Lan Anh',
        patientId: 'KH-0004',
        patientDob: '1978-05-30',
        patientGender: 'Nữ',
        patientNationalId: '079178005678',
        patientInsurance: 'DN-4015678901234',
        patientPhone: '0904.321.444',
        patientAddress: 'Phường Tam Hiệp, TP. Biên Hoà, Đồng Nai',
        doctorName: 'BS. Trần Minh Quân',
        examinationDate: '2025-10-04',
        diagnosis: 'Viêm quanh răng cấp tính vùng răng 36',
        icd10: 'K05.0',
        labResults: [
            { name: 'CRP định lượng', result: '12.5', reference: '<5', unit: 'mg/L' },
            { name: 'Công thức máu', result: 'Bạch cầu tăng nhẹ', reference: '4.0-11.0', unit: '10⁹/L' },
        ],
        imagingResults: [
            { name: 'X-quang quanh chóp răng 36', description: 'Vùng răng cối nhỏ thứ nhất hàm dưới trái', conclusion: 'Tổn thương mô nha chu quanh chân răng' },
        ],
        prescriptions: [
            { medicineName: 'Amoxicillin 500mg', dosage: 'Sáng 1 viên, Chiều 1 viên', quantity: 14, unit: 'viên' },
            { medicineName: 'Ibuprofen 400mg', dosage: 'Uống khi đau, sau ăn', quantity: 10, unit: 'viên' },
        ],
        signingStatus: SigningStatus.Signed,
        signatures: [
            { signerName: 'Trần Minh Quân', role: 'Bác sĩ điều trị', signedDate: '2025-10-04T15:30:00', status: SigningStatus.Signed },
            { signerName: 'Lê Hoàng Nam', role: 'Trưởng khoa', signedDate: '2025-10-05T08:00:00', status: SigningStatus.Signed },
        ],
        invoiceStatus: InvoiceStatus.Issued,
        invoiceInfo: {
            invoiceNumber: 'HDDT-2025-0004',
            issuedDate: '2025-10-05T09:30:00',
            taxCode: '3603yyyyyy',
            totalAmount: 1800000,
        },
        totalAmount: 1800000,
    },
    {
        id: 'EMR-2025-0005',
        code: 'HSBA-2025-0005',
        createdDate: '2025-10-05T16:00:00',
        department: 'Khoa Nội nha',
        patientName: 'Hoàng Minh Tuấn',
        patientId: 'KH-0005',
        patientDob: '1990-09-12',
        patientGender: 'Nam',
        patientNationalId: '079090009876',
        patientInsurance: '',
        patientPhone: '0905.654.555',
        patientAddress: 'Phường Thống Nhất, TP. Biên Hoà, Đồng Nai',
        doctorName: 'BS. Đỗ Quang Huy',
        examinationDate: '2025-10-05',
        diagnosis: 'Viêm tuỷ răng cối lớn hàm dưới phải (răng 46)',
        icd10: 'K04.0',
        labResults: [],
        imagingResults: [
            { name: 'X-quang quanh chóp răng 46', description: 'Vùng răng cối lớn hàm dưới phải', conclusion: 'Sâu răng lan đến tuỷ, viêm quanh chóp' },
        ],
        prescriptions: [
            { medicineName: 'Paracetamol 500mg', dosage: 'Uống khi đau, tối đa 3 viên/ngày', quantity: 6, unit: 'viên' },
        ],
        signingStatus: SigningStatus.Pending,
        signatures: [
            { signerName: 'Đỗ Quang Huy', role: 'Bác sĩ điều trị', signedDate: '2025-10-05T17:00:00', status: SigningStatus.Signed },
            { signerName: 'Lê Hoàng Nam', role: 'Trưởng khoa', status: SigningStatus.Pending },
        ],
        invoiceStatus: InvoiceStatus.NotCreated,
        totalAmount: 2500000,
    },
    {
        id: 'EMR-2025-0006',
        code: 'HSBA-2025-0006',
        createdDate: '2025-10-06T08:45:00',
        department: 'Khoa Tiểu phẩm ngoại trú',
        patientName: 'Đặng Thị Mai',
        patientId: 'KH-0006',
        patientDob: '2000-02-18',
        patientGender: 'Nữ',
        patientNationalId: '079200002468',
        patientInsurance: '',
        patientPhone: '0906.987.666',
        patientAddress: 'Phường Trảng Dài, TP. Biên Hoà, Đồng Nai',
        doctorName: 'BS. Phạm Thuỷ Tiên',
        examinationDate: '2025-10-06',
        diagnosis: 'Nhổ răng khôn mọc lệch (răng 38)',
        icd10: 'K01.1',
        labResults: [
            { name: 'Đông máu cơ bản', result: 'Bình thường', reference: '', unit: '' },
            { name: 'Công thức máu', result: 'Bình thường', reference: '4.0-11.0', unit: '10⁹/L' },
        ],
        imagingResults: [
            { name: 'X-quang Panorama', description: 'Toàn cảnh hai hàm', conclusion: 'Răng 38 mọc lệch gần, ngầm một phần' },
        ],
        prescriptions: [
            { medicineName: 'Amoxicillin 500mg', dosage: 'Sáng 1 viên, Chiều 1 viên', quantity: 14, unit: 'viên' },
            { medicineName: 'Ibuprofen 400mg', dosage: 'Uống khi đau, sau ăn', quantity: 12, unit: 'viên' },
            { medicineName: 'Nước muối sinh lý', dosage: 'Súc miệng 2 lần/ngày', quantity: 2, unit: 'chai' },
        ],
        signingStatus: SigningStatus.Signed,
        signatures: [
            { signerName: 'Phạm Thuỷ Tiên', role: 'Bác sĩ điều trị', signedDate: '2025-10-06T11:00:00', status: SigningStatus.Signed },
            { signerName: 'Lê Hoàng Nam', role: 'Trưởng khoa', signedDate: '2025-10-06T14:30:00', status: SigningStatus.Signed },
        ],
        invoiceStatus: InvoiceStatus.Issued,
        invoiceInfo: {
            invoiceNumber: 'HDDT-2025-0006',
            issuedDate: '2025-10-06T15:00:00',
            taxCode: '3603zzzzzz',
            totalAmount: 3200000,
        },
        totalAmount: 3200000,
    },
    {
        id: 'EMR-2025-0007',
        code: 'HSBA-2025-0007',
        createdDate: '2025-10-06T13:20:00',
        department: 'Khoa Phục hình',
        patientName: 'Vũ Đức Thành',
        patientId: 'KH-0007',
        patientDob: '1965-12-05',
        patientGender: 'Nam',
        patientNationalId: '079065005432',
        patientInsurance: 'DN-4009876543210',
        patientPhone: '0907.147.777',
        patientAddress: 'Phường Long Thành, H. Long Thành, Đồng Nai',
        doctorName: 'BS. Nguyễn Khánh Linh',
        examinationDate: '2025-10-06',
        diagnosis: 'Phục hình cố định răng cối lớn hàm dưới (răng 36, 37)',
        icd10: 'K08.5',
        labResults: [],
        imagingResults: [
            { name: 'X-quang quanh chóp răng 36, 37', description: 'Vùng răng cối hàm dưới trái', conclusion: 'Răng đã nội nha, đủ điều kiện làm bọc' },
        ],
        prescriptions: [],
        signingStatus: SigningStatus.Unsigned,
        signatures: [
            { signerName: 'Nguyễn Khánh Linh', role: 'Bác sĩ điều trị', status: SigningStatus.Pending },
            { signerName: 'Lê Hoàng Nam', role: 'Trưởng khoa', status: SigningStatus.Unsigned },
        ],
        invoiceStatus: InvoiceStatus.NotCreated,
        totalAmount: 18000000,
    },
    {
        id: 'EMR-2025-0008',
        code: 'HSBA-2025-0008',
        createdDate: '2025-10-07T09:00:00',
        department: 'Khoa Răng trẻ em',
        patientName: 'Bùi Gia Khang',
        patientId: 'KH-0008',
        patientDob: '2015-06-14',
        patientGender: 'Nam',
        patientNationalId: '',
        patientInsurance: '',
        patientPhone: '0908.258.888',
        patientAddress: 'Phường Tân Vạn, TP. Biên Hoà, Đồng Nai',
        doctorName: 'BS. Phạm Thuỷ Tiên',
        examinationDate: '2025-10-07',
        diagnosis: 'Sâu răng sữa răng cối sữa hàm dưới (răng 74, 75)',
        icd10: 'K02.1',
        labResults: [],
        imagingResults: [],
        prescriptions: [
            { medicineName: 'Gel Fluor', dosage: 'Bôi tại chỗ mỗi tối trước khi ngủ', quantity: 1, unit: 'tuýp', note: 'Dùng cho trẻ em' },
        ],
        signingStatus: SigningStatus.Pending,
        signatures: [
            { signerName: 'Phạm Thuỷ Tiên', role: 'Bác sĩ điều trị', signedDate: '2025-10-07T10:00:00', status: SigningStatus.Signed },
            { signerName: 'Lê Hoàng Nam', role: 'Trưởng khoa', status: SigningStatus.Pending },
        ],
        invoiceStatus: InvoiceStatus.Created,
        invoiceInfo: {
            invoiceNumber: 'HDDT-2025-0008',
            issuedDate: '2025-10-07T11:00:00',
            totalAmount: 900000,
        },
        totalAmount: 900000,
    },
    {
        id: 'EMR-2025-0009',
        code: 'HSBA-2025-0009',
        createdDate: '2025-09-28T15:00:00',
        department: 'Khoa Nha chu',
        patientName: 'Ngô Thanh Tùng',
        patientId: 'KH-0009',
        patientDob: '1972-08-25',
        patientGender: 'Nam',
        patientNationalId: '079072008765',
        patientInsurance: 'DN-4098765432109',
        patientPhone: '0909.369.999',
        patientAddress: 'Phường Quang Vinh, TP. Biên Hoà, Đồng Nai',
        doctorName: 'BS. Trần Minh Quân',
        examinationDate: '2025-09-28',
        diagnosis: 'Viêm nha chu tiến triển nhanh, có túi nha chu >6mm',
        icd10: 'K05.4',
        labResults: [
            { name: 'Đường huyết lúc đói', result: '7.8', reference: '3.9-6.4', unit: 'mmol/L', note: 'Bệnh nhân có tiền sử đái tháo đường type 2' },
            { name: 'HbA1c', result: '7.2', reference: '<6.5', unit: '%' },
        ],
        imagingResults: [
            { name: 'X-quang Panorama', description: 'Toàn cảnh hai hàm', conclusion: 'Tiêu xương nặng vùng răng cối, mất bám dính nhiều răng' },
        ],
        prescriptions: [
            { medicineName: 'Metronidazole 250mg', dosage: 'Sáng 1 viên, Chiều 1 viên', quantity: 14, unit: 'viên' },
            { medicineName: 'Doxycycline 100mg', dosage: 'Sáng 1 viên', quantity: 14, unit: 'viên' },
        ],
        signingStatus: SigningStatus.Signed,
        signatures: [
            { signerName: 'Trần Minh Quân', role: 'Bác sĩ điều trị', signedDate: '2025-09-28T17:30:00', status: SigningStatus.Signed },
            { signerName: 'Lê Hoàng Nam', role: 'Trưởng khoa', signedDate: '2025-09-29T08:30:00', status: SigningStatus.Signed },
        ],
        invoiceStatus: InvoiceStatus.Issued,
        invoiceInfo: {
            invoiceNumber: 'HDDT-2025-0009',
            issuedDate: '2025-09-29T10:00:00',
            taxCode: '3603wwwwww',
            totalAmount: 5600000,
        },
        totalAmount: 5600000,
    },
    {
        id: 'EMR-2025-0010',
        code: 'HSBA-2025-0010',
        createdDate: '2025-10-03T11:30:00',
        department: 'Khoa Nội nha',
        patientName: 'Lý Hồng Phúc',
        patientId: 'KH-0010',
        patientDob: '1988-04-09',
        patientGender: 'Nữ',
        patientNationalId: '079188004321',
        patientInsurance: '',
        patientPhone: '0910.741.000',
        patientAddress: 'Phường An Bình, TP. Biên Hoà, Đồng Nai',
        doctorName: 'BS. Đỗ Quang Huy',
        examinationDate: '2025-10-03',
        diagnosis: 'Viêm tuỷ răng cửa hàm trên (răng 11) do chấn thương',
        icd10: 'S02.5',
        labResults: [],
        imagingResults: [
            { name: 'X-quang quanh chóp răng 11', description: 'Vùng răng cửa giữa hàm trên phải', conclusion: 'Vết nứt thân răng dưới nướu, viêm quanh chóp' },
        ],
        prescriptions: [
            { medicineName: 'Paracetamol 500mg', dosage: 'Uống khi đau, tối đa 3 viên/ngày', quantity: 8, unit: 'viên' },
        ],
        signingStatus: SigningStatus.Unsigned,
        signatures: [
            { signerName: 'Đỗ Quang Huy', role: 'Bác sĩ điều trị', status: SigningStatus.Pending },
            { signerName: 'Lê Hoàng Nam', role: 'Trưởng khoa', status: SigningStatus.Unsigned },
        ],
        invoiceStatus: InvoiceStatus.NotCreated,
        totalAmount: 4200000,
    },
    {
        id: 'EMR-2025-0011',
        code: 'HSBA-2025-0011',
        createdDate: '2025-10-05T14:45:00',
        department: 'Khoa Cấy ghép',
        patientName: 'Trịnh Quốc Bảo',
        patientId: 'KH-0011',
        patientDob: '1980-10-20',
        patientGender: 'Nam',
        patientNationalId: '079080010987',
        patientInsurance: '',
        patientPhone: '0911.852.111',
        patientAddress: 'Phường Hố Nai, TP. Biên Hoà, Đồng Nai',
        doctorName: 'BS. Nguyễn Khánh Linh',
        examinationDate: '2025-10-05',
        diagnosis: 'Cấy ghép Implant vùng răng cối lớn hàm dưới phải (răng 46)',
        icd10: 'Z96.5',
        labResults: [
            { name: 'CT ConeBeam vùng 46', result: 'Xương đủ dày >10mm', reference: '>10mm', classification: 'Loại D2', unit: 'mm' },
        ],
        imagingResults: [
            { name: 'CT ConeBeam 3D', description: 'Đánh giá xương vùng cấy ghép', conclusion: 'Xương vỏ dày, đủ điều kiện cấy ghép Implant' },
        ],
        prescriptions: [
            { medicineName: 'Amoxicillin 500mg', dosage: 'Sáng 1 viên, Chiều 1 viên', quantity: 14, unit: 'viên' },
            { medicineName: 'Ibuprofen 400mg', dosage: 'Uống khi đau, sau ăn', quantity: 14, unit: 'viên' },
        ],
        signingStatus: SigningStatus.Signed,
        signatures: [
            { signerName: 'Nguyễn Khánh Linh', role: 'Bác sĩ điều trị', signedDate: '2025-10-05T17:00:00', status: SigningStatus.Signed },
            { signerName: 'Lê Hoàng Nam', role: 'Trưởng khoa', signedDate: '2025-10-06T08:30:00', status: SigningStatus.Signed },
        ],
        invoiceStatus: InvoiceStatus.Created,
        invoiceInfo: {
            invoiceNumber: 'HDDT-2025-0011',
            issuedDate: '2025-10-06T10:00:00',
            totalAmount: 35000000,
        },
        totalAmount: 35000000,
    },
    {
        id: 'EMR-2025-0012',
        code: 'HSBA-2025-0012',
        createdDate: '2025-10-07T07:30:00',
        department: 'Khoa Răng Hàm Mặt',
        patientName: 'Đỗ Kim Yến',
        patientId: 'KH-0012',
        patientDob: '1995-01-28',
        patientGender: 'Nữ',
        patientNationalId: '079195001987',
        patientInsurance: '',
        patientPhone: '0912.963.222',
        patientAddress: 'Phường Trung Dũng, TP. Biên Hoà, Đồng Nai',
        doctorName: 'BS. Phạm Thuỷ Tiên',
        examinationDate: '2025-10-07',
        diagnosis: 'Sâu răng composite răng cửa hàm trên (răng 21, 22)',
        icd10: 'K02.1',
        labResults: [],
        imagingResults: [
            { name: 'X-quang quanh chóp răng 21, 22', description: 'Vùng răng cửa hàm trên trái', conclusion: 'Sâu mặt bên răng 21, 22, chưa tổn thương tuỷ' },
        ],
        prescriptions: [],
        signingStatus: SigningStatus.Unsigned,
        signatures: [
            { signerName: 'Phạm Thuỷ Tiên', role: 'Bác sĩ điều trị', status: SigningStatus.Pending },
            { signerName: 'Lê Hoàng Nam', role: 'Trưởng khoa', status: SigningStatus.Unsigned },
        ],
        invoiceStatus: InvoiceStatus.NotCreated,
        totalAmount: 800000,
    },
    {
        id: 'EMR-2025-0013',
        code: 'HSBA-2025-0013',
        createdDate: '2025-10-02T13:00:00',
        department: 'Khoa Phục hình tháo lắp',
        patientName: 'Phan Văn Cường',
        patientId: 'KH-0013',
        patientDob: '1955-11-17',
        patientGender: 'Nam',
        patientNationalId: '079055011765',
        patientInsurance: 'DN-4012345678901',
        patientPhone: '0913.159.333',
        patientAddress: 'Phường Bửu Long, TP. Biên Hoà, Đồng Nai',
        doctorName: 'BS. Đỗ Quang Huy',
        examinationDate: '2025-10-02',
        diagnosis: 'Mất răng toàn hàm hàm trên, làm hàm giả tháo lắp',
        icd10: 'K08.1',
        labResults: [],
        imagingResults: [
            { name: 'X-quang Panorama', description: 'Toàn cảnh hai hàm', conclusion: 'Mất toàn bộ răng hàm trên, xương sùng độ III' },
        ],
        prescriptions: [],
        signingStatus: SigningStatus.Pending,
        signatures: [
            { signerName: 'Đỗ Quang Huy', role: 'Bác sĩ điều trị', signedDate: '2025-10-02T16:00:00', status: SigningStatus.Signed },
            { signerName: 'Lê Hoàng Nam', role: 'Trưởng khoa', status: SigningStatus.Pending },
        ],
        invoiceStatus: InvoiceStatus.NotCreated,
        totalAmount: 8500000,
    },
    {
        id: 'EMR-2025-0014',
        code: 'HSBA-2025-0014',
        createdDate: '2025-09-30T09:30:00',
        department: 'Khoa Chỉnh nha',
        patientName: 'Nguyễn Minh Anh',
        patientId: 'KH-0014',
        patientDob: '2010-04-25',
        patientGender: 'Nữ',
        patientNationalId: '',
        patientInsurance: '',
        patientPhone: '0914.357.444',
        patientAddress: 'Phường Tân Mai, TP. Biên Hoà, Đồng Nai',
        doctorName: 'BS. Nguyễn Khánh Linh',
        examinationDate: '2025-09-30',
        diagnosis: 'Lệch lạc khớp cắn hạng I, chen chúc răng cửa hai hàm',
        icd10: 'K07.3',
        labResults: [],
        imagingResults: [
            { name: 'X-quang sọ nghiêng (Cephalometric)', description: 'Phân tích khớp cắn', conclusion: 'Góc ANB = 3°, hạng I, chen chúc 8mm hàm trên' },
        ],
        prescriptions: [],
        signingStatus: SigningStatus.Signed,
        signatures: [
            { signerName: 'Nguyễn Khánh Linh', role: 'Bác sĩ điều trị', signedDate: '2025-09-30T11:00:00', status: SigningStatus.Signed },
            { signerName: 'Lê Hoàng Nam', role: 'Trưởng khoa', signedDate: '2025-09-30T14:00:00', status: SigningStatus.Signed },
        ],
        invoiceStatus: InvoiceStatus.Issued,
        invoiceInfo: {
            invoiceNumber: 'HDDT-2025-0014',
            issuedDate: '2025-09-30T15:00:00',
            taxCode: '3603kkkkkk',
            totalAmount: 40000000,
        },
        totalAmount: 40000000,
    },
    {
        id: 'EMR-2025-0015',
        code: 'HSBA-2025-0015',
        createdDate: '2025-10-06T16:30:00',
        department: 'Khoa Tiểu phẩm ngoại trú',
        patientName: 'Tô Thị Hồng Nhung',
        patientId: 'KH-0015',
        patientDob: '1998-08-08',
        patientGender: 'Nữ',
        patientNationalId: '079198008888',
        patientInsurance: '',
        patientPhone: '0915.579.666',
        patientAddress: 'Phường Thanh Bình, TP. Biên Hoà, Đồng Nai',
        doctorName: 'BS. Trần Minh Quân',
        examinationDate: '2025-10-06',
        diagnosis: 'Nhổ răng khôn mọc ngầm (răng 48) do đau tái phát nhiều lần',
        icd10: 'K01.1',
        labResults: [
            { name: 'Đông máu cơ bản', result: 'Bình thường', reference: '', unit: '' },
        ],
        imagingResults: [
            { name: 'X-quang Panorama', description: 'Toàn cảnh hai hàm', conclusion: 'Răng 48 mọc ngầm ngang, chèn ép răng 47' },
        ],
        prescriptions: [
            { medicineName: 'Amoxicillin 500mg', dosage: 'Sáng 1 viên, Chiều 1 viên', quantity: 14, unit: 'viên' },
            { medicineName: 'Ibuprofen 400mg', dosage: 'Uống khi đau, sau ăn', quantity: 14, unit: 'viên' },
        ],
        signingStatus: SigningStatus.Pending,
        signatures: [
            { signerName: 'Trần Minh Quân', role: 'Bác sĩ điều trị', signedDate: '2025-10-06T18:00:00', status: SigningStatus.Signed },
            { signerName: 'Lê Hoàng Nam', role: 'Trưởng khoa', status: SigningStatus.Pending },
        ],
        invoiceStatus: InvoiceStatus.Created,
        invoiceInfo: {
            invoiceNumber: 'HDDT-2025-0015',
            issuedDate: '2025-10-07T08:30:00',
            totalAmount: 3800000,
        },
        totalAmount: 3800000,
    },
];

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