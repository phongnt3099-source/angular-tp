import { mergeMap as _observableMergeMap, catchError as _observableCatch } from 'rxjs/operators';
import { Observable, throwError as _observableThrow, of as _observableOf } from 'rxjs';
import { Injectable, Inject, Optional } from '@angular/core';
import { HttpClient, HttpHeaders, HttpResponse, HttpResponseBase } from '@angular/common/http';
import { API_BASE_URL } from './service-proxies';

function blobToText(blob: any): Observable<string> {
    return new Observable<string>((observer: any) => {
        if (!blob) {
            observer.next("");
            observer.complete();
        } else {
            let reader = new FileReader();
            reader.onload = event => {
                observer.next((<any>event.target).result);
                observer.complete();
            };
            reader.readAsText(blob);
        }
    });
}

function throwException(message: string, status: number, response: string, headers: { [key: string]: any; }, result?: any): Observable<any> {
    return _observableThrow(new Error(message));
}

// =================================================================
// DTOs CHO PHIẾU CAM KẾT & CHỮ KÝ ĐIỆN TỬ
// =================================================================

export class ProcedureRiskDto {
    riskId!: string;
    groupId!: string;
    riskCategory!: string;
    riskSeverity!: string;
    riskTitle!: string;
    riskDescription!: string;
    isMandatory!: boolean;
    isAutoChecked!: boolean;
    lstOdr!: number;
    isSelected!: boolean;

    constructor(data?: any) {
        if (data) {
            for (const prop in data) {
                if (data.hasOwnProperty(prop)) {
                    (this as any)[prop] = data[prop];
                }
            }
        }
    }

    static fromJS(data: any): ProcedureRiskDto {
        data = typeof data === 'object' ? data : {};
        const result = new ProcedureRiskDto();
        result.init(data);
        return result;
    }

    init(data?: any) {
        if (data) {
            this.riskId = data['riskId'] || data['RISK_ID'];
            this.groupId = data['groupId'] || data['GROUP_ID'];
            this.riskCategory = data['riskCategory'] || data['RISK_CATEGORY'];
            this.riskSeverity = data['riskSeverity'] || data['RISK_SEVERITY'];
            this.riskTitle = data['riskTitle'] || data['RISK_TITLE'];
            this.riskDescription = data['riskDescription'] || data['RISK_DESCRIPTION'];
            this.isMandatory = data['isMandatory'] !== undefined ? data['isMandatory'] : data['IS_MANDATORY'];
            this.isAutoChecked = data['isAutoChecked'] !== undefined ? data['isAutoChecked'] : data['IS_AUTO_CHECKED'];
            this.lstOdr = data['lstOdr'] || data['LSTODR'];
            this.isSelected = data['isSelected'] !== undefined ? data['isSelected'] : false;
        }
    }
}

export class ProcedureDetailSignItem {
    treatmentDetailId!: string;
    procedureName!: string;
    relevantTeeth?: string;
    documentContent!: string;

    constructor(data?: any) {
        if (data) {
            for (const prop in data) {
                if (data.hasOwnProperty(prop)) {
                    (this as any)[prop] = data[prop];
                }
            }
        }
    }
}

export class SaveSignedDocumentBatchInput {
    exmId!: string;
    patientId!: string;
    doctorId?: string;
    patientSignatureData!: string;
    signerName!: string;
    signerRelationship?: string = 'SELF';
    signerCccd?: string;
    signerPhone?: string;
    signerIp?: string;
    isDoctorVerified: boolean = true;
    items!: ProcedureDetailSignItem[];

    constructor(data?: any) {
        if (data) {
            for (const prop in data) {
                if (data.hasOwnProperty(prop)) {
                    (this as any)[prop] = data[prop];
                }
            }
        }
    }
}

export class SignedDocumentBatchResultDto {
    tD_ID!: string;
    docId!: string;
    result!: string;
    errorDesc?: string;

    constructor(data?: any) {
        if (data) {
            for (const prop in data) {
                if (data.hasOwnProperty(prop)) {
                    (this as any)[prop] = data[prop];
                }
            }
        }
    }

    static fromJS(data: any): SignedDocumentBatchResultDto {
        data = typeof data === 'object' ? data : {};
        const result = new SignedDocumentBatchResultDto();
        result.init(data);
        return result;
    }

    init(data?: any) {
        if (data) {
            this.tD_ID = data['tD_ID'] || data['TD_ID'];
            this.docId = data['docId'] || data['DOC_ID'];
            this.result = data['result'] || data['Result'];
            this.errorDesc = data['errorDesc'] || data['ErrorDesc'];
        }
    }
}

export class MedSignedDocumentDto {
    id!: string;
    docId!: string;
    exmId!: string;
    tenantId?: number;
    treatmentDetailId?: string;
    treatmentName?: string;
    patientId!: string;
    patientName!: string;
    patientPhone?: string;
    patientCccd?: string;
    patientDob?: Date;
    patientGender?: string;
    patientAddress?: string;
    doctorId?: string;
    doctorName?: string;
    docType!: string;
    diagnosis?: string;
    docTitle!: string;
    relevantTeeth?: string;
    documentContent?: string;
    patientSignatureData!: string;
    patientSignedDt!: Date;
    signerName!: string;
    signerRelationship?: string;
    signerCccd?: string;
    signerPhone?: string;
    signerIp?: string;
    isDoctorVerified!: boolean;
    doctorSignedDt?: Date;
    doctorSignatureData?: string;
    sha256Hash!: string;
    storagePath?: string;
    docStatus!: string;
    createDt!: Date;

    constructor(data?: any) {
        if (data) {
            for (const prop in data) {
                if (data.hasOwnProperty(prop)) {
                    (this as any)[prop] = data[prop];
                }
            }
        }
    }

    static fromJS(data: any): MedSignedDocumentDto {
        data = typeof data === 'object' ? data : {};
        const result = new MedSignedDocumentDto();
        result.init(data);
        return result;
    }

    init(data?: any) {
        if (data) {
            this.id = data['id'] || data['DOC_ID'] || data['docId'];
            this.docId = data['docId'] || data['DOC_ID'] || data['id'];
            this.exmId = data['exmId'] || data['EXM_ID'];
            this.tenantId = data['tenantId'] || data['TENANT_ID'];
            this.treatmentDetailId = data['treatmentDetailId'] || data['TD_ID'];
            this.treatmentName = data['treatmentName'] || data['TREATMENT_NAME'];
            this.patientId = data['patientId'] || data['PATIENT_ID'];
            this.patientName = data['patientName'] || data['PATIENT_NAME'];
            this.patientPhone = data['patientPhone'] || data['PATIENT_PHONE'];
            this.patientCccd = data['patientCccd'] || data['PATIENT_CCCD'];
            this.patientDob = data['patientDob'] ? new Date(data['patientDob']) : undefined;
            this.patientGender = data['patientGender'] || data['PATIENT_GENDER'];
            this.patientAddress = data['patientAddress'] || data['PATIENT_ADDRESS'];
            this.doctorId = data['doctorId'] || data['DOCTOR_ID'];
            this.doctorName = data['doctorName'] || data['DOCTOR_NAME'];
            this.docType = data['docType'] || data['DOC_TYPE'];
            this.diagnosis = data['diagnosis'] || data['EXM_DIAGNOSIS'];
            this.docTitle = data['docTitle'] || data['DOC_TITLE'];
            this.relevantTeeth = data['relevantTeeth'] || data['RELEVANT_TEETH'];
            this.documentContent = data['documentContent'] || data['DOCUMENT_CONTENT'];
            this.patientSignatureData = data['patientSignatureData'] || data['PATIENT_SIGNATURE_DATA'];
            this.patientSignedDt = data['patientSignedDt'] ? new Date(data['patientSignedDt']) : new Date();
            this.signerName = data['signerName'] || data['SIGNER_NAME'];
            this.signerRelationship = data['signerRelationship'] || data['SIGNER_RELATIONSHIP'];
            this.signerCccd = data['signerCccd'] || data['SIGNER_CCCD'];
            this.signerPhone = data['signerPhone'] || data['SIGNER_PHONE'];
            this.signerIp = data['signerIp'] || data['SIGNER_IP'];
            this.isDoctorVerified = data['isDoctorVerified'] !== undefined ? data['isDoctorVerified'] : true;
            this.doctorSignedDt = data['doctorSignedDt'] ? new Date(data['doctorSignedDt']) : undefined;
            this.doctorSignatureData = data['doctorSignatureData'] || data['DOCTOR_SIGNATURE_DATA'];
            this.sha256Hash = data['sha256Hash'] || data['SHA256_HASH'];
            this.storagePath = data['storagePath'] || data['STORAGE_PATH'];
            this.docStatus = data['docStatus'] || data['DOC_STATUS'];
            this.createDt = data['createDt'] ? new Date(data['createDt']) : new Date();
        }
    }
}

export class FileDownloadDto {
    fileName!: string;
    fileBytes!: string;

    static fromJS(data: any): FileDownloadDto {
        data = typeof data === 'object' ? data : {};
        const result = new FileDownloadDto();
        result.fileName = data['fileName'];
        result.fileBytes = data['fileBytes'];
        return result;
    }
}

export class CreateQrSignSessionInput {
    exmId!: string;
    patientId!: string;
    doctorId?: string;
    consentPayloadJson!: string;

    constructor(data?: any) {
        if (data) {
            for (const prop in data) {
                if (data.hasOwnProperty(prop)) {
                    (this as any)[prop] = data[prop];
                }
            }
        }
    }
}

export class CreateQrSignSessionOutput {
    sessionId!: string;
    pinCode!: string;
    expireSeconds!: number;

    static fromJS(data: any): CreateQrSignSessionOutput {
        data = typeof data === 'object' ? data : {};
        const result = new CreateQrSignSessionOutput();
        result.sessionId = data['sessionId'];
        result.pinCode = data['pinCode'];
        result.expireSeconds = data['expireSeconds'];
        return result;
    }
}

export class QrQuickSignSessionPublicOutput {
    sessionId!: string;
    exmId!: string;
    patientId!: string;
    doctorId?: string;
    consentPayloadJson!: string;
    remainingSeconds!: number;

    static fromJS(data: any): QrQuickSignSessionPublicOutput {
        data = typeof data === 'object' ? data : {};
        const result = new QrQuickSignSessionPublicOutput();
        result.sessionId = data['sessionId'];
        result.exmId = data['exmId'];
        result.patientId = data['patientId'];
        result.doctorId = data['doctorId'];
        result.consentPayloadJson = data['consentPayloadJson'];
        result.remainingSeconds = data['remainingSeconds'];
        return result;
    }
}

export class SubmitQrSignatureInput {
    sessionId!: string;
    pinCode?: string;
    isRefused: boolean = false;
    refusalReason?: string;
    signatureImage?: string;
    signerName?: string;
    signerRelationship?: string;
    signerCccd?: string;
    signerPhone?: string;

    constructor(data?: any) {
        if (data) {
            for (const prop in data) {
                if (data.hasOwnProperty(prop)) {
                    (this as any)[prop] = data[prop];
                }
            }
        }
    }
}

export class QrSignStatusOutput {
    sessionId!: string;
    isSigned: boolean = false;
    isRefused: boolean = false;
    refusalReason?: string;
    isExpired: boolean = false;
    signatureImage?: string;
    signerName?: string;
    signerRelationship?: string;
    signerCccd?: string;
    signerPhone?: string;
    signedAt?: Date;

    static fromJS(data: any): QrSignStatusOutput {
        data = typeof data === 'object' ? data : {};
        const result = new QrSignStatusOutput();
        result.sessionId = data['sessionId'];
        result.isSigned = !!data['isSigned'];
        result.isRefused = !!data['isRefused'];
        result.refusalReason = data['refusalReason'];
        result.isExpired = !!data['isExpired'];
        result.signatureImage = data['signatureImage'];
        result.signerName = data['signerName'];
        result.signerRelationship = data['signerRelationship'];
        result.signerCccd = data['signerCccd'];
        result.signerPhone = data['signerPhone'];
        result.signedAt = data['signedAt'] ? new Date(data['signedAt']) : undefined;
        return result;
    }
}

// =================================================================
// MED CONSENT SERVICE PROXY
// =================================================================

@Injectable()
export class MedConsentServiceProxy {
    private http: HttpClient;
    private baseUrl: string;
    protected jsonParseReviver: ((key: string, value: any) => any) | undefined = undefined;

    constructor(@Inject(HttpClient) http: HttpClient, @Optional() @Inject(API_BASE_URL) baseUrl?: string) {
        this.http = http;
        this.baseUrl = baseUrl ?? '';
    }

    /**
     * Lấy danh mục rủi ro của thủ thuật theo mã khám và mã khách hàng
     */
    getConsentRisks(exmId: string | undefined, cusId: string | undefined): Observable<ProcedureRiskDto[]> {
        let url_ = this.baseUrl + '/api/services/app/MedConsent/GetConsentRisks?';
        if (exmId !== undefined && exmId !== null) {
            url_ += 'ExmId=' + encodeURIComponent('' + exmId) + '&';
        }
        if (cusId !== undefined && cusId !== null) {
            url_ += 'CusId=' + encodeURIComponent('' + cusId) + '&';
        }
        url_ = url_.replace(/[?&]$/, '');

        const options_: any = {
            observe: 'response',
            responseType: 'blob',
            headers: new HttpHeaders({
                'Accept': 'text/plain'
            })
        };

        return this.http.request('get', url_, options_).pipe(_observableMergeMap((response_: any) => {
            return this.processGetConsentRisks(response_);
        })).pipe(_observableCatch((response_: any) => {
            if (response_ instanceof HttpResponseBase) {
                try {
                    return this.processGetConsentRisks(response_ as any);
                } catch (e) {
                    return _observableThrow(e) as any as Observable<ProcedureRiskDto[]>;
                }
            } else {
                return _observableThrow(response_) as any as Observable<ProcedureRiskDto[]>;
            }
        }));
    }

    protected processGetConsentRisks(response: HttpResponseBase): Observable<ProcedureRiskDto[]> {
        const status = response.status;
        const responseBlob = response instanceof HttpResponse ? response.body :
            (response as any).error instanceof Blob ? (response as any).error : undefined;

        const _headers: any = {};
        if (response.headers) {
            for (const key of response.headers.keys()) {
                _headers[key] = response.headers.get(key);
            }
        }
        if (status === 200) {
            return blobToText(responseBlob).pipe(_observableMergeMap((_responseText: string) => {
                let resultData200 = _responseText === '' ? null : JSON.parse(_responseText, this.jsonParseReviver);
                const rawItems = resultData200?.result || resultData200;
                let result200: ProcedureRiskDto[] = [];
                if (Array.isArray(rawItems)) {
                    result200 = rawItems.map((item: any) => ProcedureRiskDto.fromJS(item));
                }
                return _observableOf(result200);
            }));
        } else if (status !== 200 && status !== 204) {
            return blobToText(responseBlob).pipe(_observableMergeMap((_responseText: string) => {
                return throwException('An unexpected server error occurred.', status, _responseText, _headers);
            }));
        }
        return _observableOf([] as any);
    }

    /**
     * Lưu chữ ký cam kết đơn lẻ
     */
    saveSignedDocument(body: any): Observable<string> {
        let url_ = this.baseUrl + '/api/services/app/MedConsent/SaveSignedDocument';
        url_ = url_.replace(/[?&]$/, '');

        const content_ = JSON.stringify(body);
        const options_: any = {
            body: content_,
            observe: 'response',
            responseType: 'blob',
            headers: new HttpHeaders({
                'Content-Type': 'application/json-patch+json',
                'Accept': 'text/plain'
            })
        };

        return this.http.request('post', url_, options_).pipe(_observableMergeMap((response_: any) => {
            return this.processSaveSignedDocument(response_);
        })).pipe(_observableCatch((response_: any) => {
            if (response_ instanceof HttpResponseBase) {
                try {
                    return this.processSaveSignedDocument(response_ as any);
                } catch (e) {
                    return _observableThrow(e) as any as Observable<string>;
                }
            } else {
                return _observableThrow(response_) as any as Observable<string>;
            }
        }));
    }

    protected processSaveSignedDocument(response: HttpResponseBase): Observable<string> {
        const status = response.status;
        const responseBlob = response instanceof HttpResponse ? response.body :
            (response as any).error instanceof Blob ? (response as any).error : undefined;

        const _headers: any = {};
        if (response.headers) {
            for (const key of response.headers.keys()) {
                _headers[key] = response.headers.get(key);
            }
        }
        if (status === 200) {
            return blobToText(responseBlob).pipe(_observableMergeMap((_responseText: string) => {
                let resultData200 = _responseText === '' ? null : JSON.parse(_responseText, this.jsonParseReviver);
                const result200 = resultData200?.result !== undefined ? resultData200.result : resultData200;
                return _observableOf(result200);
            }));
        } else if (status !== 200 && status !== 204) {
            return blobToText(responseBlob).pipe(_observableMergeMap((_responseText: string) => {
                return throwException('An unexpected server error occurred.', status, _responseText, _headers);
            }));
        }
        return _observableOf(null as any);
    }

    /**
     * Lưu chữ ký cam kết hàng loạt (Batch)
     */
    saveSignedDocumentBatch(body: SaveSignedDocumentBatchInput | undefined): Observable<SignedDocumentBatchResultDto[]> {
        let url_ = this.baseUrl + '/api/services/app/MedConsent/SaveSignedDocumentBatch';
        url_ = url_.replace(/[?&]$/, '');

        const content_ = JSON.stringify(body);
        const options_: any = {
            body: content_,
            observe: 'response',
            responseType: 'blob',
            headers: new HttpHeaders({
                'Content-Type': 'application/json-patch+json',
                'Accept': 'text/plain'
            })
        };

        return this.http.request('post', url_, options_).pipe(_observableMergeMap((response_: any) => {
            return this.processSaveSignedDocumentBatch(response_);
        })).pipe(_observableCatch((response_: any) => {
            if (response_ instanceof HttpResponseBase) {
                try {
                    return this.processSaveSignedDocumentBatch(response_ as any);
                } catch (e) {
                    return _observableThrow(e) as any as Observable<SignedDocumentBatchResultDto[]>;
                }
            } else {
                return _observableThrow(response_) as any as Observable<SignedDocumentBatchResultDto[]>;
            }
        }));
    }

    protected processSaveSignedDocumentBatch(response: HttpResponseBase): Observable<SignedDocumentBatchResultDto[]> {
        const status = response.status;
        const responseBlob = response instanceof HttpResponse ? response.body :
            (response as any).error instanceof Blob ? (response as any).error : undefined;

        const _headers: any = {};
        if (response.headers) {
            for (const key of response.headers.keys()) {
                _headers[key] = response.headers.get(key);
            }
        }
        if (status === 200) {
            return blobToText(responseBlob).pipe(_observableMergeMap((_responseText: string) => {
                let resultData200 = _responseText === '' ? null : JSON.parse(_responseText, this.jsonParseReviver);
                const rawItems = resultData200?.result || resultData200;
                let result200: SignedDocumentBatchResultDto[] = [];
                if (Array.isArray(rawItems)) {
                    result200 = rawItems.map((item: any) => SignedDocumentBatchResultDto.fromJS(item));
                }
                return _observableOf(result200);
            }));
        } else if (status !== 200 && status !== 204) {
            return blobToText(responseBlob).pipe(_observableMergeMap((_responseText: string) => {
                return throwException('An unexpected server error occurred.', status, _responseText, _headers);
            }));
        }
        return _observableOf([] as any);
    }

    /**
     * Lấy thông tin chứng từ ký theo DOC_ID
     */
    getSignedDocumentById(docId: string | undefined): Observable<MedSignedDocumentDto> {
        let url_ = this.baseUrl + '/api/services/app/MedConsent/GetSignedDocumentById?';
        if (docId !== undefined && docId !== null) {
            url_ += 'docId=' + encodeURIComponent('' + docId) + '&';
        }
        url_ = url_.replace(/[?&]$/, '');

        const options_: any = {
            observe: 'response',
            responseType: 'blob',
            headers: new HttpHeaders({
                'Accept': 'text/plain'
            })
        };

        return this.http.request('get', url_, options_).pipe(_observableMergeMap((response_: any) => {
            return this.processGetSignedDocumentById(response_);
        })).pipe(_observableCatch((response_: any) => {
            if (response_ instanceof HttpResponseBase) {
                try {
                    return this.processGetSignedDocumentById(response_ as any);
                } catch (e) {
                    return _observableThrow(e) as any as Observable<MedSignedDocumentDto>;
                }
            } else {
                return _observableThrow(response_) as any as Observable<MedSignedDocumentDto>;
            }
        }));
    }

    protected processGetSignedDocumentById(response: HttpResponseBase): Observable<MedSignedDocumentDto> {
        const status = response.status;
        const responseBlob = response instanceof HttpResponse ? response.body :
            (response as any).error instanceof Blob ? (response as any).error : undefined;

        const _headers: any = {};
        if (response.headers) {
            for (const key of response.headers.keys()) {
                _headers[key] = response.headers.get(key);
            }
        }
        if (status === 200) {
            return blobToText(responseBlob).pipe(_observableMergeMap((_responseText: string) => {
                let resultData200 = _responseText === '' ? null : JSON.parse(_responseText, this.jsonParseReviver);
                const rawObj = resultData200?.result || resultData200;
                const result200 = MedSignedDocumentDto.fromJS(rawObj);
                return _observableOf(result200);
            }));
        } else if (status !== 200 && status !== 204) {
            return blobToText(responseBlob).pipe(_observableMergeMap((_responseText: string) => {
                return throwException('An unexpected server error occurred.', status, _responseText, _headers);
            }));
        }
        return _observableOf(null as any);
    }

    /**
     * Tải file PDF phiếu cam kết
     */
    downloadConsentPdf(docId: string | undefined): Observable<FileDownloadDto> {
        let url_ = this.baseUrl + '/api/services/app/MedConsent/DownloadConsentPdf?';
        if (docId !== undefined && docId !== null) {
            url_ += 'docId=' + encodeURIComponent('' + docId) + '&';
        }
        url_ = url_.replace(/[?&]$/, '');

        const options_: any = {
            observe: 'response',
            responseType: 'blob',
            headers: new HttpHeaders({
                'Accept': 'text/plain'
            })
        };

        return this.http.request('get', url_, options_).pipe(_observableMergeMap((response_: any) => {
            return this.processDownloadConsentPdf(response_);
        })).pipe(_observableCatch((response_: any) => {
            if (response_ instanceof HttpResponseBase) {
                try {
                    return this.processDownloadConsentPdf(response_ as any);
                } catch (e) {
                    return _observableThrow(e) as any as Observable<FileDownloadDto>;
                }
            } else {
                return _observableThrow(response_) as any as Observable<FileDownloadDto>;
            }
        }));
    }

    protected processDownloadConsentPdf(response: HttpResponseBase): Observable<FileDownloadDto> {
        const status = response.status;
        const responseBlob = response instanceof HttpResponse ? response.body :
            (response as any).error instanceof Blob ? (response as any).error : undefined;

        const _headers: any = {};
        if (response.headers) {
            for (const key of response.headers.keys()) {
                _headers[key] = response.headers.get(key);
            }
        }
        if (status === 200) {
            return blobToText(responseBlob).pipe(_observableMergeMap((_responseText: string) => {
                let resultData200 = _responseText === '' ? null : JSON.parse(_responseText, this.jsonParseReviver);
                const rawObj = resultData200?.result || resultData200;
                const result200 = FileDownloadDto.fromJS(rawObj);
                return _observableOf(result200);
            }));
        } else if (status !== 200 && status !== 204) {
            return blobToText(responseBlob).pipe(_observableMergeMap((_responseText: string) => {
                return throwException('An unexpected server error occurred.', status, _responseText, _headers);
            }));
        }
        return _observableOf(null as any);
    }

    /**
     * Bác sĩ tạo phiên ký quét mã QR trên điện thoại
     */
    createQrSignSession(body: CreateQrSignSessionInput | undefined): Observable<CreateQrSignSessionOutput> {
        let url_ = this.baseUrl + '/api/services/app/MedConsent/CreateQrSignSession';
        url_ = url_.replace(/[?&]$/, '');

        const content_ = JSON.stringify(body);
        const options_: any = {
            body: content_,
            observe: 'response',
            responseType: 'blob',
            headers: new HttpHeaders({
                'Content-Type': 'application/json-patch+json',
                'Accept': 'text/plain'
            })
        };

        return this.http.request('post', url_, options_).pipe(_observableMergeMap((response_: any) => {
            return this.processCreateQrSignSession(response_);
        })).pipe(_observableCatch((response_: any) => {
            if (response_ instanceof HttpResponseBase) {
                try {
                    return this.processCreateQrSignSession(response_ as any);
                } catch (e) {
                    return _observableThrow(e) as any as Observable<CreateQrSignSessionOutput>;
                }
            } else {
                return _observableThrow(response_) as any as Observable<CreateQrSignSessionOutput>;
            }
        }));
    }

    protected processCreateQrSignSession(response: HttpResponseBase): Observable<CreateQrSignSessionOutput> {
        const status = response.status;
        const responseBlob = response instanceof HttpResponse ? response.body :
            (response as any).error instanceof Blob ? (response as any).error : undefined;

        const _headers: any = {};
        if (response.headers) {
            for (const key of response.headers.keys()) {
                _headers[key] = response.headers.get(key);
            }
        }
        if (status === 200) {
            return blobToText(responseBlob).pipe(_observableMergeMap((_responseText: string) => {
                let resultData200 = _responseText === '' ? null : JSON.parse(_responseText, this.jsonParseReviver);
                const rawObj = resultData200?.result || resultData200;
                const result200 = CreateQrSignSessionOutput.fromJS(rawObj);
                return _observableOf(result200);
            }));
        } else if (status !== 200 && status !== 204) {
            return blobToText(responseBlob).pipe(_observableMergeMap((_responseText: string) => {
                return throwException('An unexpected server error occurred.', status, _responseText, _headers);
            }));
        }
        return _observableOf(null as any);
    }

    /**
     * Bệnh nhân quét mã QR và tải dữ liệu phiên ký
     */
    getQrSignSession(sessionId: string | undefined, pinCode: string | undefined): Observable<QrQuickSignSessionPublicOutput> {
        let url_ = this.baseUrl + '/api/services/app/MedConsent/GetQrSignSession?';
        if (sessionId !== undefined && sessionId !== null) {
            url_ += 'sessionId=' + encodeURIComponent('' + sessionId) + '&';
        }
        if (pinCode !== undefined && pinCode !== null) {
            url_ += 'pinCode=' + encodeURIComponent('' + pinCode) + '&';
        }
        url_ = url_.replace(/[?&]$/, '');

        const options_: any = {
            observe: 'response',
            responseType: 'blob',
            headers: new HttpHeaders({
                'Accept': 'text/plain'
            })
        };

        return this.http.request('get', url_, options_).pipe(_observableMergeMap((response_: any) => {
            return this.processGetQrSignSession(response_);
        })).pipe(_observableCatch((response_: any) => {
            if (response_ instanceof HttpResponseBase) {
                try {
                    return this.processGetQrSignSession(response_ as any);
                } catch (e) {
                    return _observableThrow(e) as any as Observable<QrQuickSignSessionPublicOutput>;
                }
            } else {
                return _observableThrow(response_) as any as Observable<QrQuickSignSessionPublicOutput>;
            }
        }));
    }

    protected processGetQrSignSession(response: HttpResponseBase): Observable<QrQuickSignSessionPublicOutput> {
        const status = response.status;
        const responseBlob = response instanceof HttpResponse ? response.body :
            (response as any).error instanceof Blob ? (response as any).error : undefined;

        const _headers: any = {};
        if (response.headers) {
            for (const key of response.headers.keys()) {
                _headers[key] = response.headers.get(key);
            }
        }
        if (status === 200) {
            return blobToText(responseBlob).pipe(_observableMergeMap((_responseText: string) => {
                let resultData200 = _responseText === '' ? null : JSON.parse(_responseText, this.jsonParseReviver);
                const rawObj = resultData200?.result || resultData200;
                const result200 = QrQuickSignSessionPublicOutput.fromJS(rawObj);
                return _observableOf(result200);
            }));
        } else if (status !== 200 && status !== 204) {
            return blobToText(responseBlob).pipe(_observableMergeMap((_responseText: string) => {
                return throwException('An unexpected server error occurred.', status, _responseText, _headers);
            }));
        }
        return _observableOf(null as any);
    }

    /**
     * Khách hàng gửi chữ ký hoặc từ chối ký từ xa qua điện thoại
     */
    submitQrSignature(body: SubmitQrSignatureInput | undefined): Observable<boolean> {
        let url_ = this.baseUrl + '/api/services/app/MedConsent/SubmitQrSignature';
        url_ = url_.replace(/[?&]$/, '');

        const content_ = JSON.stringify(body);
        const options_: any = {
            body: content_,
            observe: 'response',
            responseType: 'blob',
            headers: new HttpHeaders({
                'Content-Type': 'application/json-patch+json',
                'Accept': 'text/plain'
            })
        };

        return this.http.request('post', url_, options_).pipe(_observableMergeMap((response_: any) => {
            return this.processSubmitQrSignature(response_);
        })).pipe(_observableCatch((response_: any) => {
            if (response_ instanceof HttpResponseBase) {
                try {
                    return this.processSubmitQrSignature(response_ as any);
                } catch (e) {
                    return _observableThrow(e) as any as Observable<boolean>;
                }
            } else {
                return _observableThrow(response_) as any as Observable<boolean>;
            }
        }));
    }

    protected processSubmitQrSignature(response: HttpResponseBase): Observable<boolean> {
        const status = response.status;
        const responseBlob = response instanceof HttpResponse ? response.body :
            (response as any).error instanceof Blob ? (response as any).error : undefined;

        const _headers: any = {};
        if (response.headers) {
            for (const key of response.headers.keys()) {
                _headers[key] = response.headers.get(key);
            }
        }
        if (status === 200) {
            return blobToText(responseBlob).pipe(_observableMergeMap((_responseText: string) => {
                let resultData200 = _responseText === '' ? null : JSON.parse(_responseText, this.jsonParseReviver);
                const result200 = resultData200?.result !== undefined ? resultData200.result : true;
                return _observableOf(result200);
            }));
        } else if (status !== 200 && status !== 204) {
            return blobToText(responseBlob).pipe(_observableMergeMap((_responseText: string) => {
                return throwException('An unexpected server error occurred.', status, _responseText, _headers);
            }));
        }
        return _observableOf(false as any);
    }

    /**
     * Bác sĩ (PC) hoặc Bệnh nhân (Mobile) kiểm tra trạng thái phiên ký
     */
    getQrSignStatus(sessionId: string | undefined): Observable<QrSignStatusOutput> {
        let url_ = this.baseUrl + '/api/services/app/MedConsent/GetQrSignStatus?';
        if (sessionId !== undefined && sessionId !== null) {
            url_ += 'sessionId=' + encodeURIComponent('' + sessionId) + '&';
        }
        url_ = url_.replace(/[?&]$/, '');

        const options_: any = {
            observe: 'response',
            responseType: 'blob',
            headers: new HttpHeaders({
                'Accept': 'text/plain'
            })
        };

        return this.http.request('get', url_, options_).pipe(_observableMergeMap((response_: any) => {
            return this.processGetQrSignStatus(response_);
        })).pipe(_observableCatch((response_: any) => {
            if (response_ instanceof HttpResponseBase) {
                try {
                    return this.processGetQrSignStatus(response_ as any);
                } catch (e) {
                    return _observableThrow(e) as any as Observable<QrSignStatusOutput>;
                }
            } else {
                return _observableThrow(response_) as any as Observable<QrSignStatusOutput>;
            }
        }));
    }

    protected processGetQrSignStatus(response: HttpResponseBase): Observable<QrSignStatusOutput> {
        const status = response.status;
        const responseBlob = response instanceof HttpResponse ? response.body :
            (response as any).error instanceof Blob ? (response as any).error : undefined;

        const _headers: any = {};
        if (response.headers) {
            for (const key of response.headers.keys()) {
                _headers[key] = response.headers.get(key);
            }
        }
        if (status === 200) {
            return blobToText(responseBlob).pipe(_observableMergeMap((_responseText: string) => {
                let resultData200 = _responseText === '' ? null : JSON.parse(_responseText, this.jsonParseReviver);
                const rawObj = resultData200?.result || resultData200;
                const result200 = QrSignStatusOutput.fromJS(rawObj);
                return _observableOf(result200);
            }));
        } else if (status !== 200 && status !== 204) {
            return blobToText(responseBlob).pipe(_observableMergeMap((_responseText: string) => {
                return throwException('An unexpected server error occurred.', status, _responseText, _headers);
            }));
        }
        return _observableOf(null as any);
    }

    /**
     * Hủy phiên ký hoặc dọn dẹp cache phiên
     */
    invalidateQrSignSession(sessionId: string | undefined): Observable<void> {
        let url_ = this.baseUrl + '/api/services/app/MedConsent/InvalidateQrSignSession?';
        if (sessionId !== undefined && sessionId !== null) {
            url_ += 'sessionId=' + encodeURIComponent('' + sessionId) + '&';
        }
        url_ = url_.replace(/[?&]$/, '');

        const options_: any = {
            observe: 'response',
            responseType: 'blob',
            headers: new HttpHeaders({})
        };

        return this.http.request('post', url_, options_).pipe(_observableMergeMap((response_: any) => {
            return this.processInvalidateQrSignSession(response_);
        })).pipe(_observableCatch((response_: any) => {
            if (response_ instanceof HttpResponseBase) {
                try {
                    return this.processInvalidateQrSignSession(response_ as any);
                } catch (e) {
                    return _observableThrow(e) as any as Observable<void>;
                }
            } else {
                return _observableThrow(response_) as any as Observable<void>;
            }
        }));
    }

    protected processInvalidateQrSignSession(response: HttpResponseBase): Observable<void> {
        const status = response.status;
        const responseBlob = response instanceof HttpResponse ? response.body :
            (response as any).error instanceof Blob ? (response as any).error : undefined;

        const _headers: any = {};
        if (response.headers) {
            for (const key of response.headers.keys()) {
                _headers[key] = response.headers.get(key);
            }
        }
        if (status === 200 || status === 204) {
            return blobToText(responseBlob).pipe(_observableMergeMap(() => {
                return _observableOf(null as any);
            }));
        } else {
            return blobToText(responseBlob).pipe(_observableMergeMap((_responseText: string) => {
                return throwException('An unexpected server error occurred.', status, _responseText, _headers);
            }));
        }
    }
}

// =================================================================
// STUBS CHO ELECTRONIC MEDICAL RECORDS / BKAV INVOICE
// =================================================================
export class BkavCancelInvoiceInput { [key: string]: any; }
export class BkavCreateInvoiceInput { [key: string]: any; }
export class BkavInvoiceDto { [key: string]: any; }
export class BkavInvoiceHistoryDto { [key: string]: any; }
export class BkavInvoiceItemDto { [key: string]: any; }
export class EncounterDetailDto { [key: string]: any; }
export enum InvoiceStatus {
    Draft = 0,
    DRAFT = 0,
    Pending = 1,
    Created = 2,
    Published = 3,
    Cancelled = 4,
    CANCELLED = 4,
    Failed = 5
}
export class MED_RECORD_DETAIL_ENTITY { [key: string]: any; }
export class MED_RECORD_DRAFT_ENTITY { [key: string]: any; }

@Injectable()
export class EMRServiceProxy {
    constructor(@Inject(HttpClient) private http: HttpClient, @Optional() @Inject(API_BASE_URL) private baseUrl?: string) {}
    [key: string]: any;
}
