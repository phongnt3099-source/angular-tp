import { Component, Injector, OnInit, ViewChild } from '@angular/core';
import { AppConsts } from '@shared/AppConsts';
import { UrlHelper } from '@shared/helpers/UrlHelper';
import { SubscriptionStartType,AttendanceServiceProxy,AttendanceCheckDto } from '@shared/service-proxies/service-proxies';
import { ChatSignalrService } from 'app/shared/layout/chat/chat-signalr.service';
import { AppComponentBase } from 'shared/common/app-component-base';
import { SignalRHelper } from 'shared/helpers/SignalRHelper';
import { LinkedAccountsModalComponent } from '@app/shared/layout/linked-accounts-modal.component';
import { UserDelegationsModalComponent } from '@app/shared/layout/user-delegations-modal.component';
import { ChangePasswordModalComponent } from '@app/shared/layout/profile/change-password-modal.component';
import { ChangeProfilePictureModalComponent } from '@app/shared/layout/profile/change-profile-picture-modal.component';
import { MySettingsModalComponent } from '@app/shared/layout/profile/my-settings-modal.component';
import { NotificationSettingsModalComponent } from '@app/shared/layout/notifications/notification-settings-modal.component';
import { UserNotificationHelper } from '@app/shared/layout/notifications/UserNotificationHelper';
import { DateTimeService } from './shared/common/timing/date-time.service';
import { FaceAttendanceModalComponent } from './shared/biometrics/face-attendance-modal/face-attendance-modal.component';
import { Router } from '@angular/router';
import { ExaminationDraftService } from './admin/medical/examination-components/examination-draft.service';

import {
    ToggleComponent,
    ScrollTopComponent,
    DrawerComponent,
    StickyComponent,
    MenuComponent,
    ScrollComponent,
} from '@metronic/app/kt/components';

@Component({
    templateUrl: './app.component.html',
    styleUrls: ['./app.component.less'],
})
export class AppComponent extends AppComponentBase implements OnInit {
    @ViewChild('linkedAccountsModal') linkedAccountsModal: LinkedAccountsModalComponent;
    @ViewChild('userDelegationsModal', { static: true }) userDelegationsModal: UserDelegationsModalComponent;
    @ViewChild('changePasswordModal', { static: true }) changePasswordModal: ChangePasswordModalComponent;
    @ViewChild('changeProfilePictureModal', { static: true })
        changeProfilePictureModal: ChangeProfilePictureModalComponent;
    @ViewChild('mySettingsModal', { static: true }) mySettingsModal: MySettingsModalComponent;
    @ViewChild('notificationSettingsModal', { static: true })
        notificationSettingsModal: NotificationSettingsModalComponent;
    @ViewChild('chatBarComponent') chatBarComponent;
   @ViewChild('faceAttendanceModal', { static: true }) faceAttendanceModal: FaceAttendanceModalComponent;

    subscriptionStartType = SubscriptionStartType;
    theme: string;
    installationMode = true;
    isQuickThemeSelectEnabled: boolean = this.setting.getBoolean('App.UserManagement.IsQuickThemeSelectEnabled');
    IsSessionTimeOutEnabled: boolean =
        this.setting.getBoolean('App.UserManagement.SessionTimeOut.IsEnabled') && this.appSession.userId != null;

    public constructor(
        injector: Injector,
        private _chatSignalrService: ChatSignalrService,
        private _userNotificationHelper: UserNotificationHelper,
        private _dateTimeService: DateTimeService,
        private _attendanceService: AttendanceServiceProxy,
        private _router: Router,
        private _examDraftService: ExaminationDraftService
    ) {
        super(injector);
    }

    ngOnInit(): void {
        this._userNotificationHelper.settingsModal = this.notificationSettingsModal;
        this.theme = abp.setting.get('App.UiManagement.Theme').toLocaleLowerCase();
        this.installationMode = UrlHelper.isInstallUrl(location.href);

        this.registerModalOpenEvents();

        if (this.appSession.application) {
            SignalRHelper.initSignalR(() => {
                // 1. Khởi tạo chat (nếu có)
                this._chatSignalrService?.init();
            });
        
            // 2. Đặt lắng nghe sự kiện ra ngoài callback để tránh bị đăng ký trùng lặp (duplicate) khi SignalR reconnect
            abp.event.on('abp.notifications.received', (userNotification: any) => {
                console.log('Thông báo real-time:', userNotification);
        
                // Sử dụng optional chaining (?.) để tránh crash nếu cấu trúc data bị null
                const message = userNotification?.notification?.data?.message 
                             || userNotification?.notification?.data?.properties?.Message;
        
                if (message) {
                    // Hiển thị Toastr màu vàng cảnh báo
                    abp.notify.warn(message);
        
                    // Phát âm thanh giọng đọc tiếng Việt
                    try {
                        const audio = new Audio('assets/sounds/thienphuc-notify.mp3');
                        audio.play().catch(e => console.warn('Cần tương tác trang web để phát âm thanh:', e));
                    } catch (e) {
                        console.error('Lỗi phát âm thanh:', e);
                    }
                }
            });
        }
        
        this.checkStartupAttendance();
        this.checkPendingExaminationDraft();
        this.pluginsInitialization();
    }

    pluginsInitialized(): boolean {
        let menuItems = document.querySelectorAll('[data-kt-menu="true"]');
        for (let i = 0; i < menuItems.length; i++) {
            let el = menuItems[i];
            const menuItem = el as HTMLElement;
            let menuInstance = MenuComponent.getInstance(menuItem);
            if (menuInstance) {
                return true;
            }
        }

        return false;
    }

    pluginsInitialization() {

        abp.event.on('app.dynamic-styles-loaded', function(){
            KTUtil.resize();
        });

        setTimeout(() => {
            if (this.pluginsInitialized()) {
                return;
            }

            ToggleComponent.bootstrap();
            ScrollTopComponent.bootstrap();
            DrawerComponent.bootstrap();
            StickyComponent.bootstrap();
            MenuComponent.bootstrap();
            ScrollComponent.bootstrap();
        }, 200);
    }

    subscriptionStatusBarVisible(): boolean {
        return (
            this.appSession.tenantId > 0 &&
            (this.appSession.tenant.isInTrialPeriod || this.subscriptionIsExpiringSoon())
        );
    }

    subscriptionIsExpiringSoon(): boolean {
        if (this.appSession.tenant?.subscriptionEndDateUtc) {
            let today = this._dateTimeService.getUTCDate();
            let daysFromNow = this._dateTimeService.plusDays(today, AppConsts.subscriptionExpireNootifyDayCount);
            return daysFromNow >= this.appSession.tenant.subscriptionEndDateUtc;
        }

        return false;
    }

    registerModalOpenEvents(): void {
        this.subscribeToEvent('app.show.linkedAccountsModal', () => {
            this.linkedAccountsModal.show();
        });

        this.subscribeToEvent('app.show.userDelegationsModal', () => {
            this.userDelegationsModal.show();
        });

        this.subscribeToEvent('app.show.changePasswordModal', () => {
            this.changePasswordModal.show();
        });

        this.subscribeToEvent('app.show.changeProfilePictureModal', () => {
            this.changeProfilePictureModal.show();
        });

        this.subscribeToEvent('app.show.mySettingsModal', () => {
            this.mySettingsModal.show();
        });
    }

    getRecentlyLinkedUsers(): void {
        abp.event.trigger('app.getRecentlyLinkedUsers');
    }

    onMySettingsModalSaved(): void {
        abp.event.trigger('app.onMySettingsModalSaved');
    }
    private checkStartupAttendance(): void {
        // 1. Kiểm tra cờ trong phiên làm việc để tránh gọi API không cần thiết
        if (sessionStorage.getItem('ATTENDANCE_CHECKED_TODAY') === 'true') {
            return;
        }

        // 2. Gọi Stored Procedure gom chung từ backend
        this._attendanceService.getTodayAttendanceStatus().subscribe({
            next: (result: AttendanceCheckDto) => {
                if (result.hasCheckedInToday) {
                    sessionStorage.setItem('ATTENDANCE_CHECKED_TODAY', 'true');
                    return;
                }

                // Nếu là đối tượng bắt buộc chấm công và chưa check-in
                if (result.isAttendanceRequired) {
                    this.faceAttendanceModal.show({
                        checkType: 'IN',
                        fullName: result.fullName
                    });
                }
            },
            error: (err: any) => {
                console.warn('Lỗi kiểm tra trạng thái điểm danh:', err);
            }
        });
    }

    private checkPendingExaminationDraft(): void {
        if (!this.appSession.userId) {
            return;
        }
        if (sessionStorage.getItem('EXAM_DRAFT_RECOVERY_PROMPTED') === 'true') {
            return;
        }

        const draft = this._examDraftService.getLatestDraft(this.appSession.userId);
        if (!draft) {
            return;
        }

        // Nếu đang đứng sẵn tại trang phiếu khám đó thì để ExaminationEditComponent tự xử lý
        if (this._router.url && this._router.url.includes(draft.draftKey)) {
            return;
        }

        sessionStorage.setItem('EXAM_DRAFT_RECOVERY_PROMPTED', 'true');

        setTimeout(() => {
            const savedTimeStr = draft.savedAt
                ? new Date(draft.savedAt).toLocaleString('vi-VN')
                : '';
            const patientLabel = draft.patientName || draft.patientCode || draft.draftKey;

            this.message.confirm(
                `Phát hiện dữ liệu phiếu khám chưa lưu của bệnh nhân "${patientLabel}" (lưu nháp lúc ${savedTimeStr}). Bác sĩ có muốn khôi phục dữ liệu dang dở không?`,
                'Khôi phục phiếu khám dang dở',
                (isConfirmed: boolean) => {
                    if (isConfirmed) {
                        const basePath = (draft.routeUrl || '').split('?')[0];
                        const targetUrl = `${window.location.origin}${basePath}?restoreDraft=1`;
                        window.open(targetUrl, '_blank');
                    } else {
                        this._examDraftService.clearDraft(this.appSession.userId, draft.draftKey);
                        this.notify.info(this.l('Đã xóa dữ liệu phiếu khám nháp chưa lưu.'));
                    }
                }
            );
        }, 800);
    }
}
