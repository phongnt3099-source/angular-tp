import { MED_TREATMENT_DETAIL_ENTITY } from '@shared/service-proxies/service-proxies';
import { ProcedureConsentData, ConsentStatus } from './procedure-consent-modal/procedure-consent.types';
import { FdiToothConstants } from '../fdi-tooth.constants';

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
 * Định nghĩa mã hóa danh mục răng theo quy chuẩn quốc tế FDI (đồng bộ từ FdiToothConstants)
 */
export const ADULT_TEETH_UR: number[] = FdiToothConstants.UPPER_RIGHT_PERMANENT.map(Number); // Hàm trên bên phải (Quadrant 1)
export const ADULT_TEETH_UL: number[] = FdiToothConstants.UPPER_LEFT_PERMANENT.map(Number); // Hàm trên bên trái (Quadrant 2)
export const ADULT_TEETH_LL: number[] = FdiToothConstants.LOWER_LEFT_PERMANENT.map(Number); // Hàm dưới bên trái (Quadrant 3)
export const ADULT_TEETH_LR: number[] = FdiToothConstants.LOWER_RIGHT_PERMANENT.map(Number); // Hàm dưới bên phải (Quadrant 4)

export const CHILD_TEETH_UR: number[] = FdiToothConstants.UPPER_RIGHT_DECIDUOUS.map(Number); // Răng sữa hàm trên phải (Quadrant 5)
export const CHILD_TEETH_UL: number[] = FdiToothConstants.UPPER_LEFT_DECIDUOUS.map(Number); // Răng sữa hàm trên trái (Quadrant 6)
export const CHILD_TEETH_LL: number[] = FdiToothConstants.LOWER_LEFT_DECIDUOUS.map(Number); // Răng sữa hàm dưới trái (Quadrant 7)
export const CHILD_TEETH_LR: number[] = FdiToothConstants.LOWER_RIGHT_DECIDUOUS.map(Number); // Răng sữa hàm dưới phải (Quadrant 8)

