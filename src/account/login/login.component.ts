import { AbpSessionService } from 'abp-ng2-module';
import { AfterViewInit, Component, Injector, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { accountModuleAnimation } from '@shared/animations/routerTransition';
import { AppComponentBase } from '@shared/common/app-component-base';
import {
    AccountServiceProxy,
    IsTenantAvailableInput,
    IsTenantAvailableOutput,
    SessionServiceProxy,
    TenantAvailabilityState,
    UpdateUserSignInTokenOutput,
} from '@shared/service-proxies/service-proxies';
import { ZeroTemplateHttpConfigurationService } from '@shared/service-proxies/zero-template-http-configuration.service';
import { UrlHelper } from 'shared/helpers/UrlHelper';
import { ExternalLoginProvider, LoginService } from './login.service';
import { ReCaptchaV3WrapperService } from '@account/shared/recaptchav3-wrapper.service';
import { AppConsts } from '@shared/AppConsts';
import { AppPreBootstrap } from 'AppPreBootstrap';
import { PasswordMeterComponent } from '@metronic/app/kt/components';
import { finalize } from 'rxjs/operators';

@Component({
    templateUrl: './login.component.html',
    animations: [accountModuleAnimation()],
    styleUrls: ['./login.component.scss'],
})
export class LoginComponent extends AppComponentBase implements OnInit, AfterViewInit {
    private static readonly RECENT_TENANTS_STORAGE_KEY = 'tp_recent_tenancy_names';
    private static readonly LEGACY_REMEMBERED_ACCOUNT_KEY = 'tp_remembered_login_account';

    submitting = false;
    isMultiTenancyEnabled: boolean = this.multiTenancy.isEnabled;

    // Inline Multi-Tenant state (1 bước đăng nhập không cần modal)
    loginMode: 'tenant' | 'host' = 'tenant';
    tenancyName = '';
    tenantError = '';
    recentTenants: string[] = [];

    // Thông báo lỗi đăng nhập ngắn gọn, tinh tế ngay trên form
    authErrorMessage = '';

    constructor(
        injector: Injector,
        public loginService: LoginService,
        private _router: Router,
        private _sessionService: AbpSessionService,
        private _sessionAppService: SessionServiceProxy,
        private _accountService: AccountServiceProxy,
        private _recaptchaWrapperService: ReCaptchaV3WrapperService
    ) {
        super(injector);
    }

    get multiTenancySideIsTeanant(): boolean {
        return this.showTenantSwitcher ? this.loginMode === 'tenant' : this._sessionService.tenantId > 0;
    }

    get showTenantSwitcher(): boolean {
        return this.isMultiTenancyEnabled && AppPreBootstrap.resolveTenancyName(AppConsts.appBaseUrlFormat) == null;
    }

    get currentTenantDisplayName(): string {
        return this.appSession?.tenant?.name || this.appSession?.tenant?.tenancyName || '';
    }

    setLoginMode(mode: 'tenant' | 'host'): void {
        this.loginMode = mode;
        this.tenantError = '';
        this.clearAuthError();
    }

    selectRecentTenant(code: string): void {
        this.tenancyName = code;
        this.tenantError = '';
        this.clearAuthError();
    }

    clearAuthError(): void {
        this.authErrorMessage = '';
    }

    private setFriendlyAuthError(rawMessage?: string, rawDetails?: string): void {
        const normalized = `${rawMessage || ''} ${rawDetails || ''}`
            .replace(/[\[\]]/g, '')
            .trim()
            .toLowerCase();

        if (
            normalized.includes('invalid user name or password') ||
            normalized.includes('invalidusernameorpassword') ||
            normalized.includes('login failed')
        ) {
            this.authErrorMessage =
                this.showTenantSwitcher && this.loginMode === 'tenant'
                    ? 'Tài khoản, mật khẩu hoặc mã phòng khám không đúng.'
                    : 'Tên tài khoản hoặc mật khẩu không đúng.';
        } else if (normalized.includes('locked out') || normalized.includes('userlockedout')) {
            this.authErrorMessage =
                'Tài khoản tạm thời bị khóa do nhập sai nhiều lần. Vui lòng thử lại sau ít phút.';
        } else if (normalized.includes('not active') || normalized.includes('notactive')) {
            this.authErrorMessage =
                'Tài khoản chưa được kích hoạt. Vui lòng liên hệ quản trị viên.';
        } else if (normalized.includes('not confirmed') || normalized.includes('emailisnotconfirmed')) {
            this.authErrorMessage =
                'Email chưa được xác thực. Vui lòng kiểm tra hộp thư trước khi đăng nhập.';
        } else if (normalized.includes('tenant') && normalized.includes('not')) {
            this.authErrorMessage =
                'Mã phòng khám không tồn tại hoặc đang ngừng hoạt động.';
        } else if (!normalized || normalized.includes('unknown error') || normalized.includes('http failure')) {
            this.authErrorMessage =
                'Không thể kết nối máy chủ. Vui lòng kiểm tra mạng và thử lại.';
        } else {
            const cleanMsg = (rawMessage || '').replace(/^\[|\]$/g, '').trim();
            this.authErrorMessage = cleanMsg || 'Đăng nhập không thành công. Vui lòng thử lại.';
        }

        setTimeout(() => {
            const pwdInput = document.getElementById('LoginPassword') as HTMLInputElement;
            if (pwdInput) {
                pwdInput.focus();
                pwdInput.select();
            }
        }, 20);
    }

    private extractErrorFromException(err: any): { message?: string; details?: string } {
        if (ZeroTemplateHttpConfigurationService.lastSuppressedError) {
            const suppressed = ZeroTemplateHttpConfigurationService.lastSuppressedError;
            return { message: suppressed.message, details: suppressed.details };
        }
        if (err?.error?.error) {
            return { message: err.error.error.message, details: err.error.error.details };
        }
        if (typeof err?.response === 'string' && err.response.trim().startsWith('{')) {
            try {
                const parsed = JSON.parse(err.response);
                if (parsed?.error) {
                    return { message: parsed.error.message, details: parsed.error.details };
                }
            } catch {
                // ignore JSON parse error
            }
        }
        return { message: err?.message };
    }

    private loadRecentTenants(): void {
        try {
            const raw = localStorage.getItem(LoginComponent.RECENT_TENANTS_STORAGE_KEY);
            const parsed = raw ? JSON.parse(raw) : [];
            if (Array.isArray(parsed)) {
                this.recentTenants = parsed.filter((x) => typeof x === 'string' && x.trim().length > 0).slice(0, 4);
            }
        } catch {
            this.recentTenants = [];
        }

        if (this.recentTenants.length === 0) {
            this.recentTenants = ['Default'];
        }
    }

    private saveRecentTenant(code: string): void {
        const clean = (code || '').trim();
        if (!clean) {
            return;
        }
        const next = [clean, ...this.recentTenants.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 4);
        this.recentTenants = next;
        try {
            localStorage.setItem(LoginComponent.RECENT_TENANTS_STORAGE_KEY, JSON.stringify(next));
        } catch {
            // ignore storage quota errors
        }
    }

    private clearLegacyAccountStorage(): void {
        try {
            localStorage.removeItem(LoginComponent.LEGACY_REMEMBERED_ACCOUNT_KEY);
        } catch {
            // ignore storage errors
        }
    }

    get isTenantSelfRegistrationAllowed(): boolean {
        return this.setting.getBoolean('App.TenantManagement.AllowSelfRegistration');
    }

    get isSelfRegistrationAllowed(): boolean {
        if (!this._sessionService.tenantId) {
            return false;
        }

        return this.setting.getBoolean('App.UserManagement.AllowSelfRegistration');
    }

    ngOnInit(): void {
        if (this._sessionService.userId > 0 && UrlHelper.getReturnUrl() && UrlHelper.getSingleSignIn()) {
            this._sessionAppService.updateUserSignInToken().subscribe((result: UpdateUserSignInTokenOutput) => {
                const initialReturnUrl = UrlHelper.getReturnUrl();
                const returnUrl =
                    initialReturnUrl +
                    (initialReturnUrl.indexOf('?') >= 0 ? '&' : '?') +
                    'accessToken=' +
                    result.signInToken +
                    '&userId=' +
                    result.encodedUserId +
                    '&tenantId=' +
                    result.encodedTenantId;

                location.href = returnUrl;
            });
        }

        this.clearLegacyAccountStorage();
        this.loadRecentTenants();
        if (this.showTenantSwitcher) {
            this.loginMode = 'tenant';
            this.tenancyName = this.appSession?.tenant?.tenancyName || this.recentTenants[0] || '';
        }

        PasswordMeterComponent.bootstrap();
        this.handleExternalLoginCallbacks();
    }

    ngAfterViewInit(): void {
        this._recaptchaWrapperService.setCaptchaVisibilityOnLogin();
    }

    handleExternalLoginCallbacks(): void {
        let state = UrlHelper.getQueryParametersUsingHash().state;
        let queryParameters = UrlHelper.getQueryParameters();

        if (state && state.indexOf('openIdConnect') >= 0) {
            this.loginService.openIdConnectLoginCallback({});
        }

        if (queryParameters.state && queryParameters.state.indexOf('openIdConnect') >= 0) {
            this.loginService.openIdConnectLoginCallback({});
        }

        if (queryParameters.twitter && queryParameters.twitter === '1') {
            let parameters = UrlHelper.getQueryParameters();
            let token = parameters['oauth_token'];
            let verifier = parameters['oauth_verifier'];
            this.loginService.twitterLoginCallback(token, verifier);
        }
    }

    login(): void {
        this.tenantError = '';
        this.clearAuthError();

        const executeAuth = (captchaToken: string) => {
            this.showMainSpinner();
            this.submitting = true;

            const proceedAuthenticate = () => {
                ZeroTemplateHttpConfigurationService.suppressLoginErrorPopup = true;
                ZeroTemplateHttpConfigurationService.lastSuppressedError = null;

                this.loginService.authenticateModel.rememberClient = !!this.loginService.rememberMe;
                this.loginService.authenticate(
                    () => {
                        this.submitting = false;
                        this.hideMainSpinner();
                        ZeroTemplateHttpConfigurationService.suppressLoginErrorPopup = false;
                    },
                    null,
                    captchaToken,
                    (authErr: any) => {
                        const extracted = this.extractErrorFromException(authErr);
                        this.setFriendlyAuthError(extracted.message, extracted.details);
                    }
                );
            };

            if (!this.showTenantSwitcher) {
                proceedAuthenticate();
                return;
            }

            if (this.loginMode === 'host') {
                abp.multiTenancy.setTenantIdCookie(undefined);
                proceedAuthenticate();
                return;
            }

            const cleanTenancy = (this.tenancyName || '').trim();
            if (!cleanTenancy) {
                this.submitting = false;
                this.hideMainSpinner();
                this.tenantError = 'Vui lòng nhập mã phòng khám.';
                return;
            }

            const input = new IsTenantAvailableInput();
            input.tenancyName = cleanTenancy;

            this._accountService
                .isTenantAvailable(input)
                .pipe(
                    finalize(() => {
                        // Chỉ tắt spinner nếu không đi tiếp sang authenticate
                    })
                )
                .subscribe({
                    next: (result: IsTenantAvailableOutput) => {
                        switch (result.state) {
                            case TenantAvailabilityState.Available:
                                abp.multiTenancy.setTenantIdCookie(result.tenantId);
                                this.saveRecentTenant(cleanTenancy);
                                proceedAuthenticate();
                                break;
                            case TenantAvailabilityState.InActive:
                                this.submitting = false;
                                this.hideMainSpinner();
                                this.tenantError = `Phòng khám "${cleanTenancy}" hiện đang ngừng hoạt động.`;
                                break;
                            case TenantAvailabilityState.NotFound:
                            default:
                                this.submitting = false;
                                this.hideMainSpinner();
                                this.tenantError = `Không tìm thấy phòng khám có mã "${cleanTenancy}".`;
                                break;
                        }
                    },
                    error: () => {
                        this.submitting = false;
                        this.hideMainSpinner();
                        this.tenantError = 'Không thể xác thực mã phòng khám. Vui lòng thử lại.';
                    },
                });
        };

        if (this._recaptchaWrapperService.useCaptchaOnLogin()) {
            this._recaptchaWrapperService
                .getService()
                .execute('login')
                .subscribe((token) => executeAuth(token));
        } else {
            executeAuth(null);
        }
    }

    externalLogin(provider: ExternalLoginProvider) {
        this.loginService.externalAuthenticate(provider);
    }

}
