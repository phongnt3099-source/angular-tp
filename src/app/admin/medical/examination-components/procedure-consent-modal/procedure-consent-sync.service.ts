import { Injectable } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { ProcedureConsentData } from './procedure-consent.types';

export interface ConsentSyncMessage {
  event: 'OPEN_CONSENT_ON_TABLET' | 'CONSENT_SIGNED_SUCCESS' | 'CONSENT_REJECTED';
  payload: ProcedureConsentData;
  sessionId: string;
  senderId?: string;
  timestamp: number;
}

@Injectable({
  providedIn: 'root'
})
export class ProcedureConsentSyncService {
  private readonly CHANNEL_NAME = 'TP_CONSENT_CROSS_DEVICE_CHANNEL';
  private readonly STORAGE_DISPATCH_KEY = 'TP_CONSENT_SYNC_DISPATCH';
  private readonly STORAGE_RESULT_KEY = 'TP_CONSENT_SYNC_RESULT';

  private broadcastChannel: BroadcastChannel | null = null;
  private readonly deviceId: string = 'DEV_' + Math.random().toString(36).substring(2, 9);

  // Subject nhận lệnh mở modal trên Tablet từ PC
  private openModalOnTabletSubject = new Subject<ProcedureConsentData>();
  openModalOnTablet$: Observable<ProcedureConsentData> = this.openModalOnTabletSubject.asObservable();

  // Subject nhận kết quả sau khi khách đã ký từ Tablet hoặc Điện thoại QR
  private consentSignedSuccessSubject = new Subject<ProcedureConsentData>();
  consentSignedSuccess$: Observable<ProcedureConsentData> = this.consentSignedSuccessSubject.asObservable();

  constructor() {
    this.initSyncChannels();
  }

  private initSyncChannels(): void {
    // 1. BroadcastChannel API (cho các tab/cửa sổ/thiết bị cùng origin)
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        this.broadcastChannel = new BroadcastChannel(this.CHANNEL_NAME);
        this.broadcastChannel.onmessage = (event: MessageEvent<ConsentSyncMessage>) => {
          this.handleIncomingMessage(event.data);
        };
      } catch (e) {
        console.warn('BroadcastChannel not supported or error:', e);
      }
    }

    // 2. Storage Event Listener (hoạt động xuyên suốt mọi tab/trình duyệt trên cùng domain)
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (event: StorageEvent) => {
        if (event.key === this.STORAGE_DISPATCH_KEY && event.newValue) {
          try {
            const msg: ConsentSyncMessage = JSON.parse(event.newValue);
            this.handleIncomingMessage(msg);
          } catch (e) {
            console.error('Error parsing dispatch storage message', e);
          }
        } else if (event.key === this.STORAGE_RESULT_KEY && event.newValue) {
          try {
            const msg: ConsentSyncMessage = JSON.parse(event.newValue);
            this.handleIncomingMessage(msg);
          } catch (e) {
            console.error('Error parsing result storage message', e);
          }
        }
      });
    }
  }

  private handleIncomingMessage(msg: ConsentSyncMessage): void {
    if (!msg || msg.senderId === this.deviceId) return; // Bỏ qua tin nhắn do chính thiết bị này phát

    if (msg.event === 'OPEN_CONSENT_ON_TABLET' && msg.payload) {
      this.openModalOnTabletSubject.next(msg.payload);
    } else if (msg.event === 'CONSENT_SIGNED_SUCCESS' && msg.payload) {
      this.consentSignedSuccessSubject.next(msg.payload);
    }
  }

  /**
   * Máy tính gửi lệnh sang Tablet/Điện thoại online cùng tài khoản:
   * "Tự động mở modal ký phiếu cam kết"
   */
  sendToTablet(consentData: ProcedureConsentData): string {
    const sessionId = `TP_SESS_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const message: ConsentSyncMessage = {
      event: 'OPEN_CONSENT_ON_TABLET',
      payload: consentData,
      sessionId: sessionId,
      senderId: this.deviceId,
      timestamp: Date.now()
    };

    // Phát qua BroadcastChannel
    if (this.broadcastChannel) {
      this.broadcastChannel.postMessage(message);
    }

    // Phát qua localStorage để kích hoạt storage event
    try {
      localStorage.setItem(this.STORAGE_DISPATCH_KEY, JSON.stringify(message));
    } catch (e) {
      console.warn('LocalStorage error on sendToTablet', e);
    }

    return sessionId;
  }

  /**
   * Tablet hoặc Điện thoại gửi thông báo về Máy tính:
   * "Khách hàng đã ký xác nhận thành công!"
   */
  notifySignedSuccess(consentData: ProcedureConsentData, sessionId?: string): void {
    const message: ConsentSyncMessage = {
      event: 'CONSENT_SIGNED_SUCCESS',
      payload: consentData,
      sessionId: sessionId || `TP_SESS_${Date.now()}`,
      senderId: this.deviceId,
      timestamp: Date.now()
    };

    if (this.broadcastChannel) {
      this.broadcastChannel.postMessage(message);
    }

    try {
      localStorage.setItem(this.STORAGE_RESULT_KEY, JSON.stringify(message));
      // Cập nhật cả cache lưu trữ của thủ thuật
      localStorage.setItem(`TP_CONSENT_${consentData.treatmentDetailId}`, JSON.stringify(consentData));
    } catch (e) {
      console.warn('LocalStorage error on notifySignedSuccess', e);
    }

    // Bắn sự kiện nội bộ trên chính tab hiện tại nếu cần
    this.consentSignedSuccessSubject.next(consentData);
  }

  /**
   * Tạo URL quét mã QR cho điện thoại khách hàng (KHÔNG CẦN ĐĂNG NHẬP)
   */
  generateQuickSignUrl(consentData: ProcedureConsentData): { fullUrl: string; sessionId: string; pinCode: string } {
    const sessionId = `SESS_${Date.now().toString(36).toUpperCase()}_${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    const pinCode = Math.floor(100000 + Math.random() * 900000).toString(); // Mã 6 số thân thiện

    // Lưu tạm dữ liệu phiên vào localStorage để điện thoại cùng origin hoặc mạng nội bộ có thể truy xuất
    const sessionKey = `TP_QR_SESSION_${sessionId}`;
    const sessionData = {
      sessionId,
      pinCode,
      consentData,
      createdAt: Date.now()
    };

    try {
      localStorage.setItem(sessionKey, JSON.stringify(sessionData));
    } catch (e) {
      console.warn('LocalStorage error on session save', e);
    }

    // Mã hóa dữ liệu gọn gàng để truyền qua URL Query Param (phục vụ điện thoại cá nhân không chung LocalStorage)
    const compactPayload = {
      tdId: consentData.treatmentDetailId,
      exmId: consentData.examinationId,
      pName: consentData.procedureName,
      tooth: consentData.toothNumber || '',
      diag: consentData.diagnosis,
      desc: consentData.treatmentDescription || '',
      patName: consentData.patientName,
      patCode: consentData.patientCode,
      bYear: consentData.birthYear || '',
      addr: consentData.address || '',
      phone: consentData.phone || '',
      docName: consentData.doctorName,
      docCode: consentData.doctorCode || 'BS',
      risks: consentData.risks.filter(r => r.selected).map(r => ({ d: r.description, c: r.category })),
      sess: sessionId
    };

    const jsonStr = JSON.stringify(compactPayload);
    // Mã hóa an toàn URI UTF-8 sang Base64
    const base64Data = btoa(encodeURIComponent(jsonStr).replace(/%([0-9A-F]{2})/g, (_, p1) => String.fromCharCode(parseInt(p1, 16))));

    const baseUrl = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:4200';
    const fullUrl = `${baseUrl}/account/consent-quick-sign?data=${encodeURIComponent(base64Data)}&sess=${sessionId}`;

    return { fullUrl, sessionId, pinCode };
  }

  /**
   * Giải mã dữ liệu khi khách hàng mở link trên điện thoại
   */
  decodeQuickSignData(base64Data: string, sessionId?: string): ProcedureConsentData | null {
    // 1. Thử lấy từ localStorage nếu cùng origin
    if (sessionId) {
      try {
        const cached = localStorage.getItem(`TP_QR_SESSION_${sessionId}`);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed && parsed.consentData) {
            return parsed.consentData;
          }
        }
      } catch (e) {
        // Fallback sang parse URL
      }
    }

    // 2. Giải mã từ Base64 URL param
    if (!base64Data) return null;

    try {
      const decodedStr = decodeURIComponent(Array.prototype.map.call(atob(base64Data), (c: string) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join(''));
      const raw = JSON.parse(decodedStr);

      const risks = (raw.risks || []).map((r: any, idx: number) => ({
        id: `qr_risk_${idx + 1}`,
        description: r.d,
        category: r.c || 'COMMON',
        selected: true
      }));

      const consent: ProcedureConsentData = {
        treatmentDetailId: raw.tdId,
        examinationId: raw.exmId,
        procedureName: raw.pName,
        toothNumber: raw.tooth,
        diagnosis: raw.diag,
        treatmentDescription: raw.desc,
        patientName: raw.patName,
        patientCode: raw.patCode,
        birthYear: raw.bYear,
        address: raw.addr,
        phone: raw.phone,
        confirmationDate: new Date().toISOString(),
        doctorName: raw.docName,
        doctorCode: raw.docCode,
        isDoctorVerified: true, // Vì Bác sĩ đã bấm tạo QR phát cho khách
        risks: risks,
        signerType: 'PATIENT',
        signerName: raw.patName,
        relationship: 'Bản thân',
        signerCccd: '',
        signerPhone: raw.phone,
        isAgreed: false,
        status: 'DOCTOR_VERIFIED',
        isLocked: false
      };

      return consent;
    } catch (e) {
      console.error('Error decoding quick sign data', e);
      return null;
    }
  }
}
