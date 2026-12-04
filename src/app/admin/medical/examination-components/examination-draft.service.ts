import { Injectable } from '@angular/core';

export interface ExaminationDraftPayload {
  draftKey: string;
  routeUrl: string;
  userId: number;
  savedAt: string;
  patientName: string;
  patientCode: string;
  exmCode?: string;
  invoiceCreationDate: string;
  selectedDoctor: string;
  globalDiscountType: 'VND' | 'PERCENT';
  globalDiscountValue: number;
  examination: {
    exM_ID?: string;
    exM_CODE?: string;
    exM_PATIENT_ID?: string;
    exM_DOCTOR_ID?: string;
    exM_CHIEF_COMPLAINT?: string;
    exM_CLINICAL_SIGNS?: string;
    exM_DIAGNOSIS?: string;
    exM_NOTE?: string;
    exM_PULSE?: number;
    exM_BLOOD_PRESSURE?: string;
    exM_STATUS?: number;
  };
  treatmentDetails: any[];
  treatmentPlanLogs: any[];
  pendingPlanDraft?: any | null;
}

@Injectable({
  providedIn: 'root'
})
export class ExaminationDraftService {
  private readonly DRAFT_PREFIX = 'TP_DENTAL_EXAM_DRAFT_';
  private readonly ACTIVE_POINTER_PREFIX = 'TP_DENTAL_EXAM_ACTIVE_DRAFT_';
  private readonly MAX_DRAFT_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 ngày

  private getDraftStorageKey(userId: number | undefined, draftKey: string): string {
    const uid = userId || 0;
    return `${this.DRAFT_PREFIX}${uid}_${draftKey}`;
  }

  private getActivePointerKey(userId: number | undefined): string {
    const uid = userId || 0;
    return `${this.ACTIVE_POINTER_PREFIX}${uid}`;
  }

  saveDraft(payload: ExaminationDraftPayload): void {
    if (typeof localStorage === 'undefined' || !payload?.draftKey) return;
    try {
      const storageKey = this.getDraftStorageKey(payload.userId, payload.draftKey);
      localStorage.setItem(storageKey, JSON.stringify(payload));
      localStorage.setItem(this.getActivePointerKey(payload.userId), payload.draftKey);
    } catch (err) {
      console.warn('Không thể lưu nháp phiếu khám vào localStorage:', err);
    }
  }

  getDraftByKey(userId: number | undefined, draftKey: string): ExaminationDraftPayload | null {
    if (typeof localStorage === 'undefined' || !draftKey) return null;
    try {
      const storageKey = this.getDraftStorageKey(userId, draftKey);
      const raw = localStorage.getItem(storageKey);
      if (!raw) return null;

      const parsed = JSON.parse(raw) as ExaminationDraftPayload;
      if (!parsed || !parsed.savedAt) return null;

      const ageMs = Date.now() - new Date(parsed.savedAt).getTime();
      if (isNaN(ageMs) || ageMs > this.MAX_DRAFT_AGE_MS) {
        this.clearDraft(userId, draftKey);
        return null;
      }

      return parsed;
    } catch {
      return null;
    }
  }

  getLatestDraft(userId: number | undefined): ExaminationDraftPayload | null {
    if (typeof localStorage === 'undefined') return null;
    try {
      const activeKey = localStorage.getItem(this.getActivePointerKey(userId));
      if (!activeKey) return null;
      return this.getDraftByKey(userId, activeKey);
    } catch {
      return null;
    }
  }

  clearDraft(userId: number | undefined, draftKey?: string): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const pointerKey = this.getActivePointerKey(userId);
      const activeKey = localStorage.getItem(pointerKey);
      const targetKey = draftKey || activeKey;

      if (targetKey) {
        localStorage.removeItem(this.getDraftStorageKey(userId, targetKey));
      }
      if (!draftKey || activeKey === draftKey) {
        localStorage.removeItem(pointerKey);
      }
    } catch (err) {
      console.warn('Lỗi xóa nháp phiếu khám khỏi localStorage:', err);
    }
  }
}
