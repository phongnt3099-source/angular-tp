/**
 * Định nghĩa kiểu dữ liệu cho Phiếu Đồng Ý Thực Hiện Thủ Thuật Nha Khoa (Informed Consent)
 */

export type RiskCategory = 'COMMON' | 'RARE_SEVERE' | 'PATIENT_SPECIFIC';
export type ConsentStatus = 'NOT_SIGNED' | 'DOCTOR_VERIFIED' | 'SIGNED' | 'REJECTED';
export type ConsentSignerType = 'PATIENT' | 'LEGAL_REPRESENTATIVE';

export interface ProcedureRiskItem {
  id: string;
  description: string;
  category: RiskCategory;
  selected: boolean;
  isCustom?: boolean;
  relatedComorbidity?: string; // Tên bệnh nền liên quan (VD: Đái tháo đường, Máu khó đông, Tăng huyết áp...)
  isMandatory?: boolean;
}

export interface ProcedureGroupRiskTemplate {
  groupId: string;
  groupName: string;
  keywords: string[]; // Các từ khóa để tự động nhận diện từ tên dịch vụ (VD: ["nhổ răng khôn", "tiểu phẫu răng 8", "răng ngầm", "r48", "r38"])
  defaultDescription: string;
  commonRisks: string[];
  rareSevereRisks: string[];
}

export interface ProcedureConsentData {
  id?: string;
  consentCode?: string;
  treatmentDetailId: string;
  examinationId: string;
  procedureName: string;
  toothNumber?: string;
  diagnosis: string;
  treatmentDescription?: string;

  // Thông tin Bác sĩ
  doctorId?: string;
  doctorName: string;
  doctorCode?: string;
  isDoctorVerified: boolean;
  doctorVerifiedAt?: string;
  doctorSignature?: string;

  // Thông tin Bệnh nhân
  patientId?: string;
  patientName: string;
  birthYear?: string | number;
  patientCode: string;
  address?: string;
  phone?: string;
  confirmationDate: string;

  // Danh mục nguy cơ đã duyệt
  risks: ProcedureRiskItem[];

  // Người ký cam kết
  signerType: ConsentSignerType;
  signerName: string;
  relationship?: string;
  signerRelationship?: string;
  signerCccd?: string;
  signerPhone?: string;

  // Chữ ký & Pháp lý
  isAgreed: boolean; // Tích checkbox cam kết
  signatureImage?: string; // Base64 PNG của nét ký cảm ứng
  signedAt?: string;
  status: ConsentStatus;

  // Khi từ chối
  refusalReason?: string;
  refusedAt?: string;

  // Bảo mật & Khóa bất biến
  isLocked: boolean;
  integrityHash?: string;
  documentContent?: string;
  docStatus?: string;
}
