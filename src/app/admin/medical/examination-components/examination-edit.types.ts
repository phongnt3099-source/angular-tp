import { MED_TREATMENT_DETAIL_ENTITY } from '@shared/service-proxies/service-proxies';
import { ProcedureConsentData, ConsentStatus } from './procedure-consent-modal/procedure-consent.types';

/**
 * Mở rộng thực thể chi tiết điều trị phục vụ Binding và tính toán dữ liệu động trên UI
 */
export interface ExtendedTreatmentDetail extends MED_TREATMENT_DETAIL_ENTITY {
  tD_FINAL_PRICE_PER_UNIT: number;
  showDiscountPanel: boolean;
  displayPrice?: string;
  // Quản lý Phiếu đồng ý thủ thuật nha khoa (Informed Consent)
  consentStatus?: ConsentStatus;
  consentData?: ProcedureConsentData;
  consentSignedAt?: string;
  consentRefusalReason?: string;
}

export type ToothQuadrantType = 'ADULT' | 'CHILD';
export type FinancialTriggerSource = 'UNIT_PRICE' | 'DISCOUNT' | 'FINAL_PER_UNIT' | 'QUANTITY';

/**
 * Định nghĩa mã hóa danh mục răng theo quy chuẩn quốc tế FDI
 */
export const ADULT_TEETH_UR = [18, 17, 16, 15, 14, 13, 12, 11]; // Hàm trên bên phải (Quadrant 1)
export const ADULT_TEETH_UL = [21, 22, 23, 24, 25, 26, 27, 28]; // Hàm trên bên trái (Quadrant 2)
export const ADULT_TEETH_LL = [31, 32, 33, 34, 35, 36, 37, 38]; // Hàm dưới bên trái (Quadrant 3)
export const ADULT_TEETH_LR = [48, 47, 46, 45, 44, 43, 42, 41]; // Hàm dưới bên phải (Quadrant 4)

export const CHILD_TEETH_UR = [55, 54, 53, 52, 51]; // Răng sữa hàm trên phải (Quadrant 5)
export const CHILD_TEETH_UL = [61, 62, 63, 64, 65]; // Răng sữa hàm trên trái (Quadrant 6)
export const CHILD_TEETH_LL = [71, 72, 73, 74, 75]; // Răng sữa hàm dưới trái (Quadrant 7)
export const CHILD_TEETH_LR = [85, 84, 83, 82, 81]; // Răng sữa hàm dưới phải (Quadrant 8)

