import { HttpBackend, HttpClient, HttpHeaders } from '@angular/common/http';
import { Inject, Injectable, NgZone, OnDestroy, Optional } from '@angular/core';
import { BehaviorSubject, Subject, Subscription, of } from 'rxjs';
import { catchError, exhaustMap, map } from 'rxjs/operators';
import { AppConsts } from '@shared/AppConsts';
import { API_BASE_URL, EMRServiceProxy, MED_RECORD_DRAFT_ENTITY } from '@shared/service-proxies/service-proxies';

export interface EmrPendingSignalRPayload {
    pendingCount?: number;
    reason?: string;
    timestamp?: string;
}

@Injectable({
    providedIn: 'root',
})
export class EmrPendingBadgeService implements OnDestroy {
    private readonly _pendingCount$ = new BehaviorSubject<number>(0);
    readonly pendingCount$ = this._pendingCount$.asObservable();

    private readonly _refreshTrigger$ = new Subject<void>();
    private refreshSub?: Subscription;
    private isInitialized = false;
    private hubBoundConnection: any = null;
    private hubRetryTimer: any = null;
    private fallbackPollTimer: any = null;

    private readonly signalRHandler = (payload: EmrPendingSignalRPayload | number) => {
        this._ngZone.run(() => {
            if (typeof payload === 'number' && !isNaN(payload)) {
                this.setCount(payload);
            } else if (
                typeof payload === 'object' &&
                payload !== null &&
                typeof payload.pendingCount === 'number' &&
                !isNaN(payload.pendingCount)
            ) {
                this.setCount(payload.pendingCount);
            } else {
                this.refresh();
            }
        });
    };

    private readonly signalRConnectedHandler = () => {
        this._ngZone.run(() => {
            this.bindSignalRHub();
            this.refresh();
        });
    };

    private readonly visibilityChangeHandler = () => {
        if (typeof document !== 'undefined' && !document.hidden) {
            this.bindSignalRHub();
            this.refresh();
        }
    };

    private readonly silentHttp: HttpClient;
    private readonly apiBaseUrl: string;
    private useSearchFallback = false;

    constructor(
        private _emrService: EMRServiceProxy,
        private _ngZone: NgZone,
        private _httpBackend: HttpBackend,
        @Optional() @Inject(API_BASE_URL) baseUrl?: string
    ) {
        this.silentHttp = new HttpClient(this._httpBackend);
        this.apiBaseUrl = (baseUrl || AppConsts.remoteServiceBaseUrl || '').replace(/\/$/, '');
    }

    get currentCount(): number {
        return this._pendingCount$.value;
    }

    init(): void {
        if (this.isInitialized) {
            this.bindSignalRHub();
            return;
        }
        this.isInitialized = true;

        this.refreshSub = this._refreshTrigger$
            .pipe(
                exhaustMap(() => this.fetchPendingCount())
            )
            .subscribe((count) => {
                if (typeof count === 'number' && !isNaN(count)) {
                    this.setCount(count);
                }
            });

        // 1. Lắng nghe sự kiện SignalR từ AbpCommonHub
        this.bindSignalRHub();
        if (typeof abp !== 'undefined' && abp?.event?.on) {
            abp.event.on('abp.signalr.connected', this.signalRConnectedHandler);
            abp.event.on('emr.pendingCountChanged', this.signalRHandler);
        }

        // Thử gắn lại nếu AbpCommonHub khởi tạo trễ vài giây sau khi load app
        let retryCount = 0;
        this.hubRetryTimer = setInterval(() => {
            retryCount++;
            if (this.bindSignalRHub() || retryCount >= 10) {
                clearInterval(this.hubRetryTimer);
                this.hubRetryTimer = null;
            }
        }, 1500);

        // 2. Đồng bộ lại khi người dùng quay lại tab
        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', this.visibilityChangeHandler);
        }

        // 3. Lưới an toàn nhẹ (60s/lần khi tab đang mở, phòng trường hợp mạng rớt SignalR)
        this.fallbackPollTimer = setInterval(() => {
            if (typeof document !== 'undefined' && document.hidden) {
                return;
            }
            this.bindSignalRHub();
            this.refresh();
        }, 60000);

        // 4. Nạp số lượng ban đầu
        this.refresh();
    }

    refresh(): void {
        if (!this.isInitialized) {
            this.init();
            return;
        }
        this._refreshTrigger$.next();
    }

    setCount(count: number): void {
        const normalized = Math.max(0, Math.floor(Number(count) || 0));
        if (normalized !== this._pendingCount$.value) {
            this._pendingCount$.next(normalized);
        }
    }

    formatBadgeValue(count: number): string {
        if (count > 99) {
            return '99+';
        }
        return String(count);
    }

    private buildSilentHeaders(): HttpHeaders {
        let headers = new HttpHeaders({
            'Accept': 'application/json, text/plain, */*',
            'X-Requested-With': 'XMLHttpRequest',
        });
        if (typeof abp !== 'undefined') {
            const token = abp?.auth?.getToken?.();
            if (token) {
                headers = headers.set('Authorization', 'Bearer ' + token);
            }
            const tenantId = abp?.multiTenancy?.getTenantIdCookie?.();
            if (tenantId) {
                headers = headers.set(abp.multiTenancy.tenantIdCookieName || 'Abp.TenantId', String(tenantId));
            }
        }
        return headers;
    }

    private fetchPendingCount() {
        if (this.useSearchFallback) {
            return this.fetchPendingCountViaSearch();
        }

        const url = `${this.apiBaseUrl}/api/services/app/EMR/GetPendingCount`;
        return this.silentHttp.get<any>(url, { headers: this.buildSilentHeaders() }).pipe(
            map((res) => {
                const raw = typeof res === 'number' ? res : res?.result;
                return typeof raw === 'number' && !isNaN(raw) ? raw : 0;
            }),
            catchError((err) => {
                if (err?.status === 404) {
                    // Backend chưa restart để nạp endpoint GetPendingCount mới -> chuyển hẳn sang fallback âm thầm
                    this.useSearchFallback = true;
                }
                return this.fetchPendingCountViaSearch();
            })
        );
    }

    private fetchPendingCountViaSearch() {
        const input = new MED_RECORD_DRAFT_ENTITY();
        input.skipCount = 0;
        input.maxResultCount = 1;
        input.invoicE_STATUS = '0';
        const url = `${this.apiBaseUrl}/api/services/app/EMR/MED_RECORD_DRAFT_Search`;
        return this.silentHttp
            .post<any>(url, input, {
                headers: this.buildSilentHeaders().set('Content-Type', 'application/json'),
            })
            .pipe(
                map((res) => res?.result?.totalCount ?? res?.totalCount ?? 0),
                catchError(() => of(this._pendingCount$.value))
            );
    }

    private bindSignalRHub(): boolean {
        const commonHub = (typeof abp !== 'undefined' ? (abp as any)?.signalr?.hubs?.common : null);
        if (!commonHub || typeof commonHub.on !== 'function') {
            return false;
        }
        if (this.hubBoundConnection === commonHub) {
            return true;
        }
        if (this.hubBoundConnection && typeof this.hubBoundConnection.off === 'function') {
            this.hubBoundConnection.off('emrPendingCountChanged', this.signalRHandler);
        }
        commonHub.on('emrPendingCountChanged', this.signalRHandler);
        this.hubBoundConnection = commonHub;
        return true;
    }

    ngOnDestroy(): void {
        this.refreshSub?.unsubscribe();
        if (this.hubRetryTimer) {
            clearInterval(this.hubRetryTimer);
            this.hubRetryTimer = null;
        }
        if (this.fallbackPollTimer) {
            clearInterval(this.fallbackPollTimer);
            this.fallbackPollTimer = null;
        }
        if (this.hubBoundConnection && typeof this.hubBoundConnection.off === 'function') {
            this.hubBoundConnection.off('emrPendingCountChanged', this.signalRHandler);
            this.hubBoundConnection = null;
        }
        if (typeof abp !== 'undefined' && abp?.event?.off) {
            abp.event.off('abp.signalr.connected', this.signalRConnectedHandler);
            abp.event.off('emr.pendingCountChanged', this.signalRHandler);
        }
        if (typeof document !== 'undefined') {
            document.removeEventListener('visibilitychange', this.visibilityChangeHandler);
        }
    }
}
