import { Component, ElementRef, Injector, ViewChild } from '@angular/core';
import { AppComponentBase } from '@shared/common/app-component-base';
import {
    ChangePasswordInput,
    PasswordComplexitySetting,
    ProfileServiceProxy,
} from '@shared/service-proxies/service-proxies';
import { ModalDirective } from 'ngx-bootstrap/modal';
import { finalize } from 'rxjs/operators';

@Component({
    selector: 'changePasswordModal',
    templateUrl: './change-password-modal.component.html',
    styleUrls: ['./change-password-modal.component.less'],
})
export class ChangePasswordModalComponent extends AppComponentBase {
    @ViewChild('currentPasswordInput', { static: true }) currentPasswordInput: ElementRef;
    @ViewChild('changePasswordModal', { static: true }) modal: ModalDirective;

    passwordComplexitySetting: PasswordComplexitySetting = new PasswordComplexitySetting();
    currentPassword = '';
    password = '';
    confirmPassword = '';

    showCurrentPassword = false;
    showNewPassword = false;
    showConfirmPassword = false;
    capsLockOn = false;

    saving = false;
    active = false;

    constructor(injector: Injector, private _profileService: ProfileServiceProxy) {
        super(injector);
    }

    show(): void {
        this.active = true;
        this.currentPassword = '';
        this.password = '';
        this.confirmPassword = '';
        this.showCurrentPassword = false;
        this.showNewPassword = false;
        this.showConfirmPassword = false;
        this.capsLockOn = false;

        this._profileService.getPasswordComplexitySetting().subscribe((result) => {
            this.passwordComplexitySetting = result.setting || new PasswordComplexitySetting();
            this.modal.show();
        });
    }

    onShown(): void {
        document.getElementById('CurrentPassword')?.focus();
    }

    close(): void {
        this.active = false;
        this.modal.hide();
    }

    checkCapsLock(event: KeyboardEvent): void {
        if (typeof event?.getModifierState === 'function') {
            this.capsLockOn = event.getModifierState('CapsLock');
        }
    }

    get hasMinLength(): boolean {
        const min = this.passwordComplexitySetting?.requiredLength || 0;
        return min <= 0 || (this.password || '').length >= min;
    }

    get hasDigit(): boolean {
        return /\d/.test(this.password || '');
    }

    get hasLowercase(): boolean {
        return /[a-z]/.test(this.password || '');
    }

    get hasUppercase(): boolean {
        return /[A-Z]/.test(this.password || '');
    }

    get hasSpecialChar(): boolean {
        return /[^A-Za-z0-9]/.test(this.password || '');
    }

    get isSameAsCurrent(): boolean {
        return !!(this.currentPassword && this.password && this.currentPassword === this.password);
    }

    get passwordsMatch(): boolean {
        return !!(this.password && this.confirmPassword && this.password === this.confirmPassword);
    }

    get allRulesMet(): boolean {
        const s = this.passwordComplexitySetting;
        if (!this.password) return false;
        if (s?.requiredLength > 0 && !this.hasMinLength) return false;
        if (s?.requireUppercase && !this.hasUppercase) return false;
        if (s?.requireLowercase && !this.hasLowercase) return false;
        if (s?.requireDigit && !this.hasDigit) return false;
        if (s?.requireNonAlphanumeric && !this.hasSpecialChar) return false;
        return true;
    }

    get strengthLevel(): number {
        const pwd = this.password || '';
        if (!pwd) return 0;
        let points = 0;
        if (this.hasMinLength) points++;
        if (this.hasUppercase && this.hasLowercase) points++;
        if (this.hasDigit) points++;
        if (this.hasSpecialChar || pwd.length >= 12) points++;
        return Math.max(1, Math.min(4, points));
    }

    get passwordStrengthLabel(): string {
        switch (this.strengthLevel) {
            case 1:
                return 'Yếu';
            case 2:
                return 'Trung bình';
            case 3:
                return 'Khá tốt';
            case 4:
                return 'Rất mạnh';
            default:
                return 'Chưa nhập';
        }
    }

    get passwordStrengthTone(): string {
        switch (this.strengthLevel) {
            case 1:
                return 'is-weak';
            case 2:
                return 'is-medium';
            case 3:
                return 'is-good';
            case 4:
                return 'is-strong';
            default:
                return 'is-empty';
        }
    }

    save(): void {
        const input = new ChangePasswordInput();
        input.currentPassword = this.currentPassword;
        input.newPassword = this.password;

        this.saving = true;
        this._profileService
            .changePassword(input)
            .pipe(
                finalize(() => {
                    this.saving = false;
                })
            )
            .subscribe(() => {
                this.notify.info(this.l('YourPasswordHasChangedSuccessfully'));
                this.close();
            });
    }
}
