import { Component, ElementRef, EventEmitter, Injector, Output, ViewChild, OnInit } from '@angular/core';
import { AppConsts } from '@shared/AppConsts';
import { AppComponentBase } from '@shared/common/app-component-base';
import {
    CurrentUserProfileEditDto,
    GetUsersInput,
    SettingScopes,
    ProfileServiceProxy,
    UserServiceProxy,
    EmployeeServiceProxy,
    DoctorSignatureDto,
    SendVerificationSmsInputDto,
    GenerateGoogleAuthenticatorKeyOutput,
    VerifyAuthenticatorCodeInput,
} from '@shared/service-proxies/service-proxies';
import { ModalDirective } from 'ngx-bootstrap/modal';
import { SmsVerificationModalComponent } from './sms-verification-modal.component';
import { EMPTY, of } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { EnableTwoFactorAuthenticationModalComponent } from './enable-two-factor-authentication-modal.component';


@Component({
    selector: 'mySettingsModal',
    templateUrl: './my-settings-modal.component.html',
    styleUrls: ['./my-settings-modal.component.scss'],
})
export class MySettingsModalComponent extends AppComponentBase implements OnInit {
    @ViewChild('mySettingsModal', { static: true }) modal: ModalDirective;
    @ViewChild('enableTwoFactor', { static: true })
    enableTwoFactorAuthenticationModal: EnableTwoFactorAuthenticationModalComponent;
    @ViewChild('smsVerificationModal') smsVerificationModal: SmsVerificationModalComponent;
    @ViewChild('verifyCodeModal') verifyCodeModal: SmsVerificationModalComponent;
    @ViewChild('signatureCanvas') signatureCanvasRef: ElementRef<HTMLCanvasElement>;
    @ViewChild('fullscreenCanvas') fullscreenCanvasRef: ElementRef<HTMLCanvasElement>;
    @Output() modalSave: EventEmitter<any> = new EventEmitter<any>();

    public active = false;
    public saving = false;
    public canSign = false;
    // private static canSignCache = new Map<number, boolean>();
    public activeTab: 'profile' | 'signature' | 'security' = 'profile';
    public assignedRoles: string[] = [];
    public signatureMode: 'draw' | 'upload' = 'draw';
    public isFullscreenSign = false;
    public penColor = '#1e3a8a';
    public penWidth = 2.6;
    public penOpacity = 1;
    public isLoadingSignature = false;
    private isSignatureLoaded = false;
    private isSignatureDirty = false;
    public readonly penWidths = [
        { label: 'Mảnh', value: 1.5, dotSize: 6 },
        { label: 'Vừa', value: 2.6, dotSize: 9 },
        { label: 'Đậm', value: 4.2, dotSize: 13 },
    ];
    public readonly penOpacities = [
        { label: 'Nhạt', value: 0.45 },
        { label: 'Vừa', value: 0.75 },
        { label: 'Đậm', value: 1 },
    ];
    public isDrawing = false;
    private strokeSnapshot: ImageData | null = null;
    private activeStrokePoints: { x: number; y: number }[] = [];
    public profilePicture = AppConsts.appBaseUrl + '/assets/common/images/default-profile-picture.png';
    public doctorConfig: DoctorSignatureDto = this.createDefaultDoctorConfig();
    public isGoogleAuthenticatorEnabled = false;
    public isEmailConfirmed: boolean | null = null;
    public savedEmailAddress = '';
    public isPhoneNumberConfirmed: boolean;
    public smsEnabled: boolean;
    public user: CurrentUserProfileEditDto;
    public showTimezoneSelection: boolean = abp.clock.provider.supportsMultipleTimezone;
    public canChangeUserName: boolean;
    public defaultTimezoneScope: SettingScopes = SettingScopes.User;
    public savedPhoneNumber: string;
    public newPhoneNumber: string;

    isMultiTenancyEnabled: boolean = this.multiTenancy.isEnabled;
    isTwoFactorLoginEnabledForApplication = false;

    private _initialTimezone: string = undefined;

    constructor(
        injector: Injector,
        private _profileService: ProfileServiceProxy,
        private _userService: UserServiceProxy,
        private _employeeService: EmployeeServiceProxy
    ) {
        super(injector);
    }

    ngOnInit(): void {
        this.isTwoFactorLoginEnabledForApplication = abp.setting.getBoolean(
            'Abp.Zero.UserManagement.TwoFactorLogin.IsEnabled'
        );
    }

    show(): void {
        this.active = true;
        this.activeTab = 'profile';
        this.isLoadingSignature = false;
        this.isSignatureLoaded = false;
        this.isSignatureDirty = false;
        this.doctorConfig = this.createDefaultDoctorConfig();
        this.loadAssignedRoles();
        this.checkCanSign();
        this.loadProfilePicture();
        this.loadEmailConfirmationStatus();
        this._profileService.getCurrentUserProfileForEdit().subscribe((result) => {
            this.smsEnabled = this.setting.getBoolean('App.UserManagement.SmsVerificationEnabled');
            this.user = result;
            this._initialTimezone = result.timezone;
            this.canChangeUserName = this.user.userName !== AppConsts.userManagement.defaultAdminUserName;
            this.modal.show();
            this.isGoogleAuthenticatorEnabled = result.isGoogleAuthenticatorEnabled;
            this.isPhoneNumberConfirmed = result.isPhoneNumberConfirmed;
            this.savedPhoneNumber = result.phoneNumber;
            this.savedEmailAddress = result.emailAddress || '';
        });
    }

    private loadEmailConfirmationStatus(): void {
        if (!this.appSession.userId || !this.permission.isGranted('Pages.Administration.Users')) {
            this.isEmailConfirmed = null;
            return;
        }
        const input = new GetUsersInput({
            filter: this.appSession.user?.userName,
            maxResultCount: 10,
            skipCount: 0,
            onlyLockedUsers: false,
            permissions: undefined,
            role: undefined,
            sorting: undefined,
        });
        this._userService
            .getUsers(input)
            .pipe(catchError(() => of(null)))
            .subscribe((res) => {
                const matched = res?.items?.find((u) => u.id === this.appSession.userId);
                this.isEmailConfirmed = matched ? matched.isEmailConfirmed : null;
            });
    }

    getEffectiveEmailConfirmed(): boolean | null {
        if (this.user && this.savedEmailAddress && this.user.emailAddress !== this.savedEmailAddress) {
            return false;
        }
        return this.isEmailConfirmed;
    }



    private loadProfilePicture(): void {
        this._profileService.getProfilePicture().subscribe((result) => {
            if (result && result.profilePicture) {
                this.profilePicture = 'data:image/jpeg;base64,' + result.profilePicture;
            } else {
                this.profilePicture = AppConsts.appBaseUrl + '/assets/common/images/default-profile-picture.png';
            }
        });
    }

    setActiveTab(tab: 'profile' | 'signature' | 'security'): void {
        this.activeTab = tab;
        if (tab === 'signature') {
            if (!this.isSignatureLoaded) {
                this.loadDoctorSignatureFromServer();
            } else if (this.signatureMode === 'draw') {
                setTimeout(() => this.initSignatureCanvas(), 40);
            }
        }
    }

    getUserInitials(): string {
        const s = (this.user?.surname || '').trim();
        const n = (this.user?.name || '').trim();
        const combined = `${s} ${n}`.trim() || this.user?.userName || 'U';
        const parts = combined.split(/\s+/);
        if (parts.length >= 2) {
            return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
        }
        return combined.substring(0, 2).toUpperCase();
    }


    private loadAssignedRoles(): void {
        if (!this.appSession.userId || !this.permission.isGranted('Pages.Administration.Users.Edit')) {
            this.assignedRoles = [
                this.appSession.user?.userName === AppConsts.userManagement.defaultAdminUserName
                    ? 'Quản trị viên'
                    : 'Bác sĩ / Nhân viên',
            ];
            return;
        }

        this._userService
            .getUserForEdit(this.appSession.userId)
            .pipe(catchError(() => of(null)))
            .subscribe((res) => {
                if (res && res.roles) {
                    const roles = res.roles.filter((r) => r.isAssigned).map((r) => r.roleDisplayName);
                    this.assignedRoles = roles.length > 0 ? roles : ['Thành viên'];
                } else {
                    this.assignedRoles = ['Thành viên'];
                }
            });
    }

    setPenColor(color: string): void {
        this.penColor = color;
    }

    setPenWidth(width: number): void {
        this.penWidth = width;
    }

    setPenOpacity(opacity: number): void {
        this.penOpacity = opacity;
    }

    setSignatureMode(mode: 'draw' | 'upload'): void {
        this.signatureMode = mode;
        if (mode === 'draw') {
            setTimeout(() => this.initSignatureCanvas(), 40);
        }
    }

    private getActiveCanvas(): HTMLCanvasElement | undefined {
        return this.isFullscreenSign
            ? this.fullscreenCanvasRef?.nativeElement
            : this.signatureCanvasRef?.nativeElement;
    }

    initSignatureCanvas(): void {
        this.initCanvasWithData(this.signatureCanvasRef?.nativeElement, this.doctorConfig.signaturE_DATA_URL);
    }

    private initCanvasWithData(canvas: HTMLCanvasElement | undefined, dataUrl: string): void {
        if (!canvas) {
            return;
        }
        const rect = canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
            canvas.width = rect.width;
            canvas.height = rect.height;
        }
        if (dataUrl) {
            const ctx = canvas.getContext('2d');
            const img = new Image();
            img.onload = () => {
                if (!ctx) {
                    return;
                }
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                const scale = Math.min(canvas.width / img.width, canvas.height / img.height, 1);
                const w = img.width * scale;
                const h = img.height * scale;
                ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
            };
            img.src = dataUrl;
        }
    }

    openFullscreenSignature(): void {
        if (this.isLoadingSignature) {
            return;
        }
        this.isFullscreenSign = true;
        setTimeout(() => {
            this.initCanvasWithData(this.fullscreenCanvasRef?.nativeElement, this.doctorConfig.signaturE_DATA_URL);
        }, 40);
    }

    closeFullscreenSignature(): void {
        this.isFullscreenSign = false;
    }

    applyFullscreenSignature(): void {
        const canvas = this.fullscreenCanvasRef?.nativeElement;
        if (canvas) {
            this.doctorConfig.signaturE_DATA_URL = canvas.toDataURL('image/png');
            this.isSignatureDirty = true;
        }
        this.isFullscreenSign = false;
        setTimeout(() => this.initSignatureCanvas(), 40);
    }

    private getCanvasPoint(canvas: HTMLCanvasElement, event: PointerEvent): { x: number; y: number } {
        const rect = canvas.getBoundingClientRect();
        return {
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
        };
    }

    onSignaturePointerDown(event: PointerEvent): void {
        if (this.isLoadingSignature) {
            return;
        }
        const canvas = this.getActiveCanvas();
        if (!canvas) {
            return;
        }
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            return;
        }
        this.isDrawing = true;
        this.strokeSnapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);
        this.activeStrokePoints = [this.getCanvasPoint(canvas, event)];
    }

    onSignaturePointerMove(event: PointerEvent): void {
        if (!this.isDrawing) {
            return;
        }
        const canvas = this.getActiveCanvas();
        const ctx = canvas?.getContext('2d');
        if (!ctx || !canvas) {
            return;
        }
        this.activeStrokePoints.push(this.getCanvasPoint(canvas, event));

        if (this.strokeSnapshot) {
            ctx.putImageData(this.strokeSnapshot, 0, 0);
        }

        ctx.save();
        ctx.globalAlpha = this.penOpacity;
        ctx.lineWidth = this.penWidth;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = this.penColor;
        ctx.beginPath();
        ctx.moveTo(this.activeStrokePoints[0].x, this.activeStrokePoints[0].y);
        for (let i = 1; i < this.activeStrokePoints.length; i++) {
            ctx.lineTo(this.activeStrokePoints[i].x, this.activeStrokePoints[i].y);
        }
        ctx.stroke();
        ctx.restore();
    }

    onSignaturePointerUp(): void {
        if (!this.isDrawing) {
            return;
        }
        this.isDrawing = false;
        this.strokeSnapshot = null;
        this.activeStrokePoints = [];
        const canvas = this.getActiveCanvas();
        if (canvas && !this.isFullscreenSign) {
            this.doctorConfig.signaturE_DATA_URL = canvas.toDataURL('image/png');
            this.isSignatureDirty = true;
        }
    }

    clearSignature(): void {
        if (!this.isFullscreenSign) {
            this.doctorConfig.signaturE_DATA_URL = '';
            this.isSignatureDirty = true;
        }
        const canvas = this.getActiveCanvas();
        if (canvas) {
            const ctx = canvas.getContext('2d');
            ctx?.clearRect(0, 0, canvas.width, canvas.height);
        }
    }

    onSignatureFileChange(event: Event): void {
        const input = event.target as HTMLInputElement;
        const file = input?.files?.[0];
        if (!file) {
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            this.doctorConfig.signaturE_DATA_URL = String(reader.result || '');
            this.isSignatureDirty = true;
        };
        reader.readAsDataURL(file);
        input.value = '';
    }

    enableTwoFactorAuthentication(): void {
        this._profileService
            .generateGoogleAuthenticatorKey()
            .subscribe((result: GenerateGoogleAuthenticatorKeyOutput) => {
                this.enableTwoFactorAuthenticationModal.model = result;
            });
        this.enableTwoFactorAuthenticationModal.show();
    }

    disableTwoFactorAuthentication(verifyCodeInput: VerifyAuthenticatorCodeInput): void {
        this._profileService
            .disableGoogleAuthenticator(verifyCodeInput)
            .pipe(
                finalize(() => {
                    this.saving = false;
                })
            )
            .subscribe(() => {
                this.close();
                this.message.success(this.l('TwoFactorAuthenticationDisabled'));
            });
    }

    smsVerify(): void {
        let input = new SendVerificationSmsInputDto();
        input.phoneNumber = this.user.phoneNumber;
        this._profileService.sendVerificationSms(input).subscribe(() => {
            this.smsVerificationModal.show();
        });
    }

    changePhoneNumberToVerified(): void {
        this.isPhoneNumberConfirmed = true;
        this.savedPhoneNumber = this.user.phoneNumber;
    }

    onShown(): void {
        document.getElementById('Name')?.focus();
    }

    close(): void {
        this.active = false;
        this.modal.hide();
    }

    save(): void {
        if (this.isLoadingSignature) {
            return;
        }
        this.saving = true;

        const saveFlow$ = this.canSign && this.isSignatureLoaded
            ? this._employeeService
                .cM_EMPLOYEE_SaveSignature(
                    new DoctorSignatureDto({
                        ...this.doctorConfig,
                        signaturE_DATA_URL: this.isSignatureDirty ? (this.doctorConfig.signaturE_DATA_URL || '') : null,
                    })
                )
                .pipe(
                    switchMap((sigRes) => {
                        if (sigRes && sigRes.result !== '1') {
                            this.message.error(sigRes.errorDesc || 'Không thể lưu cấu hình chữ ký bác sĩ.');
                            return EMPTY;
                        }
                        this.isSignatureDirty = false;
                        return this._profileService.updateCurrentUserProfile(this.user);
                    })
                )
            : this._profileService.updateCurrentUserProfile(this.user);

        saveFlow$
            .pipe(
                finalize(() => {
                    this.saving = false;
                })
            )
            .subscribe(() => {
                this.finishSaveProfile();
            });
    }
    private checkCanSign(): void {
        const userId = this.appSession.userId;
        if (!userId) {
            this.canSign = false;
            return;
        }

        this._employeeService
            .cM_EMPLOYEE_CanSign()
            .pipe(catchError(() => of(false)))
            .subscribe((res: boolean) => {
                this.canSign = !!res;
                // MySettingsModalComponent.canSignCache.set(userId, this.canSign);
                if (!this.canSign && this.activeTab === 'signature') {
                    this.activeTab = 'profile';
                }
            });
    }

    private loadDoctorSignatureFromServer(): void {
        if (this.isLoadingSignature) {
            return;
        }
        this.isLoadingSignature = true;

        this._employeeService
            .cM_EMPLOYEE_GetSignature()
            .pipe(
                finalize(() => {
                    this.isLoadingSignature = false;
                }),
                catchError(() => {
                    this.notify.error('Không thể tải dữ liệu chữ ký từ máy chủ lưu trữ.');
                    return of(null);
                })
            )
            .subscribe((res) => {
                if (res) {
                    this.isSignatureLoaded = true;
                    if (res.alloW_DIGITAL_SIGN) {
                        res.doctoR_TITLE = res.doctoR_TITLE || 'Bác sĩ RHM';
                        res.licensE_NUMBER = res.licensE_NUMBER || '';
                        res.specialty = res.specialty || 'Nha khoa Tổng quát';
                        res.signaturE_DATA_URL = res.signaturE_DATA_URL || '';
                        this.doctorConfig = res;
                    } else {
                        this.doctorConfig = this.createDefaultDoctorConfig();
                    }
                }

                if (this.activeTab === 'signature' && this.signatureMode === 'draw') {
                    setTimeout(() => this.initSignatureCanvas(), 40);
                }
            });
    }
    private finishSaveProfile(): void {
        if (this.appSession.user.emailAddress !== this.user.emailAddress) {
            this.notify.info(this.l('Email xác nhận đã được gửi đến địa chỉ email mới của bạn. Vui lòng kiểm tra hộp thư để xác thực.'));
        } else {
            this.notify.info(this.l('Lưu thành công.'));
        }

        this.appSession.user.name = this.user.name;
        this.appSession.user.surname = this.user.surname;
        this.appSession.user.userName = this.user.userName;
        this.appSession.user.emailAddress = this.user.emailAddress;

        this.close();
        this.modalSave.emit(null);

        if (abp.clock.provider.supportsMultipleTimezone && this._initialTimezone !== this.user.timezone) {
            this.message.info(this.l('Cài đặt múi giờ đã thay đổi. Trang sẽ được tải lại để áp dụng thay đổi mới.')).then(() => {
                window.location.reload();
            });
        }
    }

    private createDefaultDoctorConfig(): DoctorSignatureDto {
        return new DoctorSignatureDto({
            emP_ID: '',
            emP_NAME: '',
            alloW_DIGITAL_SIGN: false,
            doctoR_TITLE: 'Bác sĩ RHM',
            licensE_NUMBER: '',
            specialty: 'Nha khoa Tổng quát',
            signaturE_DATA_URL: '',
        });
    }
}
